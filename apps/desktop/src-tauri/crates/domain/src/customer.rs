use derive_getters::Getters;
use typed_builder::TypedBuilder;

/// A customer whose orders are tracked by the pharmacy.
#[derive(Clone, Debug, PartialEq, Eq, TypedBuilder, Getters)]
pub struct Customer {
    #[builder(setter(into))]
    id: String,
    #[builder(setter(into))]
    name: String,
    #[builder(setter(into))]
    phone: String,
    #[builder(setter(into))]
    address: String,
}

impl Customer {
    /// The key used to match this customer's name against submitted input.
    pub(crate) fn name_key(&self) -> String {
        name_match_key(self.name())
    }

    /// The key used to match this customer's phone against submitted input.
    pub(crate) fn phone_key(&self) -> String {
        phone_match_key(self.phone())
    }
}

/// Input for linking a new order to a customer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CustomerSelection {
    Existing {
        customer_id: String,
    },
    New {
        name: String,
        phone: String,
        address: String,
    },
}

/// Normalized, validated values for a new customer ready for storage.
pub(crate) struct ValidatedNewCustomer {
    pub(crate) name: String,
    pub(crate) phone: String,
    pub(crate) address: String,
}

impl CustomerSelection {
    /// Validates the new customer branch, returning normalized values.
    ///
    /// Returns `Ok(None)` for the existing branch.
    pub(crate) fn validate_new(&self) -> Result<Option<ValidatedNewCustomer>, crate::DomainError> {
        let (name_raw, phone_raw, address_raw) = match self {
            Self::Existing { .. } => return Ok(None),
            Self::New {
                name,
                phone,
                address,
            } => (name, phone, address),
        };

        let name = collapse_whitespace(name_raw.trim());
        if name.is_empty() {
            return Err(crate::DomainError::invalid_input(
                "Enter the customer name.",
            ));
        }
        if name.chars().count() > 80 {
            return Err(crate::DomainError::invalid_input(
                "Keep the customer name under 80 characters.",
            ));
        }

        let phone = phone_raw.trim().to_owned();
        if phone.is_empty() {
            return Err(crate::DomainError::invalid_input(
                "Enter the customer phone number.",
            ));
        }
        if phone.chars().count() > 40 {
            return Err(crate::DomainError::invalid_input(
                "Keep the phone number under 40 characters.",
            ));
        }
        if !phone.chars().any(|c| c.is_ascii_digit()) {
            return Err(crate::DomainError::invalid_input(
                "Enter a phone number that includes digits.",
            ));
        }

        let address = address_raw.trim().to_owned();
        if address.chars().count() > 200 {
            return Err(crate::DomainError::invalid_input(
                "Keep the address under 200 characters.",
            ));
        }

        Ok(Some(ValidatedNewCustomer {
            name,
            phone,
            address,
        }))
    }
}

/// Finds the first customer in `customers` whose name and phone keys match
/// the keys derived from `name` and `phone`. Returns `None` when no match.
pub(crate) fn find_matching_customer<'a>(
    customers: &'a [Customer],
    name: &str,
    phone: &str,
) -> Option<&'a Customer> {
    let submitted_name_key = name_match_key(name);
    let submitted_phone_key = phone_match_key(phone);
    customers.iter().find(|customer| {
        customer.name_key() == submitted_name_key && customer.phone_key() == submitted_phone_key
    })
}

/// Name match key: trim, collapse whitespace, then lowercase with Unicode lowercasing.
pub(crate) fn name_match_key(name: &str) -> String {
    collapse_whitespace(name.trim()).to_lowercase()
}

/// Phone match key: keep only ASCII digits.
pub(crate) fn phone_match_key(phone: &str) -> String {
    phone.chars().filter(|c| c.is_ascii_digit()).collect()
}

/// Trims and collapses consecutive whitespace runs to a single space.
pub fn collapse_whitespace(s: &str) -> String {
    let mut result = String::with_capacity(s.len());
    let mut last_was_space = false;
    for ch in s.chars() {
        if ch.is_whitespace() {
            if !last_was_space && !result.is_empty() {
                result.push(' ');
            }
            last_was_space = true;
        } else {
            result.push(ch);
            last_was_space = false;
        }
    }
    result
}
