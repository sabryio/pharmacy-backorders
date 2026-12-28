use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex as StdMutex};

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use pharmacy_application::{
    ActivityIdGenerator, ApplicationError, Clock, WorkspaceRepository, WorkspaceService,
    WorkspaceUpdates,
};
use pharmacy_domain::{
    Backorder, BackorderState, Counters, Customer, CustomerSelection, DomainError, NewRequest,
    RequestPriority, RequestStatus, Supplier, Workspace, format_iso,
};
use tokio::sync::Mutex as AsyncMutex;

struct FakeRepository {
    stored: StdMutex<Option<Workspace>>,
    seed_workspace: Workspace,
    saves: StdMutex<Vec<Workspace>>,
    fail_save: StdMutex<Option<String>>,
    seed_calls: AtomicUsize,
}

impl FakeRepository {
    fn new(stored: Option<Workspace>, seed_workspace: Workspace) -> Self {
        Self {
            stored: StdMutex::new(stored),
            seed_workspace,
            saves: StdMutex::new(Vec::new()),
            fail_save: StdMutex::new(None),
            seed_calls: AtomicUsize::new(0),
        }
    }

    fn saves(&self) -> Vec<Workspace> {
        self.saves.lock().expect("repository lock").clone()
    }

    fn fail_saves_with(&self, message: &str) {
        *self.fail_save.lock().expect("failure lock") = Some(message.into());
    }

    fn seed_calls(&self) -> usize {
        self.seed_calls.load(Ordering::Relaxed)
    }
}

#[async_trait]
impl WorkspaceRepository for FakeRepository {
    async fn load(&self) -> Result<Option<Workspace>, ApplicationError> {
        Ok(self.stored.lock().expect("stored lock").clone())
    }

    async fn save(&self, workspace: &Workspace) -> Result<(), ApplicationError> {
        let failure = self.fail_save.lock().expect("failure lock").clone();
        if let Some(message) = failure {
            return Err(ApplicationError::internal(message));
        }
        self.saves
            .lock()
            .expect("saves lock")
            .push(workspace.clone());
        *self.stored.lock().expect("stored lock") = Some(workspace.clone());
        Ok(())
    }

    fn seed(&self) -> Workspace {
        self.seed_calls.fetch_add(1, Ordering::Relaxed);
        self.seed_workspace.clone()
    }
}

#[derive(Default)]
struct FakeUpdates {
    published: AsyncMutex<Vec<Workspace>>,
}

impl FakeUpdates {
    async fn published(&self) -> Vec<Workspace> {
        self.published.lock().await.clone()
    }
}

#[async_trait]
impl WorkspaceUpdates for FakeUpdates {
    async fn publish(&self, workspace: &Workspace) {
        self.published.lock().await.push(workspace.clone());
    }
}

struct FakeClock {
    now: DateTime<Utc>,
}

impl Clock for FakeClock {
    fn now(&self) -> DateTime<Utc> {
        self.now
    }
}

struct FakeIds {
    next: AtomicUsize,
}

impl FakeIds {
    fn new() -> Self {
        Self {
            next: AtomicUsize::new(1),
        }
    }
}

impl ActivityIdGenerator for FakeIds {
    fn next_activity_id(&self) -> String {
        let value = self.next.fetch_add(1, Ordering::Relaxed);
        format!("act-test-{value}")
    }
}

fn now() -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000, 0).expect("valid timestamp")
}

fn workspace(updated_at: &str, request_counter: i64, with_backorder: bool) -> Workspace {
    let customer = Customer::builder()
        .id("CUS-0001")
        .name("Maya Thompson")
        .phone("+1 (555) 013 4471")
        .address("47 Elm Street")
        .build();
    let supplier = Supplier::builder()
        .id("sup-medline")
        .name("MedLine Distribution")
        .contact_name("Sarah Chen")
        .phone("+1 (555) 014 2231")
        .email("orders@medlinedist.example")
        .lead_time_days(2)
        .build();
    let backorders = if with_backorder {
        vec![
            Backorder::builder()
                .id("BO-1")
                .medicine("Ozempic")
                .strength("0.5 mg")
                .form("Pre-filled pen")
                .supplier_id("sup-medline")
                .state(BackorderState::Active)
                .started_at("2026-01-01T09:00:00Z")
                .expected_at(None)
                .affected_request_ids(vec![])
                .note("Shortage note")
                .build(),
        ]
    } else {
        vec![]
    };
    Workspace::builder()
        .updated_at(updated_at)
        .customers(vec![customer])
        .suppliers(vec![supplier])
        .requests(vec![])
        .backorders(backorders)
        .counters(
            Counters::builder()
                .request(request_counter)
                .customer(10)
                .build(),
        )
        .build()
}

fn valid_request() -> NewRequest {
    NewRequest::builder()
        .medicine("Amoxicillin")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::Existing {
            customer_id: "CUS-0001".into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("Patient note")
        .build()
}

struct Harness {
    repository: Arc<FakeRepository>,
    updates: Arc<FakeUpdates>,
    ids: Arc<FakeIds>,
}

impl Harness {
    fn new(stored: Option<Workspace>, seed_workspace: Workspace) -> Self {
        Self {
            repository: Arc::new(FakeRepository::new(stored, seed_workspace)),
            updates: Arc::new(FakeUpdates::default()),
            ids: Arc::new(FakeIds::new()),
        }
    }

    async fn open(&self) -> Result<WorkspaceService, ApplicationError> {
        WorkspaceService::open(
            self.repository.clone(),
            self.updates.clone(),
            Arc::new(FakeClock { now: now() }),
            self.ids.clone(),
        )
        .await
    }
}

async fn current(service: &WorkspaceService) -> Workspace {
    service
        .subscribe(|workspace| async move { Ok(workspace) })
        .await
        .expect("current workspace is available")
}

#[tokio::test]
async fn open_seeds_and_saves_when_nothing_is_stored() {
    let seed = workspace("seed-updated", 3000, false);
    let harness = Harness::new(None, seed.clone());
    let service = harness.open().await.expect("service opens");

    assert_eq!(harness.repository.seed_calls(), 1);
    assert_eq!(harness.repository.saves(), vec![seed.clone()]);
    assert!(harness.updates.published().await.is_empty());
    assert_eq!(current(&service).await, seed);
}

#[tokio::test]
async fn open_uses_stored_workspace_without_saving() {
    let stored = workspace("stored-updated", 2049, false);
    let seed = workspace("seed-updated", 3000, false);
    let harness = Harness::new(Some(stored.clone()), seed);
    let service = harness.open().await.expect("service opens");

    assert_eq!(harness.repository.seed_calls(), 0);
    assert!(harness.repository.saves().is_empty());
    assert!(harness.updates.published().await.is_empty());
    assert_eq!(current(&service).await, stored);
}

#[tokio::test]
async fn open_reports_a_seed_save_failure() {
    let harness = Harness::new(None, workspace("seed-updated", 3000, false));
    harness
        .repository
        .fail_saves_with("Could not save the workspace: disk full");

    let error = match harness.open().await {
        Ok(_) => panic!("opening should fail when seeding cannot be saved"),
        Err(error) => error,
    };
    assert_eq!(
        error,
        ApplicationError::Internal("Could not save the workspace: disk full".into())
    );
    assert_eq!(harness.repository.seed_calls(), 1);
}

#[tokio::test]
async fn create_request_persists_updates_and_publishes() {
    let stored = workspace("stored-updated", 2049, false);
    let harness = Harness::new(Some(stored.clone()), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let result = service
        .create_request(valid_request())
        .await
        .expect("request is created");

    let request = &result.requests()[0];
    assert_eq!(request.id(), "SO-2049");
    assert_eq!(request.status(), &RequestStatus::Requested);
    assert_eq!(request.activity()[0].id(), "act-test-1");
    assert_eq!(request.activity()[0].at().as_str(), format_iso(now()));
    assert_eq!(result.updated_at().as_str(), format_iso(now()));
    assert_eq!(*result.counters().request(), 2050);
    assert_eq!(harness.repository.saves(), vec![result.clone()]);
    assert_eq!(harness.updates.published().await, vec![result.clone()]);
    assert_eq!(current(&service).await, result);
}

#[tokio::test]
async fn create_request_trims_existing_customer_id() {
    let stored = workspace("stored-updated", 2049, false);
    let harness = Harness::new(Some(stored), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let input = NewRequest::builder()
        .medicine("Amoxicillin")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::Existing {
            customer_id: "  CUS-0001  ".into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("")
        .build();
    let result = service
        .create_request(input)
        .await
        .expect("request is created");
    assert_eq!(result.requests()[0].customer_id(), "CUS-0001");
    assert_eq!(*result.counters().customer(), 10);
}

#[tokio::test]
async fn create_request_propagates_customer_errors() {
    let stored = workspace("stored-updated", 2049, false);
    let harness = Harness::new(Some(stored), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let blank = NewRequest::builder()
        .medicine("Amoxicillin")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::Existing {
            customer_id: "   ".into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("")
        .build();
    assert_eq!(
        service
            .create_request(blank)
            .await
            .expect_err("blank customer is rejected"),
        ApplicationError::Domain(DomainError::InvalidInput {
            message: "Choose a customer.",
        })
    );

    let missing = NewRequest::builder()
        .medicine("Amoxicillin")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::Existing {
            customer_id: "  CUS-9999  ".into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("")
        .build();
    assert_eq!(
        service
            .create_request(missing)
            .await
            .expect_err("missing customer is rejected"),
        ApplicationError::Domain(DomainError::NotFound {
            entity: "Customer",
            id: "CUS-9999".into(),
            message: "The selected customer was not found.".into(),
        })
    );
    assert!(harness.repository.saves().is_empty());
    assert!(harness.updates.published().await.is_empty());
}

#[tokio::test]
async fn domain_failure_leaves_state_and_publication_untouched() {
    let stored = workspace("stored-updated", 2049, true);
    let harness = Harness::new(Some(stored.clone()), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let invalid = NewRequest::builder()
        .medicine(" ")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::Existing {
            customer_id: "CUS-0001".into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("")
        .build();
    let error = service
        .create_request(invalid)
        .await
        .expect_err("input is invalid");
    assert_eq!(
        error,
        ApplicationError::Domain(DomainError::InvalidInput {
            message: "Enter the medicine or product name.",
        })
    );

    let error = service
        .advance_request("SO-404")
        .await
        .expect_err("request is missing");
    assert_eq!(
        error,
        ApplicationError::Domain(DomainError::NotFound {
            entity: "Special order",
            id: "SO-404".into(),
            message: "SO-404 was not found.".into(),
        })
    );

    let error = service
        .toggle_backorder("BO-404")
        .await
        .expect_err("backorder is missing");
    assert_eq!(
        error,
        ApplicationError::Domain(DomainError::NotFound {
            entity: "Backorder",
            id: "BO-404".into(),
            message: "BO-404 was not found.".into(),
        })
    );

    assert!(harness.repository.saves().is_empty());
    assert!(harness.updates.published().await.is_empty());
    assert_eq!(current(&service).await, stored);
}

#[tokio::test]
async fn save_failure_leaves_state_and_publication_untouched() {
    let stored = workspace("stored-updated", 2049, false);
    let harness = Harness::new(Some(stored.clone()), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");
    harness
        .repository
        .fail_saves_with("Could not save the workspace: disk full");

    let error = service
        .create_request(valid_request())
        .await
        .expect_err("save fails");
    assert_eq!(
        error,
        ApplicationError::Internal("Could not save the workspace: disk full".into())
    );
    assert!(harness.repository.saves().is_empty());
    assert!(harness.updates.published().await.is_empty());
    assert_eq!(current(&service).await, stored);
}

#[tokio::test]
async fn reset_seeds_saves_replaces_and_publishes() {
    let stored = workspace("stored-updated", 2049, false);
    let seed = workspace("seed-updated", 3000, false);
    let harness = Harness::new(Some(stored), seed.clone());
    let service = harness.open().await.expect("service opens");

    let result = service.reset().await.expect("reset succeeds");
    assert_eq!(result, seed);
    assert_eq!(harness.repository.seed_calls(), 1);
    assert_eq!(harness.repository.saves(), vec![seed.clone()]);
    assert_eq!(harness.updates.published().await, vec![seed.clone()]);
    assert_eq!(current(&service).await, seed);

    let created = service
        .create_request(valid_request())
        .await
        .expect("request is created");
    assert_eq!(created.requests()[0].id(), "SO-3000");
}

#[tokio::test]
async fn advance_cancel_and_toggle_publish_each_commit() {
    let stored = workspace("stored-updated", 2049, true);
    let harness = Harness::new(Some(stored), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let created = service
        .create_request(valid_request())
        .await
        .expect("request is created");
    let advanced = service
        .advance_request("SO-2049")
        .await
        .expect("request advances");
    assert_eq!(advanced.requests()[0].status(), &RequestStatus::Confirmed);
    assert_eq!(
        advanced.requests()[0].activity().last().unwrap().id(),
        "act-test-2"
    );

    let cancelled = service
        .cancel_request("SO-2049")
        .await
        .expect("request cancels");
    assert_eq!(cancelled.requests()[0].status(), &RequestStatus::Cancelled);
    assert_eq!(
        cancelled.requests()[0].activity().last().unwrap().id(),
        "act-test-3"
    );

    let toggled = service
        .toggle_backorder("BO-1")
        .await
        .expect("backorder toggles");
    assert_eq!(toggled.backorders()[0].state(), &BackorderState::Resolved);

    for workspace in [&created, &advanced, &cancelled, &toggled] {
        assert_eq!(workspace.updated_at().as_str(), format_iso(now()));
    }
    assert_eq!(harness.repository.saves().len(), 4);
    assert_eq!(
        harness.updates.published().await,
        vec![created, advanced, cancelled, toggled]
    );
}

#[tokio::test]
async fn subscribe_propagates_registration_errors() {
    let stored = workspace("stored-updated", 2049, false);
    let harness = Harness::new(Some(stored), workspace("seed-updated", 3000, false));
    let service = harness.open().await.expect("service opens");

    let error = service
        .subscribe(|_| async { Err::<(), _>(ApplicationError::internal("stream unavailable")) })
        .await
        .expect_err("registration error is returned");
    assert_eq!(
        error,
        ApplicationError::Internal("stream unavailable".into())
    );
}
