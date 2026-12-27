use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "supplier")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub position: i64,
    pub name: String,
    pub contact_name: String,
    pub phone: String,
    pub email: String,
    pub lead_time_days: i64,
    #[sea_orm(has_many)]
    pub requests: HasMany<super::request::Entity>,
    #[sea_orm(has_many)]
    pub backorders: HasMany<super::backorder::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
