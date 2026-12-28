use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use pharmacy_infrastructure::sqlite::{create_schema, open_in_memory_database};
use pharmacy_infrastructure::stores::*;
use sea_orm::{DatabaseConnection, DbErr, TransactionTrait};

async fn memory_db() -> DatabaseConnection {
    let db = open_in_memory_database().await.expect("memory db opens");
    create_schema(&db).await.expect("schema creates");
    db
}

fn count_statements(db: &mut DatabaseConnection) -> Arc<AtomicUsize> {
    let count = Arc::new(AtomicUsize::new(0));
    let callback_count = Arc::clone(&count);
    db.set_metric_callback(move |_info| {
        callback_count.fetch_add(1, Ordering::Relaxed);
    });
    count
}

async fn seed_supplier(db: &DatabaseConnection, id: &str, position: i64) -> String {
    SupplierStore::new(db)
        .create(
            SupplierCreate::builder()
                .id(id)
                .position(position)
                .name(format!("Supplier {id}"))
                .contact_name("Contact")
                .phone("+1 555 0100")
                .email(format!("{id}@example.test"))
                .lead_time_days(2)
                .build(),
        )
        .await
        .expect("supplier inserts");
    id.to_owned()
}

async fn seed_customer(db: &DatabaseConnection, id: &str, position: i64) -> String {
    CustomerStore::new(db)
        .create(
            CustomerCreate::builder()
                .id(id)
                .position(position)
                .name(format!("Customer {id}"))
                .phone(format!("phone-{id}"))
                .address(format!("address-{id}"))
                .build(),
        )
        .await
        .expect("customer inserts");
    id.to_owned()
}

async fn seed_request(db: &DatabaseConnection, id: &str, supplier_id: &str, position: i64) {
    RequestStore::new(db)
        .create(request_create(id, position, supplier_id))
        .await
        .expect("request inserts");
}

async fn seed_backorder(db: &DatabaseConnection, id: &str, supplier_id: &str, position: i64) {
    BackorderStore::new(db)
        .create(backorder_create(id, position, supplier_id))
        .await
        .expect("backorder inserts");
}

fn meta_create(id: i64, schema_version: i64, updated_at: &str) -> WorkspaceMetaCreate {
    WorkspaceMetaCreate::builder()
        .id(id)
        .schema_version(schema_version)
        .updated_at(updated_at)
        .build()
}

fn meta_update(id: i64, schema_version: i64, updated_at: &str) -> WorkspaceMetaUpdate {
    WorkspaceMetaUpdate::builder()
        .id(id)
        .schema_version(schema_version)
        .updated_at(updated_at)
        .build()
}

fn counter_create(id: i64, request: i64, customer: i64) -> CounterCreate {
    CounterCreate::builder()
        .id(id)
        .request(request)
        .customer(customer)
        .build()
}

fn counter_update(id: i64, request: i64, customer: i64) -> CounterUpdate {
    CounterUpdate::builder()
        .id(id)
        .request(request)
        .customer(customer)
        .build()
}

fn customer_create(
    id: &str,
    position: i64,
    name: &str,
    phone: &str,
    address: &str,
) -> CustomerCreate {
    CustomerCreate::builder()
        .id(id)
        .position(position)
        .name(name)
        .phone(phone)
        .address(address)
        .build()
}

fn customer_update(
    id: &str,
    position: i64,
    name: &str,
    phone: &str,
    address: &str,
) -> CustomerUpdate {
    CustomerUpdate::builder()
        .id(id)
        .position(position)
        .name(name)
        .phone(phone)
        .address(address)
        .build()
}

fn supplier_create(
    id: &str,
    position: i64,
    name: &str,
    contact_name: &str,
    phone: &str,
    email: &str,
    lead_time_days: i64,
) -> SupplierCreate {
    SupplierCreate::builder()
        .id(id)
        .position(position)
        .name(name)
        .contact_name(contact_name)
        .phone(phone)
        .email(email)
        .lead_time_days(lead_time_days)
        .build()
}

fn supplier_update(
    id: &str,
    position: i64,
    name: &str,
    contact_name: &str,
    phone: &str,
    email: &str,
    lead_time_days: i64,
) -> SupplierUpdate {
    SupplierUpdate::builder()
        .id(id)
        .position(position)
        .name(name)
        .contact_name(contact_name)
        .phone(phone)
        .email(email)
        .lead_time_days(lead_time_days)
        .build()
}

fn request_create(id: &str, position: i64, supplier_id: &str) -> RequestCreate {
    request_create_with_customer(id, position, "cus-1", supplier_id)
}

fn request_create_with_customer(
    id: &str,
    position: i64,
    customer_id: &str,
    supplier_id: &str,
) -> RequestCreate {
    RequestCreate::builder()
        .id(id)
        .position(position)
        .medicine("Base medicine")
        .strength("10 mg")
        .form("Tablet")
        .quantity(1)
        .customer_id(customer_id)
        .supplier_id(supplier_id)
        .status("requested")
        .priority("routine")
        .requested_at("2026-01-01T00:00:00Z")
        .expected_at(Some("2026-01-02T00:00:00Z".to_owned()))
        .notes("base note")
        .build()
}

fn request_update(id: &str, position: i64, supplier_id: &str, status: &str) -> RequestUpdate {
    RequestUpdate::builder()
        .id(id)
        .position(position)
        .medicine("Updated medicine")
        .strength("20 mg")
        .form("Capsule")
        .quantity(2)
        .customer_id("cus-1")
        .supplier_id(supplier_id)
        .status(status)
        .priority("urgent")
        .requested_at("2026-02-01T00:00:00Z")
        .expected_at(Some("2026-02-03T00:00:00Z".to_owned()))
        .notes("updated note")
        .build()
}

fn activity_create(
    id: &str,
    request_id: &str,
    position: i64,
    at: &str,
    actor: &str,
    title: &str,
    detail: Option<&str>,
) -> ActivityCreate {
    ActivityCreate::builder()
        .id(id)
        .request_id(request_id)
        .position(position)
        .at(at)
        .actor(actor)
        .title(title)
        .detail(detail.map(str::to_owned))
        .build()
}

fn activity_update(
    id: &str,
    request_id: &str,
    position: i64,
    at: &str,
    actor: &str,
    title: &str,
    detail: Option<&str>,
) -> ActivityUpdate {
    ActivityUpdate::builder()
        .id(id)
        .request_id(request_id)
        .position(position)
        .at(at)
        .actor(actor)
        .title(title)
        .detail(detail.map(str::to_owned))
        .build()
}

fn backorder_create(id: &str, position: i64, supplier_id: &str) -> BackorderCreate {
    BackorderCreate::builder()
        .id(id)
        .position(position)
        .medicine("Base medicine")
        .strength("10 mg")
        .form("Tablet")
        .supplier_id(supplier_id)
        .state("active")
        .started_at("2026-01-01T00:00:00Z")
        .expected_at(Some("2026-01-02T00:00:00Z".to_owned()))
        .note("base note")
        .build()
}

fn backorder_update(id: &str, position: i64, supplier_id: &str, state: &str) -> BackorderUpdate {
    BackorderUpdate::builder()
        .id(id)
        .position(position)
        .medicine("Updated medicine")
        .strength("20 mg")
        .form("Capsule")
        .supplier_id(supplier_id)
        .state(state)
        .started_at("2026-02-01T00:00:00Z")
        .expected_at(Some("2026-02-03T00:00:00Z".to_owned()))
        .note("updated note")
        .build()
}

fn link_create(backorder_id: &str, request_id: &str, position: i64) -> BackorderLinkCreate {
    BackorderLinkCreate::builder()
        .backorder_id(backorder_id)
        .request_id(request_id)
        .position(position)
        .build()
}

fn link_update(backorder_id: &str, request_id: &str, position: i64) -> BackorderLinkUpdate {
    BackorderLinkUpdate::builder()
        .backorder_id(backorder_id)
        .request_id(request_id)
        .position(position)
        .build()
}

#[tokio::test]
async fn workspace_meta_store_supports_all_operations() {
    let mut db = memory_db().await;
    let statements = count_statements(&mut db);
    let store = WorkspaceMetaStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(WorkspaceMetaCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(WorkspaceMetaUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(meta_create(2, 1, "b"))
        .await
        .expect("row inserts");
    assert_eq!(
        (
            created.id,
            created.schema_version,
            created.updated_at.as_str()
        ),
        (2, 1, "b")
    );
    store
        .create_many(
            WorkspaceMetaCreateMany::builder()
                .items(vec![meta_create(3, 2, "c"), meta_create(1, 1, "a")])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(WorkspaceMetaFind::builder().id(1).build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.updated_at, "a");
    assert!(
        store
            .find(WorkspaceMetaFind::builder().id(99).build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(WorkspaceMetaFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![1, 2, 3]
    );

    let by_id = store
        .find_many(
            WorkspaceMetaFindMany::builder()
                .id(Some(2))
                .updated_at(Some("b".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(by_id.iter().map(|row| row.id).collect::<Vec<_>>(), vec![2]);
    let by_version = store
        .find_many(
            WorkspaceMetaFindMany::builder()
                .schema_version(Some(1))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_version.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![1, 2]
    );
    let by_updated = store
        .find_many(
            WorkspaceMetaFindMany::builder()
                .updated_at(Some("c".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_updated.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![3]
    );

    let updated = store
        .update(meta_update(1, 5, "z"))
        .await
        .expect("update succeeds");
    assert_eq!(
        (
            updated.id,
            updated.schema_version,
            updated.updated_at.as_str()
        ),
        (1, 5, "z")
    );
    assert!(matches!(
        store.update(meta_update(99, 1, "missing")).await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            WorkspaceMetaUpdateMany::builder()
                .items(vec![
                    meta_update(2, 6, "y"),
                    meta_update(99, 1, "missing"),
                    meta_update(3, 7, "x"),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find(WorkspaceMetaFind::builder().id(2).build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .schema_version,
        6
    );
    assert_eq!(
        store
            .find(WorkspaceMetaFind::builder().id(3).build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .schema_version,
        7
    );

    assert!(
        store
            .delete(WorkspaceMetaDelete::builder().id(2).build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(WorkspaceMetaDelete::builder().id(2).build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(WorkspaceMetaDeleteMany::builder().id(Some(1)).build())
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(meta_create(4, 8, "w"))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(
                WorkspaceMetaDeleteMany::builder()
                    .updated_at(Some("w".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        1
    );
    assert_eq!(
        store
            .delete_many(WorkspaceMetaDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        1
    );
    assert!(
        store
            .find_many(WorkspaceMetaFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn customer_store_supports_all_operations() {
    let mut db = memory_db().await;
    let statements = count_statements(&mut db);
    let store = CustomerStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(CustomerCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(CustomerUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(customer_create("CUS-B", 2, "Zoe", "111", "A"))
        .await
        .expect("row inserts");
    assert_eq!(
        (created.id.as_str(), created.name.as_str()),
        ("CUS-B", "Zoe")
    );
    store
        .create_many(
            CustomerCreateMany::builder()
                .items(vec![
                    customer_create("CUS-A", 2, "Ava", "222", "B"),
                    customer_create("CUS-C", 0, "Cara", "333", "C"),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(CustomerFind::builder().id("CUS-A").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.phone, "222");
    assert!(
        store
            .find(CustomerFind::builder().id("CUS-9").build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(CustomerFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["CUS-C", "CUS-A", "CUS-B"]
    );
    let by_id = store
        .find_many(
            CustomerFindMany::builder()
                .id(Some("CUS-B".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_id.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["CUS-B"]
    );
    let by_position = store
        .find_many(CustomerFindMany::builder().position(Some(2)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["CUS-A", "CUS-B"]
    );
    let by_name = store
        .find_many(
            CustomerFindMany::builder()
                .name(Some("Cara".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_name
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["CUS-C"]
    );
    let by_phone = store
        .find_many(
            CustomerFindMany::builder()
                .phone(Some("111".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_phone
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["CUS-B"]
    );
    let by_address = store
        .find_many(
            CustomerFindMany::builder()
                .address(Some("B".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_address
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["CUS-A"]
    );

    let updated = store
        .update(customer_update("CUS-A", 5, "Ava Updated", "999", ""))
        .await
        .expect("update succeeds");
    assert_eq!(updated.id, "CUS-A");
    assert_eq!(updated.position, 5);
    assert_eq!(updated.name, "Ava Updated");
    assert_eq!(updated.phone, "999");
    assert_eq!(updated.address, "");
    assert!(matches!(
        store
            .update(customer_update("CUS-9", 0, "Missing", "000", ""))
            .await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            CustomerUpdateMany::builder()
                .items(vec![
                    customer_update("CUS-B", 1, "Zoe Updated", "112", "A2"),
                    customer_update("CUS-9", 0, "Missing", "000", ""),
                    customer_update("CUS-C", 3, "Cara Updated", "334", "C2"),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find(CustomerFind::builder().id("CUS-B").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .name,
        "Zoe Updated"
    );
    assert_eq!(
        store
            .find(CustomerFind::builder().id("CUS-C").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .position,
        3
    );

    assert!(
        store
            .delete(CustomerDelete::builder().id("CUS-B").build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(CustomerDelete::builder().id("CUS-B").build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(
                CustomerDeleteMany::builder()
                    .address(Some("".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(customer_create("CUS-D", 1, "Dan", "444", ""))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(CustomerDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(CustomerFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn counter_store_supports_all_operations() {
    let mut db = memory_db().await;
    let statements = count_statements(&mut db);
    let store = CounterStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(CounterCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(CounterUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(counter_create(2, 20, 200))
        .await
        .expect("row inserts");
    assert_eq!(
        (created.id, created.request, created.customer),
        (2, 20, 200)
    );
    store
        .create_many(
            CounterCreateMany::builder()
                .items(vec![counter_create(3, 30, 300), counter_create(1, 10, 100)])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(CounterFind::builder().id(1).build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!((found.request, found.customer), (10, 100));
    assert!(
        store
            .find(CounterFind::builder().id(99).build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(CounterFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![1, 2, 3]
    );
    let by_id = store
        .find_many(CounterFindMany::builder().id(Some(2)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(by_id.iter().map(|row| row.id).collect::<Vec<_>>(), vec![2]);
    let by_request = store
        .find_many(CounterFindMany::builder().request(Some(30)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_request.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![3]
    );
    let by_customer = store
        .find_many(CounterFindMany::builder().customer(Some(100)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_customer.iter().map(|row| row.id).collect::<Vec<_>>(),
        vec![1]
    );

    let updated = store
        .update(counter_update(1, 11, 101))
        .await
        .expect("update succeeds");
    assert_eq!(
        (updated.id, updated.request, updated.customer),
        (1, 11, 101)
    );
    assert!(matches!(
        store.update(counter_update(99, 1, 1)).await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            CounterUpdateMany::builder()
                .items(vec![
                    counter_update(2, 22, 202),
                    counter_update(99, 1, 1),
                    counter_update(3, 33, 303),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find(CounterFind::builder().id(2).build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .request,
        22
    );
    assert_eq!(
        store
            .find(CounterFind::builder().id(3).build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .customer,
        303
    );

    assert!(
        store
            .delete(CounterDelete::builder().id(2).build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(CounterDelete::builder().id(2).build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(CounterDeleteMany::builder().request(Some(33)).build())
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(counter_create(4, 40, 400))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(CounterDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(CounterFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn supplier_store_supports_all_operations() {
    let mut db = memory_db().await;
    let statements = count_statements(&mut db);
    let store = SupplierStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(SupplierCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(SupplierUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(supplier_create(
            "sup-a",
            2,
            "MedLine Distribution",
            "Sarah Chen",
            "+1 555 0100",
            "a@example.test",
            2,
        ))
        .await
        .expect("row inserts");
    assert_eq!(created.id, "sup-a");
    store
        .create_many(
            SupplierCreateMany::builder()
                .items(vec![
                    supplier_create(
                        "sup-b",
                        0,
                        "Northwind Pharma",
                        "Noah Patel",
                        "+1 555 0200",
                        "b@example.test",
                        4,
                    ),
                    supplier_create(
                        "sup-c",
                        1,
                        "Cedar Health",
                        "Ivy Park",
                        "+1 555 0300",
                        "c@example.test",
                        6,
                    ),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(SupplierFind::builder().id("sup-a").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.name, "MedLine Distribution");
    assert!(
        store
            .find(SupplierFind::builder().id("missing").build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(SupplierFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["sup-b", "sup-c", "sup-a"]
    );

    let by_id = store
        .find_many(
            SupplierFindMany::builder()
                .id(Some("sup-b".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_id.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["sup-b"]
    );
    let by_position = store
        .find_many(SupplierFindMany::builder().position(Some(1)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-c"]
    );
    let by_name = store
        .find_many(
            SupplierFindMany::builder()
                .name(Some("Northwind Pharma".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_name
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-b"]
    );
    let by_contact = store
        .find_many(
            SupplierFindMany::builder()
                .contact_name(Some("Ivy Park".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_contact
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-c"]
    );
    let by_phone = store
        .find_many(
            SupplierFindMany::builder()
                .phone(Some("+1 555 0100".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_phone
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-a"]
    );
    let by_email = store
        .find_many(
            SupplierFindMany::builder()
                .email(Some("b@example.test".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_email
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-b"]
    );
    let by_lead = store
        .find_many(SupplierFindMany::builder().lead_time_days(Some(6)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_lead
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["sup-c"]
    );

    let updated = store
        .update(supplier_update(
            "sup-a",
            9,
            "Updated Distribution",
            "Updated Contact",
            "+1 555 0999",
            "updated@example.test",
            8,
        ))
        .await
        .expect("update succeeds");
    assert_eq!(updated.id, "sup-a");
    assert_eq!(updated.position, 9);
    assert_eq!(updated.name, "Updated Distribution");
    assert_eq!(updated.lead_time_days, 8);
    assert!(matches!(
        store
            .update(supplier_update(
                "missing",
                0,
                "Missing",
                "Missing",
                "0",
                "m@example.test",
                1
            ))
            .await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            SupplierUpdateMany::builder()
                .items(vec![
                    supplier_update("sup-b", 1, "B2", "Contact B", "111", "b2@example.test", 3),
                    supplier_update("sup-c", 2, "C2", "Contact C", "222", "c2@example.test", 5),
                    supplier_update("missing", 0, "Missing", "Missing", "0", "m@example.test", 1),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find_many(SupplierFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .len(),
        3
    );
    assert_eq!(
        store
            .find(SupplierFind::builder().id("sup-b").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .name,
        "B2"
    );
    assert_eq!(
        store
            .find(SupplierFind::builder().id("sup-c").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .name,
        "C2"
    );

    assert!(
        store
            .delete(SupplierDelete::builder().id("sup-c").build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(SupplierDelete::builder().id("sup-c").build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(
                SupplierDeleteMany::builder()
                    .name(Some("B2".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(supplier_create(
            "sup-d",
            0,
            "Delta",
            "Contact D",
            "333",
            "d@example.test",
            1,
        ))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(SupplierDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(SupplierFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn request_store_supports_all_operations() {
    let mut db = memory_db().await;
    seed_supplier(&db, "sup-1", 0).await;
    seed_supplier(&db, "sup-2", 1).await;
    seed_customer(&db, "cus-1", 0).await;
    seed_customer(&db, "cus-2", 1).await;
    seed_customer(&db, "cus-3", 2).await;
    let statements = count_statements(&mut db);
    let store = RequestStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(RequestCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(RequestUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(
            RequestCreate::builder()
                .id("SO-3")
                .position(2)
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .quantity(3)
                .customer_id("cus-3")
                .supplier_id("sup-1")
                .status("requested")
                .priority("routine")
                .requested_at("2026-01-03T00:00:00Z")
                .expected_at(Some("2026-01-05T00:00:00Z".to_owned()))
                .notes("note-3")
                .build(),
        )
        .await
        .expect("row inserts");
    assert_eq!(created.id, "SO-3");
    store
        .create_many(
            RequestCreateMany::builder()
                .items(vec![
                    RequestCreate::builder()
                        .id("SO-2")
                        .position(1)
                        .medicine("Metformin")
                        .strength("850 mg")
                        .form("Tablet")
                        .quantity(2)
                        .customer_id("cus-2")
                        .supplier_id("sup-1")
                        .status("ready")
                        .priority("routine")
                        .requested_at("2026-01-02T00:00:00Z")
                        .expected_at(Some("2026-01-04T00:00:00Z".to_owned()))
                        .notes("note-2")
                        .build(),
                    RequestCreate::builder()
                        .id("SO-1")
                        .position(0)
                        .medicine("Ozempic")
                        .strength("0.5 mg")
                        .form("Pen")
                        .quantity(1)
                        .customer_id("cus-1")
                        .supplier_id("sup-2")
                        .status("in_transit")
                        .priority("urgent")
                        .requested_at("2026-01-01T00:00:00Z")
                        .expected_at(None)
                        .notes("note-1")
                        .build(),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(RequestFind::builder().id("SO-1").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.customer_id, "cus-1");
    assert!(found.expected_at.is_none());
    assert!(
        store
            .find(RequestFind::builder().id("SO-9").build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(RequestFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["SO-1", "SO-2", "SO-3"]
    );

    let by_id = store
        .find_many(
            RequestFindMany::builder()
                .id(Some("SO-1".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_id.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["SO-1"]
    );
    let by_position = store
        .find_many(RequestFindMany::builder().position(Some(1)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );
    let by_medicine = store
        .find_many(
            RequestFindMany::builder()
                .medicine(Some("Metformin".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_medicine
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );
    let by_strength = store
        .find_many(
            RequestFindMany::builder()
                .strength(Some("500 mg".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_strength
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-3"]
    );
    let by_form = store
        .find_many(
            RequestFindMany::builder()
                .form(Some("Pen".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_form
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-1"]
    );
    let by_quantity = store
        .find_many(RequestFindMany::builder().quantity(Some(2)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_quantity
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );
    let by_customer = store
        .find_many(
            RequestFindMany::builder()
                .customer_id(Some("cus-3".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_customer
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-3"]
    );
    let by_supplier = store
        .find_many(
            RequestFindMany::builder()
                .supplier_id(Some("sup-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_supplier
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-1"]
    );
    let by_status = store
        .find_many(
            RequestFindMany::builder()
                .status(Some("ready".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_status
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );
    let by_priority = store
        .find_many(
            RequestFindMany::builder()
                .priority(Some("urgent".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_priority
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-1"]
    );
    let by_requested = store
        .find_many(
            RequestFindMany::builder()
                .requested_at(Some("2026-01-02T00:00:00Z".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_requested
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );
    let by_expected = store
        .find_many(
            RequestFindMany::builder()
                .expected_at(Some(Some("2026-01-05T00:00:00Z".to_owned())))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_expected
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-3"]
    );
    let by_null_expected = store
        .find_many(RequestFindMany::builder().expected_at(Some(None)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_null_expected
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-1"]
    );
    let by_notes = store
        .find_many(
            RequestFindMany::builder()
                .notes(Some("note-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_notes
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["SO-2"]
    );

    let updated = store
        .update(
            RequestUpdate::builder()
                .id("SO-2")
                .position(5)
                .medicine("Updated medicine")
                .strength("1 g")
                .form("Capsule")
                .quantity(4)
                .customer_id("cus-2")
                .supplier_id("sup-2")
                .status("confirmed")
                .priority("urgent")
                .requested_at("2026-02-01T00:00:00Z")
                .expected_at(None)
                .notes("updated note")
                .build(),
        )
        .await
        .expect("update succeeds");
    assert_eq!(updated.id, "SO-2");
    assert_eq!(updated.position, 5);
    assert_eq!(updated.medicine, "Updated medicine");
    assert_eq!(updated.customer_id, "cus-2");
    assert_eq!(updated.supplier_id, "sup-2");
    assert_eq!(updated.status, "confirmed");
    assert!(updated.expected_at.is_none());
    assert!(matches!(
        store
            .update(request_update("SO-99", 0, "sup-1", "requested"))
            .await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            RequestUpdateMany::builder()
                .items(vec![
                    request_update("SO-1", 0, "sup-1", "cancelled"),
                    request_update("SO-99", 0, "sup-1", "requested"),
                    request_update("SO-3", 2, "sup-1", "collected"),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find_many(RequestFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .len(),
        3
    );
    assert_eq!(
        store
            .find(RequestFind::builder().id("SO-1").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .status,
        "cancelled"
    );
    assert_eq!(
        store
            .find(RequestFind::builder().id("SO-3").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .status,
        "collected"
    );

    assert!(
        store
            .create(request_create("SO-ORPHAN", 0, "missing"))
            .await
            .is_err()
    );
    assert!(
        store
            .create(request_create_with_customer(
                "SO-ORPHAN-CUSTOMER",
                0,
                "missing",
                "sup-1",
            ))
            .await
            .is_err()
    );
    assert!(
        SupplierStore::new(&db)
            .delete(SupplierDelete::builder().id("sup-2").build())
            .await
            .is_err()
    );
    assert!(
        CustomerStore::new(&db)
            .delete(CustomerDelete::builder().id("cus-2").build())
            .await
            .is_err()
    );

    assert!(
        store
            .delete(RequestDelete::builder().id("SO-2").build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(RequestDelete::builder().id("SO-2").build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(
                RequestDeleteMany::builder()
                    .status(Some("collected".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(request_create("SO-4", 0, "sup-1"))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(RequestDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(RequestFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn activity_store_supports_all_operations() {
    let mut db = memory_db().await;
    seed_supplier(&db, "sup-1", 0).await;
    seed_customer(&db, "cus-1", 0).await;
    seed_request(&db, "req-1", "sup-1", 0).await;
    seed_request(&db, "req-2", "sup-1", 1).await;
    let statements = count_statements(&mut db);
    let store = ActivityStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(ActivityCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(ActivityUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(activity_create(
            "act-3",
            "req-2",
            1,
            "t3",
            "Actor C",
            "Title C",
            Some("detail-3"),
        ))
        .await
        .expect("row inserts");
    assert_eq!(created.id, "act-3");
    store
        .create_many(
            ActivityCreateMany::builder()
                .items(vec![
                    activity_create("act-2", "req-1", 0, "t2", "Actor B", "Title B", None),
                    activity_create(
                        "act-1",
                        "req-1",
                        0,
                        "t1",
                        "Actor A",
                        "Title A",
                        Some("detail-1"),
                    ),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(ActivityFind::builder().id("act-1").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.title, "Title A");
    assert!(found.detail.is_some());
    assert!(
        store
            .find(ActivityFind::builder().id("act-9").build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(ActivityFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["act-1", "act-2", "act-3"]
    );

    let by_id = store
        .find_many(
            ActivityFindMany::builder()
                .id(Some("act-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_id.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["act-2"]
    );
    let by_request = store
        .find_many(
            ActivityFindMany::builder()
                .request_id(Some("req-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_request
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-3"]
    );
    let by_position = store
        .find_many(ActivityFindMany::builder().position(Some(1)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-3"]
    );
    let by_at = store
        .find_many(
            ActivityFindMany::builder()
                .at(Some("t1".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_at.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["act-1"]
    );
    let by_actor = store
        .find_many(
            ActivityFindMany::builder()
                .actor(Some("Actor B".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_actor
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-2"]
    );
    let by_title = store
        .find_many(
            ActivityFindMany::builder()
                .title(Some("Title C".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_title
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-3"]
    );
    let by_detail = store
        .find_many(
            ActivityFindMany::builder()
                .detail(Some(Some("detail-1".to_owned())))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_detail
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-1"]
    );
    let by_null_detail = store
        .find_many(ActivityFindMany::builder().detail(Some(None)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_null_detail
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["act-2"]
    );

    let updated = store
        .update(activity_update(
            "act-1", "req-2", 2, "t1u", "Actor U", "Title U", None,
        ))
        .await
        .expect("update succeeds");
    assert_eq!(updated.id, "act-1");
    assert_eq!(updated.request_id, "req-2");
    assert_eq!(updated.position, 2);
    assert_eq!(updated.actor, "Actor U");
    assert!(updated.detail.is_none());
    assert!(matches!(
        store
            .update(activity_update(
                "act-9", "req-1", 0, "t", "Actor", "Title", None
            ))
            .await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            ActivityUpdateMany::builder()
                .items(vec![
                    activity_update(
                        "act-2",
                        "req-1",
                        3,
                        "t2u",
                        "Actor B2",
                        "Title B2",
                        Some("d2"),
                    ),
                    activity_update("act-9", "req-1", 0, "t", "Actor", "Title", None),
                    activity_update(
                        "act-3",
                        "req-2",
                        4,
                        "t3u",
                        "Actor C2",
                        "Title C2",
                        Some("d3"),
                    ),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find_many(ActivityFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .len(),
        3
    );
    assert_eq!(
        store
            .find(ActivityFind::builder().id("act-2").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .position,
        3
    );
    assert_eq!(
        store
            .find(ActivityFind::builder().id("act-3").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .position,
        4
    );

    assert!(
        store
            .create(activity_create(
                "act-orphan",
                "missing",
                0,
                "t",
                "Actor",
                "Title",
                None
            ))
            .await
            .is_err()
    );
    assert!(
        RequestStore::new(&db)
            .delete(RequestDelete::builder().id("req-2").build())
            .await
            .is_err()
    );

    assert!(
        store
            .delete(ActivityDelete::builder().id("act-2").build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(ActivityDelete::builder().id("act-2").build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(
                ActivityDeleteMany::builder()
                    .request_id(Some("req-2".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        2
    );
    store
        .create(activity_create(
            "act-4", "req-1", 0, "t4", "Actor D", "Title D", None,
        ))
        .await
        .expect("row inserts");
    store
        .create(activity_create(
            "act-5", "req-1", 1, "t5", "Actor E", "Title E", None,
        ))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(ActivityDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(ActivityFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn backorder_store_supports_all_operations() {
    let mut db = memory_db().await;
    seed_supplier(&db, "sup-1", 0).await;
    seed_supplier(&db, "sup-2", 1).await;
    let statements = count_statements(&mut db);
    let store = BackorderStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(BackorderCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(BackorderUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(
            BackorderCreate::builder()
                .id("BO-3")
                .position(2)
                .medicine("Amoxicillin")
                .strength("500 mg")
                .form("Capsules")
                .supplier_id("sup-1")
                .state("resolved")
                .started_at("2026-01-03T00:00:00Z")
                .expected_at(Some("2026-01-05T00:00:00Z".to_owned()))
                .note("note-3")
                .build(),
        )
        .await
        .expect("row inserts");
    assert_eq!(created.id, "BO-3");
    store
        .create_many(
            BackorderCreateMany::builder()
                .items(vec![
                    BackorderCreate::builder()
                        .id("BO-2")
                        .position(1)
                        .medicine("Metformin")
                        .strength("850 mg")
                        .form("Tablet")
                        .supplier_id("sup-1")
                        .state("active")
                        .started_at("2026-01-02T00:00:00Z")
                        .expected_at(Some("2026-01-04T00:00:00Z".to_owned()))
                        .note("note-2")
                        .build(),
                    BackorderCreate::builder()
                        .id("BO-1")
                        .position(0)
                        .medicine("Ozempic")
                        .strength("0.5 mg")
                        .form("Pen")
                        .supplier_id("sup-2")
                        .state("active")
                        .started_at("2026-01-01T00:00:00Z")
                        .expected_at(None)
                        .note("note-1")
                        .build(),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(BackorderFind::builder().id("BO-1").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.medicine, "Ozempic");
    assert!(found.expected_at.is_none());
    assert!(
        store
            .find(BackorderFind::builder().id("BO-9").build())
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(BackorderFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["BO-1", "BO-2", "BO-3"]
    );

    let by_id = store
        .find_many(
            BackorderFindMany::builder()
                .id(Some("BO-1".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_id.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        vec!["BO-1"]
    );
    let by_position = store
        .find_many(BackorderFindMany::builder().position(Some(1)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-2"]
    );
    let by_medicine = store
        .find_many(
            BackorderFindMany::builder()
                .medicine(Some("Metformin".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_medicine
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-2"]
    );
    let by_strength = store
        .find_many(
            BackorderFindMany::builder()
                .strength(Some("500 mg".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_strength
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-3"]
    );
    let by_form = store
        .find_many(
            BackorderFindMany::builder()
                .form(Some("Pen".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_form
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-1"]
    );
    let by_supplier = store
        .find_many(
            BackorderFindMany::builder()
                .supplier_id(Some("sup-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_supplier
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-1"]
    );
    let by_state = store
        .find_many(
            BackorderFindMany::builder()
                .state(Some("resolved".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_state
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-3"]
    );
    let by_started = store
        .find_many(
            BackorderFindMany::builder()
                .started_at(Some("2026-01-02T00:00:00Z".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_started
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-2"]
    );
    let by_expected = store
        .find_many(
            BackorderFindMany::builder()
                .expected_at(Some(Some("2026-01-05T00:00:00Z".to_owned())))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_expected
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-3"]
    );
    let by_null_expected = store
        .find_many(BackorderFindMany::builder().expected_at(Some(None)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_null_expected
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-1"]
    );
    let by_note = store
        .find_many(
            BackorderFindMany::builder()
                .note(Some("note-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_note
            .iter()
            .map(|row| row.id.as_str())
            .collect::<Vec<_>>(),
        vec!["BO-2"]
    );

    let updated = store
        .update(
            BackorderUpdate::builder()
                .id("BO-1")
                .position(0)
                .medicine("Updated medicine")
                .strength("1 g")
                .form("Capsule")
                .supplier_id("sup-1")
                .state("resolved")
                .started_at("2026-02-01T00:00:00Z")
                .expected_at(None)
                .note("updated note")
                .build(),
        )
        .await
        .expect("update succeeds");
    assert_eq!(updated.id, "BO-1");
    assert_eq!(updated.supplier_id, "sup-1");
    assert_eq!(updated.state, "resolved");
    assert!(updated.expected_at.is_none());
    assert!(matches!(
        store
            .update(backorder_update("BO-9", 0, "sup-1", "active"))
            .await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            BackorderUpdateMany::builder()
                .items(vec![
                    backorder_update("BO-2", 1, "sup-1", "resolved"),
                    backorder_update("BO-9", 0, "sup-1", "active"),
                    backorder_update("BO-3", 2, "sup-1", "active"),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find_many(BackorderFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .len(),
        3
    );
    assert_eq!(
        store
            .find(BackorderFind::builder().id("BO-2").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .state,
        "resolved"
    );
    assert_eq!(
        store
            .find(BackorderFind::builder().id("BO-3").build())
            .await
            .expect("find succeeds")
            .expect("row exists")
            .state,
        "active"
    );

    assert!(
        store
            .create(backorder_create("BO-ORPHAN", 0, "missing"))
            .await
            .is_err()
    );
    assert!(
        SupplierStore::new(&db)
            .delete(SupplierDelete::builder().id("sup-1").build())
            .await
            .is_err()
    );

    assert!(
        store
            .delete(BackorderDelete::builder().id("BO-2").build())
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(BackorderDelete::builder().id("BO-2").build())
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(
                BackorderDeleteMany::builder()
                    .state(Some("resolved".to_owned()))
                    .build()
            )
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(backorder_create("BO-4", 0, "sup-1"))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(BackorderDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(BackorderFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn backorder_link_store_supports_all_operations() {
    let mut db = memory_db().await;
    seed_supplier(&db, "sup-1", 0).await;
    seed_customer(&db, "cus-1", 0).await;
    seed_request(&db, "req-1", "sup-1", 0).await;
    seed_request(&db, "req-2", "sup-1", 1).await;
    seed_backorder(&db, "bo-1", "sup-1", 0).await;
    seed_backorder(&db, "bo-2", "sup-1", 1).await;
    let statements = count_statements(&mut db);
    let store = BackorderLinkStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    store
        .create_many(BackorderLinkCreateMany::builder().items(vec![]).build())
        .await
        .expect("empty create_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    statements.store(0, Ordering::Relaxed);
    let updated_count = store
        .update_many(BackorderLinkUpdateMany::builder().items(vec![]).build())
        .await
        .expect("empty update_many succeeds");
    assert_eq!(updated_count, 0);
    assert_eq!(statements.load(Ordering::Relaxed), 0);

    let created = store
        .create(link_create("bo-1", "req-2", 0))
        .await
        .expect("row inserts");
    assert_eq!(
        (created.backorder_id.as_str(), created.request_id.as_str()),
        ("bo-1", "req-2")
    );
    store
        .create_many(
            BackorderLinkCreateMany::builder()
                .items(vec![
                    link_create("bo-2", "req-1", 1),
                    link_create("bo-1", "req-1", 0),
                ])
                .build(),
        )
        .await
        .expect("rows insert");

    let found = store
        .find(
            BackorderLinkFind::builder()
                .backorder_id("bo-1")
                .request_id("req-1")
                .build(),
        )
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(found.position, 0);
    assert!(
        store
            .find(
                BackorderLinkFind::builder()
                    .backorder_id("bo-1")
                    .request_id("req-9")
                    .build(),
            )
            .await
            .expect("find succeeds")
            .is_none()
    );

    let all = store
        .find_many(BackorderLinkFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        all.iter()
            .map(|row| format!("{}/{}", row.backorder_id, row.request_id))
            .collect::<Vec<_>>(),
        vec!["bo-1/req-1", "bo-1/req-2", "bo-2/req-1"]
    );

    let by_backorder = store
        .find_many(
            BackorderLinkFindMany::builder()
                .backorder_id(Some("bo-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_backorder
            .iter()
            .map(|row| row.backorder_id.as_str())
            .collect::<Vec<_>>(),
        vec!["bo-2"]
    );
    let by_request = store
        .find_many(
            BackorderLinkFindMany::builder()
                .request_id(Some("req-2".to_owned()))
                .build(),
        )
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_request
            .iter()
            .map(|row| row.request_id.as_str())
            .collect::<Vec<_>>(),
        vec!["req-2"]
    );
    let by_position = store
        .find_many(BackorderLinkFindMany::builder().position(Some(1)).build())
        .await
        .expect("filtered find_many succeeds");
    assert_eq!(
        by_position
            .iter()
            .map(|row| row.backorder_id.as_str())
            .collect::<Vec<_>>(),
        vec!["bo-2"]
    );

    let updated = store
        .update(link_update("bo-1", "req-2", 5))
        .await
        .expect("update succeeds");
    assert_eq!(
        (
            updated.backorder_id.as_str(),
            updated.request_id.as_str(),
            updated.position
        ),
        ("bo-1", "req-2", 5)
    );
    assert!(matches!(
        store.update(link_update("bo-9", "req-1", 0)).await,
        Err(DbErr::RecordNotFound(_))
    ));

    statements.store(0, Ordering::Relaxed);
    let changed = store
        .update_many(
            BackorderLinkUpdateMany::builder()
                .items(vec![
                    link_update("bo-1", "req-1", 2),
                    link_update("bo-9", "req-9", 0),
                    link_update("bo-2", "req-1", 3),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(statements.load(Ordering::Relaxed), 1);
    assert_eq!(changed, 2);
    assert_eq!(
        store
            .find_many(BackorderLinkFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .len(),
        3
    );
    assert_eq!(
        store
            .find(
                BackorderLinkFind::builder()
                    .backorder_id("bo-1")
                    .request_id("req-1")
                    .build(),
            )
            .await
            .expect("find succeeds")
            .expect("row exists")
            .position,
        2
    );
    assert_eq!(
        store
            .find(
                BackorderLinkFind::builder()
                    .backorder_id("bo-2")
                    .request_id("req-1")
                    .build(),
            )
            .await
            .expect("find succeeds")
            .expect("row exists")
            .position,
        3
    );

    assert!(
        store
            .create(link_create("bo-missing", "req-1", 0))
            .await
            .is_err()
    );
    assert!(
        store
            .create(link_create("bo-1", "req-missing", 0))
            .await
            .is_err()
    );
    assert!(
        BackorderStore::new(&db)
            .delete(BackorderDelete::builder().id("bo-1").build())
            .await
            .is_err()
    );
    assert!(
        RequestStore::new(&db)
            .delete(RequestDelete::builder().id("req-2").build())
            .await
            .is_err()
    );

    assert!(
        store
            .delete(
                BackorderLinkDelete::builder()
                    .backorder_id("bo-2")
                    .request_id("req-1")
                    .build()
            )
            .await
            .expect("delete succeeds")
    );
    assert!(
        !store
            .delete(
                BackorderLinkDelete::builder()
                    .backorder_id("bo-2")
                    .request_id("req-1")
                    .build()
            )
            .await
            .expect("delete succeeds")
    );
    assert_eq!(
        store
            .delete_many(BackorderLinkDeleteMany::builder().position(Some(2)).build())
            .await
            .expect("delete_many succeeds"),
        1
    );
    store
        .create(link_create("bo-2", "req-2", 0))
        .await
        .expect("row inserts");
    assert_eq!(
        store
            .delete_many(BackorderLinkDeleteMany::default())
            .await
            .expect("empty delete_many succeeds"),
        2
    );
    assert!(
        store
            .find_many(BackorderLinkFindMany::builder().build())
            .await
            .expect("find_many succeeds")
            .is_empty()
    );
}

#[tokio::test]
async fn stores_work_inside_a_transaction() {
    let db = memory_db().await;
    let transaction = db.begin().await.expect("transaction begins");
    let store = SupplierStore::new(&transaction);

    store
        .create(supplier_create(
            "sup-tx",
            0,
            "Transaction Supplier",
            "Contact",
            "0",
            "tx@example.test",
            1,
        ))
        .await
        .expect("row inserts in transaction");
    assert!(
        store
            .find(SupplierFind::builder().id("sup-tx").build())
            .await
            .expect("find succeeds")
            .is_some()
    );
    transaction
        .rollback()
        .await
        .expect("transaction rolls back");

    assert!(
        SupplierStore::new(&db)
            .find(SupplierFind::builder().id("sup-tx").build())
            .await
            .expect("find succeeds")
            .is_none()
    );
}

#[tokio::test]
async fn update_many_leaves_every_row_unchanged_when_one_row_fails() {
    let mut db = memory_db().await;
    let statements = count_statements(&mut db);
    seed_supplier(&db, "sup-1", 0).await;
    seed_customer(&db, "cus-1", 0).await;
    seed_request(&db, "SO-1", "sup-1", 0).await;
    seed_request(&db, "SO-2", "sup-1", 1).await;
    let store = RequestStore::new(&db);

    statements.store(0, Ordering::Relaxed);
    let result = store
        .update_many(
            RequestUpdateMany::builder()
                .items(vec![
                    request_update("SO-1", 0, "sup-1", "cancelled"),
                    request_update("SO-2", 1, "missing", "confirmed"),
                ])
                .build(),
        )
        .await;
    assert!(result.is_err());
    assert_eq!(statements.load(Ordering::Relaxed), 1);

    let rows = store
        .find_many(RequestFindMany::builder().build())
        .await
        .expect("find_many succeeds");
    assert_eq!(
        rows.iter()
            .map(|row| row.status.as_str())
            .collect::<Vec<_>>(),
        vec!["requested", "requested"]
    );
}

#[tokio::test]
async fn update_many_applies_the_last_duplicate_key() {
    let db = memory_db().await;
    seed_supplier(&db, "sup-1", 0).await;
    seed_customer(&db, "cus-1", 0).await;
    seed_request(&db, "SO-1", "sup-1", 0).await;
    let store = RequestStore::new(&db);

    let changed = store
        .update_many(
            RequestUpdateMany::builder()
                .items(vec![
                    request_update("SO-1", 0, "sup-1", "confirmed"),
                    request_update("SO-1", 0, "sup-1", "cancelled"),
                ])
                .build(),
        )
        .await
        .expect("update_many succeeds");
    assert_eq!(changed, 1);
    let row = store
        .find(RequestFind::builder().id("SO-1").build())
        .await
        .expect("find succeeds")
        .expect("row exists");
    assert_eq!(row.status, "cancelled");
}
