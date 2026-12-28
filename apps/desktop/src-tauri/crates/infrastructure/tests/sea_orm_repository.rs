use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{DateTime, Utc};
use pharmacy_application::{ActivityIdGenerator, ApplicationError, Clock, WorkspaceRepository};
use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, Customer, RequestPriority, RequestStatus,
    SpecialRequest, Supplier, Workspace,
};
use pharmacy_infrastructure::sqlite::{create_schema, open_database, open_in_memory_database};
use pharmacy_infrastructure::stores::{
    ActivityCreate, ActivityCreateMany, ActivityStore, BackorderCreate, BackorderCreateMany,
    BackorderLinkCreate, BackorderLinkCreateMany, BackorderLinkStore, BackorderStore,
    CounterCreate, CounterStore, CustomerCreate, CustomerCreateMany, CustomerDelete, CustomerStore,
    RequestCreate, RequestCreateMany, RequestStore, SupplierCreate, SupplierCreateMany,
    SupplierStore, WorkspaceMetaCreate, WorkspaceMetaStore,
};
use pharmacy_infrastructure::{
    SeaOrmWorkspaceRepository, SystemClock, SystemIdGenerator, WorkspaceSnapshot,
};
use sea_orm::{ConnectionTrait, DatabaseBackend, DatabaseConnection, EntityTrait, Statement};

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
        .customers(vec![
            Customer::builder()
                .id("CUS-0001")
                .name("Maya Thompson")
                .phone("+1 (555) 013 4471")
                .address("47 Elm Street")
                .build(),
            Customer::builder()
                .id("CUS-0002")
                .name("Liam Rodriguez")
                .phone("+1 (555) 018 2094")
                .address("")
                .build(),
        ])
        .suppliers(vec![
            Supplier::builder()
                .id("sup-1")
                .name("MedLine Distribution")
                .contact_name("Sarah Chen")
                .phone("+1 (555) 014 2231")
                .email("orders@medlinedist.example")
                .lead_time_days(2)
                .build(),
            Supplier::builder()
                .id("sup-2")
                .name("Northwind Pharma")
                .contact_name("Noah Patel")
                .phone("+1 (555) 014 8890")
                .email("sales@northwind.example")
                .lead_time_days(4)
                .build(),
        ])
        .requests(vec![
            SpecialRequest::builder()
                .id("SO-2049")
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .quantity(2)
                .customer_id("CUS-0001")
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
                    ActivityEntry::builder()
                        .id("act-2")
                        .at("2026-01-02T02:00:00Z")
                        .actor("You")
                        .title("Supplier confirmed")
                        .detail(Some("Confirmed stock.".into()))
                        .build(),
                ])
                .build(),
            SpecialRequest::builder()
                .id("SO-2048")
                .medicine("Ozempic")
                .strength("0.5 mg")
                .form("Pre-filled pen")
                .quantity(1)
                .customer_id("CUS-0002")
                .supplier_id("sup-2")
                .status(RequestStatus::Requested)
                .priority(RequestPriority::Routine)
                .requested_at("2026-01-01T10:00:00Z")
                .expected_at(Some("2026-01-06T12:00:00Z".into()))
                .notes("")
                .activity(vec![
                    ActivityEntry::builder()
                        .id("act-3")
                        .at("2026-01-01T10:00:00Z")
                        .actor("You")
                        .title("Request created")
                        .detail(Some("Logged with Northwind Pharma.".into()))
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
                .supplier_id("sup-2")
                .state(BackorderState::Active)
                .started_at("2026-01-01T09:00:00Z")
                .expected_at(Some("2026-01-08T12:00:00Z".into()))
                .affected_request_ids(vec!["SO-2049".into(), "SO-2048".into()])
                .note("Shortage note")
                .build(),
            Backorder::builder()
                .id("BO-301")
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .supplier_id("sup-1")
                .state(BackorderState::Resolved)
                .started_at("2025-12-28T09:00:00Z")
                .expected_at(None)
                .affected_request_ids(vec!["SO-2048".into()])
                .note("Resolved")
                .build(),
        ])
        .counters(Counters::builder().request(2050).customer(10).build())
        .build()
}

async fn repository_with_sample() -> (DatabaseConnection, SeaOrmWorkspaceRepository) {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    let repository = SeaOrmWorkspaceRepository::new(db.clone());
    repository
        .save(&sample_workspace())
        .await
        .expect("sample saves");
    (db, repository)
}

#[tokio::test]
async fn save_and_load_round_trip_preserves_the_workspace() {
    let directory = temp_path("round-trip");
    let path = directory.join("workspace.sqlite");
    let db = open_database(&path).await.expect("database opens");
    create_schema(&db).await.expect("schema creates");
    let repository = SeaOrmWorkspaceRepository::new(db.clone());
    let workspace = sample_workspace();

    repository.save(&workspace).await.expect("workspace saves");
    drop(repository);
    drop(db);

    let reopened = open_database(&path).await.expect("database reopens");
    create_schema(&reopened)
        .await
        .expect("schema is idempotent");
    let reopened_repository = SeaOrmWorkspaceRepository::new(reopened);

    assert_eq!(
        reopened_repository.load().await.expect("load succeeds"),
        Some(workspace)
    );
    let _ = fs::remove_dir_all(directory);
}

#[tokio::test]
async fn load_orders_rows_by_position_even_when_inserted_out_of_order() {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    let workspace = sample_workspace();

    WorkspaceMetaStore::new(&db)
        .create(
            WorkspaceMetaCreate::builder()
                .id(1)
                .schema_version(2)
                .updated_at(workspace.updated_at().clone())
                .build(),
        )
        .await
        .expect("metadata inserts");
    CounterStore::new(&db)
        .create(
            CounterCreate::builder()
                .id(1)
                .request(*workspace.counters().request())
                .customer(*workspace.counters().customer())
                .build(),
        )
        .await
        .expect("counter inserts");

    CustomerStore::new(&db)
        .create_many(
            CustomerCreateMany::builder()
                .items(
                    workspace
                        .customers()
                        .iter()
                        .enumerate()
                        .rev()
                        .map(|(position, customer)| {
                            CustomerCreate::builder()
                                .id(customer.id().clone())
                                .position(position as i64)
                                .name(customer.name().clone())
                                .phone(customer.phone().clone())
                                .address(customer.address().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .expect("customers insert");

    SupplierStore::new(&db)
        .create_many(
            SupplierCreateMany::builder()
                .items(
                    workspace
                        .suppliers()
                        .iter()
                        .enumerate()
                        .rev()
                        .map(|(position, supplier)| {
                            SupplierCreate::builder()
                                .id(supplier.id().clone())
                                .position(position as i64)
                                .name(supplier.name().clone())
                                .contact_name(supplier.contact_name().clone())
                                .phone(supplier.phone().clone())
                                .email(supplier.email().clone())
                                .lead_time_days(*supplier.lead_time_days())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .expect("suppliers insert");

    RequestStore::new(&db)
        .create_many(
            RequestCreateMany::builder()
                .items(
                    workspace
                        .requests()
                        .iter()
                        .enumerate()
                        .rev()
                        .map(|(position, request)| {
                            RequestCreate::builder()
                                .id(request.id().clone())
                                .position(position as i64)
                                .medicine(request.medicine().clone())
                                .strength(request.strength().clone())
                                .form(request.form().clone())
                                .quantity(*request.quantity())
                                .customer_id(request.customer_id().clone())
                                .supplier_id(request.supplier_id().clone())
                                .status(request_status(*request.status()))
                                .priority(request_priority(*request.priority()))
                                .requested_at(request.requested_at().clone())
                                .expected_at(request.expected_at().clone())
                                .notes(request.notes().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .expect("requests insert");

    BackorderStore::new(&db)
        .create_many(
            BackorderCreateMany::builder()
                .items(
                    workspace
                        .backorders()
                        .iter()
                        .enumerate()
                        .rev()
                        .map(|(position, backorder)| {
                            BackorderCreate::builder()
                                .id(backorder.id().clone())
                                .position(position as i64)
                                .medicine(backorder.medicine().clone())
                                .strength(backorder.strength().clone())
                                .form(backorder.form().clone())
                                .supplier_id(backorder.supplier_id().clone())
                                .state(backorder_state(*backorder.state()))
                                .started_at(backorder.started_at().clone())
                                .expected_at(backorder.expected_at().clone())
                                .note(backorder.note().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .expect("backorders insert");

    let activities = workspace
        .requests()
        .iter()
        .flat_map(|request| {
            request
                .activity()
                .iter()
                .enumerate()
                .rev()
                .map(move |(position, entry)| {
                    ActivityCreate::builder()
                        .id(entry.id().clone())
                        .request_id(request.id().clone())
                        .position(position as i64)
                        .at(entry.at().clone())
                        .actor(entry.actor().clone())
                        .title(entry.title().clone())
                        .detail(entry.detail().clone())
                        .build()
                })
        })
        .collect::<Vec<_>>();
    ActivityStore::new(&db)
        .create_many(ActivityCreateMany::builder().items(activities).build())
        .await
        .expect("activities insert");

    let links = workspace
        .backorders()
        .iter()
        .flat_map(|backorder| {
            backorder
                .affected_request_ids()
                .iter()
                .enumerate()
                .rev()
                .map(move |(position, request_id)| {
                    BackorderLinkCreate::builder()
                        .backorder_id(backorder.id().clone())
                        .request_id(request_id.clone())
                        .position(position as i64)
                        .build()
                })
        })
        .collect::<Vec<_>>();
    BackorderLinkStore::new(&db)
        .create_many(BackorderLinkCreateMany::builder().items(links).build())
        .await
        .expect("links insert");

    let repository = SeaOrmWorkspaceRepository::new(db);
    assert_eq!(
        repository.load().await.expect("load succeeds"),
        Some(workspace)
    );
}

#[tokio::test]
async fn empty_database_loads_none_and_seed_reopens_with_same_data() {
    let directory = temp_path("seed-reopen");
    let path = directory.join("workspace.sqlite");
    let db = open_database(&path).await.expect("database opens");
    create_schema(&db).await.expect("schema creates");
    let repository = SeaOrmWorkspaceRepository::new(db.clone());

    assert_eq!(repository.load().await.expect("empty loads"), None);

    let seeded = repository.seed();
    repository.save(&seeded).await.expect("seed saves");
    drop(repository);
    drop(db);

    let reopened = open_database(&path).await.expect("database reopens");
    create_schema(&reopened)
        .await
        .expect("schema is idempotent");
    let reopened_repository = SeaOrmWorkspaceRepository::new(reopened);
    assert_eq!(
        reopened_repository.load().await.expect("seed loads"),
        Some(seeded)
    );
    let _ = fs::remove_dir_all(directory);
}

#[tokio::test]
async fn saving_seed_replaces_previous_rows() {
    let (_db, repository) = repository_with_sample().await;
    let seeded = repository.seed();

    repository.save(&seeded).await.expect("seed saves");
    assert_eq!(repository.load().await.expect("seed loads"), Some(seeded));
}

#[tokio::test]
async fn failed_save_rolls_back_and_previous_workspace_still_loads() {
    let (_db, repository) = repository_with_sample().await;
    let original = sample_workspace();
    let broken_request = SpecialRequest::builder()
        .id("SO-9999")
        .medicine("Broken")
        .strength("1 mg")
        .form("Tablet")
        .quantity(1)
        .customer_id("CUS-0001")
        .supplier_id("sup-missing")
        .status(RequestStatus::Requested)
        .priority(RequestPriority::Routine)
        .requested_at("2026-01-03T00:00:00Z")
        .expected_at(None)
        .notes("")
        .activity(vec![])
        .build();
    let broken = Workspace::builder()
        .updated_at("2026-01-03T00:00:00Z")
        .customers(original.customers().clone())
        .suppliers(original.suppliers().clone())
        .requests(vec![broken_request])
        .backorders(vec![])
        .counters(Counters::builder().request(9999).customer(10).build())
        .build();

    let error = repository.save(&broken).await.expect_err("save fails");
    match error {
        ApplicationError::Internal(message) => assert!(
            message.starts_with("Could not save the workspace:"),
            "unexpected message: {message}"
        ),
        other => panic!("unexpected error: {other:?}"),
    }
    assert_eq!(
        repository.load().await.expect("previous loads"),
        Some(original)
    );
}

#[tokio::test]
async fn foreign_keys_reject_orphan_inserts_and_parent_deletes() {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    let repository = SeaOrmWorkspaceRepository::new(db.clone());
    repository
        .save(&sample_workspace())
        .await
        .expect("sample saves");

    let orphan = RequestStore::new(&db)
        .create(
            RequestCreate::builder()
                .id("SO-ORPHAN")
                .position(99)
                .medicine("Orphan")
                .strength("1 mg")
                .form("Tablet")
                .quantity(1)
                .customer_id("CUS-0001")
                .supplier_id("sup-missing")
                .status("requested")
                .priority("routine")
                .requested_at("2026-01-03T00:00:00Z")
                .expected_at(None)
                .notes("")
                .build(),
        )
        .await;
    assert!(orphan.is_err(), "orphan supplier request insert must fail");

    let orphan_customer = RequestStore::new(&db)
        .create(
            RequestCreate::builder()
                .id("SO-ORPHAN-CUSTOMER")
                .position(99)
                .medicine("Orphan")
                .strength("1 mg")
                .form("Tablet")
                .quantity(1)
                .customer_id("CUS-missing")
                .supplier_id("sup-1")
                .status("requested")
                .priority("routine")
                .requested_at("2026-01-03T00:00:00Z")
                .expected_at(None)
                .notes("")
                .build(),
        )
        .await;
    assert!(
        orphan_customer.is_err(),
        "orphan customer request insert must fail"
    );

    let error = SupplierStore::new(&db)
        .delete_many(Default::default())
        .await
        .expect_err("parent delete with children must fail");
    assert!(!error.to_string().is_empty());

    let error = CustomerStore::new(&db)
        .delete(CustomerDelete::builder().id("CUS-0001").build())
        .await
        .expect_err("customer delete with children must fail");
    assert!(!error.to_string().is_empty());

    assert_eq!(
        repository.load().await.expect("workspace still loads"),
        Some(sample_workspace())
    );
}

#[tokio::test]
async fn stored_version_one_is_rejected_before_reading_rows_and_leaves_data_unchanged() {
    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("UPDATE workspace_meta SET schema_version = 1")
        .await
        .expect("metadata mutates");
    db.execute_unprepared("UPDATE request SET status = 'mystery' WHERE id = 'SO-2049'")
        .await
        .expect("request status mutates");

    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(
                message.starts_with("Could not load the workspace:"),
                "unexpected message: {message}"
            );
            assert!(
                message.contains("schema version 1 is not supported"),
                "unexpected message: {message}"
            );
            assert!(
                !message.contains("unknown request status"),
                "rows must not be read before the version check: {message}"
            );
        }
        other => panic!("unexpected error: {other:?}"),
    }

    let meta = pharmacy_infrastructure::entities::workspace_meta::Entity::find_by_id(1)
        .one(&db)
        .await
        .expect("metadata query")
        .expect("metadata row");
    assert_eq!(meta.schema_version, 1);
    assert_eq!(meta.updated_at, "2026-01-02T03:04:05Z");
    let requests = pharmacy_infrastructure::entities::request::Entity::find()
        .all(&db)
        .await
        .expect("requests query");
    assert_eq!(requests.len(), 2);
    let customer_count = CustomerStore::new(&db)
        .find_many(Default::default())
        .await
        .expect("customers query")
        .len();
    assert_eq!(customer_count, 2);
    assert_eq!(
        pharmacy_infrastructure::entities::request::Entity::find_by_id("SO-2049")
            .one(&db)
            .await
            .expect("request query")
            .expect("request row")
            .status,
        "mystery"
    );
}

#[tokio::test]
async fn unusable_enum_text_is_reported_for_each_enum_column() {
    let (db, repository) = repository_with_sample().await;

    db.execute_unprepared("UPDATE request SET status = 'mystery' WHERE id = 'SO-2049'")
        .await
        .expect("status mutates");
    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.starts_with("Could not load the workspace:"));
            assert!(message.contains("unknown request status"));
        }
        other => panic!("unexpected error: {other:?}"),
    }
    assert!(
        pharmacy_infrastructure::entities::request::Entity::find_by_id("SO-2049")
            .one(&db)
            .await
            .expect("request query")
            .expect("request row")
            .status
            == "mystery"
    );
}

#[tokio::test]
async fn unusable_priority_and_backorder_state_are_rejected() {
    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("UPDATE request SET priority = 'whenever' WHERE id = 'SO-2049'")
        .await
        .expect("priority mutates");
    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.contains("unknown request priority"));
        }
        other => panic!("unexpected error: {other:?}"),
    }

    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("UPDATE backorder SET state = 'lost' WHERE id = 'BO-302'")
        .await
        .expect("state mutates");
    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.contains("unknown backorder state"));
        }
        other => panic!("unexpected error: {other:?}"),
    }
}

#[tokio::test]
async fn populated_tables_without_metadata_are_rejected_without_overwriting_rows() {
    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("DELETE FROM workspace_meta")
        .await
        .expect("metadata deletes");

    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.starts_with("Could not load the workspace:"));
            assert!(message.contains("metadata"));
        }
        other => panic!("unexpected error: {other:?}"),
    }
    assert!(
        pharmacy_infrastructure::entities::supplier::Entity::find()
            .all(&db)
            .await
            .expect("suppliers query")
            .len()
            == 2
    );
    assert!(
        pharmacy_infrastructure::entities::workspace_meta::Entity::find()
            .all(&db)
            .await
            .expect("metadata query")
            .is_empty()
    );
}

#[tokio::test]
async fn referential_mismatch_is_rejected_without_overwriting_rows() {
    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("PRAGMA foreign_keys = OFF")
        .await
        .expect("foreign keys pause");
    db.execute_unprepared("UPDATE request SET supplier_id = 'sup-missing' WHERE id = 'SO-2049'")
        .await
        .expect("request mutates");
    db.execute_unprepared("PRAGMA foreign_keys = ON")
        .await
        .expect("foreign keys resume");

    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.starts_with("Could not load the workspace:"));
            assert!(message.contains("missing supplier"));
        }
        other => panic!("unexpected error: {other:?}"),
    }
    assert!(
        pharmacy_infrastructure::entities::request::Entity::find_by_id("SO-2049")
            .one(&db)
            .await
            .expect("request query")
            .expect("request row")
            .supplier_id
            == "sup-missing"
    );
}

#[tokio::test]
async fn missing_customer_link_is_rejected_without_overwriting_rows() {
    let (db, repository) = repository_with_sample().await;
    db.execute_unprepared("PRAGMA foreign_keys = OFF")
        .await
        .expect("foreign keys pause");
    db.execute_unprepared("UPDATE request SET customer_id = 'CUS-missing' WHERE id = 'SO-2049'")
        .await
        .expect("request mutates");
    db.execute_unprepared("PRAGMA foreign_keys = ON")
        .await
        .expect("foreign keys resume");

    let error = repository.load().await.expect_err("load fails");
    match error {
        ApplicationError::Internal(message) => {
            assert!(message.starts_with("Could not load the workspace:"));
            assert!(
                message.contains("request 'SO-2049' references missing customer 'CUS-missing'"),
                "unexpected message: {message}"
            );
        }
        other => panic!("unexpected error: {other:?}"),
    }
    assert_eq!(
        pharmacy_infrastructure::entities::request::Entity::find_by_id("SO-2049")
            .one(&db)
            .await
            .expect("request query")
            .expect("request row")
            .customer_id,
        "CUS-missing"
    );
}

#[tokio::test]
async fn create_schema_defines_customer_link_and_counter_columns() {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    let backend = DatabaseBackend::Sqlite;

    let tables = db
        .query_all_raw(Statement::from_string(
            backend,
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
        ))
        .await
        .expect("tables query");
    let table_names: Vec<String> = tables
        .iter()
        .map(|row| row.try_get::<String>("", "name").expect("table name"))
        .collect();
    let customer_index = table_names
        .iter()
        .position(|name| name == "customer")
        .expect("customer table exists");
    let request_index = table_names
        .iter()
        .position(|name| name == "request")
        .expect("request table exists");
    assert!(
        customer_index < request_index,
        "customer must be created before request: {table_names:?}"
    );

    let customer_columns = db
        .query_all_raw(Statement::from_string(
            backend,
            "PRAGMA table_info(customer)",
        ))
        .await
        .expect("customer columns query");
    let customer_columns: Vec<String> = customer_columns
        .iter()
        .map(|row| row.try_get::<String>("", "name").expect("column name"))
        .collect();
    assert_eq!(
        customer_columns,
        vec!["id", "position", "name", "phone", "address"]
    );

    let request_columns = db
        .query_all_raw(Statement::from_string(
            backend,
            "PRAGMA table_info(request)",
        ))
        .await
        .expect("request columns query");
    let request_columns: Vec<String> = request_columns
        .iter()
        .map(|row| row.try_get::<String>("", "name").expect("column name"))
        .collect();
    assert!(request_columns.contains(&"customer_id".to_owned()));
    assert!(!request_columns.contains(&"customer_name".to_owned()));
    assert!(!request_columns.contains(&"customer_phone".to_owned()));

    let foreign_keys = db
        .query_all_raw(Statement::from_string(
            backend,
            "PRAGMA foreign_key_list(request)",
        ))
        .await
        .expect("foreign keys query");
    assert!(foreign_keys.iter().any(|row| {
        row.try_get::<String>("", "from").expect("from column") == "customer_id"
            && row.try_get::<String>("", "table").expect("table column") == "customer"
    }));

    let counter_columns = db
        .query_all_raw(Statement::from_string(
            backend,
            "PRAGMA table_info(counter)",
        ))
        .await
        .expect("counter columns query");
    let counter_columns: Vec<String> = counter_columns
        .iter()
        .map(|row| row.try_get::<String>("", "name").expect("column name"))
        .collect();
    assert_eq!(counter_columns, vec!["id", "request", "customer"]);
}

#[tokio::test]
async fn startup_open_failure_reports_a_prepare_error() {
    let blocking_file = temp_path("blocking-file");
    fs::write(&blocking_file, "not a folder").expect("blocking file");

    let error = open_database(&blocking_file.join("workspace.sqlite"))
        .await
        .expect_err("database cannot open");
    match error {
        ApplicationError::Internal(message) => assert!(
            message.starts_with("Could not prepare the workspace folder:"),
            "unexpected message: {message}"
        ),
        other => panic!("unexpected error: {other:?}"),
    }
    let _ = fs::remove_file(blocking_file);
}

#[tokio::test]
async fn load_statement_count_is_constant_across_dataset_sizes() {
    let small = sized_workspace(1, 1, 1, 1);
    let large = sized_workspace(6, 4, 4, 2);

    let small_count = load_statement_count(&small).await;
    let large_count = load_statement_count(&large).await;

    assert_eq!(small_count, large_count);
    assert!(small_count > 0, "load statements were not measured");
    assert!(small_count <= 20, "too many statements: {small_count}");
}

async fn load_statement_count(workspace: &Workspace) -> usize {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    let save_repository = SeaOrmWorkspaceRepository::new(db.clone());
    save_repository
        .save(workspace)
        .await
        .expect("workspace saves");
    drop(save_repository);

    let calls = Arc::new(AtomicUsize::new(0));
    let callback_calls = Arc::clone(&calls);
    let mut counted_db = db;
    counted_db.set_metric_callback(move |_info| {
        callback_calls.fetch_add(1, Ordering::Relaxed);
    });
    let repository = SeaOrmWorkspaceRepository::new(counted_db);
    assert_eq!(
        repository.load().await.expect("workspace loads").as_ref(),
        Some(workspace)
    );
    calls.load(Ordering::Relaxed)
}

fn sized_workspace(
    request_count: usize,
    activities_per_request: usize,
    backorder_count: usize,
    links_per_backorder: usize,
) -> Workspace {
    let customer = Customer::builder()
        .id("CUS-0001")
        .name("Maya Thompson")
        .phone("+1 (555) 013 4471")
        .address("47 Elm Street")
        .build();
    let supplier = Supplier::builder()
        .id("sup-1")
        .name("MedLine Distribution")
        .contact_name("Sarah Chen")
        .phone("+1 (555) 014 2231")
        .email("orders@medlinedist.example")
        .lead_time_days(2)
        .build();
    let request_ids: Vec<String> = (0..request_count)
        .map(|index| format!("SO-{:04}", 2000 + index))
        .collect();
    let requests = request_ids
        .iter()
        .enumerate()
        .map(|(index, id)| {
            let activity = (0..activities_per_request)
                .map(|entry| {
                    ActivityEntry::builder()
                        .id(format!("act-{index}-{entry}"))
                        .at("2026-01-02T01:00:00Z")
                        .actor("You")
                        .title("Request updated")
                        .detail(Some("Detail".into()))
                        .build()
                })
                .collect();
            SpecialRequest::builder()
                .id(id.clone())
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .quantity(1)
                .customer_id("CUS-0001")
                .supplier_id("sup-1")
                .status(RequestStatus::Requested)
                .priority(RequestPriority::Routine)
                .requested_at("2026-01-02T01:00:00Z")
                .expected_at(Some("2026-01-05T12:00:00Z".into()))
                .notes("")
                .activity(activity)
                .build()
        })
        .collect();
    let backorders = (0..backorder_count)
        .map(|index| {
            let affected = (0..links_per_backorder)
                .map(|link| request_ids[link % request_ids.len()].clone())
                .collect();
            Backorder::builder()
                .id(format!("BO-{index}"))
                .medicine("Ozempic")
                .strength("0.5 mg")
                .form("Pre-filled pen")
                .supplier_id("sup-1")
                .state(BackorderState::Active)
                .started_at("2026-01-01T09:00:00Z")
                .expected_at(None)
                .affected_request_ids(affected)
                .note("")
                .build()
        })
        .collect();
    Workspace::builder()
        .updated_at("2026-01-02T03:04:05Z")
        .customers(vec![customer])
        .suppliers(vec![supplier])
        .requests(requests)
        .backorders(backorders)
        .counters(
            Counters::builder()
                .request(2000 + request_count as i64)
                .customer(10)
                .build(),
        )
        .build()
}

#[tokio::test]
async fn seed_produces_the_expected_sample_workspace() {
    let db = open_in_memory_database().await.expect("memory db opens");
    let repository = SeaOrmWorkspaceRepository::new(db);
    let seeded = repository.seed();

    assert_eq!(*seeded.schema_version(), 2);
    assert_eq!(seeded.suppliers().len(), 4);

    let customer_ids: Vec<&str> = seeded
        .customers()
        .iter()
        .map(|customer| customer.id().as_str())
        .collect();
    assert_eq!(
        customer_ids,
        vec![
            "CUS-0001", "CUS-0002", "CUS-0003", "CUS-0004", "CUS-0005", "CUS-0006", "CUS-0007",
            "CUS-0008", "CUS-0009"
        ]
    );
    assert_eq!(seeded.customers().len(), 9);
    assert_eq!(seeded.customers()[0].name(), "Maya Thompson");
    assert_eq!(seeded.customers()[0].phone(), "+1 (555) 013 4471");
    assert_eq!(seeded.customers()[0].address(), "47 Elm Street");
    assert_eq!(seeded.customers()[3].address(), "");
    assert!(seeded.customers().iter().any(|c| c.address().is_empty()));

    let expected_links = [
        ("SO-2048", "CUS-0001", "Maya Thompson", "+1 (555) 013 4471"),
        ("SO-2047", "CUS-0002", "Liam Rodriguez", "+1 (555) 018 2094"),
        ("SO-2046", "CUS-0003", "Olivia Bennett", "+1 (555) 017 6620"),
        ("SO-2045", "CUS-0004", "Noah Williams", "+1 (555) 011 8317"),
        ("SO-2044", "CUS-0005", "Ava Patel", "+1 (555) 015 9006"),
        ("SO-2043", "CUS-0006", "Ethan Brooks", "+1 (555) 010 5548"),
        ("SO-2042", "CUS-0007", "Sofia Nguyen", "+1 (555) 011 7742"),
        ("SO-2041", "CUS-0008", "James Carter", "+1 (555) 019 3385"),
        ("SO-2040", "CUS-0009", "Grace Kim", "+1 (555) 014 8823"),
    ];
    for (request_id, customer_id, name, phone) in expected_links {
        let request = seeded
            .requests()
            .iter()
            .find(|request| request.id() == request_id)
            .expect("sample request exists");
        assert_eq!(request.customer_id(), customer_id);
        let customer = seeded
            .customers()
            .iter()
            .find(|customer| customer.id() == customer_id)
            .expect("matched customer exists");
        assert_eq!(customer.name(), name);
        assert_eq!(customer.phone(), phone);
    }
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
    assert_eq!(*seeded.counters().customer(), 10);
    assert!(DateTime::parse_from_rfc3339(seeded.updated_at()).is_ok());
}

#[tokio::test]
async fn snapshot_keeps_the_camel_case_wire_shape() {
    let workspace = sample_workspace();
    let snapshot = WorkspaceSnapshot::from(&workspace);
    let value = serde_json::to_value(snapshot).expect("snapshot serializes");

    assert_eq!(value["schemaVersion"], 2);
    assert_eq!(value["updatedAt"], "2026-01-02T03:04:05Z");
    assert_eq!(value["counters"]["request"], 2050);
    assert_eq!(value["counters"]["customer"], 10);
    assert_eq!(value["customers"][0]["id"], "CUS-0001");
    assert_eq!(value["customers"][0]["name"], "Maya Thompson");
    assert_eq!(value["customers"][0]["phone"], "+1 (555) 013 4471");
    assert_eq!(value["customers"][0]["address"], "47 Elm Street");
    assert_eq!(value["customers"][1]["address"], "");
    assert_eq!(value["suppliers"][0]["contactName"], "Sarah Chen");
    assert_eq!(value["suppliers"][0]["leadTimeDays"], 2);
    let request = &value["requests"][0];
    assert_eq!(request["customerId"], "CUS-0001");
    assert!(request.get("customerName").is_none());
    assert!(request.get("customerPhone").is_none());
    assert_eq!(request["supplierId"], "sup-1");
    assert_eq!(request["status"], "in_transit");
    assert_eq!(request["priority"], "urgent");
    assert!(request["expectedAt"].is_null());
    assert_eq!(request["activity"][1]["id"], "act-2");
    let backorder = &value["backorders"][0];
    assert_eq!(backorder["state"], "active");
    assert_eq!(backorder["affectedRequestIds"][0], "SO-2049");
    assert_eq!(backorder["affectedRequestIds"][1], "SO-2048");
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

fn request_status(status: RequestStatus) -> &'static str {
    match status {
        RequestStatus::Requested => "requested",
        RequestStatus::Confirmed => "confirmed",
        RequestStatus::Ordered => "ordered",
        RequestStatus::InTransit => "in_transit",
        RequestStatus::Ready => "ready",
        RequestStatus::Collected => "collected",
        RequestStatus::Cancelled => "cancelled",
    }
}

fn request_priority(priority: RequestPriority) -> &'static str {
    match priority {
        RequestPriority::Routine => "routine",
        RequestPriority::Urgent => "urgent",
    }
}

fn backorder_state(state: BackorderState) -> &'static str {
    match state {
        BackorderState::Active => "active",
        BackorderState::Resolved => "resolved",
    }
}
