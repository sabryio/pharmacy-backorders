use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::backorder_request;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkCreate {
    #[builder(setter(into))]
    backorder_id: String,
    #[builder(setter(into))]
    request_id: String,
    position: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkCreateMany {
    #[builder(setter(into))]
    items: Vec<BackorderLinkCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderLinkDeleteMany {}

pub struct BackorderLinkStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> BackorderLinkStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(
        &self,
        input: BackorderLinkCreate,
    ) -> Result<backorder_request::Model, DbErr> {
        let model = backorder_request::Model {
            backorder_id: input.backorder_id.clone(),
            request_id: input.request_id.clone(),
            position: input.position,
        };
        let active = backorder_request::ActiveModel {
            backorder_id: Set(input.backorder_id),
            request_id: Set(input.request_id),
            position: Set(input.position),
        };
        backorder_request::Entity::insert(active)
            .exec(self.db)
            .await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: BackorderLinkCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input
            .items
            .into_iter()
            .map(|item| backorder_request::ActiveModel {
                backorder_id: Set(item.backorder_id),
                request_id: Set(item.request_id),
                position: Set(item.position),
            });
        backorder_request::Entity::insert_many(active)
            .exec(self.db)
            .await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: BackorderLinkDeleteMany) -> Result<u64, DbErr> {
        let result = backorder_request::Entity::delete_many()
            .exec(self.db)
            .await?;
        Ok(result.rows_affected)
    }
}
