use std::collections::HashMap;

use chrono::{DateTime, Utc};
use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, Customer, RequestPriority, RequestStatus,
    SpecialRequest, Supplier, Workspace, day_offset, format_iso, hours_ago,
};
use serde::Deserialize;
use serde::de::DeserializeOwned;

const SUPPLIERS_TABLE: &str = include_str!("../seed/suppliers.csv");
const CUSTOMERS_TABLE: &str = include_str!("../seed/customers.csv");
const REQUESTS_TABLE: &str = include_str!("../seed/requests.csv");
const ACTIVITY_TABLE: &str = include_str!("../seed/activity.csv");
const BACKORDERS_TABLE: &str = include_str!("../seed/backorders.csv");
const BACKORDER_REQUESTS_TABLE: &str = include_str!("../seed/backorder_requests.csv");
const COUNTERS_TABLE: &str = include_str!("../seed/counters.csv");

#[derive(Deserialize)]
struct SupplierRow {
    id: String,
    name: String,
    contact_name: String,
    phone: String,
    email: String,
    lead_time_days: i64,
}

#[derive(Deserialize)]
struct CustomerRow {
    id: String,
    name: String,
    phone: String,
    address: String,
}

#[derive(Deserialize)]
struct RequestRow {
    id: String,
    medicine: String,
    strength: String,
    form: String,
    quantity: i64,
    customer_id: String,
    supplier_id: String,
    status: String,
    priority: String,
    requested_hours_ago: i64,
    expected_day_offset: i64,
    expected_hour: u32,
    notes: String,
}

#[derive(Deserialize)]
struct ActivityRow {
    id: String,
    request_id: String,
    at_hours_ago: Option<i64>,
    at_day_offset: Option<i64>,
    at_hour: Option<u32>,
    actor: String,
    title: String,
    detail: Option<String>,
}

#[derive(Deserialize)]
struct BackorderRow {
    id: String,
    medicine: String,
    strength: String,
    form: String,
    supplier_id: String,
    state: String,
    started_day_offset: i64,
    started_hour: u32,
    expected_day_offset: i64,
    expected_hour: u32,
    note: String,
}

#[derive(Deserialize)]
struct BackorderRequestRow {
    backorder_id: String,
    request_id: String,
}

#[derive(Deserialize)]
struct CountersRow {
    request: i64,
    customer: i64,
}

fn read_rows<T: DeserializeOwned>(table: &str, csv: &str) -> Vec<T> {
    csv::Reader::from_reader(csv.as_bytes())
        .deserialize::<T>()
        .enumerate()
        .map(|(index, row)| {
            row.unwrap_or_else(|error| {
                panic!("Invalid row {} in seed table {table}: {error}", index + 2)
            })
        })
        .collect()
}

fn parse_status(value: &str) -> RequestStatus {
    match value {
        "requested" => RequestStatus::Requested,
        "confirmed" => RequestStatus::Confirmed,
        "ordered" => RequestStatus::Ordered,
        "in_transit" => RequestStatus::InTransit,
        "ready" => RequestStatus::Ready,
        "collected" => RequestStatus::Collected,
        "cancelled" => RequestStatus::Cancelled,
        other => panic!("Unknown request status in seed table: {other}"),
    }
}

fn parse_priority(value: &str) -> RequestPriority {
    match value {
        "routine" => RequestPriority::Routine,
        "urgent" => RequestPriority::Urgent,
        other => panic!("Unknown request priority in seed table: {other}"),
    }
}

fn parse_backorder_state(value: &str) -> BackorderState {
    match value {
        "active" => BackorderState::Active,
        "resolved" => BackorderState::Resolved,
        other => panic!("Unknown backorder state in seed table: {other}"),
    }
}

fn activity_time(now: DateTime<Utc>, row: &ActivityRow) -> String {
    match row.at_hours_ago {
        Some(hours) => hours_ago(now, hours),
        None => day_offset(
            now,
            row.at_day_offset.unwrap_or(0),
            row.at_hour.unwrap_or(0),
        ),
    }
}

fn create_suppliers() -> Vec<Supplier> {
    read_rows::<SupplierRow>("suppliers.csv", SUPPLIERS_TABLE)
        .into_iter()
        .map(|row| {
            Supplier::builder()
                .id(row.id)
                .name(row.name)
                .contact_name(row.contact_name)
                .phone(row.phone)
                .email(row.email)
                .lead_time_days(row.lead_time_days)
                .build()
        })
        .collect()
}

fn create_customers() -> Vec<Customer> {
    read_rows::<CustomerRow>("customers.csv", CUSTOMERS_TABLE)
        .into_iter()
        .map(|row| {
            Customer::builder()
                .id(row.id)
                .name(row.name)
                .phone(row.phone)
                .address(row.address)
                .build()
        })
        .collect()
}

fn create_seed_requests(now: DateTime<Utc>) -> Vec<SpecialRequest> {
    let mut activity_by_request: HashMap<String, Vec<ActivityEntry>> = HashMap::new();
    for row in read_rows::<ActivityRow>("activity.csv", ACTIVITY_TABLE) {
        let at = activity_time(now, &row);
        let entry = ActivityEntry::builder()
            .id(row.id)
            .at(at)
            .actor(row.actor)
            .title(row.title)
            .detail(row.detail)
            .build();
        activity_by_request
            .entry(row.request_id)
            .or_default()
            .push(entry);
    }

    read_rows::<RequestRow>("requests.csv", REQUESTS_TABLE)
        .into_iter()
        .map(|row| {
            SpecialRequest::builder()
                .id(row.id.clone())
                .medicine(row.medicine)
                .strength(row.strength)
                .form(row.form)
                .quantity(row.quantity)
                .customer_id(row.customer_id)
                .supplier_id(row.supplier_id)
                .status(parse_status(&row.status))
                .priority(parse_priority(&row.priority))
                .requested_at(hours_ago(now, row.requested_hours_ago))
                .expected_at(Some(day_offset(
                    now,
                    row.expected_day_offset,
                    row.expected_hour,
                )))
                .notes(row.notes)
                .activity(activity_by_request.remove(&row.id).unwrap_or_default())
                .build()
        })
        .collect()
}

fn create_seed_backorders(now: DateTime<Utc>) -> Vec<Backorder> {
    let mut requests_by_backorder: HashMap<String, Vec<String>> = HashMap::new();
    for row in read_rows::<BackorderRequestRow>("backorder_requests.csv", BACKORDER_REQUESTS_TABLE)
    {
        requests_by_backorder
            .entry(row.backorder_id)
            .or_default()
            .push(row.request_id);
    }

    read_rows::<BackorderRow>("backorders.csv", BACKORDERS_TABLE)
        .into_iter()
        .map(|row| {
            Backorder::builder()
                .id(row.id.clone())
                .medicine(row.medicine)
                .strength(row.strength)
                .form(row.form)
                .supplier_id(row.supplier_id)
                .state(parse_backorder_state(&row.state))
                .started_at(day_offset(now, row.started_day_offset, row.started_hour))
                .expected_at(Some(day_offset(
                    now,
                    row.expected_day_offset,
                    row.expected_hour,
                )))
                .affected_request_ids(requests_by_backorder.remove(&row.id).unwrap_or_default())
                .note(row.note)
                .build()
        })
        .collect()
}

fn create_counters() -> Counters {
    let rows = read_rows::<CountersRow>("counters.csv", COUNTERS_TABLE);
    let row = rows
        .into_iter()
        .next()
        .expect("counters.csv must contain one row");
    Counters::builder()
        .request(row.request)
        .customer(row.customer)
        .build()
}

pub fn create_seed_workspace() -> Workspace {
    let now = Utc::now();
    Workspace::builder()
        .updated_at(format_iso(now))
        .customers(create_customers())
        .suppliers(create_suppliers())
        .requests(create_seed_requests(now))
        .backorders(create_seed_backorders(now))
        .counters(create_counters())
        .build()
}
