use pharmacy_application::ApplicationError;
use pharmacy_domain::DomainError;
use serde::Serialize;

/// The serialized error shape shared with the desktop frontend.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiError {
    code: String,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<ApiErrorData>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ApiErrorData {
    #[serde(skip_serializing_if = "Option::is_none")]
    entity: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

impl ApiError {
    fn not_found(entity: &str, id: &str, message: String) -> Self {
        Self {
            code: "NOT_FOUND".into(),
            message,
            data: Some(ApiErrorData {
                entity: Some(entity.into()),
                id: Some(id.into()),
                reason: None,
            }),
        }
    }

    fn invalid_state(reason: &str, message: &str) -> Self {
        Self {
            code: "INVALID_STATE".into(),
            message: message.into(),
            data: Some(ApiErrorData {
                entity: None,
                id: None,
                reason: Some(reason.into()),
            }),
        }
    }

    fn invalid_input(message: &str) -> Self {
        Self {
            code: "INVALID_INPUT".into(),
            message: message.into(),
            data: None,
        }
    }

    fn internal(message: String) -> Self {
        Self {
            code: "INTERNAL".into(),
            message,
            data: None,
        }
    }
}

impl From<ApplicationError> for ApiError {
    fn from(error: ApplicationError) -> Self {
        match error {
            ApplicationError::Domain(DomainError::NotFound {
                entity,
                id,
                message,
            }) => Self::not_found(entity, &id, message),
            ApplicationError::Domain(DomainError::InvalidState { reason, message }) => {
                Self::invalid_state(reason, message)
            }
            ApplicationError::Domain(DomainError::InvalidInput { message }) => {
                Self::invalid_input(message)
            }
            ApplicationError::Internal(message) => Self::internal(message),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn json(error: ApiError) -> serde_json::Value {
        serde_json::to_value(error).expect("error serializes")
    }

    #[test]
    fn serializes_domain_errors_with_coded_data() {
        let not_found = ApiError::from(ApplicationError::Domain(DomainError::not_found(
            "Supplier",
            "sup-missing",
            "The selected supplier was not found.",
        )));
        let value = json(not_found);
        assert_eq!(value["code"], "NOT_FOUND");
        assert_eq!(value["data"]["entity"], "Supplier");
        assert_eq!(value["data"]["id"], "sup-missing");
        assert!(value["data"].get("reason").is_none());

        let invalid_state = ApiError::from(ApplicationError::Domain(DomainError::invalid_state(
            "This request has no further status steps.",
            "This request cannot be advanced any further.",
        )));
        let value = json(invalid_state);
        assert_eq!(value["code"], "INVALID_STATE");
        assert!(value["data"].get("entity").is_none());
        assert_eq!(
            value["data"]["reason"],
            "This request has no further status steps."
        );

        let invalid_input = ApiError::from(ApplicationError::Domain(DomainError::invalid_input(
            "Choose a supplier.",
        )));
        let value = json(invalid_input);
        assert_eq!(value["code"], "INVALID_INPUT");
        assert_eq!(value["message"], "Choose a supplier.");
        assert!(value.get("data").is_none());

        let internal = ApiError::from(ApplicationError::internal("Could not save the workspace."));
        let value = json(internal);
        assert_eq!(value["code"], "INTERNAL");
        assert!(value.get("data").is_none());
    }
}
