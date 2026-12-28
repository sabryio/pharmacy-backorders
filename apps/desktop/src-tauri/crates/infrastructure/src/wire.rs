use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, Customer, RequestPriority, RequestStatus,
    SpecialRequest, Supplier, Workspace,
};
use serde::{Deserialize, Serialize};

/// The JSON snapshot shape shared with the desktop frontend.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSnapshot {
    schema_version: u8,
    updated_at: String,
    customers: Vec<CustomerDto>,
    suppliers: Vec<SupplierDto>,
    requests: Vec<SpecialRequestDto>,
    backorders: Vec<BackorderDto>,
    counters: CountersDto,
}

impl From<&Workspace> for WorkspaceSnapshot {
    fn from(workspace: &Workspace) -> Self {
        Self {
            schema_version: *workspace.schema_version(),
            updated_at: workspace.updated_at().clone(),
            customers: workspace
                .customers()
                .iter()
                .map(CustomerDto::from)
                .collect(),
            suppliers: workspace
                .suppliers()
                .iter()
                .map(SupplierDto::from)
                .collect(),
            requests: workspace
                .requests()
                .iter()
                .map(SpecialRequestDto::from)
                .collect(),
            backorders: workspace
                .backorders()
                .iter()
                .map(BackorderDto::from)
                .collect(),
            counters: CountersDto::from(workspace.counters()),
        }
    }
}

impl From<WorkspaceSnapshot> for Workspace {
    fn from(snapshot: WorkspaceSnapshot) -> Self {
        Workspace::builder()
            .schema_version(snapshot.schema_version)
            .updated_at(snapshot.updated_at)
            .customers(snapshot.customers.into_iter().map(Customer::from).collect())
            .suppliers(snapshot.suppliers.into_iter().map(Supplier::from).collect())
            .requests(
                snapshot
                    .requests
                    .into_iter()
                    .map(SpecialRequest::from)
                    .collect(),
            )
            .backorders(
                snapshot
                    .backorders
                    .into_iter()
                    .map(Backorder::from)
                    .collect(),
            )
            .counters(Counters::from(snapshot.counters))
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CustomerDto {
    id: String,
    name: String,
    phone: String,
    address: String,
}

impl From<&Customer> for CustomerDto {
    fn from(customer: &Customer) -> Self {
        Self {
            id: customer.id().clone(),
            name: customer.name().clone(),
            phone: customer.phone().clone(),
            address: customer.address().clone(),
        }
    }
}

impl From<CustomerDto> for Customer {
    fn from(customer: CustomerDto) -> Self {
        Customer::builder()
            .id(customer.id)
            .name(customer.name)
            .phone(customer.phone)
            .address(customer.address)
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CountersDto {
    request: i64,
    customer: i64,
}

impl From<&Counters> for CountersDto {
    fn from(counters: &Counters) -> Self {
        Self {
            request: *counters.request(),
            customer: *counters.customer(),
        }
    }
}

impl From<CountersDto> for Counters {
    fn from(counters: CountersDto) -> Self {
        Counters::builder()
            .request(counters.request)
            .customer(counters.customer)
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SupplierDto {
    id: String,
    name: String,
    contact_name: String,
    phone: String,
    email: String,
    lead_time_days: i64,
}

impl From<&Supplier> for SupplierDto {
    fn from(supplier: &Supplier) -> Self {
        Self {
            id: supplier.id().clone(),
            name: supplier.name().clone(),
            contact_name: supplier.contact_name().clone(),
            phone: supplier.phone().clone(),
            email: supplier.email().clone(),
            lead_time_days: *supplier.lead_time_days(),
        }
    }
}

impl From<SupplierDto> for Supplier {
    fn from(supplier: SupplierDto) -> Self {
        Supplier::builder()
            .id(supplier.id)
            .name(supplier.name)
            .contact_name(supplier.contact_name)
            .phone(supplier.phone)
            .email(supplier.email)
            .lead_time_days(supplier.lead_time_days)
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpecialRequestDto {
    id: String,
    medicine: String,
    strength: String,
    form: String,
    quantity: i64,
    customer_id: String,
    supplier_id: String,
    status: RequestStatusDto,
    priority: RequestPriorityDto,
    requested_at: String,
    expected_at: Option<String>,
    notes: String,
    activity: Vec<ActivityEntryDto>,
}

impl From<&SpecialRequest> for SpecialRequestDto {
    fn from(request: &SpecialRequest) -> Self {
        Self {
            id: request.id().clone(),
            medicine: request.medicine().clone(),
            strength: request.strength().clone(),
            form: request.form().clone(),
            quantity: *request.quantity(),
            customer_id: request.customer_id().clone(),
            supplier_id: request.supplier_id().clone(),
            status: RequestStatusDto::from(*request.status()),
            priority: RequestPriorityDto::from(*request.priority()),
            requested_at: request.requested_at().clone(),
            expected_at: request.expected_at().clone(),
            notes: request.notes().clone(),
            activity: request
                .activity()
                .iter()
                .map(ActivityEntryDto::from)
                .collect(),
        }
    }
}

impl From<SpecialRequestDto> for SpecialRequest {
    fn from(request: SpecialRequestDto) -> Self {
        SpecialRequest::builder()
            .id(request.id)
            .medicine(request.medicine)
            .strength(request.strength)
            .form(request.form)
            .quantity(request.quantity)
            .customer_id(request.customer_id)
            .supplier_id(request.supplier_id)
            .status(RequestStatus::from(request.status))
            .priority(RequestPriority::from(request.priority))
            .requested_at(request.requested_at)
            .expected_at(request.expected_at)
            .notes(request.notes)
            .activity(
                request
                    .activity
                    .into_iter()
                    .map(ActivityEntry::from)
                    .collect(),
            )
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ActivityEntryDto {
    id: String,
    at: String,
    actor: String,
    title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    detail: Option<String>,
}

impl From<&ActivityEntry> for ActivityEntryDto {
    fn from(entry: &ActivityEntry) -> Self {
        Self {
            id: entry.id().clone(),
            at: entry.at().clone(),
            actor: entry.actor().clone(),
            title: entry.title().clone(),
            detail: entry.detail().clone(),
        }
    }
}

impl From<ActivityEntryDto> for ActivityEntry {
    fn from(entry: ActivityEntryDto) -> Self {
        ActivityEntry::builder()
            .id(entry.id)
            .at(entry.at)
            .actor(entry.actor)
            .title(entry.title)
            .detail(entry.detail)
            .build()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackorderDto {
    id: String,
    medicine: String,
    strength: String,
    form: String,
    supplier_id: String,
    state: BackorderStateDto,
    started_at: String,
    expected_at: Option<String>,
    affected_request_ids: Vec<String>,
    note: String,
}

impl From<&Backorder> for BackorderDto {
    fn from(backorder: &Backorder) -> Self {
        Self {
            id: backorder.id().clone(),
            medicine: backorder.medicine().clone(),
            strength: backorder.strength().clone(),
            form: backorder.form().clone(),
            supplier_id: backorder.supplier_id().clone(),
            state: BackorderStateDto::from(*backorder.state()),
            started_at: backorder.started_at().clone(),
            expected_at: backorder.expected_at().clone(),
            affected_request_ids: backorder.affected_request_ids().clone(),
            note: backorder.note().clone(),
        }
    }
}

impl From<BackorderDto> for Backorder {
    fn from(backorder: BackorderDto) -> Self {
        Backorder::builder()
            .id(backorder.id)
            .medicine(backorder.medicine)
            .strength(backorder.strength)
            .form(backorder.form)
            .supplier_id(backorder.supplier_id)
            .state(BackorderState::from(backorder.state))
            .started_at(backorder.started_at)
            .expected_at(backorder.expected_at)
            .affected_request_ids(backorder.affected_request_ids)
            .note(backorder.note)
            .build()
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum RequestStatusDto {
    Requested,
    Confirmed,
    Ordered,
    InTransit,
    Ready,
    Collected,
    Cancelled,
}

impl From<RequestStatus> for RequestStatusDto {
    fn from(status: RequestStatus) -> Self {
        match status {
            RequestStatus::Requested => Self::Requested,
            RequestStatus::Confirmed => Self::Confirmed,
            RequestStatus::Ordered => Self::Ordered,
            RequestStatus::InTransit => Self::InTransit,
            RequestStatus::Ready => Self::Ready,
            RequestStatus::Collected => Self::Collected,
            RequestStatus::Cancelled => Self::Cancelled,
        }
    }
}

impl From<RequestStatusDto> for RequestStatus {
    fn from(status: RequestStatusDto) -> Self {
        match status {
            RequestStatusDto::Requested => Self::Requested,
            RequestStatusDto::Confirmed => Self::Confirmed,
            RequestStatusDto::Ordered => Self::Ordered,
            RequestStatusDto::InTransit => Self::InTransit,
            RequestStatusDto::Ready => Self::Ready,
            RequestStatusDto::Collected => Self::Collected,
            RequestStatusDto::Cancelled => Self::Cancelled,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum RequestPriorityDto {
    Routine,
    Urgent,
}

impl From<RequestPriority> for RequestPriorityDto {
    fn from(priority: RequestPriority) -> Self {
        match priority {
            RequestPriority::Routine => Self::Routine,
            RequestPriority::Urgent => Self::Urgent,
        }
    }
}

impl From<RequestPriorityDto> for RequestPriority {
    fn from(priority: RequestPriorityDto) -> Self {
        match priority {
            RequestPriorityDto::Routine => Self::Routine,
            RequestPriorityDto::Urgent => Self::Urgent,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum BackorderStateDto {
    Active,
    Resolved,
}

impl From<BackorderState> for BackorderStateDto {
    fn from(state: BackorderState) -> Self {
        match state {
            BackorderState::Active => Self::Active,
            BackorderState::Resolved => Self::Resolved,
        }
    }
}

impl From<BackorderStateDto> for BackorderState {
    fn from(state: BackorderStateDto) -> Self {
        match state {
            BackorderStateDto::Active => Self::Active,
            BackorderStateDto::Resolved => Self::Resolved,
        }
    }
}
