mod broadcast;

pub use broadcast::{Broadcaster, StreamHub, StreamSubscription, SubscriptionIdInput};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::webview::PageLoadEvent;
use tauri::{Manager, Runtime, State};

#[tauri::command]
async fn unsubscribe(streams: State<'_, StreamHub>, input: SubscriptionIdInput) -> Result<(), ()> {
    streams.unsubscribe(input.id).await;
    Ok(())
}

/// Registers the shared stream hub, its unsubscribe command, and page load
/// cleanup for every channel broadcast by the plugin.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("stream-hub")
        .invoke_handler(tauri::generate_handler![unsubscribe])
        .setup(|app, _api| {
            app.manage(StreamHub::new());
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                let streams = webview.state::<StreamHub>().inner().clone();
                let label = webview.label().to_string();
                tauri::async_runtime::spawn(async move {
                    streams.forget_webview(&label).await;
                });
            }
        })
        .build()
}
