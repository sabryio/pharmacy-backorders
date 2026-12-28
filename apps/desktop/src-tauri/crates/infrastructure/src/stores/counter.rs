use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::counter;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterFind {
    id: i64,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct CounterFindMany {
    #[builder(default)]
    id: Option<i64>,
    #[builder(default)]
    request: Option<i64>,
    #[builder(default)]
    customer: Option<i64>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterCreate {
    id: i64,
    request: i64,
    customer: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterCreateMany {
    #[builder(setter(into))]
    items: Vec<CounterCreate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterUpdate {
    id: i64,
    request: i64,
    customer: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterUpdateMany {
    #[builder(setter(into))]
    items: Vec<CounterUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CounterDelete {
    id: i64,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct CounterDeleteMany {
    #[builder(default)]
    id: Option<i64>,
    #[builder(default)]
    request: Option<i64>,
    #[builder(default)]
    customer: Option<i64>,
}

pub struct CounterStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> CounterStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: CounterFind) -> Result<Option<counter::Model>, DbErr> {
        counter::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(&self, input: CounterFindMany) -> Result<Vec<counter::Model>, DbErr> {
        let mut query = counter::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(counter::Column::Id.eq(id));
        }
        if let Some(request) = input.request {
            query = query.filter(counter::Column::Request.eq(request));
        }
        if let Some(customer) = input.customer {
            query = query.filter(counter::Column::Customer.eq(customer));
        }
        query.order_by_asc(counter::Column::Id).all(self.db).await
    }

    pub async fn create(&self, input: CounterCreate) -> Result<counter::Model, DbErr> {
        let model = counter::Model {
            id: input.id,
            request: input.request,
            customer: input.customer,
        };
        let active = counter::ActiveModel {
            id: Set(input.id),
            request: Set(input.request),
            customer: Set(input.customer),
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
            customer: Set(item.customer),
        });
        counter::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn update(&self, input: CounterUpdate) -> Result<counter::Model, DbErr> {
        counter::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: CounterUpdateMany) -> Result<u64, DbErr> {
        if input.items.is_empty() {
            return Ok(0);
        }
        let mut updated = 0;
        for item in input.items {
            match counter::Entity::update(update_model(item))
                .exec_without_returning(self.db)
                .await
            {
                Ok(result) => updated += result.rows_affected,
                Err(DbErr::RecordNotUpdated) => {}
                Err(error) => return Err(error),
            }
        }
        Ok(updated)
    }

    pub async fn delete(&self, input: CounterDelete) -> Result<bool, DbErr> {
        let active = counter::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = counter::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: CounterDeleteMany) -> Result<u64, DbErr> {
        let mut query = counter::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(counter::Column::Id.eq(id));
        }
        if let Some(request) = input.request {
            query = query.filter(counter::Column::Request.eq(request));
        }
        if let Some(customer) = input.customer {
            query = query.filter(counter::Column::Customer.eq(customer));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: CounterUpdate) -> counter::ActiveModel {
    counter::ActiveModel {
        id: Unchanged(input.id),
        request: Set(input.request),
        customer: Set(input.customer),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Counter not found".to_owned()),
        other => other,
    }
}
