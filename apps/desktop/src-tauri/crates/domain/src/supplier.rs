use derive_getters::Getters;
use typed_builder::TypedBuilder;

use crate::RequestPriority;

/// A supplier that fulfills special orders for the pharmacy.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Supplier {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    name: String,
    #[builder(setter(into))]
    contact_name: String,
    #[builder(setter(into))]
    phone: String,
    #[builder(setter(into))]
    email: String,
    lead_time_days: i64,
}

impl Supplier {
    /// The delivery lead time after the priority adjustment, never below one day.
    pub fn lead_days_for(&self, priority: RequestPriority) -> i64 {
        priority.adjusted_lead_days(*self.lead_time_days())
    }
}
