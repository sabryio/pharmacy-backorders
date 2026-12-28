use chrono::{DateTime, Utc};
use derive_getters::Getters;
use typed_builder::TypedBuilder;

use crate::activity::ActivityEntry;
use crate::backorder::Backorder;
use crate::counters::Counters;
use crate::customer::{Customer, CustomerSelection, find_matching_customer};
use crate::error::DomainError;
use crate::request::{NewRequest, RequestStatus, SpecialRequest};
use crate::supplier::Supplier;
use crate::timestamp::{day_offset, format_iso};

/// The workspace data file schema this domain model reads and writes.
pub const SCHEMA_VERSION: u8 = 2;

/// The pharmacy workspace aggregate.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Workspace {
    #[builder(default = SCHEMA_VERSION)]
    schema_version: u8,
    #[builder(setter(into))]
    updated_at: String,
    customers: Vec<Customer>,
    suppliers: Vec<Supplier>,
    requests: Vec<SpecialRequest>,
    backorders: Vec<Backorder>,
    counters: Counters,
}

impl Workspace {
    /// Records the time of the latest mutation.
    pub fn touch(&mut self, now: DateTime<Utc>) {
        self.updated_at = format_iso(now);
    }

    /// Validates the details, resolves or creates the customer, finds the supplier,
    /// and adds a new special order. All validation and lookups complete before any
    /// mutation so a failure leaves the workspace unchanged.
    pub fn create_request(
        &mut self,
        input: NewRequest,
        now: DateTime<Utc>,
        activity_id: String,
    ) -> Result<(), DomainError> {
        let validated = input.validate()?;

        // Validate the new customer branch before touching state.
        let new_customer = match input.customer() {
            CustomerSelection::New { .. } => Some(
                input
                    .customer()
                    .validate_new()?
                    .expect("new branch returns Some"),
            ),
            CustomerSelection::Existing { .. } => None,
        };

        let supplier = self
            .suppliers
            .iter()
            .find(|s| s.id() == &validated.supplier_id)
            .cloned()
            .ok_or_else(|| {
                DomainError::not_found(
                    "Supplier",
                    validated.supplier_id.clone(),
                    "The selected supplier was not found.",
                )
            })?;

        // Resolve the customer ID. For the new branch, check for a match first.
        // No state is mutated until all lookups pass.
        enum CustomerResolution {
            Existing(String),
            Reuse(String),
            Create,
        }

        let resolution = match validated.existing_customer_id {
            Some(ref id) => {
                let found = self
                    .customers
                    .iter()
                    .find(|c| c.id() == id)
                    .ok_or_else(|| {
                        DomainError::not_found(
                            "Customer",
                            id.clone(),
                            "The selected customer was not found.",
                        )
                    })?;
                CustomerResolution::Existing(found.id().clone())
            }
            None => {
                let new = new_customer
                    .as_ref()
                    .expect("new branch has validated customer");
                match find_matching_customer(&self.customers, &new.name, &new.phone) {
                    Some(existing) => CustomerResolution::Reuse(existing.id().clone()),
                    None => CustomerResolution::Create,
                }
            }
        };

        // All validation and lookups passed. Now mutate.
        let created_at = format_iso(now);
        let lead_days = supplier.lead_days_for(validated.priority);
        let request_id = self.next_request_code();
        let detail = format!(
            "Logged with {}. Supplier lead time is {} {}.",
            supplier.name(),
            supplier.lead_time_days(),
            day_label(*supplier.lead_time_days())
        );

        let customer_id = match resolution {
            CustomerResolution::Existing(id) | CustomerResolution::Reuse(id) => id,
            CustomerResolution::Create => {
                let new = new_customer.expect("create branch has validated customer");
                let issued_id = self.next_customer_code();
                let customer = Customer::builder()
                    .id(issued_id.clone())
                    .name(new.name)
                    .phone(new.phone)
                    .address(new.address)
                    .build();
                self.customers.push(customer);
                issued_id
            }
        };

        let request = SpecialRequest::builder()
            .id(request_id)
            .medicine(validated.medicine)
            .strength(text_or(validated.strength, "Standard"))
            .form(text_or(validated.form, "Item"))
            .quantity(validated.quantity)
            .customer_id(customer_id)
            .supplier_id(supplier.id().clone())
            .status(RequestStatus::Requested)
            .priority(validated.priority)
            .requested_at(created_at.clone())
            .expected_at(Some(day_offset(now, lead_days, 12)))
            .notes(validated.notes)
            .activity(vec![
                ActivityEntry::builder()
                    .id(activity_id)
                    .at(created_at)
                    .actor("You")
                    .title("Request created")
                    .detail(Some(detail))
                    .build(),
            ])
            .build();
        self.requests.insert(0, request);
        Ok(())
    }

    /// Moves a special order to its next status.
    pub fn advance_request(
        &mut self,
        id: &str,
        now: DateTime<Utc>,
        activity_id: String,
    ) -> Result<(), DomainError> {
        let request = self.request_mut(id)?;
        request.advance(now, activity_id)
    }

    /// Cancels a special order that is not ready, collected, or cancelled.
    pub fn cancel_request(
        &mut self,
        id: &str,
        now: DateTime<Utc>,
        activity_id: String,
    ) -> Result<(), DomainError> {
        let request = self.request_mut(id)?;
        request.cancel(now, activity_id)
    }

    /// Flips a backorder between active and resolved.
    pub fn toggle_backorder(&mut self, id: &str) -> Result<(), DomainError> {
        let backorder = self
            .backorders
            .iter_mut()
            .find(|b| b.id() == id)
            .ok_or_else(|| {
                DomainError::not_found("Backorder", id, format!("{id} was not found."))
            })?;
        backorder.toggle();
        Ok(())
    }

    fn request_mut(&mut self, id: &str) -> Result<&mut SpecialRequest, DomainError> {
        self.requests
            .iter_mut()
            .find(|r| r.id() == id)
            .ok_or_else(|| {
                DomainError::not_found("Special order", id, format!("{id} was not found."))
            })
    }

    fn next_request_code(&mut self) -> String {
        let number = self.counters.issue_request_number(
            self.requests
                .iter()
                .map(SpecialRequest::id)
                .map(String::as_str),
        );
        format!("SO-{number:04}")
    }

    fn next_customer_code(&mut self) -> String {
        let number = self
            .counters
            .issue_customer_number(self.customers.iter().map(Customer::id).map(String::as_str));
        format!("CUS-{number:04}")
    }
}

fn text_or(value: String, fallback: &str) -> String {
    if value.is_empty() {
        fallback.into()
    } else {
        value
    }
}

fn day_label(count: i64) -> &'static str {
    if count == 1 { "day" } else { "days" }
}
