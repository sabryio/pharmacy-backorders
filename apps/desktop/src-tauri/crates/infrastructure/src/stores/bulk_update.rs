use std::collections::HashMap;

use sea_orm::{ConnectionTrait, DatabaseBackend, DbErr, Statement, Value};

pub(crate) struct BulkUpdateRow {
    key: Vec<Value>,
    values: Vec<Value>,
}

impl BulkUpdateRow {
    pub(crate) fn new(key: Vec<Value>, values: Vec<Value>) -> Self {
        Self { key, values }
    }
}

/// Updates existing rows in one statement. Rows whose key does not exist are
/// ignored, matching the previous per row behavior, and the whole statement is
/// atomic so a constraint failure leaves every row unchanged.
pub(crate) async fn update_many<C: ConnectionTrait>(
    db: &C,
    table: &str,
    key_columns: &[&str],
    value_columns: &[&str],
    rows: Vec<BulkUpdateRow>,
) -> Result<u64, DbErr> {
    if rows.is_empty() {
        return Ok(0);
    }
    assert!(!key_columns.is_empty(), "update_many needs a key column");
    assert!(
        !value_columns.is_empty(),
        "update_many needs a value column"
    );
    assert!(rows.iter().all(|row| {
        row.key.len() == key_columns.len() && row.values.len() == value_columns.len()
    }));

    let rows = deduplicate_last(rows);
    let backend = db.get_database_backend();
    let mut bindings: Vec<Value> = Vec::new();
    let mut sql = format!("UPDATE {} SET ", quote_ident(table));

    for (value_index, column) in value_columns.iter().enumerate() {
        if value_index > 0 {
            sql.push_str(", ");
        }
        sql.push_str(&quote_ident(column));
        sql.push_str(" = CASE");
        for row in &rows {
            sql.push_str(" WHEN ");
            for (key_index, key_column) in key_columns.iter().enumerate() {
                if key_index > 0 {
                    sql.push_str(" AND ");
                }
                sql.push_str(&quote_ident(key_column));
                sql.push('=');
                push_placeholder(backend, &mut bindings, &mut sql, &row.key[key_index]);
            }
            sql.push_str(" THEN ");
            push_placeholder(backend, &mut bindings, &mut sql, &row.values[value_index]);
        }
        sql.push_str(" ELSE ");
        sql.push_str(&quote_ident(column));
        sql.push_str(" END");
    }

    sql.push_str(" WHERE ");
    for (row_index, row) in rows.iter().enumerate() {
        if row_index > 0 {
            sql.push_str(" OR ");
        }
        sql.push('(');
        for (key_index, key_column) in key_columns.iter().enumerate() {
            if key_index > 0 {
                sql.push_str(" AND ");
            }
            sql.push_str(&quote_ident(key_column));
            sql.push('=');
            push_placeholder(backend, &mut bindings, &mut sql, &row.key[key_index]);
        }
        sql.push(')');
    }

    let result = db
        .execute_raw(Statement::from_sql_and_values(backend, sql, bindings))
        .await?;
    Ok(result.rows_affected())
}

fn deduplicate_last(rows: Vec<BulkUpdateRow>) -> Vec<BulkUpdateRow> {
    let mut deduplicated: Vec<BulkUpdateRow> = Vec::with_capacity(rows.len());
    let mut positions: HashMap<String, usize> = HashMap::new();
    for row in rows {
        let key = format!("{:?}", row.key);
        if let Some(&position) = positions.get(&key) {
            deduplicated[position] = row;
        } else {
            positions.insert(key, deduplicated.len());
            deduplicated.push(row);
        }
    }
    deduplicated
}

fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn push_placeholder(
    backend: DatabaseBackend,
    bindings: &mut Vec<Value>,
    sql: &mut String,
    value: &Value,
) {
    bindings.push(value.clone());
    match backend {
        DatabaseBackend::Postgres => {
            sql.push('$');
            sql.push_str(&bindings.len().to_string());
        }
        _ => sql.push('?'),
    }
}
