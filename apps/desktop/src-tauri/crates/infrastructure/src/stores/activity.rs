use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::activity;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct ActivityCreate {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    request_id: String,
    position: i64,
    #[builder(setter(into))]
    at: String,
    #[builder(setter(into))]
    actor: String,
    #[builder(setter(into))]
    title: String,
    detail: Option<String>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct ActivityCreateMany {
    #[builder(setter(into))]
    items: Vec<ActivityCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct ActivityDeleteMany {}

pub struct ActivityStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> ActivityStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(&self, input: ActivityCreate) -> Result<activity::Model, DbErr> {
        let model = activity::Model {
            id: input.id.clone(),
            request_id: input.request_id.clone(),
            position: input.position,
            at: input.at.clone(),
            actor: input.actor.clone(),
            title: input.title.clone(),
            detail: input.detail.clone(),
        };
        let active = activity::ActiveModel {
            id: Set(input.id),
            request_id: Set(input.request_id),
            position: Set(input.position),
            at: Set(input.at),
            actor: Set(input.actor),
            title: Set(input.title),
            detail: Set(input.detail),
        };
        activity::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: ActivityCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| activity::ActiveModel {
            id: Set(item.id),
            request_id: Set(item.request_id),
            position: Set(item.position),
            at: Set(item.at),
            actor: Set(item.actor),
            title: Set(item.title),
            detail: Set(item.detail),
        });
        activity::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: ActivityDeleteMany) -> Result<u64, DbErr> {
        let result = activity::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
