use chrono::{DateTime, Utc};
use derive_getters::Getters;
use typed_builder::TypedBuilder;

use crate::activity::ActivityEntry;
use crate::backorder::Backorder;
use crate::counters::Counters;
use crate::error::DomainError;
use crate::request::{NewRequest, RequestStatus, SpecialRequest};
use crate::supplier::Supplier;
use crate::timestamp::{day_offset, format_iso};

/// The workspace data file schema this domain model reads and writes.
pub const SCHEMA_VERSION: u8 = 1;

/// The pharmacy workspace aggregate.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Workspace {
    #[builder(default = SCHEMA_VERSION)]
    schema_version: u8,
    #[builder(setter(into))]
    updated_at: String,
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

    /// Validates the details, finds the supplier, and adds a new special order.
    pub fn create_request(
        &mut self,
        input: NewRequest,
        now: DateTime<Utc>,
        activity_id: String,
    ) -> Result<(), DomainError> {
        let input = input.validate()?;
        let supplier = self
            .suppliers
            .iter()
            .find(|supplier| supplier.id() == &input.supplier_id)
            .cloned()
            .ok_or_else(|| {
                DomainError::not_found(
                    "Supplier",
                    input.supplier_id.clone(),
                    "The selected supplier was not found.",
                )
            })?;

        let created_at = format_iso(now);
        let lead_days = supplier.lead_days_for(input.priority);
        let id = self.next_request_code();
        let detail = format!(
            "Logged with {}. Supplier lead time is {} {}.",
            supplier.name(),
            supplier.lead_time_days(),
            day_label(*supplier.lead_time_days())
        );

        let request = SpecialRequest::builder()
            .id(id)
            .medicine(input.medicine)
            .strength(text_or(input.strength, "Standard"))
            .form(text_or(input.form, "Item"))
            .quantity(input.quantity)
            .customer_name(input.customer_name)
            .customer_phone(input.customer_phone)
            .supplier_id(supplier.id().clone())
            .status(RequestStatus::Requested)
            .priority(input.priority)
            .requested_at(created_at.clone())
            .expected_at(Some(day_offset(now, lead_days, 12)))
            .notes(input.notes)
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
            .find(|backorder| backorder.id() == id)
            .ok_or_else(|| {
                DomainError::not_found("Backorder", id, format!("{id} was not found."))
            })?;
        backorder.toggle();
        Ok(())
    }

    fn request_mut(&mut self, id: &str) -> Result<&mut SpecialRequest, DomainError> {
        self.requests
            .iter_mut()
            .find(|request| request.id() == id)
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
