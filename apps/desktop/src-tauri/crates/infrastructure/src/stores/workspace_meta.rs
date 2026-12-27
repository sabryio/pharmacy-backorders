use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::workspace_meta;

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

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct WorkspaceMetaDeleteMany {}

pub struct WorkspaceMetaStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> WorkspaceMetaStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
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

    pub async fn delete_many(&self, _input: WorkspaceMetaDeleteMany) -> Result<u64, DbErr> {
        let result = workspace_meta::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
