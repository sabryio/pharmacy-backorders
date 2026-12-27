use std::path::PathBuf;
use std::sync::Arc;

use async_trait::async_trait;
use pharmacy_application::{ApplicationError, WorkspaceService, WorkspaceUpdates};
use pharmacy_domain::{NewRequest, RequestPriority, Workspace};
use pharmacy_infrastructure::{
    SeaOrmWorkspaceRepository, SystemClock, SystemIdGenerator, WorkspaceSnapshot,
    sqlite::{create_schema, open_database},
};
use serde::Deserialize;
use tauri::ipc::Channel;
use tauri::{State, Webview};
use tauri_plugin_stream_hub::{Broadcaster, StreamHub, StreamSubscription};

use crate::error::ApiError;

/// Tauri managed state for the workspace service and its live stream.
pub struct WorkspaceState {
    service: WorkspaceService,
    updates: Broadcaster<WorkspaceSnapshot>,
}

impl WorkspaceState {
    pub fn open(path: PathBuf, streams: &StreamHub) -> Result<Self, ApplicationError> {
        let updates = streams.broadcaster::<WorkspaceSnapshot>("workspace");
        let notifier = Arc::new(WorkspaceNotifier {
            updates: updates.clone(),
        });
        let service = tauri::async_runtime::block_on(async {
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
        })?;
        Ok(Self { service, updates })
    }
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

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRequestInput {
    medicine: String,
    strength: String,
    form: String,
    quantity: i64,
    customer_name: String,
    customer_phone: String,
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
            .customer_name(input.customer_name)
            .customer_phone(input.customer_phone)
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
        .service
        .reset()
        .await
        .map(snapshot)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn workspace_subscribe(
    state: State<'_, WorkspaceState>,
    webview: Webview,
    on_event: Channel<WorkspaceSnapshot>,
) -> Result<StreamSubscription, ApiError> {
    let updates = state.updates.clone();
    let label = webview.label().to_owned();
    state
        .service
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
        .service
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
        .service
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
        .service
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
        .service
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

    use super::*;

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

        let first = WorkspaceState::open(path.clone(), &streams).expect("state opens");
        assert!(path.exists());
        assert!(!directory.join("workspace.json").exists());
        drop(first);

        let second = WorkspaceState::open(path.clone(), &streams).expect("state reopens");
        assert!(path.exists());
        drop(second);
        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn open_failure_returns_application_error() {
        let blocking_file = temp_path("state-blocking-file");
        fs::write(&blocking_file, "not a folder").expect("blocking file");

        let error =
            match WorkspaceState::open(blocking_file.join("workspace.sqlite"), &StreamHub::new()) {
                Ok(_) => panic!("open should fail"),
                Err(error) => error,
            };
        assert!(matches!(error, ApplicationError::Internal(_)));
        let _ = fs::remove_file(blocking_file);
    }
}
