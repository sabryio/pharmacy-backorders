use chrono::{DateTime, Duration, SecondsFormat, Utc};

/// Formats a UTC timestamp as an RFC 3339 string.
pub fn format_iso(date: DateTime<Utc>) -> String {
    date.to_rfc3339_opts(SecondsFormat::AutoSi, true)
}

/// Formats the instant a number of hours before `now`.
pub fn hours_ago(now: DateTime<Utc>, hours: i64) -> String {
    format_iso(now - Duration::hours(hours))
}

/// Formats the date a number of days from `now` at the given UTC hour.
pub fn day_offset(now: DateTime<Utc>, days: i64, hour: u32) -> String {
    (now + Duration::days(days))
        .date_naive()
        .and_hms_opt(hour, 0, 0)
        .expect("hour must be valid")
        .and_utc()
        .to_rfc3339_opts(SecondsFormat::AutoSi, true)
}
