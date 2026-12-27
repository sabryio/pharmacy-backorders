use std::path::PathBuf;
use std::sync::Arc;

use async_trait::async_trait;
use pharmacy_application::{ApplicationError, WorkspaceService, WorkspaceUpdates};
use pharmacy_domain::{NewRequest, RequestPriority, Workspace};
use pharmacy_infrastructure::{
    JsonWorkspaceRepository, SystemClock, SystemIdGenerator, WorkspaceSnapshot,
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
        let repository = Arc::new(JsonWorkspaceRepository::new(path));
        let notifier = Arc::new(WorkspaceNotifier {
            updates: updates.clone(),
        });
        let service = WorkspaceService::open(
            repository,
            notifier,
            Arc::new(SystemClock),
            Arc::new(SystemIdGenerator),
        )?;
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
