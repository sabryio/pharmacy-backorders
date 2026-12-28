use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::backorder_request;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkFind {
    #[builder(setter(into))]
    backorder_id: String,
    #[builder(setter(into))]
    request_id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderLinkFindMany {
    #[builder(default)]
    backorder_id: Option<String>,
    #[builder(default)]
    request_id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
}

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

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkUpdate {
    #[builder(setter(into))]
    backorder_id: String,
    #[builder(setter(into))]
    request_id: String,
    position: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkUpdateMany {
    #[builder(setter(into))]
    items: Vec<BackorderLinkUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderLinkDelete {
    #[builder(setter(into))]
    backorder_id: String,
    #[builder(setter(into))]
    request_id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderLinkDeleteMany {
    #[builder(default)]
    backorder_id: Option<String>,
    #[builder(default)]
    request_id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
}

pub struct BackorderLinkStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> BackorderLinkStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(
        &self,
        input: BackorderLinkFind,
    ) -> Result<Option<backorder_request::Model>, DbErr> {
        backorder_request::Entity::find_by_id((input.backorder_id, input.request_id))
            .one(self.db)
            .await
    }

    pub async fn find_many(
        &self,
        input: BackorderLinkFindMany,
    ) -> Result<Vec<backorder_request::Model>, DbErr> {
        let mut query = backorder_request::Entity::find();
        if let Some(backorder_id) = input.backorder_id {
            query = query.filter(backorder_request::Column::BackorderId.eq(backorder_id));
        }
        if let Some(request_id) = input.request_id {
            query = query.filter(backorder_request::Column::RequestId.eq(request_id));
        }
        if let Some(position) = input.position {
            query = query.filter(backorder_request::Column::Position.eq(position));
        }
        query
            .order_by_asc(backorder_request::Column::Position)
            .order_by_asc(backorder_request::Column::BackorderId)
            .order_by_asc(backorder_request::Column::RequestId)
            .all(self.db)
            .await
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

    pub async fn update(
        &self,
        input: BackorderLinkUpdate,
    ) -> Result<backorder_request::Model, DbErr> {
        backorder_request::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: BackorderLinkUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.backorder_id.into(), item.request_id.into()],
                    vec![item.position.into()],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "backorder_request",
            &["backorder_id", "request_id"],
            &["position"],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: BackorderLinkDelete) -> Result<bool, DbErr> {
        let active = backorder_request::ActiveModel {
            backorder_id: Set(input.backorder_id),
            request_id: Set(input.request_id),
            ..Default::default()
        };
        let result = backorder_request::Entity::delete(active)
            .exec(self.db)
            .await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: BackorderLinkDeleteMany) -> Result<u64, DbErr> {
        let mut query = backorder_request::Entity::delete_many();
        if let Some(backorder_id) = input.backorder_id {
            query = query.filter(backorder_request::Column::BackorderId.eq(backorder_id));
        }
        if let Some(request_id) = input.request_id {
            query = query.filter(backorder_request::Column::RequestId.eq(request_id));
        }
        if let Some(position) = input.position {
            query = query.filter(backorder_request::Column::Position.eq(position));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: BackorderLinkUpdate) -> backorder_request::ActiveModel {
    backorder_request::ActiveModel {
        backorder_id: Unchanged(input.backorder_id),
        request_id: Unchanged(input.request_id),
        position: Set(input.position),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Backorder link not found".to_owned()),
        other => other,
    }
}
