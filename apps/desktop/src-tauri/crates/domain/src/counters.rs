use derive_getters::Getters;
use typed_builder::TypedBuilder;

/// Monotonic counters used to issue new record codes.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Counters {
    request: i64,
}

impl Counters {
    /// Reserves the next special order number, skipping any existing higher code.
    pub(crate) fn issue_request_number<'a>(
        &mut self,
        existing_ids: impl Iterator<Item = &'a str>,
    ) -> i64 {
        let mut highest = self.request - 1;
        for id in existing_ids {
            if let Some(value) = id
                .split('-')
                .nth(1)
                .and_then(|part| part.parse::<i64>().ok())
                && value > highest
            {
                highest = value;
            }
        }
        let next = highest + 1;
        self.request = next + 1;
        next
    }
}
