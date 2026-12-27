use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{DateTime, Utc};
use pharmacy_application::{ActivityIdGenerator, ApplicationError, Clock, WorkspaceRepository};
use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, RequestPriority, RequestStatus,
    SpecialRequest, Supplier, Workspace,
};
use pharmacy_infrastructure::{JsonWorkspaceRepository, SystemClock, SystemIdGenerator};

fn temp_path(name: &str) -> PathBuf {
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    std::env::temp_dir().join(format!(
        "pharmacy-infrastructure-{}-{name}-{unique}",
        std::process::id()
    ))
}

fn sample_workspace() -> Workspace {
    Workspace::builder()
        .updated_at("2026-01-02T03:04:05Z")
        .suppliers(vec![
            Supplier::builder()
                .id("sup-1")
                .name("MedLine Distribution")
                .contact_name("Sarah Chen")
                .phone("+1 (555) 014 2231")
                .email("orders@medlinedist.example")
                .lead_time_days(2)
                .build(),
        ])
        .requests(vec![
            SpecialRequest::builder()
                .id("SO-2049")
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .quantity(2)
                .customer_name("Maya Thompson")
                .customer_phone("+1 (555) 013 4471")
                .supplier_id("sup-1")
                .status(RequestStatus::InTransit)
                .priority(RequestPriority::Urgent)
                .requested_at("2026-01-02T01:00:00Z")
                .expected_at(None)
                .notes("Patient note")
                .activity(vec![
                    ActivityEntry::builder()
                        .id("act-1")
                        .at("2026-01-02T01:00:00Z")
                        .actor("You")
                        .title("Request created")
                        .detail(None)
                        .build(),
                ])
                .build(),
        ])
        .backorders(vec![
            Backorder::builder()
                .id("BO-302")
                .medicine("Ozempic")
                .strength("0.5 mg")
                .form("Pre-filled pen")
                .supplier_id("sup-1")
                .state(BackorderState::Active)
                .started_at("2026-01-01T09:00:00Z")
                .expected_at(Some("2026-01-08T12:00:00Z".into()))
                .affected_request_ids(vec!["SO-2049".into()])
                .note("Shortage note")
                .build(),
        ])
        .counters(Counters::builder().request(2050).build())
        .build()
}

#[test]
fn save_and_load_preserve_the_workspace_and_camel_case_wire_shape() {
    let directory = temp_path("round-trip");
    let path = directory.join("workspace.json");
    let repository = JsonWorkspaceRepository::new(path.clone());
    let workspace = sample_workspace();

    repository.save(&workspace).expect("workspace saves");
    let raw = fs::read_to_string(&path).expect("workspace file exists");
    let value: serde_json::Value = serde_json::from_str(&raw).expect("valid JSON");

    assert_eq!(value["schemaVersion"], 1);
    assert_eq!(value["updatedAt"], "2026-01-02T03:04:05Z");
    assert_eq!(value["counters"]["request"], 2050);
    assert_eq!(value["suppliers"][0]["id"], "sup-1");
    assert_eq!(value["suppliers"][0]["contactName"], "Sarah Chen");
    assert_eq!(value["suppliers"][0]["leadTimeDays"], 2);

    let request = &value["requests"][0];
    assert_eq!(request["customerName"], "Maya Thompson");
    assert_eq!(request["customerPhone"], "+1 (555) 013 4471");
    assert_eq!(request["supplierId"], "sup-1");
    assert_eq!(request["status"], "in_transit");
    assert_eq!(request["priority"], "urgent");
    assert_eq!(request["requestedAt"], "2026-01-02T01:00:00Z");
    assert!(request["expectedAt"].is_null());
    assert_eq!(request["activity"][0]["id"], "act-1");
    assert!(request["activity"][0].get("detail").is_none());

    let backorder = &value["backorders"][0];
    assert_eq!(backorder["supplierId"], "sup-1");
    assert_eq!(backorder["state"], "active");
    assert_eq!(backorder["startedAt"], "2026-01-01T09:00:00Z");
    assert_eq!(backorder["expectedAt"], "2026-01-08T12:00:00Z");
    assert_eq!(backorder["affectedRequestIds"][0], "SO-2049");
    assert_eq!(backorder["note"], "Shortage note");

    assert_eq!(repository.load().expect("load succeeds"), Some(workspace));
    let _ = fs::remove_dir_all(directory);
}

#[test]
fn load_returns_none_for_missing_invalid_or_old_schema_files() {
    let directory = temp_path("load-fallback");
    let path = directory.join("workspace.json");
    let repository = JsonWorkspaceRepository::new(path.clone());

    assert_eq!(repository.load().expect("missing file loads"), None);

    fs::create_dir_all(&directory).expect("temp directory");
    fs::write(&path, "not json").expect("invalid file");
    assert_eq!(repository.load().expect("invalid file loads"), None);

    fs::write(&path, r#"{"schemaVersion":2}"#).expect("old schema file");
    assert_eq!(repository.load().expect("old schema loads"), None);

    let workspace = sample_workspace();
    repository.save(&workspace).expect("workspace saves");
    let raw = fs::read_to_string(&path).expect("workspace file exists");
    fs::write(
        &path,
        raw.replace("\"schemaVersion\": 1", "\"schemaVersion\": 2"),
    )
    .expect("mismatched schema file");
    assert_eq!(repository.load().expect("mismatched schema loads"), None);

    let _ = fs::remove_dir_all(directory);
}

#[test]
fn save_reports_folder_and_write_errors() {
    let blocking_file = temp_path("blocking-file");
    fs::write(&blocking_file, "not a folder").expect("blocking file");
    let blocked = JsonWorkspaceRepository::new(blocking_file.join("workspace.json"));
    let error = blocked
        .save(&sample_workspace())
        .expect_err("folder cannot be created");
    match error {
        ApplicationError::Internal(message) => {
            assert!(
                message.starts_with("Could not prepare the workspace folder:"),
                "unexpected message: {message}"
            );
        }
        other => panic!("unexpected error: {other:?}"),
    }
    let _ = fs::remove_file(blocking_file);

    let directory = temp_path("write-directory");
    fs::create_dir_all(&directory).expect("temp directory");
    let repository = JsonWorkspaceRepository::new(directory.clone());
    let error = repository
        .save(&sample_workspace())
        .expect_err("directory path cannot be written as a file");
    match error {
        ApplicationError::Internal(message) => {
            assert!(
                message.starts_with("Could not save the workspace:"),
                "unexpected message: {message}"
            );
        }
        other => panic!("unexpected error: {other:?}"),
    }
    let _ = fs::remove_dir_all(directory);
}

#[test]
fn seed_produces_the_expected_sample_workspace() {
    let repository = JsonWorkspaceRepository::new(temp_path("seed").join("workspace.json"));
    let seeded = repository.seed();

    assert_eq!(*seeded.schema_version(), 1);
    assert_eq!(seeded.suppliers().len(), 4);
    assert_eq!(seeded.suppliers()[0].id(), "sup-medline");
    assert_eq!(seeded.suppliers()[0].name(), "MedLine Distribution");
    assert_eq!(*seeded.suppliers()[0].lead_time_days(), 2);

    let request_ids: Vec<&str> = seeded
        .requests()
        .iter()
        .map(|request| request.id().as_str())
        .collect();
    assert_eq!(
        request_ids,
        vec![
            "SO-2048", "SO-2047", "SO-2046", "SO-2045", "SO-2044", "SO-2043", "SO-2042", "SO-2041",
            "SO-2040"
        ]
    );
    assert_eq!(*seeded.requests()[0].status(), RequestStatus::InTransit);
    assert_eq!(*seeded.requests()[0].priority(), RequestPriority::Urgent);
    assert_eq!(*seeded.requests()[8].status(), RequestStatus::Cancelled);
    assert!(
        seeded.requests()[3]
            .expected_at()
            .as_deref()
            .is_some_and(|value| value.ends_with("T10:00:00Z"))
    );

    assert_eq!(seeded.backorders().len(), 4);
    assert_eq!(
        seeded
            .backorders()
            .iter()
            .filter(|backorder| *backorder.state() == BackorderState::Active)
            .count(),
        3
    );
    assert_eq!(*seeded.backorders()[3].state(), BackorderState::Resolved);
    let first_activity: Vec<&str> = seeded.requests()[0]
        .activity()
        .iter()
        .map(|entry| entry.id().as_str())
        .collect();
    assert_eq!(
        first_activity,
        vec!["act-2048-1", "act-2048-2", "act-2048-3"]
    );
    assert_eq!(
        seeded.backorders()[0].affected_request_ids(),
        &vec!["SO-2046".to_string()]
    );
    assert_eq!(
        seeded.backorders()[3].affected_request_ids(),
        &vec!["SO-2048".to_string()]
    );
    assert_eq!(*seeded.counters().request(), 2049);
    assert!(DateTime::parse_from_rfc3339(seeded.updated_at()).is_ok());
}

#[test]
fn seeded_workspace_round_trips_through_the_repository() {
    let directory = temp_path("seed-round-trip");
    let repository = JsonWorkspaceRepository::new(directory.join("workspace.json"));
    let seeded = repository.seed();

    repository.save(&seeded).expect("seed saves");
    assert_eq!(repository.load().expect("seed loads"), Some(seeded));
    let _ = fs::remove_dir_all(directory);
}

#[test]
fn system_adapters_produce_time_and_unique_activity_ids() {
    let clock = SystemClock;
    let before = Utc::now();
    let now = clock.now();
    let after = Utc::now();
    assert!(now >= before);
    assert!(now <= after);

    let ids = SystemIdGenerator;
    let first = ids.next_activity_id();
    let second = ids.next_activity_id();
    assert!(first.starts_with("act-"));
    assert!(second.starts_with("act-"));
    assert_ne!(first, second);
}
