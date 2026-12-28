use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "request")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub position: i64,
    pub medicine: String,
    pub strength: String,
    pub form: String,
    pub quantity: i64,
    pub customer_id: String,
    pub supplier_id: String,
    pub status: String,
    pub priority: String,
    pub requested_at: String,
    pub expected_at: Option<String>,
    pub notes: String,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: BelongsTo<super::customer::Entity>,
    #[sea_orm(belongs_to, from = "supplier_id", to = "id")]
    pub supplier: BelongsTo<super::supplier::Entity>,
    #[sea_orm(has_many)]
    pub activity: HasMany<super::activity::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
