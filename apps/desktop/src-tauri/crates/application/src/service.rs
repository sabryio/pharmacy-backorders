use std::future::Future;
use std::sync::Arc;

use pharmacy_domain::{NewRequest, Workspace};
use tokio::sync::Mutex;

use crate::error::ApplicationError;
use crate::ports::{ActivityIdGenerator, Clock, WorkspaceRepository, WorkspaceUpdates};

/// Coordinates workspace mutations, persistence, and live updates.
pub struct WorkspaceService {
    repository: Arc<dyn WorkspaceRepository>,
    updates: Arc<dyn WorkspaceUpdates>,
    clock: Arc<dyn Clock>,
    ids: Arc<dyn ActivityIdGenerator>,
    workspace: Mutex<Workspace>,
}

impl WorkspaceService {
    /// Loads the saved workspace, or seeds and saves a fresh one when none exists.
    pub async fn open(
        repository: Arc<dyn WorkspaceRepository>,
        updates: Arc<dyn WorkspaceUpdates>,
        clock: Arc<dyn Clock>,
        ids: Arc<dyn ActivityIdGenerator>,
    ) -> Result<Self, ApplicationError> {
        let workspace = match repository.load().await? {
            Some(workspace) => workspace,
            None => {
                let seeded = repository.seed();
                repository.save(&seeded).await?;
                seeded
            }
        };
        Ok(Self {
            repository,
            updates,
            clock,
            ids,
            workspace: Mutex::new(workspace),
        })
    }

    /// Replaces the workspace with fresh sample data.
    pub async fn reset(&self) -> Result<Workspace, ApplicationError> {
        let mut workspace = self.workspace.lock().await;
        let fresh = self.repository.seed();
        self.repository.save(&fresh).await?;
        *workspace = fresh.clone();
        self.updates.publish(&fresh).await;
        Ok(fresh)
    }

    /// Creates a special order from validated details.
    pub async fn create_request(&self, input: NewRequest) -> Result<Workspace, ApplicationError> {
        let now = self.clock.now();
        let activity_id = self.ids.next_activity_id();
        self.commit(|workspace| workspace.create_request(input, now, activity_id))
            .await
    }

    /// Advances a special order to its next status.
    pub async fn advance_request(&self, id: &str) -> Result<Workspace, ApplicationError> {
        let now = self.clock.now();
        let activity_id = self.ids.next_activity_id();
        self.commit(|workspace| workspace.advance_request(id, now, activity_id))
            .await
    }

    /// Cancels a special order that is still cancellable.
    pub async fn cancel_request(&self, id: &str) -> Result<Workspace, ApplicationError> {
        let now = self.clock.now();
        let activity_id = self.ids.next_activity_id();
        self.commit(|workspace| workspace.cancel_request(id, now, activity_id))
            .await
    }

    /// Flips a backorder between active and resolved.
    pub async fn toggle_backorder(&self, id: &str) -> Result<Workspace, ApplicationError> {
        self.commit(|workspace| workspace.toggle_backorder(id))
            .await
    }

    /// Runs a subscription setup while holding the workspace lock, so no update is missed.
    pub async fn subscribe<T, F, Fut>(&self, register: F) -> Result<T, ApplicationError>
    where
        T: Send,
        F: FnOnce(Workspace) -> Fut + Send,
        Fut: Future<Output = Result<T, ApplicationError>> + Send,
    {
        let workspace = self.workspace.lock().await;
        register(workspace.clone()).await
    }

    async fn commit(
        &self,
        mutate: impl FnOnce(&mut Workspace) -> Result<(), pharmacy_domain::DomainError>,
    ) -> Result<Workspace, ApplicationError> {
        let mut workspace = self.workspace.lock().await;
        let mut draft = workspace.clone();
        mutate(&mut draft)?;
        draft.touch(self.clock.now());
        self.repository.save(&draft).await?;
        *workspace = draft.clone();
        self.updates.publish(&draft).await;
        Ok(draft)
    }
}
