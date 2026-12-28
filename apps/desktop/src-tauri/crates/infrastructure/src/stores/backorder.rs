use derive_getters::Getters;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set, Unchanged,
};
use typed_builder::TypedBuilder;

use crate::entities::backorder;
use crate::stores::bulk_update::{BulkUpdateRow, update_many as bulk_update};

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderFind {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderFindMany {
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
    supplier_id: Option<String>,
    #[builder(default)]
    state: Option<String>,
    #[builder(default)]
    started_at: Option<String>,
    #[builder(default)]
    expected_at: Option<Option<String>>,
    #[builder(default)]
    note: Option<String>,
}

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

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderUpdate {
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
pub struct BackorderUpdateMany {
    #[builder(setter(into))]
    items: Vec<BackorderUpdate>,
}

#[derive(Clone, Debug, TypedBuilder, Getters)]
pub struct BackorderDelete {
    #[builder(setter(into))]
    id: String,
}

#[derive(Clone, Debug, Default, TypedBuilder, Getters)]
pub struct BackorderDeleteMany {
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
    supplier_id: Option<String>,
    #[builder(default)]
    state: Option<String>,
    #[builder(default)]
    started_at: Option<String>,
    #[builder(default)]
    expected_at: Option<Option<String>>,
    #[builder(default)]
    note: Option<String>,
}

pub struct BackorderStore<'db, C: ConnectionTrait> {
    db: &'db C,
}

impl<'db, C: ConnectionTrait> BackorderStore<'db, C> {
    pub fn new(db: &'db C) -> Self {
        Self { db }
    }

    pub async fn find(&self, input: BackorderFind) -> Result<Option<backorder::Model>, DbErr> {
        backorder::Entity::find_by_id(input.id).one(self.db).await
    }

    pub async fn find_many(
        &self,
        input: BackorderFindMany,
    ) -> Result<Vec<backorder::Model>, DbErr> {
        let mut query = backorder::Entity::find();
        if let Some(id) = input.id {
            query = query.filter(backorder::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(backorder::Column::Position.eq(position));
        }
        if let Some(medicine) = input.medicine {
            query = query.filter(backorder::Column::Medicine.eq(medicine));
        }
        if let Some(strength) = input.strength {
            query = query.filter(backorder::Column::Strength.eq(strength));
        }
        if let Some(form) = input.form {
            query = query.filter(backorder::Column::Form.eq(form));
        }
        if let Some(supplier_id) = input.supplier_id {
            query = query.filter(backorder::Column::SupplierId.eq(supplier_id));
        }
        if let Some(state) = input.state {
            query = query.filter(backorder::Column::State.eq(state));
        }
        if let Some(started_at) = input.started_at {
            query = query.filter(backorder::Column::StartedAt.eq(started_at));
        }
        if let Some(expected_at) = input.expected_at {
            query = match expected_at {
                Some(value) => query.filter(backorder::Column::ExpectedAt.eq(value)),
                None => query.filter(backorder::Column::ExpectedAt.is_null()),
            };
        }
        if let Some(note) = input.note {
            query = query.filter(backorder::Column::Note.eq(note));
        }
        query
            .order_by_asc(backorder::Column::Position)
            .order_by_asc(backorder::Column::Id)
            .all(self.db)
            .await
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

    pub async fn update(&self, input: BackorderUpdate) -> Result<backorder::Model, DbErr> {
        backorder::Entity::update(update_model(input))
            .exec(self.db)
            .await
            .map_err(map_update_error)
    }

    pub async fn update_many(&self, input: BackorderUpdateMany) -> Result<u64, DbErr> {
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
                        item.supplier_id.into(),
                        item.state.into(),
                        item.started_at.into(),
                        item.expected_at.into(),
                        item.note.into(),
                    ],
                )
            })
            .collect();
        bulk_update(
            self.db,
            "backorder",
            &["id"],
            &[
                "position",
                "medicine",
                "strength",
                "form",
                "supplier_id",
                "state",
                "started_at",
                "expected_at",
                "note",
            ],
            rows,
        )
        .await
    }

    pub async fn delete(&self, input: BackorderDelete) -> Result<bool, DbErr> {
        let active = backorder::ActiveModel {
            id: Set(input.id),
            ..Default::default()
        };
        let result = backorder::Entity::delete(active).exec(self.db).await?;
        Ok(result.rows_affected > 0)
    }

    pub async fn delete_many(&self, input: BackorderDeleteMany) -> Result<u64, DbErr> {
        let mut query = backorder::Entity::delete_many();
        if let Some(id) = input.id {
            query = query.filter(backorder::Column::Id.eq(id));
        }
        if let Some(position) = input.position {
            query = query.filter(backorder::Column::Position.eq(position));
        }
        if let Some(medicine) = input.medicine {
            query = query.filter(backorder::Column::Medicine.eq(medicine));
        }
        if let Some(strength) = input.strength {
            query = query.filter(backorder::Column::Strength.eq(strength));
        }
        if let Some(form) = input.form {
            query = query.filter(backorder::Column::Form.eq(form));
        }
        if let Some(supplier_id) = input.supplier_id {
            query = query.filter(backorder::Column::SupplierId.eq(supplier_id));
        }
        if let Some(state) = input.state {
            query = query.filter(backorder::Column::State.eq(state));
        }
        if let Some(started_at) = input.started_at {
            query = query.filter(backorder::Column::StartedAt.eq(started_at));
        }
        if let Some(expected_at) = input.expected_at {
            query = match expected_at {
                Some(value) => query.filter(backorder::Column::ExpectedAt.eq(value)),
                None => query.filter(backorder::Column::ExpectedAt.is_null()),
            };
        }
        if let Some(note) = input.note {
            query = query.filter(backorder::Column::Note.eq(note));
        }
        let result = query.exec(self.db).await?;
        Ok(result.rows_affected)
    }
}

fn update_model(input: BackorderUpdate) -> backorder::ActiveModel {
    backorder::ActiveModel {
        id: Unchanged(input.id),
        position: Set(input.position),
        medicine: Set(input.medicine),
        strength: Set(input.strength),
        form: Set(input.form),
        supplier_id: Set(input.supplier_id),
        state: Set(input.state),
        started_at: Set(input.started_at),
        expected_at: Set(input.expected_at),
        note: Set(input.note),
    }
}

fn map_update_error(error: DbErr) -> DbErr {
    match error {
        DbErr::RecordNotUpdated => DbErr::RecordNotFound("Backorder not found".to_owned()),
        other => other,
    }
}
