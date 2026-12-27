use derive_getters::Getters;
use typed_builder::TypedBuilder;

/// Whether a supplier shortage is still active or has been resolved.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BackorderState {
    Active,
    Resolved,
}

impl BackorderState {
    pub fn toggled(self) -> Self {
        match self {
            Self::Active => Self::Resolved,
            Self::Resolved => Self::Active,
        }
    }
}

/// A supplier shortage that affects one or more special orders.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Backorder {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    medicine: String,
    #[builder(setter(into))]
    strength: String,
    #[builder(setter(into))]
    form: String,
    #[builder(setter(into))]
    supplier_id: String,
    state: BackorderState,
    #[builder(setter(into))]
    started_at: String,
    expected_at: Option<String>,
    affected_request_ids: Vec<String>,
    #[builder(setter(into))]
    note: String,
}

impl Backorder {
    /// Flips the shortage between active and resolved.
    pub fn toggle(&mut self) {
        self.state = self.state.toggled();
    }
}
