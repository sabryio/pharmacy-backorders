use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::request;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct RequestCreate {
    #[builder(setter(into))]
    id: String,
    position: i64,
    #[builder(setter(into))]
    medicine: String,
    #[builder(setter(into))]
    strength: String,
    #[builder(setter(into))]
    form: String,
    quantity: i64,
    #[builder(setter(into))]
    customer_name: String,
    #[builder(setter(into))]
    customer_phone: String,
    #[builder(setter(into))]
    supplier_id: String,
    #[builder(setter(into))]
    status: String,
    #[builder(setter(into))]
    priority: String,
    #[builder(setter(into))]
    requested_at: String,
    expected_at: Option<String>,
    #[builder(setter(into))]
    notes: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct RequestCreateMany {
    #[builder(setter(into))]
    items: Vec<RequestCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct RequestDeleteMany {}

pub struct RequestStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> RequestStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(&self, input: RequestCreate) -> Result<request::Model, DbErr> {
        let model = request::Model {
            id: input.id.clone(),
            position: input.position,
            medicine: input.medicine.clone(),
            strength: input.strength.clone(),
            form: input.form.clone(),
            quantity: input.quantity,
            customer_name: input.customer_name.clone(),
            customer_phone: input.customer_phone.clone(),
            supplier_id: input.supplier_id.clone(),
            status: input.status.clone(),
            priority: input.priority.clone(),
            requested_at: input.requested_at.clone(),
            expected_at: input.expected_at.clone(),
            notes: input.notes.clone(),
        };
        let active = request::ActiveModel {
            id: Set(input.id),
            position: Set(input.position),
            medicine: Set(input.medicine),
            strength: Set(input.strength),
            form: Set(input.form),
            quantity: Set(input.quantity),
            customer_name: Set(input.customer_name),
            customer_phone: Set(input.customer_phone),
            supplier_id: Set(input.supplier_id),
            status: Set(input.status),
            priority: Set(input.priority),
            requested_at: Set(input.requested_at),
            expected_at: Set(input.expected_at),
            notes: Set(input.notes),
        };
        request::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: RequestCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| request::ActiveModel {
            id: Set(item.id),
            position: Set(item.position),
            medicine: Set(item.medicine),
            strength: Set(item.strength),
            form: Set(item.form),
            quantity: Set(item.quantity),
            customer_name: Set(item.customer_name),
            customer_phone: Set(item.customer_phone),
            supplier_id: Set(item.supplier_id),
            status: Set(item.status),
            priority: Set(item.priority),
            requested_at: Set(item.requested_at),
            expected_at: Set(item.expected_at),
            notes: Set(item.notes),
        });
        request::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: RequestDeleteMany) -> Result<u64, DbErr> {
        let result = request::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
