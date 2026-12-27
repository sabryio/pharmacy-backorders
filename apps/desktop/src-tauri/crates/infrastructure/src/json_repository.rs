use std::fs;
use std::path::PathBuf;

use pharmacy_application::{ApplicationError, WorkspaceRepository};
use pharmacy_domain::{SCHEMA_VERSION, Workspace};

use crate::seed::create_seed_workspace;
use crate::wire::WorkspaceSnapshot;

/// Stores the workspace as pretty printed JSON in a local file.
pub struct JsonWorkspaceRepository {
    path: PathBuf,
}

impl JsonWorkspaceRepository {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }
}

impl WorkspaceRepository for JsonWorkspaceRepository {
    fn load(&self) -> Result<Option<Workspace>, ApplicationError> {
        let Ok(raw) = fs::read_to_string(&self.path) else {
            return Ok(None);
        };
        let Ok(snapshot) = serde_json::from_str::<WorkspaceSnapshot>(&raw) else {
            return Ok(None);
        };
        if snapshot.schema_version() != SCHEMA_VERSION {
            return Ok(None);
        }
        Ok(Some(Workspace::from(snapshot)))
    }

    fn save(&self, workspace: &Workspace) -> Result<(), ApplicationError> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|error| {
                ApplicationError::internal(format!(
                    "Could not prepare the workspace folder: {error}"
                ))
            })?;
        }
        let snapshot = WorkspaceSnapshot::from(workspace);
        let json = serde_json::to_string_pretty(&snapshot).map_err(|error| {
            ApplicationError::internal(format!("Could not serialize the workspace: {error}"))
        })?;
        fs::write(&self.path, json).map_err(|error| {
            ApplicationError::internal(format!("Could not save the workspace: {error}"))
        })
    }

    fn seed(&self) -> Workspace {
        create_seed_workspace()
    }
}
