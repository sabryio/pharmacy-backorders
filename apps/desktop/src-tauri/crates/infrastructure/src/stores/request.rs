use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::request;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct RequestFind {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct RequestFindMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    medicine: Option<String>,
    #[builder(default)]
    strength: Option<String>,
    #[builder(default)]
    form: Option<String>,
    #[builder(default)]
    quantity: Option<i64>,
    #[builder(default)]
    customer_id: Option<String>,
    #[builder(default)]
    supplier_id: Option<String>,
    #[builder(default)]
    status: Option<String>,
    #[builder(default)]
    priority: Option<String>,
    #[builder(default)]
    requested_at: Option<String>,
    #[builder(default)]
    expected_at: Option<Option<String>>,
    #[builder(default)]
    notes: Option<String>,
}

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
    customer_id: String,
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

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct RequestUpdate {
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
    customer_id: String,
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
pub struct RequestUpdateMany {
    #[builder(setter(into))]
    items: Vec<RequestUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct RequestDelete {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct RequestDeleteMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    medicine: Option<String>,
    #[builder(default)]
    strength: Option<String>,
    #[builder(default)]
    form: Option<String>,
    #[builder(default)]
    quantity: Option<i64>,
    #[builder(default)]
    customer_id: Option<String>,
    #[builder(default)]
    supplier_id: Option<String>,
    #[builder(default)]
    status: Option<String>,
    #[builder(default)]
    priority: Option<String>,
    #[builder(default)]
    requested_at: Option<String>,
    #[builder(default)]
    expected_at: Option<Option<String>>,
    #[builder(default)]
    notes: Option<String>,
}

pub struct RequestStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> RequestStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: RequestFind) -> Result<Option<request::Model>, DbErr> {
        request::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(&self, input: RequestFindMany) -> Result<Vec<request::Model>, DbErr> {
        let mut query = request::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(request::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(request::Column::Position.eq(position));
        }
        if let Some(medicine) = input.medicine {
            query = query.filter(request::Column::Medicine.eq(medicine));
        }
        if let Some(strength) = input.strength {
            query = query.filter(request::Column::Strength.eq(strength));
        }
        if let Some(form) = input.form {
            query = query.filter(request::Column::Form.eq(form));
        }
        if let Some(quantity) = input.quantity {
            query = query.filter(request::Column::Quantity.eq(quantity));
        }
        if let Some(customer_id) = input.customer_id {
            query = query.filter(request::Column::CustomerId.eq(customer_id));
        }
        if let Some(supplier_id) = input.supplier_id {
            query = query.filter(request::Column::SupplierId.eq(supplier_id));
        }
        if let Some(status) = input.status {
            query = query.filter(request::Column::Status.eq(status));
        }
        if let Some(priority) = input.priority {
            query = query.filter(request::Column::Priority.eq(priority));
        }
        if let Some(requested_at) = input.requested_at {
            query = query.filter(request::Column::RequestedAt.eq(requested_at));
        }
        if let Some(expected_at) = input.expected_at {
            query = match expected_at {
                Some(value) => query.filter(request::Column::ExpectedAt.eq(value)),
                None => query.filter(request::Column::ExpectedAt.is_null()),
            };
        }
        if let Some(notes) = input.notes {
            query = query.filter(request::Column::Notes.eq(notes));
        }
        query
            .order_by_asc(request::Column::Position)
            .order_by_asc(request::Column::Id)
            .all(self.db)
            .await
    }

    pub async fn create(&self, input: RequestCreate) -> Result<request::Model, DbErr> {
        let model = request::Model {
            id: input.id.clone(),
            position: input.position,
            medicine: input.medicine.clone(),
            strength: input.strength.clone(),
            form: input.form.clone(),
            quantity: input.quantity,
            customer_id: input.customer_id.clone(),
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
            customer_id: Set(input.customer_id),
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
            customer_id: Set(item.customer_id),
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

    pub async fn update(&self, input: RequestUpdate) -> Result<request::Model, DbErr> {
        request::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: RequestUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.id.into()],
                    vec![
                        item.position.into(),
                        item.medicine.into(),
                        item.strength.into(),
                        item.form.into(),
                        item.quantity.into(),
                        item.customer_id.into(),
                        item.supplier_id.into(),
                        item.status.into(),
                        item.priority.into(),
                        item.requested_at.into(),
                        item.expected_at.into(),
                        item.notes.into(),
                    ],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "request",
            &["id"],
            &[
                "position",
                "medicine",
                "strength",
                "form",
                "quantity",
                "customer_id",
                "supplier_id",
                "status",
                "priority",
                "requested_at",
                "expected_at",
                "notes",
            ],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: RequestDelete) -> Result<bool, DbErr> {
        let active = request::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = request::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: RequestDeleteMany) -> Result<u64, DbErr> {
        let mut query = request::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(request::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(request::Column::Position.eq(position));
        }
        if let Some(medicine) = input.medicine {
            query = query.filter(request::Column::Medicine.eq(medicine));
        }
        if let Some(strength) = input.strength {
            query = query.filter(request::Column::Strength.eq(strength));
        }
        if let Some(form) = input.form {
            query = query.filter(request::Column::Form.eq(form));
        }
        if let Some(quantity) = input.quantity {
            query = query.filter(request::Column::Quantity.eq(quantity));
        }
        if let Some(customer_id) = input.customer_id {
            query = query.filter(request::Column::CustomerId.eq(customer_id));
        }
        if let Some(supplier_id) = input.supplier_id {
            query = query.filter(request::Column::SupplierId.eq(supplier_id));
        }
        if let Some(status) = input.status {
            query = query.filter(request::Column::Status.eq(status));
        }
        if let Some(priority) = input.priority {
            query = query.filter(request::Column::Priority.eq(priority));
        }
        if let Some(requested_at) = input.requested_at {
            query = query.filter(request::Column::RequestedAt.eq(requested_at));
        }
        if let Some(expected_at) = input.expected_at {
            query = match expected_at {
                Some(value) => query.filter(request::Column::ExpectedAt.eq(value)),
                None => query.filter(request::Column::ExpectedAt.is_null()),
            };
        }
        if let Some(notes) = input.notes {
            query = query.filter(request::Column::Notes.eq(notes));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: RequestUpdate) -> request::ActiveModel {
    request::ActiveModel {
        id: Unchanged(input.id),
        position: Set(input.position),
        medicine: Set(input.medicine),
        strength: Set(input.strength),
        form: Set(input.form),
        quantity: Set(input.quantity),
        customer_id: Set(input.customer_id),
        supplier_id: Set(input.supplier_id),
        status: Set(input.status),
        priority: Set(input.priority),
        requested_at: Set(input.requested_at),
        expected_at: Set(input.expected_at),
        notes: Set(input.notes),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Request not found".to_owned()),
        other => other,
    }
}
