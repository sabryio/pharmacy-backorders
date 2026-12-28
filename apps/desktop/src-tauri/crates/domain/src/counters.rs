use derive_getters::Getters;
use typed_builder::TypedBuilder;

/// Monotonic counters used to issue new record codes.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Counters {
    request: i64,
    customer: i64,
}

impl Counters {
    /// Reserves the next special order number, skipping any existing higher code.
    pub(crate) fn issue_request_number<'a>(
        &mut self,
        existing_ids: impl Iterator<Item = &'a str>,
    ) -> i64 {
        issue_next(&mut self.request, "SO-", existing_ids)
    }

    /// Reserves the next customer number, skipping any existing higher code.
    pub(crate) fn issue_customer_number<'a>(
        &mut self,
        existing_ids: impl Iterator<Item = &'a str>,
    ) -> i64 {
        issue_next(&mut self.customer, "CUS-", existing_ids)
    }
}

fn issue_next<'a>(
    counter: &mut i64,
    prefix: &str,
    existing_ids: impl Iterator<Item = &'a str>,
) -> i64 {
    let mut highest = *counter - 1;
    for id in existing_ids {
        if let Some(suffix) = id.strip_prefix(prefix)
            && let Ok(value) = suffix.parse::<i64>()
            && value > highest
        {
            highest = value;
        }
    }
    let next = highest + 1;
    *counter = next + 1;
    next
}
