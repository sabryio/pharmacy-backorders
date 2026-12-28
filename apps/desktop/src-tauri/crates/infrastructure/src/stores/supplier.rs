use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::supplier;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct SupplierFind {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct SupplierFindMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    name: Option<String>,
    #[builder(default)]
    contact_name: Option<String>,
    #[builder(default)]
    phone: Option<String>,
    #[builder(default)]
    email: Option<String>,
    #[builder(default)]
    lead_time_days: Option<i64>,
}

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

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct SupplierUpdate {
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
pub struct SupplierUpdateMany {
    #[builder(setter(into))]
    items: Vec<SupplierUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct SupplierDelete {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct SupplierDeleteMany {
    #[builder(default)]
    id: Option<String>,
    #[builder(default)]
    position: Option<i64>,
    #[builder(default)]
    name: Option<String>,
    #[builder(default)]
    contact_name: Option<String>,
    #[builder(default)]
    phone: Option<String>,
    #[builder(default)]
    email: Option<String>,
    #[builder(default)]
    lead_time_days: Option<i64>,
}

pub struct SupplierStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> SupplierStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: SupplierFind) -> Result<Option<supplier::Model>, DbErr> {
        supplier::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(&self, input: SupplierFindMany) -> Result<Vec<supplier::Model>, DbErr> {
        let mut query = supplier::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(supplier::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(supplier::Column::Position.eq(position));
        }
        if let Some(name) = input.name {
            query = query.filter(supplier::Column::Name.eq(name));
        }
        if let Some(contact_name) = input.contact_name {
            query = query.filter(supplier::Column::ContactName.eq(contact_name));
        }
        if let Some(phone) = input.phone {
            query = query.filter(supplier::Column::Phone.eq(phone));
        }
        if let Some(email) = input.email {
            query = query.filter(supplier::Column::Email.eq(email));
        }
        if let Some(lead_time_days) = input.lead_time_days {
            query = query.filter(supplier::Column::LeadTimeDays.eq(lead_time_days));
        }
        query
            .order_by_asc(supplier::Column::Position)
            .order_by_asc(supplier::Column::Id)
            .all(self.db)
            .await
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

    pub async fn update(&self, input: SupplierUpdate) -> Result<supplier::Model, DbErr> {
        supplier::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: SupplierUpdateMany) -> Result<u64, DbErr> {
        let rows = input
            .items
            .into_iter()
            .map(|item| {
                BulkUpdateRow::new(
                    vec![item.id.into()],
                    vec![
                        item.position.into(),
                        item.name.into(),
                        item.contact_name.into(),
                        item.phone.into(),
                        item.email.into(),
                        item.lead_time_days.into(),
                    ],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "supplier",
            &["id"],
            &[
                "position",
                "name",
                "contact_name",
                "phone",
                "email",
                "lead_time_days",
            ],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: SupplierDelete) -> Result<bool, DbErr> {
        let active = supplier::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = supplier::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: SupplierDeleteMany) -> Result<u64, DbErr> {
        let mut query = supplier::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(supplier::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(supplier::Column::Position.eq(position));
        }
        if let Some(name) = input.name {
            query = query.filter(supplier::Column::Name.eq(name));
        }
        if let Some(contact_name) = input.contact_name {
            query = query.filter(supplier::Column::ContactName.eq(contact_name));
        }
        if let Some(phone) = input.phone {
            query = query.filter(supplier::Column::Phone.eq(phone));
        }
        if let Some(email) = input.email {
            query = query.filter(supplier::Column::Email.eq(email));
        }
        if let Some(lead_time_days) = input.lead_time_days {
            query = query.filter(supplier::Column::LeadTimeDays.eq(lead_time_days));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: SupplierUpdate) -> supplier::ActiveModel {
    supplier::ActiveModel {
        id: Unchanged(input.id),
        position: Set(input.position),
        name: Set(input.name),
        contact_name: Set(input.contact_name),
        phone: Set(input.phone),
        email: Set(input.email),
        lead_time_days: Set(input.lead_time_days),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Supplier not found".to_owned()),
        other => other,
    }
}
