use thiserror::Error;

/// A business rule failure raised by the domain.
#[derive(Clone, Debug, PartialEq, Eq, Error)]
pub enum DomainError {
    #[error("{message}")]
    NotFound {
        entity: &'static str,
        id: String,
        message: String,
    },
    #[error("{message}")]
    InvalidState {
        reason: &'static str,
        message: &'static str,
    },
    #[error("{message}")]
    InvalidInput { message: &'static str },
}

impl DomainError {
    pub fn not_found(
        entity: &'static str,
        id: impl Into<String>,
        message: impl Into<String>,
    ) -> Self {
        Self::NotFound {
            entity,
            id: id.into(),
            message: message.into(),
        }
    }

    pub fn invalid_state(reason: &'static str, message: &'static str) -> Self {
        Self::InvalidState { reason, message }
    }

    pub fn invalid_input(message: &'static str) -> Self {
        Self::InvalidInput { message }
    }
}
