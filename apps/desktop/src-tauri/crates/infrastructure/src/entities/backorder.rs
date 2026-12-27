use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "backorder")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub position: i64,
    pub medicine: String,
    pub strength: String,
    pub form: String,
    pub supplier_id: String,
    pub state: String,
    pub started_at: String,
    pub expected_at: Option<String>,
    pub note: String,
    #[sea_orm(belongs_to, from = "supplier_id", to = "id")]
    pub supplier: BelongsTo<super::supplier::Entity>,
    #[sea_orm(has_many)]
    pub links: HasMany<super::backorder_request::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
