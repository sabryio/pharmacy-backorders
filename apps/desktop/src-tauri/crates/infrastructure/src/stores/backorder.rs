use derive_getters::Getters;
use sea_orm::{ConnectionTrait, DbErr, EntityTrait, Set};
use typed_builder::TypedBuilder;

use crate::entities::backorder;

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderCreate {
    #[builder(setter(into))]
    id: String,
    position: i64,
    #[builder(setter(into))]
    medicine: String,
    #[builder(setter(into))]
    strength: String,
    #[builder(setter(into))]
    form: String,
    #[builder(setter(into))]
    supplier_id: String,
    #[builder(setter(into))]
    state: String,
    #[builder(setter(into))]
    started_at: String,
    expected_at: Option<String>,
    #[builder(setter(into))]
    note: String,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderCreateMany {
    #[builder(setter(into))]
    items: Vec<BackorderCreate>,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderDeleteMany {}

pub struct BackorderStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> BackorderStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn create(&self, input: BackorderCreate) -> Result<backorder::Model, DbErr> {
        let model = backorder::Model {
            id: input.id.clone(),
            position: input.position,
            medicine: input.medicine.clone(),
            strength: input.strength.clone(),
            form: input.form.clone(),
            supplier_id: input.supplier_id.clone(),
            state: input.state.clone(),
            started_at: input.started_at.clone(),
            expected_at: input.expected_at.clone(),
            note: input.note.clone(),
        };
        let active = backorder::ActiveModel {
            id: Set(input.id),
            position: Set(input.position),
            medicine: Set(input.medicine),
            strength: Set(input.strength),
            form: Set(input.form),
            supplier_id: Set(input.supplier_id),
            state: Set(input.state),
            started_at: Set(input.started_at),
            expected_at: Set(input.expected_at),
            note: Set(input.note),
        };
        backorder::Entity::insert(active).exec(self.db).await?;
        Ok(model)
    }

    pub async fn create_many(&self, input: BackorderCreateMany) -> Result<(), DbErr> {
        if input.items.is_empty() {
            return Ok(());
        }
        let active = input.items.into_iter().map(|item| backorder::ActiveModel {
            id: Set(item.id),
            position: Set(item.position),
            medicine: Set(item.medicine),
            strength: Set(item.strength),
            form: Set(item.form),
            supplier_id: Set(item.supplier_id),
            state: Set(item.state),
            started_at: Set(item.started_at),
            expected_at: Set(item.expected_at),
            note: Set(item.note),
        });
        backorder::Entity::insert_many(active).exec(self.db).await?;
        Ok(())
    }

    pub async fn delete_many(&self, _input: BackorderDeleteMany) -> Result<u64, DbErr> {
        let result = backorder::Entity::delete_many().exec(self.db).await?;
        Ok(result.rows_affected)
    }
}
