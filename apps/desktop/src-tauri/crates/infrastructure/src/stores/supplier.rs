use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::supplier;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct SupplierCreate {
    #[builder(setter(into))]
    id: String,
    position: i64,
    #[builder(setter(into))]
    name: String,
    #[builder(setter(into))]
    contact_name: String,
    #[builder(setter(into))]
    phone: String,
    #[builder(setter(into))]
    email: String,
    lead_time_days: i64,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct SupplierCreateMany {
    #[builder(setter(into))]
    items: Vec<SupplierCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct SupplierDeleteMany {}

pub struct SupplierStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> SupplierStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(&self, input: SupplierCreate) -> Result<supplier::Model, DbErr> {
        let model = supplier::Model {
            id: input.id.clone(),
            position: input.position,
            name: input.name.clone(),
            contact_name: input.contact_name.clone(),
            phone: input.phone.clone(),
            email: input.email.clone(),
            lead_time_days: input.lead_time_days,
        };
        let active = supplier::ActiveModel {
            id: Set(input.id),
            position: Set(input.position),
            name: Set(input.name),
            contact_name: Set(input.contact_name),
            phone: Set(input.phone),
            email: Set(input.email),
            lead_time_days: Set(input.lead_time_days),
        };
        supplier::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: SupplierCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| supplier::ActiveModel {
            id: Set(item.id),
            position: Set(item.position),
            name: Set(item.name),
            contact_name: Set(item.contact_name),
            phone: Set(item.phone),
            email: Set(item.email),
            lead_time_days: Set(item.lead_time_days),
        });
        supplier::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: SupplierDeleteMany) -> Result<u64, DbErr> {
        let result = supplier::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
