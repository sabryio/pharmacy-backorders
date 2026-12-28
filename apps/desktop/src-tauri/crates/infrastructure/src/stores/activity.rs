use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::activity;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct ActivityFind {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct ActivityFindMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    request_id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    at: Option<String>,
    #[builder(default)]
    actor: Option<String>,
    #[builder(default)]
    title: Option<String>,
    #[builder(default)]
    detail: Option<Option<String>>,
}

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

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct ActivityUpdate {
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
pub struct ActivityUpdateMany {
    #[builder(setter(into))]
    items: Vec<ActivityUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct ActivityDelete {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct ActivityDeleteMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    request_id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    at: Option<String>,
    #[builder(default)]
    actor: Option<String>,
    #[builder(default)]
    title: Option<String>,
    #[builder(default)]
    detail: Option<Option<String>>,
}

pub struct ActivityStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> ActivityStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: ActivityFind) -> Result<Option<activity::Model>, DbErr> {
        activity::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(&self, input: ActivityFindMany) -> Result<Vec<activity::Model>, DbErr> {
        let mut query = activity::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(activity::Column::Id.eq(id));
        }
        if let Some(request_id) = input.request_id {
            query = query.filter(activity::Column::RequestId.eq(request_id));
        }
        if let Some(position) = input.position {
            query = query.filter(activity::Column::Position.eq(position));
        }
        if let Some(at) = input.at {
            query = query.filter(activity::Column::At.eq(at));
        }
        if let Some(actor) = input.actor {
            query = query.filter(activity::Column::Actor.eq(actor));
        }
        if let Some(title) = input.title {
            query = query.filter(activity::Column::Title.eq(title));
        }
        if let Some(detail) = input.detail {
            query = match detail {
                Some(value) => query.filter(activity::Column::Detail.eq(value)),
                None => query.filter(activity::Column::Detail.is_null()),
            };
        }
        query
            .order_by_asc(activity::Column::Position)
            .order_by_asc(activity::Column::Id)
            .all(self.db)
            .await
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

    pub async fn update(&self, input: ActivityUpdate) -> Result<activity::Model, DbErr> {
        activity::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: ActivityUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.id.into()],
                    vec![
                        item.request_id.into(),
                        item.position.into(),
                        item.at.into(),
                        item.actor.into(),
                        item.title.into(),
                        item.detail.into(),
                    ],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "activity",
            &["id"],
            &["request_id", "position", "at", "actor", "title", "detail"],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: ActivityDelete) -> Result<bool, DbErr> {
        let active = activity::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = activity::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: ActivityDeleteMany) -> Result<u64, DbErr> {
        let mut query = activity::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(activity::Column::Id.eq(id));
        }
        if let Some(request_id) = input.request_id {
            query = query.filter(activity::Column::RequestId.eq(request_id));
        }
        if let Some(position) = input.position {
            query = query.filter(activity::Column::Position.eq(position));
        }
        if let Some(at) = input.at {
            query = query.filter(activity::Column::At.eq(at));
        }
        if let Some(actor) = input.actor {
            query = query.filter(activity::Column::Actor.eq(actor));
        }
        if let Some(title) = input.title {
            query = query.filter(activity::Column::Title.eq(title));
        }
        if let Some(detail) = input.detail {
            query = match detail {
                Some(value) => query.filter(activity::Column::Detail.eq(value)),
                None => query.filter(activity::Column::Detail.is_null()),
            };
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: ActivityUpdate) -> activity::ActiveModel {
    activity::ActiveModel {
        id: Unchanged(input.id),
        request_id: Set(input.request_id),
        position: Set(input.position),
        at: Set(input.at),
        actor: Set(input.actor),
        title: Set(input.title),
        detail: Set(input.detail),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Activity not found".to_owned()),
        other => other,
    }
}
