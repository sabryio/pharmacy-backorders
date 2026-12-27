use pharmacy_domain::DomainError;
use thiserror::Error;

/// A failure from an application use case, either a business rule or an adapter.
#[derive(Clone, Debug, PartialEq, Eq, Error)]
pub enum ApplicationError {
    #[error(transparent)]
    Domain(#[from] DomainError),
    #[error("{0}")]
    Internal(String),
}

impl ApplicationError {
    pub fn internal(message: impl Into<String>) -> Self {
        Self::Internal(message.into())
    }
}
