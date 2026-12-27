use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "backorder_request")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub backorder_id: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub request_id: String,
    pub position: i64,
    #[sea_orm(belongs_to, from = "backorder_id", to = "id")]
    pub backorder: BelongsTo<super::backorder::Entity>,
    #[sea_orm(belongs_to, from = "request_id", to = "id")]
    pub request: BelongsTo<super::request::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
