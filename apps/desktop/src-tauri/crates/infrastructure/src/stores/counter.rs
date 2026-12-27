use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::counter;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterCreate {
    id: i64,
    request: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterCreateMany {
    #[builder(setter(into))]
    items: Vec<CounterCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct CounterDeleteMany {}

pub struct CounterStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> CounterStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(&self, input: CounterCreate) -> Result<counter::Model, DbErr> {
        let model = counter::Model {
            id: input.id,
            request: input.request,
        };
        let active = counter::ActiveModel {
            id: Set(input.id),
            request: Set(input.request),
        };
        counter::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: CounterCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| counter::ActiveModel {
            id: Set(item.id),
            request: Set(item.request),
        });
        counter::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: CounterDeleteMany) -> Result<u64, DbErr> {
        let result = counter::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
