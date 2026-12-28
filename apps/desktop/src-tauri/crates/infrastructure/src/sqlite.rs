use std::path::Path;
use std::time::Duration;

use pharmacy_application::ApplicationError;
use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, EntityTrait, Schema};

use crate::entities::{
    activity, backorder, backorder_request, counter, customer, request, supplier, workspace_meta,
};

const SQLITE_BUSY_TIMEOUT: Duration = Duration::from_secs(5);

/// Opens the SQLite workspace database, creating its parent folder when missing.
pub async fn open_database(path: &Path) -> Result<DatabaseConnection, ApplicationError> {
    if let Some(parent) = path.parent()
        && !parent.as_os_str().is_empty()
    {
        std::fs::create_dir_all(parent).map_err(|error| {
            ApplicationError::internal(format!("Could not prepare the workspace folder: {error}"))
        })?;
    }

    connect(&sqlite_url(path)).await.map_err(|error| {
        ApplicationError::internal(format!("Could not open the workspace database: {error}"))
    })
}

/// Opens one shared in-memory SQLite connection for tests.
pub async fn open_in_memory_database() -> Result<DatabaseConnection, ApplicationError> {
    connect("sqlite::memory:").await.map_err(|error| {
        ApplicationError::internal(format!("Could not open the workspace database: {error}"))
    })
}

async fn connect(url: &str) -> Result<DatabaseConnection, sea_orm::DbErr> {
    let mut options = ConnectOptions::new(url.to_owned());
    options.max_connections(1);
    options.sqlx_logging(false);
    options.map_sqlx_sqlite_opts(|opts| {
        opts.foreign_keys(true)
            .busy_timeout(SQLITE_BUSY_TIMEOUT)
            .create_if_missing(true)
    });
    Database::connect(options).await
}

fn sqlite_url(path: &Path) -> String {
    let raw = path.to_string_lossy().replace('\\', "/");
    let encoded = raw
        .chars()
        .flat_map(|character| match character {
            '%' => vec!['%', '2', '5'],
            ' ' => vec!['%', '2', '0'],
            '#' => vec!['%', '2', '3'],
            '?' => vec!['%', '3', 'F'],
            other => vec![other],
        })
        .collect::<String>();
    format!("sqlite://{encoded}")
}

/// Creates every workspace table when missing, in parent-to-child order.
///
/// `customer` is created before `request` so the foreign key target exists.
pub async fn create_schema<C: ConnectionTrait>(db: &C) -> Result<(), ApplicationError> {
    create_table(db, workspace_meta::Entity).await?;
    create_table(db, counter::Entity).await?;
    create_table(db, supplier::Entity).await?;
    create_table(db, customer::Entity).await?;
    create_table(db, request::Entity).await?;
    create_table(db, backorder::Entity).await?;
    create_table(db, activity::Entity).await?;
    create_table(db, backorder_request::Entity).await?;
    Ok(())
}

async fn create_table<C, E>(db: &C, entity: E) -> Result<(), ApplicationError>
where
    C: ConnectionTrait,
    E: EntityTrait,
{
    let schema = Schema::new(db.get_database_backend());
    let mut statement = schema.create_table_from_entity(entity);
    statement.if_not_exists();
    db.execute(&statement).await.map_err(|error| {
        ApplicationError::internal(format!("Could not prepare the workspace database: {error}"))
    })?;
    Ok(())
}
