use derive_getters::Getters;
use typed_builder::TypedBuilder;

/// One entry in the activity trail of a special order.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct ActivityEntry {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    at: String,
    #[builder(setter(into))]
    actor: String,
    #[builder(setter(into))]
    title: String,
    detail: Option<String>,
}
