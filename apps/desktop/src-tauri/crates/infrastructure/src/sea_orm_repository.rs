use std::collections::HashSet;

use async_trait::async_trait;
use pharmacy_application::{ApplicationError, WorkspaceRepository};
use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, Customer, RequestPriority, RequestStatus,
    SCHEMA_VERSION, SpecialRequest, Supplier, Workspace,
};
use sea_orm::{
    ConnectionTrait, DatabaseConnection, DbErr, EntityTrait, LoaderTrait, PaginatorTrait,
    QueryOrder, TransactionTrait,
};

use crate::entities::{
    activity, backorder as backorder_entity, backorder_request, counter,
    customer as customer_entity, request, supplier, workspace_meta,
};
use crate::seed::create_seed_workspace;
use crate::stores::{
    ActivityCreate, ActivityCreateMany, ActivityDeleteMany, ActivityStore, BackorderCreate,
    BackorderCreateMany, BackorderDeleteMany, BackorderLinkCreate, BackorderLinkCreateMany,
    BackorderLinkDeleteMany, BackorderLinkStore, BackorderStore, CounterCreate, CounterCreateMany,
    CounterDeleteMany, CounterStore, CustomerCreate, CustomerCreateMany, CustomerDeleteMany,
    CustomerStore, RequestCreate, RequestCreateMany, RequestDeleteMany, RequestStore,
    SupplierCreate, SupplierCreateMany, SupplierDeleteMany, SupplierStore, WorkspaceMetaCreate,
    WorkspaceMetaCreateMany, WorkspaceMetaDeleteMany, WorkspaceMetaStore,
};

const META_ID: i64 = 1;
const COUNTER_ID: i64 = 1;

/// SQLite persistence for the whole workspace aggregate.
pub struct SeaOrmWorkspaceRepository {
    db: DatabaseConnection,
}

impl SeaOrmWorkspaceRepository {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }
}

#[async_trait]
impl WorkspaceRepository for SeaOrmWorkspaceRepository {
    async fn load(&self) -> Result<Option<Workspace>, ApplicationError> {
        let metadata = workspace_meta::Entity::find()
            .all(&self.db)
            .await
            .map_err(load_db_error)?;

        if metadata.is_empty() {
            if any_other_table_has_rows(&self.db).await? {
                return Err(unusable(
                    "stored workspace data is missing its metadata row",
                ));
            }
            return Ok(None);
        }

        if metadata.len() != 1 || metadata[0].id != META_ID {
            return Err(unusable("the workspace metadata row is invalid"));
        }
        let metadata = &metadata[0];

        if metadata.schema_version != i64::from(SCHEMA_VERSION) {
            return Err(unusable(format!(
                "schema version {} is not supported",
                metadata.schema_version
            )));
        }

        let counter_row = counter::Entity::find_by_id(COUNTER_ID)
            .one(&self.db)
            .await
            .map_err(load_db_error)?
            .ok_or_else(|| unusable("the request counter row is missing"))?;

        let customer_rows = customer_entity::Entity::find()
            .order_by_asc(customer_entity::COLUMN.position)
            .order_by_asc(customer_entity::COLUMN.id)
            .all(&self.db)
            .await
            .map_err(load_db_error)?;

        let supplier_rows = supplier::Entity::find()
            .order_by_asc(supplier::COLUMN.position)
            .order_by_asc(supplier::COLUMN.id)
            .all(&self.db)
            .await
            .map_err(load_db_error)?;

        let request_rows = request::Entity::find()
            .order_by_asc(request::COLUMN.position)
            .order_by_asc(request::COLUMN.id)
            .all(&self.db)
            .await
            .map_err(load_db_error)?;

        let backorder_rows = backorder_entity::Entity::find()
            .order_by_asc(backorder_entity::COLUMN.position)
            .order_by_asc(backorder_entity::COLUMN.id)
            .all(&self.db)
            .await
            .map_err(load_db_error)?;

        let activity_rows = request_rows
            .load_many(
                activity::Entity::find()
                    .order_by_asc(activity::COLUMN.position)
                    .order_by_asc(activity::COLUMN.id),
                &self.db,
            )
            .await
            .map_err(load_db_error)?;

        let link_rows = backorder_rows
            .load_many(
                backorder_request::Entity::find()
                    .order_by_asc(backorder_request::COLUMN.position)
                    .order_by_asc(backorder_request::COLUMN.request_id),
                &self.db,
            )
            .await
            .map_err(load_db_error)?;

        let stored_activity_count = activity::Entity::find()
            .count(&self.db)
            .await
            .map_err(load_db_error)?;
        let loaded_activity_count = activity_rows.iter().map(Vec::len).sum::<usize>() as u64;
        if stored_activity_count != loaded_activity_count {
            return Err(unusable("stored activity rows reference a missing request"));
        }

        let stored_link_count = backorder_request::Entity::find()
            .count(&self.db)
            .await
            .map_err(load_db_error)?;
        let loaded_link_count = link_rows.iter().map(Vec::len).sum::<usize>() as u64;
        if stored_link_count != loaded_link_count {
            return Err(unusable(
                "stored backorder links reference a missing backorder",
            ));
        }

        let customer_ids: HashSet<&str> = customer_rows.iter().map(|row| row.id.as_str()).collect();
        let supplier_ids: HashSet<&str> = supplier_rows.iter().map(|row| row.id.as_str()).collect();
        let request_ids: HashSet<&str> = request_rows.iter().map(|row| row.id.as_str()).collect();

        for row in &request_rows {
            if !customer_ids.contains(row.customer_id.as_str()) {
                return Err(unusable(format!(
                    "request '{}' references missing customer '{}'",
                    row.id, row.customer_id
                )));
            }
            if !supplier_ids.contains(row.supplier_id.as_str()) {
                return Err(unusable(format!(
                    "request '{}' references missing supplier '{}'",
                    row.id, row.supplier_id
                )));
            }
        }
        for row in &backorder_rows {
            if !supplier_ids.contains(row.supplier_id.as_str()) {
                return Err(unusable(format!(
                    "backorder '{}' references missing supplier '{}'",
                    row.id, row.supplier_id
                )));
            }
        }
        for rows in &link_rows {
            for row in rows {
                if !request_ids.contains(row.request_id.as_str()) {
                    return Err(unusable(format!(
                        "backorder '{}' references missing request '{}'",
                        row.backorder_id, row.request_id
                    )));
                }
            }
        }

        let customers = customer_rows.into_iter().map(map_customer).collect();
        let suppliers = supplier_rows.into_iter().map(map_supplier).collect();

        let requests = request_rows
            .into_iter()
            .zip(activity_rows)
            .map(|(row, entries)| map_request(row, entries))
            .collect::<Result<Vec<_>, _>>()?;

        let backorders = backorder_rows
            .into_iter()
            .zip(link_rows)
            .map(|(row, links)| map_backorder(row, links))
            .collect::<Result<Vec<_>, _>>()?;

        let counters = Counters::builder()
            .request(counter_row.request)
            .customer(counter_row.customer)
            .build();

        Ok(Some(
            Workspace::builder()
                .schema_version(SCHEMA_VERSION)
                .updated_at(metadata.updated_at.clone())
                .customers(customers)
                .suppliers(suppliers)
                .requests(requests)
                .backorders(backorders)
                .counters(counters)
                .build(),
        ))
    }

    async fn save(&self, workspace: &Workspace) -> Result<(), ApplicationError> {
        let transaction = self.db.begin().await.map_err(save_db_error)?;
        match replace_workspace(&transaction, workspace).await {
            Ok(()) => transaction.commit().await.map_err(save_db_error),
            Err(error) => {
                let _ = transaction.rollback().await;
                Err(error)
            }
        }
    }

    fn seed(&self) -> Workspace {
        create_seed_workspace()
    }
}

async fn any_other_table_has_rows(db: &DatabaseConnection) -> Result<bool, ApplicationError> {
    let (counter, customer, supplier, request, backorder, activity, link) = tokio::join!(
        counter::Entity::find().one(db),
        customer_entity::Entity::find().one(db),
        supplier::Entity::find().one(db),
        request::Entity::find().one(db),
        backorder_entity::Entity::find().one(db),
        activity::Entity::find().one(db),
        backorder_request::Entity::find().one(db),
    );
    Ok([
        counter.map_err(load_db_error)?.is_some(),
        customer.map_err(load_db_error)?.is_some(),
        supplier.map_err(load_db_error)?.is_some(),
        request.map_err(load_db_error)?.is_some(),
        backorder.map_err(load_db_error)?.is_some(),
        activity.map_err(load_db_error)?.is_some(),
        link.map_err(load_db_error)?.is_some(),
    ]
    .into_iter()
    .any(|populated| populated))
}

async fn replace_workspace<C: ConnectionTrait>(
    db: &C,
    workspace: &Workspace,
) -> Result<(), ApplicationError> {
    BackorderLinkStore::new(db)
        .delete_many(BackorderLinkDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    ActivityStore::new(db)
        .delete_many(ActivityDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    BackorderStore::new(db)
        .delete_many(BackorderDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    RequestStore::new(db)
        .delete_many(RequestDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    CustomerStore::new(db)
        .delete_many(CustomerDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    SupplierStore::new(db)
        .delete_many(SupplierDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    CounterStore::new(db)
        .delete_many(CounterDeleteMany::default())
        .await
        .map_err(save_db_error)?;
    WorkspaceMetaStore::new(db)
        .delete_many(WorkspaceMetaDeleteMany::default())
        .await
        .map_err(save_db_error)?;

    WorkspaceMetaStore::new(db)
        .create_many(
            WorkspaceMetaCreateMany::builder()
                .items(vec![
                    WorkspaceMetaCreate::builder()
                        .id(META_ID)
                        .schema_version(i64::from(*workspace.schema_version()))
                        .updated_at(workspace.updated_at().clone())
                        .build(),
                ])
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    CounterStore::new(db)
        .create_many(
            CounterCreateMany::builder()
                .items(vec![
                    CounterCreate::builder()
                        .id(COUNTER_ID)
                        .request(*workspace.counters().request())
                        .customer(*workspace.counters().customer())
                        .build(),
                ])
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    SupplierStore::new(db)
        .create_many(
            SupplierCreateMany::builder()
                .items(
                    workspace
                        .suppliers()
                        .iter()
                        .enumerate()
                        .map(|(position, supplier)| {
                            SupplierCreate::builder()
                                .id(supplier.id().clone())
                                .position(position as i64)
                                .name(supplier.name().clone())
                                .contact_name(supplier.contact_name().clone())
                                .phone(supplier.phone().clone())
                                .email(supplier.email().clone())
                                .lead_time_days(*supplier.lead_time_days())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    CustomerStore::new(db)
        .create_many(
            CustomerCreateMany::builder()
                .items(
                    workspace
                        .customers()
                        .iter()
                        .enumerate()
                        .map(|(position, customer)| {
                            CustomerCreate::builder()
                                .id(customer.id().clone())
                                .position(position as i64)
                                .name(customer.name().clone())
                                .phone(customer.phone().clone())
                                .address(customer.address().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    RequestStore::new(db)
        .create_many(
            RequestCreateMany::builder()
                .items(
                    workspace
                        .requests()
                        .iter()
                        .enumerate()
                        .map(|(position, request)| {
                            RequestCreate::builder()
                                .id(request.id().clone())
                                .position(position as i64)
                                .medicine(request.medicine().clone())
                                .strength(request.strength().clone())
                                .form(request.form().clone())
                                .quantity(*request.quantity())
                                .customer_id(request.customer_id().clone())
                                .supplier_id(request.supplier_id().clone())
                                .status(request_status_text(*request.status()))
                                .priority(request_priority_text(*request.priority()))
                                .requested_at(request.requested_at().clone())
                                .expected_at(request.expected_at().clone())
                                .notes(request.notes().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    BackorderStore::new(db)
        .create_many(
            BackorderCreateMany::builder()
                .items(
                    workspace
                        .backorders()
                        .iter()
                        .enumerate()
                        .map(|(position, backorder)| {
                            BackorderCreate::builder()
                                .id(backorder.id().clone())
                                .position(position as i64)
                                .medicine(backorder.medicine().clone())
                                .strength(backorder.strength().clone())
                                .form(backorder.form().clone())
                                .supplier_id(backorder.supplier_id().clone())
                                .state(backorder_state_text(*backorder.state()))
                                .started_at(backorder.started_at().clone())
                                .expected_at(backorder.expected_at().clone())
                                .note(backorder.note().clone())
                                .build()
                        })
                        .collect::<Vec<_>>(),
                )
                .build(),
        )
        .await
        .map_err(save_db_error)?;

    let mut activities = Vec::new();
    for request in workspace.requests() {
        for (position, entry) in request.activity().iter().enumerate() {
            activities.push(
                ActivityCreate::builder()
                    .id(entry.id().clone())
                    .request_id(request.id().clone())
                    .position(position as i64)
                    .at(entry.at().clone())
                    .actor(entry.actor().clone())
                    .title(entry.title().clone())
                    .detail(entry.detail().clone())
                    .build(),
            );
        }
    }
    ActivityStore::new(db)
        .create_many(ActivityCreateMany::builder().items(activities).build())
        .await
        .map_err(save_db_error)?;

    let mut links = Vec::new();
    for backorder in workspace.backorders() {
        for (position, request_id) in backorder.affected_request_ids().iter().enumerate() {
            links.push(
                BackorderLinkCreate::builder()
                    .backorder_id(backorder.id().clone())
                    .request_id(request_id.clone())
                    .position(position as i64)
                    .build(),
            );
        }
    }
    BackorderLinkStore::new(db)
        .create_many(BackorderLinkCreateMany::builder().items(links).build())
        .await
        .map_err(save_db_error)?;

    Ok(())
}

fn map_customer(row: customer_entity::Model) -> Customer {
    Customer::builder()
        .id(row.id)
        .name(row.name)
        .phone(row.phone)
        .address(row.address)
        .build()
}

fn map_supplier(row: supplier::Model) -> Supplier {
    Supplier::builder()
        .id(row.id)
        .name(row.name)
        .contact_name(row.contact_name)
        .phone(row.phone)
        .email(row.email)
        .lead_time_days(row.lead_time_days)
        .build()
}

fn map_request(
    row: request::Model,
    activity_rows: Vec<activity::Model>,
) -> Result<SpecialRequest, ApplicationError> {
    let status = parse_request_status(&row.status)?;
    let priority = parse_request_priority(&row.priority)?;
    let activity = activity_rows
        .into_iter()
        .map(|entry| {
            ActivityEntry::builder()
                .id(entry.id)
                .at(entry.at)
                .actor(entry.actor)
                .title(entry.title)
                .detail(entry.detail)
                .build()
        })
        .collect();
    Ok(SpecialRequest::builder()
        .id(row.id)
        .medicine(row.medicine)
        .strength(row.strength)
        .form(row.form)
        .quantity(row.quantity)
        .customer_id(row.customer_id)
        .supplier_id(row.supplier_id)
        .status(status)
        .priority(priority)
        .requested_at(row.requested_at)
        .expected_at(row.expected_at)
        .notes(row.notes)
        .activity(activity)
        .build())
}

fn map_backorder(
    row: backorder_entity::Model,
    link_rows: Vec<backorder_request::Model>,
) -> Result<Backorder, ApplicationError> {
    let state = parse_backorder_state(&row.state)?;
    let affected_request_ids = link_rows.into_iter().map(|link| link.request_id).collect();
    Ok(Backorder::builder()
        .id(row.id)
        .medicine(row.medicine)
        .strength(row.strength)
        .form(row.form)
        .supplier_id(row.supplier_id)
        .state(state)
        .started_at(row.started_at)
        .expected_at(row.expected_at)
        .affected_request_ids(affected_request_ids)
        .note(row.note)
        .build())
}

fn request_status_text(status: RequestStatus) -> &'static str {
    match status {
        RequestStatus::Requested => "requested",
        RequestStatus::Confirmed => "confirmed",
        RequestStatus::Ordered => "ordered",
        RequestStatus::InTransit => "in_transit",
        RequestStatus::Ready => "ready",
        RequestStatus::Collected => "collected",
        RequestStatus::Cancelled => "cancelled",
    }
}

fn parse_request_status(value: &str) -> Result<RequestStatus, ApplicationError> {
    match value {
        "requested" => Ok(RequestStatus::Requested),
        "confirmed" => Ok(RequestStatus::Confirmed),
        "ordered" => Ok(RequestStatus::Ordered),
        "in_transit" => Ok(RequestStatus::InTransit),
        "ready" => Ok(RequestStatus::Ready),
        "collected" => Ok(RequestStatus::Collected),
        "cancelled" => Ok(RequestStatus::Cancelled),
        other => Err(unusable(format!("unknown request status '{other}'"))),
    }
}

fn request_priority_text(priority: RequestPriority) -> &'static str {
    match priority {
        RequestPriority::Routine => "routine",
        RequestPriority::Urgent => "urgent",
    }
}

fn parse_request_priority(value: &str) -> Result<RequestPriority, ApplicationError> {
    match value {
        "routine" => Ok(RequestPriority::Routine),
        "urgent" => Ok(RequestPriority::Urgent),
        other => Err(unusable(format!("unknown request priority '{other}'"))),
    }
}

fn backorder_state_text(state: BackorderState) -> &'static str {
    match state {
        BackorderState::Active => "active",
        BackorderState::Resolved => "resolved",
    }
}

fn parse_backorder_state(value: &str) -> Result<BackorderState, ApplicationError> {
    match value {
        "active" => Ok(BackorderState::Active),
        "resolved" => Ok(BackorderState::Resolved),
        other => Err(unusable(format!("unknown backorder state '{other}'"))),
    }
}

fn unusable(message: impl AsRef<str>) -> ApplicationError {
    ApplicationError::internal(format!(
        "Could not load the workspace: {}",
        message.as_ref()
    ))
}

fn load_db_error(error: DbErr) -> ApplicationError {
    ApplicationError::internal(format!("Could not load the workspace: {error}"))
}

fn save_db_error(error: DbErr) -> ApplicationError {
    ApplicationError::internal(format!("Could not save the workspace: {error}"))
}
