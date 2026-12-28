use chrono::{DateTime, Utc};
use pharmacy_domain::{
    ActivityEntry, Backorder, BackorderState, Counters, Customer, CustomerSelection, DomainError,
    NewRequest, RequestPriority, RequestStatus, SCHEMA_VERSION, SpecialRequest, Supplier,
    Workspace, day_offset, format_iso,
};

fn now() -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000, 0).expect("valid timestamp")
}

fn supplier(id: &str, name: &str, lead_time_days: i64) -> Supplier {
    Supplier::builder()
        .id(id)
        .name(name)
        .contact_name("Contact")
        .phone("+1 (555) 000 0000")
        .email("desk@example.test")
        .lead_time_days(lead_time_days)
        .build()
}

fn customer(id: &str, name: &str, phone: &str, address: &str) -> Customer {
    Customer::builder()
        .id(id)
        .name(name)
        .phone(phone)
        .address(address)
        .build()
}

fn customers() -> Vec<Customer> {
    vec![
        customer(
            "CUS-0001",
            "Maya Thompson",
            "+1 (555) 013 4471",
            "47 Elm Street",
        ),
        customer(
            "CUS-0002",
            "Sofia Nguyen",
            "+1 (555) 011 7742",
            "31 Oak Court",
        ),
    ]
}

fn workspace() -> Workspace {
    Workspace::builder()
        .updated_at("2026-01-01T00:00:00Z")
        .customers(customers())
        .suppliers(vec![
            supplier("sup-medline", "MedLine Distribution", 2),
            supplier("sup-cedar", "Cedar Direct", 1),
        ])
        .requests(vec![])
        .backorders(vec![])
        .counters(Counters::builder().request(2049).customer(10).build())
        .build()
}

#[allow(clippy::too_many_arguments)]
fn request(
    medicine: &str,
    strength: &str,
    form: &str,
    quantity: i64,
    customer_id: &str,
    supplier_id: &str,
    priority: RequestPriority,
    notes: &str,
) -> NewRequest {
    NewRequest::builder()
        .medicine(medicine)
        .strength(strength)
        .form(form)
        .quantity(quantity)
        .customer(CustomerSelection::Existing {
            customer_id: customer_id.into(),
        })
        .supplier_id(supplier_id)
        .priority(priority)
        .notes(notes)
        .build()
}

fn valid_request() -> NewRequest {
    request(
        "Amoxicillin",
        "500 mg",
        "Capsules",
        1,
        "CUS-0001",
        "sup-medline",
        RequestPriority::Routine,
        "Patient note",
    )
}

fn request_with_id(id: &str) -> SpecialRequest {
    SpecialRequest::builder()
        .id(id)
        .medicine("Existing")
        .strength("1 mg")
        .form("Tablet")
        .quantity(1)
        .customer_id("CUS-0001")
        .supplier_id("sup-medline")
        .status(RequestStatus::Requested)
        .priority(RequestPriority::Routine)
        .requested_at("2026-01-01T00:00:00Z")
        .expected_at(None)
        .notes("")
        .activity(vec![])
        .build()
}

fn backorder(id: &str, state: BackorderState) -> Backorder {
    Backorder::builder()
        .id(id)
        .medicine("Ozempic")
        .strength("0.5 mg")
        .form("Pre-filled pen")
        .supplier_id("sup-medline")
        .state(state)
        .started_at("2026-01-01T09:00:00Z")
        .expected_at(Some("2026-01-10T12:00:00Z".into()))
        .affected_request_ids(vec!["SO-2049".into()])
        .note("Shortage note")
        .build()
}

#[test]
fn models_expose_values_through_getters() {
    let supplier = supplier("sup-medline", "MedLine Distribution", 2);
    assert_eq!(supplier.id(), "sup-medline");
    assert_eq!(supplier.name(), "MedLine Distribution");
    assert_eq!(supplier.contact_name(), "Contact");
    assert_eq!(supplier.phone(), "+1 (555) 000 0000");
    assert_eq!(supplier.email(), "desk@example.test");
    assert_eq!(*supplier.lead_time_days(), 2);
    assert_eq!(supplier.lead_days_for(RequestPriority::Routine), 2);
    assert_eq!(supplier.lead_days_for(RequestPriority::Urgent), 1);

    let customer = customer(
        "CUS-0001",
        "Maya Thompson",
        "+1 (555) 013 4471",
        "47 Elm Street",
    );
    assert_eq!(customer.id(), "CUS-0001");
    assert_eq!(customer.name(), "Maya Thompson");
    assert_eq!(customer.phone(), "+1 (555) 013 4471");
    assert_eq!(customer.address(), "47 Elm Street");

    let request = valid_request();
    assert_eq!(request.medicine(), "Amoxicillin");
    assert_eq!(request.strength(), "500 mg");
    assert_eq!(request.form(), "Capsules");
    assert_eq!(*request.quantity(), 1);
    assert_eq!(
        request.customer(),
        &CustomerSelection::Existing {
            customer_id: "CUS-0001".into(),
        }
    );
    assert_eq!(request.supplier_id(), "sup-medline");
    assert_eq!(*request.priority(), RequestPriority::Routine);
    assert_eq!(request.notes(), "Patient note");

    let entry = ActivityEntry::builder()
        .id("act-1")
        .at("2026-01-01T00:00:00Z")
        .actor("You")
        .title("Note")
        .detail(Some("Detail".into()))
        .build();
    assert_eq!(entry.id(), "act-1");
    assert_eq!(entry.at(), "2026-01-01T00:00:00Z");
    assert_eq!(entry.actor(), "You");
    assert_eq!(entry.title(), "Note");
    assert_eq!(entry.detail().as_deref(), Some("Detail"));

    assert_eq!(*workspace().schema_version(), SCHEMA_VERSION);
}

#[test]
fn create_request_trims_fields_and_uses_defaults() {
    let mut workspace = workspace();
    let input = request(
        "  Amoxicillin  ",
        "   ",
        "",
        2,
        "  CUS-0001  ",
        "sup-medline",
        RequestPriority::Urgent,
        "  Patient note  ",
    );
    workspace
        .create_request(input, now(), "act-1".into())
        .expect("request is valid");

    assert_eq!(workspace.requests().len(), 1);
    let created = &workspace.requests()[0];
    assert_eq!(created.id(), "SO-2049");
    assert_eq!(created.medicine(), "Amoxicillin");
    assert_eq!(created.strength(), "Standard");
    assert_eq!(created.form(), "Item");
    assert_eq!(*created.quantity(), 2);
    assert_eq!(created.customer_id(), "CUS-0001");
    assert_eq!(created.supplier_id(), "sup-medline");
    assert_eq!(*created.status(), RequestStatus::Requested);
    assert_eq!(*created.priority(), RequestPriority::Urgent);
    assert_eq!(created.requested_at().as_str(), format_iso(now()));
    assert_eq!(
        created.expected_at().as_deref(),
        Some(day_offset(now(), 1, 12).as_str())
    );
    assert_eq!(created.notes(), "Patient note");
    assert_eq!(created.activity().len(), 1);

    let entry = &created.activity()[0];
    assert_eq!(entry.id(), "act-1");
    assert_eq!(entry.at().as_str(), format_iso(now()));
    assert_eq!(entry.actor(), "You");
    assert_eq!(entry.title(), "Request created");
    assert_eq!(
        entry.detail().as_deref(),
        Some("Logged with MedLine Distribution. Supplier lead time is 2 days.")
    );
    assert_eq!(*workspace.counters().request(), 2050);
    assert_eq!(*workspace.counters().customer(), 10);
    assert_eq!(workspace.customers(), &customers());
    assert_eq!(workspace.updated_at(), "2026-01-01T00:00:00Z");
}

#[test]
fn create_request_keeps_one_day_lead_time_for_routine_and_urgent() {
    let mut routine = workspace();
    let input = request(
        "Creon",
        "10,000 units",
        "Capsules",
        1,
        "CUS-0002",
        "sup-cedar",
        RequestPriority::Routine,
        "",
    );
    routine
        .create_request(input, now(), "act-routine".into())
        .expect("request is valid");
    let created = &routine.requests()[0];
    assert_eq!(
        created.expected_at().as_deref(),
        Some(day_offset(now(), 1, 12).as_str())
    );
    assert_eq!(
        created.activity()[0].detail().as_deref(),
        Some("Logged with Cedar Direct. Supplier lead time is 1 day.")
    );

    let mut urgent = workspace();
    let input = request(
        "Creon",
        "10,000 units",
        "Capsules",
        1,
        "CUS-0002",
        "sup-cedar",
        RequestPriority::Urgent,
        "",
    );
    urgent
        .create_request(input, now(), "act-urgent".into())
        .expect("request is valid");
    assert_eq!(
        urgent.requests()[0].expected_at().as_deref(),
        Some(day_offset(now(), 1, 12).as_str())
    );
}

fn assert_invalid_input(mut workspace: Workspace, input: NewRequest, expected: &'static str) {
    let error = workspace
        .create_request(input, now(), "act-invalid".into())
        .expect_err("request should be rejected");
    assert_eq!(
        error,
        DomainError::InvalidInput { message: expected },
        "unexpected error for {expected}"
    );
    assert!(workspace.requests().is_empty());
    assert_eq!(*workspace.counters().request(), 2049);
    assert_eq!(*workspace.counters().customer(), 10);
    assert_eq!(workspace.customers(), &customers());
    assert_eq!(workspace.updated_at(), "2026-01-01T00:00:00Z");
}

#[test]
fn create_request_rejects_invalid_input() {
    assert_invalid_input(
        workspace(),
        request(
            "",
            "500 mg",
            "Capsules",
            1,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Enter the medicine or product name.",
    );
    assert_invalid_input(
        workspace(),
        request(
            &"a".repeat(81),
            "500 mg",
            "Capsules",
            1,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Keep the medicine name under 80 characters.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            &"a".repeat(41),
            "Capsules",
            1,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Keep the strength under 40 characters.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            &"a".repeat(41),
            1,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Keep the form under 40 characters.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            0,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Enter a whole number of 1 or more.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            100,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Enter a quantity of 99 or less.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            1,
            "",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Choose a customer.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            1,
            "   ",
            "sup-medline",
            RequestPriority::Routine,
            "",
        ),
        "Choose a customer.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            1,
            "CUS-0001",
            "",
            RequestPriority::Routine,
            "",
        ),
        "Choose a supplier.",
    );
    assert_invalid_input(
        workspace(),
        request(
            "Amoxicillin",
            "500 mg",
            "Capsules",
            1,
            "CUS-0001",
            "sup-medline",
            RequestPriority::Routine,
            &"a".repeat(401),
        ),
        "Keep the notes under 400 characters.",
    );
}

#[test]
fn create_request_reports_missing_supplier() {
    let mut workspace = workspace();
    let input = request(
        "Amoxicillin",
        "500 mg",
        "Capsules",
        1,
        "CUS-0001",
        "sup-missing",
        RequestPriority::Routine,
        "",
    );
    let error = workspace
        .create_request(input, now(), "act-missing".into())
        .expect_err("supplier is missing");
    assert_eq!(
        error,
        DomainError::NotFound {
            entity: "Supplier",
            id: "sup-missing".into(),
            message: "The selected supplier was not found.".into(),
        }
    );
    assert!(workspace.requests().is_empty());
    assert_eq!(*workspace.counters().request(), 2049);
}

#[test]
fn create_request_reports_missing_customer() {
    let mut workspace = workspace();
    let input = request(
        "Amoxicillin",
        "500 mg",
        "Capsules",
        1,
        "  CUS-9999  ",
        "sup-medline",
        RequestPriority::Routine,
        "",
    );
    let error = workspace
        .create_request(input, now(), "act-missing".into())
        .expect_err("customer is missing");
    assert_eq!(
        error,
        DomainError::NotFound {
            entity: "Customer",
            id: "CUS-9999".into(),
            message: "The selected customer was not found.".into(),
        }
    );
    assert!(workspace.requests().is_empty());
    assert_eq!(*workspace.counters().request(), 2049);
    assert_eq!(*workspace.counters().customer(), 10);
    assert_eq!(workspace.customers(), &customers());
}

#[test]
fn create_request_keeps_customer_row_and_counter_unchanged() {
    let mut workspace = workspace();
    workspace
        .create_request(valid_request(), now(), "act-1".into())
        .expect("request is valid");
    assert_eq!(workspace.customers(), &customers());
    assert_eq!(*workspace.counters().customer(), 10);
}

#[test]
fn request_codes_skip_existing_higher_numbers() {
    let mut workspace = Workspace::builder()
        .updated_at("2026-01-01T00:00:00Z")
        .customers(customers())
        .suppliers(vec![supplier("sup-medline", "MedLine Distribution", 2)])
        .requests(vec![request_with_id("SO-2060")])
        .backorders(vec![])
        .counters(Counters::builder().request(2049).customer(10).build())
        .build();

    workspace
        .create_request(valid_request(), now(), "act-1".into())
        .expect("request is valid");
    assert_eq!(workspace.requests()[0].id(), "SO-2061");
    assert_eq!(workspace.requests()[1].id(), "SO-2060");
    assert_eq!(*workspace.counters().request(), 2062);
}

#[test]
fn advance_request_walks_status_flow_and_rejects_terminal_steps() {
    let mut workspace = workspace();
    workspace
        .create_request(valid_request(), now(), "act-created".into())
        .expect("request is valid");

    let steps = [
        (
            RequestStatus::Confirmed,
            "Supplier confirmed",
            "Supplier confirmed stock and the dispatch window.",
        ),
        (
            RequestStatus::Ordered,
            "Ordered",
            "Purchase order sent to the supplier.",
        ),
        (
            RequestStatus::InTransit,
            "In transit",
            "Supplier dispatched the item for delivery.",
        ),
        (
            RequestStatus::Ready,
            "Ready for pickup",
            "Customer notified that the item is ready to collect.",
        ),
        (
            RequestStatus::Collected,
            "Collected",
            "Handed to the customer and the pickup log was signed.",
        ),
    ];

    for (index, (status, title, detail)) in steps.iter().enumerate() {
        let activity_id = format!("act-step-{index}");
        workspace
            .advance_request("SO-2049", now(), activity_id.clone())
            .expect("status advances");
        let request = &workspace.requests()[0];
        assert_eq!(request.status(), status);
        assert_eq!(request.activity().len(), index + 2);
        let entry = request.activity().last().expect("activity entry");
        assert_eq!(entry.id(), &activity_id);
        assert_eq!(entry.at().as_str(), format_iso(now()));
        assert_eq!(entry.actor(), "You");
        assert_eq!(entry.title(), *title);
        assert_eq!(entry.detail().as_deref(), Some(*detail));
    }

    let error = workspace
        .advance_request("SO-2049", now(), "act-extra".into())
        .expect_err("collected request cannot advance");
    assert_eq!(
        error,
        DomainError::InvalidState {
            reason: "This request has no further status steps.",
            message: "This request cannot be advanced any further.",
        }
    );
    assert_eq!(*workspace.requests()[0].status(), RequestStatus::Collected);
    assert_eq!(workspace.requests()[0].activity().len(), 6);
}

#[test]
fn cancel_request_allows_open_requests_and_rejects_late_stages() {
    let mut open_workspace = workspace();
    open_workspace
        .create_request(valid_request(), now(), "act-created".into())
        .expect("request is valid");

    open_workspace
        .cancel_request("SO-2049", now(), "act-cancel".into())
        .expect("requested request can be cancelled");
    let request = &open_workspace.requests()[0];
    assert_eq!(*request.status(), RequestStatus::Cancelled);
    let entry = request.activity().last().expect("activity entry");
    assert_eq!(entry.title(), "Cancelled");
    assert_eq!(
        entry.detail().as_deref(),
        Some("Request cancelled by the pharmacy team.")
    );

    let error = open_workspace
        .cancel_request("SO-2049", now(), "act-cancel-again".into())
        .expect_err("cancelled request cannot be cancelled");
    assert_eq!(
        error,
        DomainError::InvalidState {
            reason: "Ready, collected, or cancelled requests cannot be cancelled.",
            message: "This request cannot be cancelled at this stage.",
        }
    );
    assert_eq!(open_workspace.requests()[0].activity().len(), 2);

    let mut ready_workspace = workspace();
    ready_workspace
        .create_request(valid_request(), now(), "act-created".into())
        .expect("request is valid");
    for index in 0..4 {
        ready_workspace
            .advance_request("SO-2049", now(), format!("act-step-{index}"))
            .expect("status advances");
    }
    assert_eq!(
        *ready_workspace.requests()[0].status(),
        RequestStatus::Ready
    );
    let error = ready_workspace
        .cancel_request("SO-2049", now(), "act-cancel".into())
        .expect_err("ready request cannot be cancelled");
    assert_eq!(
        error,
        DomainError::InvalidState {
            reason: "Ready, collected, or cancelled requests cannot be cancelled.",
            message: "This request cannot be cancelled at this stage.",
        }
    );
    assert_eq!(
        *ready_workspace.requests()[0].status(),
        RequestStatus::Ready
    );
}

#[test]
fn missing_requests_report_not_found() {
    let mut workspace = workspace();
    let expected = DomainError::NotFound {
        entity: "Special order",
        id: "SO-9999".into(),
        message: "SO-9999 was not found.".into(),
    };
    assert_eq!(
        workspace
            .advance_request("SO-9999", now(), "act-1".into())
            .expect_err("request is missing"),
        expected
    );
    assert_eq!(
        workspace
            .cancel_request("SO-9999", now(), "act-1".into())
            .expect_err("request is missing"),
        expected
    );
}

#[test]
fn toggle_backorder_flips_state_and_reports_missing() {
    let mut workspace = Workspace::builder()
        .updated_at("2026-01-01T00:00:00Z")
        .customers(customers())
        .suppliers(vec![supplier("sup-medline", "MedLine Distribution", 2)])
        .requests(vec![])
        .backorders(vec![backorder("BO-302", BackorderState::Active)])
        .counters(Counters::builder().request(2049).customer(10).build())
        .build();

    assert_eq!(*workspace.backorders()[0].state(), BackorderState::Active);
    workspace
        .toggle_backorder("BO-302")
        .expect("backorder exists");
    assert_eq!(*workspace.backorders()[0].state(), BackorderState::Resolved);
    assert_eq!(workspace.backorders()[0].id(), "BO-302");
    assert_eq!(workspace.backorders()[0].note(), "Shortage note");
    assert_eq!(
        workspace.backorders()[0].affected_request_ids(),
        &vec!["SO-2049".to_string()]
    );

    workspace
        .toggle_backorder("BO-302")
        .expect("backorder exists");
    assert_eq!(*workspace.backorders()[0].state(), BackorderState::Active);

    let error = workspace
        .toggle_backorder("BO-999")
        .expect_err("backorder is missing");
    assert_eq!(
        error,
        DomainError::NotFound {
            entity: "Backorder",
            id: "BO-999".into(),
            message: "BO-999 was not found.".into(),
        }
    );
}

#[test]
fn touch_updates_the_timestamp() {
    let mut workspace = workspace();
    workspace.touch(now());
    assert_eq!(workspace.updated_at().as_str(), format_iso(now()));
}

fn new_customer_request(name: &str, phone: &str, address: &str) -> NewRequest {
    NewRequest::builder()
        .medicine("Amoxicillin")
        .strength("500 mg")
        .form("Capsules")
        .quantity(1)
        .customer(CustomerSelection::New {
            name: name.into(),
            phone: phone.into(),
            address: address.into(),
        })
        .supplier_id("sup-medline")
        .priority(RequestPriority::Routine)
        .notes("")
        .build()
}

#[test]
fn new_customer_matches_existing_by_case_insensitive_name_and_ascii_digits_in_phone() {
    let workspace = workspace();

    // Maya Thompson: name key "maya thompson", phone key "15550134471"
    let cases = [
        ("maya thompson", "+1 (555) 013 4471"),  // exact keys
        ("MAYA THOMPSON", "15550134471"),        // uppercase, digits only
        ("Maya  Thompson", "+1-555-013-4471"),   // double space, different punctuation
        ("  Maya Thompson  ", "1 555 013 4471"), // surrounding whitespace
    ];

    for (name, phone) in &cases {
        let mut ws = workspace.clone();
        ws.create_request(
            new_customer_request(name, phone, "Some address"),
            now(),
            "act-1".into(),
        )
        .expect("creation succeeds");

        assert_eq!(
            ws.customers().len(),
            2,
            "no new customer for input ({name}, {phone})"
        );
        assert_eq!(ws.requests()[0].customer_id(), "CUS-0001");
        assert_eq!(
            *ws.counters().customer(),
            10,
            "counter unchanged for ({name}, {phone})"
        );
        assert_eq!(
            ws.customers()[0].address(),
            "47 Elm Street",
            "address unchanged for ({name}, {phone})"
        );
    }
}

#[test]
fn new_customer_reuse_uses_first_match_in_list_order() {
    // Seed two customers with the same name and phone keys to verify list-order preference.
    let mut ws = Workspace::builder()
        .updated_at("2026-01-01T00:00:00Z")
        .customers(vec![
            customer(
                "CUS-0001",
                "Maya Thompson",
                "+1 (555) 013 4471",
                "First address",
            ),
            customer("CUS-0002", "maya thompson", "15550134471", "Second address"),
        ])
        .suppliers(vec![supplier("sup-medline", "MedLine Distribution", 2)])
        .requests(vec![])
        .backorders(vec![])
        .counters(Counters::builder().request(2049).customer(10).build())
        .build();

    ws.create_request(
        new_customer_request("Maya Thompson", "+1 (555) 013 4471", "New address"),
        now(),
        "act-1".into(),
    )
    .expect("creation succeeds");

    assert_eq!(ws.requests()[0].customer_id(), "CUS-0001");
    assert_eq!(ws.customers().len(), 2);
}

#[test]
fn new_customer_different_name_or_phone_creates_new_customer() {
    let cases = [
        ("Maya Thompson", "+1 (555) 999 0000"), // different phone
        ("Other Person", "+1 (555) 013 4471"),  // different name
        ("Other Person", "+1 (555) 999 0000"),  // both different
    ];

    for (name, phone) in &cases {
        let mut ws = workspace();
        ws.create_request(new_customer_request(name, phone, ""), now(), "act-1".into())
            .expect("creation succeeds");

        assert_eq!(
            ws.customers().len(),
            3,
            "new customer added for ({name}, {phone})"
        );
        assert_eq!(
            *ws.counters().customer(),
            11,
            "counter advanced for ({name}, {phone})"
        );
        assert_eq!(ws.requests()[0].customer_id(), "CUS-0010");
    }
}

#[test]
fn new_customer_reuse_does_not_create_duplicate_and_keeps_saved_address() {
    let mut workspace = workspace();

    workspace
        .create_request(
            new_customer_request("Maya Thompson", "+1 (555) 013 4471", "Different address"),
            now(),
            "act-1".into(),
        )
        .expect("creation succeeds");

    assert_eq!(workspace.customers().len(), 2);
    assert_eq!(workspace.customers()[0].address(), "47 Elm Street");
    assert_eq!(*workspace.counters().customer(), 10);
    assert_eq!(workspace.requests()[0].customer_id(), "CUS-0001");
}

#[test]
fn new_customer_no_match_stores_normalized_values_and_advances_counter() {
    let mut workspace = workspace();

    workspace
        .create_request(
            new_customer_request("  New  Person  ", "+1 (555) 999-0000", "  12 Oak Lane  "),
            now(),
            "act-1".into(),
        )
        .expect("creation succeeds");

    assert_eq!(workspace.customers().len(), 3);
    let new = &workspace.customers()[2];
    assert_eq!(new.id(), "CUS-0010");
    assert_eq!(new.name(), "New Person");
    assert_eq!(new.phone(), "+1 (555) 999-0000");
    assert_eq!(new.address(), "12 Oak Lane");
    assert_eq!(*workspace.counters().customer(), 11);
    assert_eq!(workspace.requests()[0].customer_id(), "CUS-0010");
}
