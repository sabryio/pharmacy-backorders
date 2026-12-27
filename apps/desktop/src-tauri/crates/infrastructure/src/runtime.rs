use chrono::{DateTime, Utc};
use pharmacy_application::{ActivityIdGenerator, Clock};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

static ACTIVITY_SEQUENCE: AtomicU64 = AtomicU64::new(1);

/// Reads the current UTC time from the operating system.
#[derive(Clone, Copy, Debug, Default)]
pub struct SystemClock;

impl Clock for SystemClock {
    fn now(&self) -> DateTime<Utc> {
        Utc::now()
    }
}

/// Generates unique activity identifiers from the clock and a process counter.
#[derive(Clone, Copy, Debug, Default)]
pub struct SystemIdGenerator;

impl ActivityIdGenerator for SystemIdGenerator {
    fn next_activity_id(&self) -> String {
        let millis = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or(0);
        let sequence = ACTIVITY_SEQUENCE.fetch_add(1, Ordering::Relaxed);
        format!("act-{millis}-{sequence}")
    }
}
