use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::workspace_meta;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaFind {
    id: i64,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct WorkspaceMetaFindMany {
    #[builder(default)]
    id: Option<i64>,
    #[builder(default)]
    schema_version: Option<i64>,
    #[builder(default)]
    updated_at: Option<String>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaCreate {
    id: i64,
    schema_version: i64,
    #[builder(setter(into))]
    updated_at: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaCreateMany {
    #[builder(setter(into))]
    items: Vec<WorkspaceMetaCreate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaUpdate {
    id: i64,
    schema_version: i64,
    #[builder(setter(into))]
    updated_at: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaUpdateMany {
    #[builder(setter(into))]
    items: Vec<WorkspaceMetaUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct WorkspaceMetaDelete {
    id: i64,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct WorkspaceMetaDeleteMany {
    #[builder(default)]
    id: Option<i64>,
    #[builder(default)]
    schema_version: Option<i64>,
    #[builder(default)]
    updated_at: Option<String>,
}

pub struct WorkspaceMetaStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> WorkspaceMetaStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(
        &self,
        input: WorkspaceMetaFind,
    ) -> Result<Option<workspace_meta::Model>, DbErr> {
        workspace_meta::Entity::find_by_id(input.id)
            .one(self.db)
            .await
    }

    pub async fn find_many(
        &self,
        input: WorkspaceMetaFindMany,
    ) -> Result<Vec<workspace_meta::Model>, DbErr> {
        let mut query = workspace_meta::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(workspace_meta::Column::Id.eq(id));
        }
        if let Some(schema_version) = input.schema_version {
            query = query.filter(workspace_meta::Column::SchemaVersion.eq(schema_version));
        }
        if let Some(updated_at) = input.updated_at {
            query = query.filter(workspace_meta::Column::UpdatedAt.eq(updated_at));
        }
        query
            .order_by_asc(workspace_meta::Column::Id)
            .all(self.db)
            .await
    }

    pub async fn create(&self, input: WorkspaceMetaCreate) -> Result<workspace_meta::Model, DbErr> {
        let model = workspace_meta::Model {
            id: input.id,
            schema_version: input.schema_version,
            updated_at: input.updated_at.clone(),
        };
        let active = workspace_meta::ActiveModel {
            id: Set(input.id),
            schema_version: Set(input.schema_version),
            updated_at: Set(input.updated_at),
        };
        workspace_meta::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: WorkspaceMetaCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input
            .items
            .into_iter()
            .map(|item| workspace_meta::ActiveModel {
                id: Set(item.id),
                schema_version: Set(item.schema_version),
                updated_at: Set(item.updated_at),
            });
        workspace_meta::Entity::insert_many(active)
            .exec(self.db)
            .await?;
        Ok(())
    }

    pub async fn update(&self, input: WorkspaceMetaUpdate) -> Result<workspace_meta::Model, DbErr> {
        workspace_meta::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: WorkspaceMetaUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.id.into()],
                    vec![item.schema_version.into(), item.updated_at.into()],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "workspace_meta",
            &["id"],
            &["schema_version", "updated_at"],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: WorkspaceMetaDelete) -> Result<bool, DbErr> {
        let active = workspace_meta::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = workspace_meta::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: WorkspaceMetaDeleteMany) -> Result<u64, DbErr> {
        let mut query = workspace_meta::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(workspace_meta::Column::Id.eq(id));
        }
        if let Some(schema_version) = input.schema_version {
            query = query.filter(workspace_meta::Column::SchemaVersion.eq(schema_version));
        }
        if let Some(updated_at) = input.updated_at {
            query = query.filter(workspace_meta::Column::UpdatedAt.eq(updated_at));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: WorkspaceMetaUpdate) -> workspace_meta::ActiveModel {
    workspace_meta::ActiveModel {
        id: Unchanged(input.id),
        schema_version: Set(input.schema_version),
        updated_at: Set(input.updated_at),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Workspace metadata not found".to_owned()),
        other => other,
    }
}
