use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "customer")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub position: i64,
    pub name: String,
    pub phone: String,
    pub address: String,
    #[sea_orm(has_many)]
    pub requests: HasMany<super::request::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
