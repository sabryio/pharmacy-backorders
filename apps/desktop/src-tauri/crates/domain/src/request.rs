use chrono::{DateTime, Utc};
use derive_getters::Getters;
use typed_builder::TypedBuilder;

use crate::activity::ActivityEntry;
use crate::customer::CustomerSelection;
use crate::error::DomainError;
use crate::timestamp::format_iso;

/// The lifecycle of a special order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RequestStatus {
    Requested,
    Confirmed,
    Ordered,
    InTransit,
    Ready,
    Collected,
    Cancelled,
}

impl RequestStatus {
    /// The next status in the fulfillment flow, or `None` when no step remains.
    pub fn next(self) -> Option<Self> {
        match self {
            Self::Requested => Some(Self::Confirmed),
            Self::Confirmed => Some(Self::Ordered),
            Self::Ordered => Some(Self::InTransit),
            Self::InTransit => Some(Self::Ready),
            Self::Ready => Some(Self::Collected),
            Self::Collected | Self::Cancelled => None,
        }
    }

    /// Whether a request in this status may still be cancelled.
    pub fn can_cancel(self) -> bool {
        !matches!(self, Self::Ready | Self::Collected | Self::Cancelled)
    }
}

/// How quickly the pharmacy needs a special order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RequestPriority {
    Routine,
    Urgent,
}

impl RequestPriority {
    /// Urgent orders take one day off the supplier lead time, to a minimum of one day.
    pub fn adjusted_lead_days(self, lead_time_days: i64) -> i64 {
        let adjustment = match self {
            Self::Urgent => 1,
            Self::Routine => 0,
        };
        (lead_time_days - adjustment).max(1)
    }
}

/// A customer special order held in the workspace.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct SpecialRequest {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    medicine: String,
    #[builder(setter(into))]
    strength: String,
    #[builder(setter(into))]
    form: String,
    quantity: i64,
    #[builder(setter(into))]
    customer_id: String,
    #[builder(setter(into))]
    supplier_id: String,
    status: RequestStatus,
    priority: RequestPriority,
    #[builder(setter(into))]
    requested_at: String,
    expected_at: Option<String>,
    #[builder(setter(into))]
    notes: String,
    activity: Vec<ActivityEntry>,
}

impl SpecialRequest {
    /// Moves the request to its next status and records the change in its activity trail.
    pub fn advance(&mut self, now: DateTime<Utc>, activity_id: String) -> Result<(), DomainError> {
        let next = self.status.next().ok_or_else(|| {
            DomainError::invalid_state(
                "This request has no further status steps.",
                "This request cannot be advanced any further.",
            )
        })?;
        let (title, detail) = advance_copy(next);
        self.status = next;
        self.activity.push(
            ActivityEntry::builder()
                .id(activity_id)
                .at(format_iso(now))
                .actor("You")
                .title(title)
                .detail(Some(detail.into()))
                .build(),
        );
        Ok(())
    }

    /// Cancels the request when its status still allows cancellation.
    pub fn cancel(&mut self, now: DateTime<Utc>, activity_id: String) -> Result<(), DomainError> {
        if !self.status.can_cancel() {
            return Err(DomainError::invalid_state(
                "Ready, collected, or cancelled requests cannot be cancelled.",
                "This request cannot be cancelled at this stage.",
            ));
        }
        self.status = RequestStatus::Cancelled;
        self.activity.push(
            ActivityEntry::builder()
                .id(activity_id)
                .at(format_iso(now))
                .actor("You")
                .title("Cancelled")
                .detail(Some("Request cancelled by the pharmacy team.".into()))
                .build(),
        );
        Ok(())
    }
}

/// Raw details for a new special order before validation.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct NewRequest {
    #[builder(setter(into))]
    medicine: String,
    #[builder(setter(into))]
    strength: String,
    #[builder(setter(into))]
    form: String,
    quantity: i64,
    customer: CustomerSelection,
    #[builder(setter(into))]
    supplier_id: String,
    priority: RequestPriority,
    #[builder(setter(into))]
    notes: String,
}

impl NewRequest {
    /// Validates order fields shared by both customer branches.
    ///
    /// Customer validation for the existing branch happens here. New customer
    /// validation and ID issuance happen in `Workspace::create_request` because
    /// they need the existing customer list.
    pub(crate) fn validate(&self) -> Result<ValidatedRequest, DomainError> {
        let medicine = self.medicine.trim().to_owned();
        if medicine.is_empty() {
            return Err(DomainError::invalid_input(
                "Enter the medicine or product name.",
            ));
        }
        if medicine.chars().count() > 80 {
            return Err(DomainError::invalid_input(
                "Keep the medicine name under 80 characters.",
            ));
        }

        let strength = self.strength.trim().to_owned();
        if strength.chars().count() > 40 {
            return Err(DomainError::invalid_input(
                "Keep the strength under 40 characters.",
            ));
        }

        let form = self.form.trim().to_owned();
        if form.chars().count() > 40 {
            return Err(DomainError::invalid_input(
                "Keep the form under 40 characters.",
            ));
        }

        if self.quantity < 1 {
            return Err(DomainError::invalid_input(
                "Enter a whole number of 1 or more.",
            ));
        }
        if self.quantity > 99 {
            return Err(DomainError::invalid_input(
                "Enter a quantity of 99 or less.",
            ));
        }

        // Existing branch: trim and validate the ID here.
        // New branch: defer to Workspace::create_request; pass empty sentinel.
        let existing_customer_id = match &self.customer {
            CustomerSelection::Existing { customer_id } => {
                let trimmed = customer_id.trim().to_owned();
                if trimmed.is_empty() {
                    return Err(DomainError::invalid_input("Choose a customer."));
                }
                Some(trimmed)
            }
            CustomerSelection::New { .. } => None,
        };

        if self.supplier_id.is_empty() {
            return Err(DomainError::invalid_input("Choose a supplier."));
        }

        let notes = self.notes.trim().to_owned();
        if notes.chars().count() > 400 {
            return Err(DomainError::invalid_input(
                "Keep the notes under 400 characters.",
            ));
        }

        Ok(ValidatedRequest {
            medicine,
            strength,
            form,
            quantity: self.quantity,
            existing_customer_id,
            supplier_id: self.supplier_id.clone(),
            priority: self.priority,
            notes,
        })
    }
}

pub(crate) struct ValidatedRequest {
    pub(crate) medicine: String,
    pub(crate) strength: String,
    pub(crate) form: String,
    pub(crate) quantity: i64,
    /// `Some` for the existing branch; `None` for the new branch.
    pub(crate) existing_customer_id: Option<String>,
    pub(crate) supplier_id: String,
    pub(crate) priority: RequestPriority,
    pub(crate) notes: String,
}

fn advance_copy(next: RequestStatus) -> (&'static str, &'static str) {
    match next {
        RequestStatus::Confirmed => (
            "Supplier confirmed",
            "Supplier confirmed stock and the dispatch window.",
        ),
        RequestStatus::Ordered => ("Ordered", "Purchase order sent to the supplier."),
        RequestStatus::InTransit => ("In transit", "Supplier dispatched the item for delivery."),
        RequestStatus::Ready => (
            "Ready for pickup",
            "Customer notified that the item is ready to collect.",
        ),
        RequestStatus::Collected => (
            "Collected",
            "Handed to the customer and the pickup log was signed.",
        ),
        _ => ("Status updated", "Request status was updated."),
    }
}
