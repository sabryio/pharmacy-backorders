use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::customer;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerFind {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct CustomerFindMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    name: Option<String>,
    #[builder(default)]
    phone: Option<String>,
    #[builder(default)]
    address: Option<String>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerCreate {
    #[builder(setter(into))]
    id: String,
    position: i64,
    #[builder(setter(into))]
    name: String,
    #[builder(setter(into))]
    phone: String,
    #[builder(setter(into))]
    address: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerCreateMany {
    #[builder(setter(into))]
    items: Vec<CustomerCreate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerUpdate {
    #[builder(setter(into))]
    id: String,
    position: i64,
    #[builder(setter(into))]
    name: String,
    #[builder(setter(into))]
    phone: String,
    #[builder(setter(into))]
    address: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerUpdateMany {
    #[builder(setter(into))]
    items: Vec<CustomerUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct CustomerDelete {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct CustomerDeleteMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    name: Option<String>,
    #[builder(default)]
    phone: Option<String>,
    #[builder(default)]
    address: Option<String>,
}

pub struct CustomerStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> CustomerStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: CustomerFind) -> Result<Option<customer::Model>, DbErr> {
        customer::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(&self, input: CustomerFindMany) -> Result<Vec<customer::Model>, DbErr> {
        let mut query = customer::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(customer::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(customer::Column::Position.eq(position));
        }
        if let Some(name) = input.name {
            query = query.filter(customer::Column::Name.eq(name));
        }
        if let Some(phone) = input.phone {
            query = query.filter(customer::Column::Phone.eq(phone));
        }
        if let Some(address) = input.address {
            query = query.filter(customer::Column::Address.eq(address));
        }
        query
            .order_by_asc(customer::Column::Position)
            .order_by_asc(customer::Column::Id)
            .all(self.db)
            .await
    }

    pub async fn create(&self, input: CustomerCreate) -> Result<customer::Model, DbErr> {
        let model = customer::Model {
            id: input.id.clone(),
            position: input.position,
            name: input.name.clone(),
            phone: input.phone.clone(),
            address: input.address.clone(),
        };
        let active = customer::ActiveModel {
            id: Set(input.id),
            position: Set(input.position),
            name: Set(input.name),
            phone: Set(input.phone),
            address: Set(input.address),
        };
        customer::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: CustomerCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| customer::ActiveModel {
            id: Set(item.id),
            position: Set(item.position),
            name: Set(item.name),
            phone: Set(item.phone),
            address: Set(item.address),
        });
        customer::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn update(&self, input: CustomerUpdate) -> Result<customer::Model, DbErr> {
        customer::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: CustomerUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.id.into()],
                    vec![
                        item.position.into(),
                        item.name.into(),
                        item.phone.into(),
                        item.address.into(),
                    ],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "customer",
            &["id"],
            &["position", "name", "phone", "address"],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: CustomerDelete) -> Result<bool, DbErr> {
        let active = customer::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = customer::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: CustomerDeleteMany) -> Result<u64, DbErr> {
        let mut query = customer::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(customer::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(customer::Column::Position.eq(position));
        }
        if let Some(name) = input.name {
            query = query.filter(customer::Column::Name.eq(name));
        }
        if let Some(phone) = input.phone {
            query = query.filter(customer::Column::Phone.eq(phone));
        }
        if let Some(address) = input.address {
            query = query.filter(customer::Column::Address.eq(address));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: CustomerUpdate) -> customer::ActiveModel {
    customer::ActiveModel {
        id: Unchanged(input.id),
        position: Set(input.position),
        name: Set(input.name),
        phone: Set(input.phone),
        address: Set(input.address),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Customer not found".to_owned()),
        other => other,
    }
}
