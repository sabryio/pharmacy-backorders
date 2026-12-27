use async_trait::async_trait;
use chrono::{DateTime, Utc};
use pharmacy_domain::Workspace;

use crate::ApplicationError;

/// Persistence and seeding for the workspace aggregate.
#[async_trait]
pub trait WorkspaceRepository: Send + Sync {
    /// Loads the stored workspace, or `None` when there is no usable workspace on disk.
    async fn load(&self) -> Result<Option<Workspace>, ApplicationError>;

    /// Stores the workspace, replacing the previous saved state.
    async fn save(&self, workspace: &Workspace) -> Result<(), ApplicationError>;

    /// Creates a fresh sample workspace for first run and reset.
    fn seed(&self) -> Workspace;
}

/// Publishes each committed workspace to live subscribers.
#[async_trait]
pub trait WorkspaceUpdates: Send + Sync {
    async fn publish(&self, workspace: &Workspace);
}

/// The current time used by workspace use cases.
pub trait Clock: Send + Sync {
    fn now(&self) -> DateTime<Utc>;
}

/// Generates identifiers for activity trail entries.
pub trait ActivityIdGenerator: Send + Sync {
    fn next_activity_id(&self) -> String;
}
