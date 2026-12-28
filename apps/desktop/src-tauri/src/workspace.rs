use std::path::{Path, PathBuf};
use std::sync::Arc;

use async_trait::async_trait;
use pharmacy_application::{ApplicationError, WorkspaceService, WorkspaceUpdates};
use pharmacy_domain::{CustomerSelection, NewRequest, RequestPriority, Workspace};
use pharmacy_infrastructure::{
    SeaOrmWorkspaceRepository, SystemClock, SystemIdGenerator, WorkspaceSnapshot,
    sqlite::{create_schema, open_database},
};
use serde::Deserialize;
use tauri::ipc::Channel;
use tauri::{State, Webview};
use tauri_plugin_stream_hub::{Broadcaster, StreamHub, StreamSubscription};

use crate::error::ApiError;

enum StartupOutcome {
    Ready(WorkspaceService),
    Failed(ApplicationError),
}

/// Tauri managed state for the workspace service and its live stream.
pub struct WorkspaceState {
    path: PathBuf,
    outcome: StartupOutcome,
    updates: Broadcaster<WorkspaceSnapshot>,
}

impl WorkspaceState {
    /// Opens the workspace, recording any startup error instead of failing Tauri setup.
    ///
    /// A schema version mismatch is wrapped with the workspace path and recovery
    /// instructions. All other errors are recorded with their original message.
    /// The app window opens in both cases; the existing failure screen shows the
    /// recorded message.
    pub fn open(path: PathBuf, streams: &StreamHub) -> Self {
        let updates = streams.broadcaster::<WorkspaceSnapshot>("workspace");
        let notifier = Arc::new(WorkspaceNotifier {
            updates: updates.clone(),
        });
        let result = tauri::async_runtime::block_on(async {
            let db = open_database(&path).await?;
            create_schema(&db).await?;
            let repository = Arc::new(SeaOrmWorkspaceRepository::new(db));
            WorkspaceService::open(
                repository,
                notifier,
                Arc::new(SystemClock),
                Arc::new(SystemIdGenerator),
            )
            .await
        });
        let outcome = match result {
            Ok(service) => StartupOutcome::Ready(service),
            Err(error) => StartupOutcome::Failed(wrap_startup_error(error, &path)),
        };
        Self {
            path,
            outcome,
            updates,
        }
    }

    fn service(&self) -> Result<&WorkspaceService, ApplicationError> {
        match &self.outcome {
            StartupOutcome::Ready(service) => Ok(service),
            StartupOutcome::Failed(error) => Err(error.clone()),
        }
    }
}

/// Wraps a schema mismatch error with the workspace path and recovery sentence.
/// Other errors are returned unchanged.
fn wrap_startup_error(error: ApplicationError, path: &Path) -> ApplicationError {
    let ApplicationError::Internal(ref message) = error else {
        return error;
    };
    if !message.contains("schema version") || !message.contains("is not supported") {
        return error;
    }
    let stored_version = extract_schema_version(message).unwrap_or("unknown");
    ApplicationError::internal(format!(
        "Could not load the workspace from {}: schema version {} is not supported. Close the app, delete that file, and reopen to start with a fresh workspace.",
        path.display(),
        stored_version,
    ))
}

fn extract_schema_version(message: &str) -> Option<&str> {
    let prefix = "schema version ";
    let start = message.find(prefix)? + prefix.len();
    let end = message[start..].find(' ').map(|i| start + i)?;
    Some(&message[start..end])
}

struct WorkspaceNotifier {
    updates: Broadcaster<WorkspaceSnapshot>,
}

#[async_trait]
impl WorkspaceUpdates for WorkspaceNotifier {
    async fn publish(&self, workspace: &Workspace) {
        let snapshot = WorkspaceSnapshot::from(workspace);
        self.updates.broadcast(&snapshot).await;
    }
}

/// Tagged customer input from the frontend.
#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
enum CustomerInput {
    #[serde(rename = "existing")]
    Existing {
        #[serde(rename = "customerId")]
        customer_id: String,
    },
    #[serde(rename = "new")]
    New {
        name: String,
        phone: String,
        address: String,
    },
}

impl From<CustomerInput> for CustomerSelection {
    fn from(input: CustomerInput) -> Self {
        match input {
            CustomerInput::Existing { customer_id } => CustomerSelection::Existing { customer_id },
            CustomerInput::New {
                name,
                phone,
                address,
            } => CustomerSelection::New {
                name,
                phone,
                address,
            },
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRequestInput {
    medicine: String,
    strength: String,
    form: String,
    quantity: i64,
    customer: CustomerInput,
    supplier_id: String,
    priority: RequestPriorityInput,
    notes: String,
}

impl From<CreateRequestInput> for NewRequest {
    fn from(input: CreateRequestInput) -> Self {
        NewRequest::builder()
            .medicine(input.medicine)
            .strength(input.strength)
            .form(input.form)
            .quantity(input.quantity)
            .customer(CustomerSelection::from(input.customer))
            .supplier_id(input.supplier_id)
            .priority(RequestPriority::from(input.priority))
            .notes(input.notes)
            .build()
    }
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum RequestPriorityInput {
    Routine,
    Urgent,
}

impl From<RequestPriorityInput> for RequestPriority {
    fn from(priority: RequestPriorityInput) -> Self {
        match priority {
            RequestPriorityInput::Routine => Self::Routine,
            RequestPriorityInput::Urgent => Self::Urgent,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
pub struct IdInput {
    id: String,
}

fn snapshot(workspace: Workspace) -> WorkspaceSnapshot {
    WorkspaceSnapshot::from(&workspace)
}

#[tauri::command]
pub async fn workspace_reset(
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceSnapshot, ApiError> {
    state
        .service()?
        .reset()
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

/// Deletes the workspace file when startup failed with a schema version mismatch.
///
/// Only succeeds when the state holds a recorded startup error — a ready
/// workspace is not touched. The frontend must restart the app after this
/// returns to open a fresh workspace.
#[tauri::command]
pub async fn workspace_delete(state: State<'_, WorkspaceState>) -> Result<(), ApiError> {
    if state.service().is_ok() {
        return Err(ApiError::from(ApplicationError::internal(
            "The workspace is open and cannot be deleted while the app is running.",
        )));
    }
    std::fs::remove_file(&state.path).map_err(|error| {
        ApiError::from(ApplicationError::internal(format!(
            "Could not delete the workspace file: {error}"
        )))
    })
}

#[tauri::command]
pub async fn workspace_subscribe(
    state: State<'_, WorkspaceState>,
    webview: Webview,
    on_event: Channel<WorkspaceSnapshot>,
) -> Result<StreamSubscription, ApiError> {
    let service = state.service().map_err(ApiError::from)?;
    let updates = state.updates.clone();
    let label = webview.label().to_owned();
    service
        .subscribe(move |workspace| async move {
            let snapshot = WorkspaceSnapshot::from(&workspace);
            updates
                .subscribe(&label, on_event, &snapshot)
                .await
                .map_err(ApplicationError::internal)
        })
        .await
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn request_create(
    state: State<'_, WorkspaceState>,
    input: CreateRequestInput,
) -> Result<WorkspaceSnapshot, ApiError> {
    state
        .service()?
        .create_request(NewRequest::from(input))
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn request_advance(
    state: State<'_, WorkspaceState>,
    input: IdInput,
) -> Result<WorkspaceSnapshot, ApiError> {
    state
        .service()?
        .advance_request(&input.id)
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn request_cancel(
    state: State<'_, WorkspaceState>,
    input: IdInput,
) -> Result<WorkspaceSnapshot, ApiError> {
    state
        .service()?
        .cancel_request(&input.id)
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn backorder_toggle(
    state: State<'_, WorkspaceState>,
    input: IdInput,
) -> Result<WorkspaceSnapshot, ApiError> {
    state
        .service()?
        .toggle_backorder(&input.id)
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    use pharmacy_domain::DomainError;
    use pharmacy_infrastructure::sqlite::{create_schema, open_database};
    use pharmacy_infrastructure::stores::{
        WorkspaceMetaCreate, WorkspaceMetaFind, WorkspaceMetaStore,
    };
    use serde_json::json;

    use super::*;

    fn recorded_error(state: &WorkspaceState) -> ApplicationError {
        match state.service() {
            Ok(_) => panic!("service should return the recorded startup error"),
            Err(error) => error,
        }
    }

    fn create_request_input(customer_id: &str) -> CreateRequestInput {
        serde_json::from_value(json!({
            "medicine": "Amoxicillin",
            "strength": "500 mg",
            "form": "Capsules",
            "quantity": 1,
            "customer": { "mode": "existing", "customerId": customer_id },
            "supplierId": "sup-medline",
            "priority": "routine",
            "notes": ""
        }))
        .expect("input deserializes")
    }

    fn temp_path(name: &str) -> PathBuf {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock after epoch")
            .as_nanos();
        std::env::temp_dir().join(format!(
            "pharmacy-backorders-{}-{name}-{unique}",
            std::process::id()
        ))
    }

    #[test]
    fn open_creates_and_reopens_the_sqlite_workspace() {
        let directory = temp_path("state-open");
        let path = directory.join("workspace.sqlite");
        let streams = StreamHub::new();

        let first = WorkspaceState::open(path.clone(), &streams);
        assert!(matches!(first.outcome, StartupOutcome::Ready(_)));
        assert!(path.exists());
        assert!(!directory.join("workspace.json").exists());
        drop(first);

        let second = WorkspaceState::open(path.clone(), &streams);
        assert!(matches!(second.outcome, StartupOutcome::Ready(_)));
        assert!(path.exists());
        drop(second);
        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn open_with_blocked_path_records_error_instead_of_failing() {
        let blocking_file = temp_path("state-blocking-file");
        fs::write(&blocking_file, "not a folder").expect("blocking file");

        let state = WorkspaceState::open(blocking_file.join("workspace.sqlite"), &StreamHub::new());
        assert!(
            matches!(state.outcome, StartupOutcome::Failed(_)),
            "startup failure must record an error, not panic"
        );
        let error = recorded_error(&state);
        assert!(matches!(error, ApplicationError::Internal(_)));
        let _ = fs::remove_file(blocking_file);
    }

    #[test]
    fn schema_version_mismatch_records_error_with_path_and_recovery_sentence() {
        let directory = temp_path("schema-mismatch");
        let path = directory.join("workspace.sqlite");
        let streams = StreamHub::new();

        tauri::async_runtime::block_on(async {
            let db = open_database(&path).await.expect("database opens");
            create_schema(&db).await.expect("schema creates");
            WorkspaceMetaStore::new(&db)
                .create(
                    WorkspaceMetaCreate::builder()
                        .id(1)
                        .schema_version(1)
                        .updated_at("2026-01-01T00:00:00Z")
                        .build(),
                )
                .await
                .expect("metadata inserts");
        });

        let state = WorkspaceState::open(path.clone(), &streams);
        assert!(
            matches!(state.outcome, StartupOutcome::Failed(_)),
            "schema mismatch must record an error"
        );

        let error = recorded_error(&state);
        let ApplicationError::Internal(message) = error else {
            panic!("expected Internal error, got: {error:?}");
        };
        assert!(
            message.contains(path.to_string_lossy().as_ref()),
            "message must contain the workspace path: {message}"
        );
        assert!(
            message.contains("schema version 1 is not supported"),
            "message must name the stored schema version: {message}"
        );
        assert!(
            message.contains("Close the app, delete that file, and reopen"),
            "message must include recovery instructions: {message}"
        );

        assert!(path.exists(), "workspace file must not be deleted");
        let meta_still_there = tauri::async_runtime::block_on(async {
            let db = open_database(&path).await.expect("database reopens");
            WorkspaceMetaStore::new(&db)
                .find(WorkspaceMetaFind::builder().id(1).build())
                .await
                .expect("metadata query")
        });
        assert!(
            meta_still_there.is_some(),
            "workspace metadata must remain unchanged"
        );
        assert_eq!(
            meta_still_there.unwrap().schema_version,
            1,
            "stored schema version must be unchanged"
        );

        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn all_commands_return_the_recorded_startup_error() {
        let blocking_file = temp_path("commands-startup-error");
        fs::write(&blocking_file, "not a folder").expect("blocking file");
        let state = WorkspaceState::open(blocking_file.join("workspace.sqlite"), &StreamHub::new());

        assert!(
            state.service().is_err(),
            "workspace_reset path: service must return error"
        );
        assert!(
            state.service().is_err(),
            "request_create path: service must return error"
        );
        assert!(
            state.service().is_err(),
            "request_advance path: service must return error"
        );
        assert!(
            state.service().is_err(),
            "request_cancel path: service must return error"
        );
        assert!(
            state.service().is_err(),
            "backorder_toggle path: service must return error"
        );
        let _ = fs::remove_file(blocking_file);
    }

    #[test]
    fn non_schema_errors_are_recorded_with_their_original_message() {
        let blocking_file = temp_path("non-schema-error");
        fs::write(&blocking_file, "not a folder").expect("blocking file");

        let state = WorkspaceState::open(blocking_file.join("workspace.sqlite"), &StreamHub::new());
        let error = recorded_error(&state);
        let ApplicationError::Internal(message) = error else {
            panic!("expected Internal error");
        };
        assert!(
            !message.contains("Close the app, delete that file"),
            "non-schema error must not get the schema recovery wrapper: {message}"
        );
        let _ = fs::remove_file(blocking_file);
    }

    #[test]
    fn fresh_version_2_workspace_still_opens_normally() {
        let directory = temp_path("v2-normal-open");
        let path = directory.join("workspace.sqlite");
        let streams = StreamHub::new();

        let state = WorkspaceState::open(path.clone(), &streams);
        assert!(
            matches!(state.outcome, StartupOutcome::Ready(_)),
            "fresh version 2 workspace must open in ready state"
        );
        assert!(path.exists(), "workspace file must be created");
        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn existing_customer_input_contract_trims_and_reports_errors() {
        let directory = temp_path("state-existing-customer");
        let path = directory.join("workspace.sqlite");
        let state = WorkspaceState::open(path, &StreamHub::new());
        let service = state.service().expect("service is ready");

        let input = create_request_input("  CUS-0001  ");
        assert_eq!(
            NewRequest::from(input.clone()).customer(),
            &CustomerSelection::Existing {
                customer_id: "  CUS-0001  ".into(),
            }
        );
        let created =
            tauri::async_runtime::block_on(service.create_request(NewRequest::from(input)))
                .expect("request is created");
        let request = &created.requests()[0];
        assert_eq!(request.customer_id(), "CUS-0001");
        assert_eq!(*created.counters().customer(), 10);

        let blank = NewRequest::from(create_request_input("   "));
        let error = tauri::async_runtime::block_on(service.create_request(blank))
            .expect_err("blank customer is rejected");
        assert_eq!(
            error,
            ApplicationError::Domain(DomainError::InvalidInput {
                message: "Choose a customer.",
            })
        );

        let missing = NewRequest::from(create_request_input("  CUS-9999  "));
        let error = tauri::async_runtime::block_on(service.create_request(missing))
            .expect_err("missing customer is rejected");
        assert_eq!(
            error,
            ApplicationError::Domain(DomainError::NotFound {
                entity: "Customer",
                id: "CUS-9999".into(),
                message: "The selected customer was not found.".into(),
            })
        );

        let snapshot =
            serde_json::to_value(WorkspaceSnapshot::from(&created)).expect("snapshot serializes");
        assert_eq!(snapshot["schemaVersion"], 2);
        assert_eq!(
            snapshot["customers"]
                .as_array()
                .expect("customers array")
                .len(),
            9
        );
        assert_eq!(
            snapshot["counters"],
            json!({ "request": 2050, "customer": 10 })
        );
        assert_eq!(snapshot["requests"][0]["customerId"], "CUS-0001");
        assert!(snapshot["requests"][0].get("customerName").is_none());
        drop(state);
        let _ = fs::remove_dir_all(directory);
    }
}
