mod error;
mod snap_layouts;
#[cfg(target_os = "windows")]
mod window_chrome;
mod workspace;

use snap_layouts::set_maximize_button_bounds;
use std::time::Duration;
use tauri::Manager;
use tauri::webview::PageLoadEvent;
use tauri_plugin_stream_hub::StreamHub;
use workspace::{
    WorkspaceState, backorder_toggle, request_advance, request_cancel, request_create,
    workspace_delete, workspace_reset, workspace_subscribe,
};

/// Shows the hidden startup window if the frontend has not revealed it by the
/// time the page finishes loading (for example after a renderer error).
fn reveal_window_after_load(window: tauri::Window) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        let _ = window.show();
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_stream_hub::init())
        .setup(|app| {
            let streams = app.state::<StreamHub>().inner().clone();
            let workspace_path = app.path().app_data_dir()?.join("workspace.sqlite");
            app.manage(WorkspaceState::open(workspace_path, &streams));
            #[cfg(target_os = "windows")]
            {
                if let Some(window) = app.get_webview_window("main") {
                    window_chrome::polish(&window);
                    if let Err(error) = snap_layouts::install(&window) {
                        eprintln!("native snap layouts unavailable: {error}");
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_maximize_button_bounds,
            workspace_reset,
            workspace_delete,
            workspace_subscribe,
            request_create,
            request_advance,
            request_cancel,
            backorder_toggle,
        ])
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                reveal_window_after_load(webview.window());
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Pharmacy Backorders desktop application");
}
