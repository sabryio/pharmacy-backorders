//! Windows 11 Snap Layouts support for the custom title bar maximize button.

use tauri::WebviewWindow;

#[cfg(target_os = "windows")]
mod windows {
    use std::collections::HashMap;
    use std::sync::{LazyLock, Mutex};

    use tauri::{Emitter, WebviewWindow};
    use windows_sys::Win32::{
        Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
        Graphics::Gdi::{GetStockObject, HBRUSH, NULL_BRUSH, ScreenToClient},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            HiDpi::GetDpiForWindow,
            Input::KeyboardAndMouse::{TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent},
            Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
            WindowsAndMessaging::{
                CS_HREDRAW, CS_VREDRAW, CreateWindowExW, DefWindowProcW, DestroyWindow,
                GetClientRect, GetParent, HTMAXBUTTON, HTTRANSPARENT, HWND_TOP, RegisterClassExW,
                SWP_ASYNCWINDOWPOS, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_SHOWWINDOW, SetWindowPos,
                WM_CLOSE, WM_DPICHANGED, WM_NCHITTEST, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP,
                WM_NCMOUSELEAVE, WM_NCMOUSEMOVE, WM_SIZE, WNDCLASSEXW, WS_CHILD, WS_CLIPSIBLINGS,
                WS_OVERLAPPED, WS_VISIBLE,
            },
        },
    };

    /// Frontend listener for native hover and click events over the maximize button.
    pub const SNAP_BUTTON_EVENT: &str = "window-chrome://snap-button";

    const OVERLAY_CLASS: &[u16] = &[
        b'P' as u16,
        b'h' as u16,
        b'a' as u16,
        b'r' as u16,
        b'm' as u16,
        b'a' as u16,
        b'c' as u16,
        b'y' as u16,
        b'S' as u16,
        b'n' as u16,
        b'a' as u16,
        b'p' as u16,
        b'B' as u16,
        b'u' as u16,
        b't' as u16,
        b't' as u16,
        b'o' as u16,
        b'n' as u16,
        0,
    ];
    const SUBCLASS_ID: usize = 0x5042_534e;
    const BASE_DPI: f64 = 96.0;

    static OVERLAYS: LazyLock<Mutex<HashMap<isize, OverlayState>>> =
        LazyLock::new(|| Mutex::new(HashMap::new()));

    struct OverlayState {
        overlay: isize,
        window: WebviewWindow,
        logical_bounds: Option<LogicalRect>,
        physical_bounds: Option<PhysicalRect>,
        hovering: bool,
        pressing: bool,
    }

    #[derive(Clone, Copy, Debug, PartialEq)]
    struct LogicalRect {
        x: f64,
        y: f64,
        width: f64,
        height: f64,
    }

    impl LogicalRect {
        fn new(x: f64, y: f64, width: f64, height: f64) -> Option<Self> {
            let finite = x.is_finite() && y.is_finite() && width.is_finite() && height.is_finite();
            (finite && width >= 0.0 && height >= 0.0).then_some(Self {
                x,
                y,
                width,
                height,
            })
        }
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    struct PhysicalRect {
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    }

    impl PhysicalRect {
        fn contains(self, x: i32, y: i32) -> bool {
            x >= self.x && x < self.x + self.width && y >= self.y && y < self.y + self.height
        }
    }

    pub(super) fn install(window: &WebviewWindow) -> Result<(), String> {
        let hwnd = window
            .hwnd()
            .map_err(|error| format!("could not read the window handle: {error}"))?;
        let parent = hwnd.0 as HWND;
        unsafe { install_hwnd(parent, window.clone()) }
    }

    unsafe fn install_hwnd(parent: HWND, window: WebviewWindow) -> Result<(), String> {
        unsafe {
            register_class();
            let overlay = CreateWindowExW(
                0,
                OVERLAY_CLASS.as_ptr(),
                OVERLAY_CLASS.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_OVERLAPPED,
                0,
                0,
                0,
                0,
                parent,
                std::ptr::null_mut(),
                module_instance(),
                std::ptr::null(),
            );
            if overlay.is_null() {
                return Err("could not create the snap layout overlay window".into());
            }

            let mut overlays = OVERLAYS.lock().expect("snap layout state poisoned");
            if let Some(previous) = overlays.remove(&(parent as isize)) {
                RemoveWindowSubclass(parent, Some(parent_subclass_proc), SUBCLASS_ID);
                DestroyWindow(previous.overlay as HWND);
            }
            overlays.insert(
                parent as isize,
                OverlayState {
                    overlay: overlay as isize,
                    window,
                    logical_bounds: None,
                    physical_bounds: None,
                    hovering: false,
                    pressing: false,
                },
            );
            drop(overlays);

            SetWindowSubclass(parent, Some(parent_subclass_proc), SUBCLASS_ID, 0);
        }
        Ok(())
    }

    pub(super) fn set_maximize_button_bounds(
        window: &WebviewWindow,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
    ) -> Result<(), String> {
        let bounds = LogicalRect::new(x, y, width, height)
            .ok_or_else(|| "maximize button bounds must be finite and non-negative".to_string())?;
        let hwnd = window
            .hwnd()
            .map_err(|error| format!("could not read the window handle: {error}"))?;
        let parent = hwnd.0 as HWND;

        {
            let mut overlays = OVERLAYS.lock().expect("snap layout state poisoned");
            let state = overlays.get_mut(&(parent as isize)).ok_or_else(|| {
                "snap layout overlay is not installed for this window".to_string()
            })?;
            state.logical_bounds = Some(bounds);
        }

        unsafe { update_overlay_position(parent) };
        Ok(())
    }

    unsafe fn register_class() {
        unsafe {
            let class = WNDCLASSEXW {
                cbSize: size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(overlay_proc),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: module_instance(),
                hIcon: std::ptr::null_mut(),
                hCursor: std::ptr::null_mut(),
                hbrBackground: GetStockObject(NULL_BRUSH) as HBRUSH,
                lpszMenuName: std::ptr::null(),
                lpszClassName: OVERLAY_CLASS.as_ptr(),
                hIconSm: std::ptr::null_mut(),
            };
            RegisterClassExW(&class);
        }
    }

    unsafe fn module_instance() -> HINSTANCE {
        unsafe { GetModuleHandleW(std::ptr::null()) }
    }

    /// Converts the CSS pixel rect measured by the frontend into overlay bounds
    /// clamped to the window client area at the monitor's current DPI.
    fn physical_bounds(
        logical: LogicalRect,
        dpi: u32,
        client_width: i32,
        client_height: i32,
    ) -> Option<PhysicalRect> {
        if dpi == 0 || client_width <= 0 || client_height <= 0 {
            return None;
        }

        let scale = f64::from(dpi) / BASE_DPI;
        let left = (logical.x * scale).round();
        let top = (logical.y * scale).round();
        let right = ((logical.x + logical.width) * scale).round();
        let bottom = ((logical.y + logical.height) * scale).round();
        if !left.is_finite() || !top.is_finite() || !right.is_finite() || !bottom.is_finite() {
            return None;
        }

        let width_limit = f64::from(client_width);
        let height_limit = f64::from(client_height);
        let x = left.clamp(0.0, width_limit) as i32;
        let y = top.clamp(0.0, height_limit) as i32;
        let x_end = right.clamp(0.0, width_limit) as i32;
        let y_end = bottom.clamp(0.0, height_limit) as i32;
        if x_end <= x || y_end <= y {
            return None;
        }

        Some(PhysicalRect {
            x,
            y,
            width: x_end - x,
            height: y_end - y,
        })
    }

    fn hit_test_client_point(x: i32, y: i32, bounds: Option<PhysicalRect>) -> LRESULT {
        match bounds {
            Some(rect) if rect.contains(x, y) => HTMAXBUTTON as LRESULT,
            _ => HTTRANSPARENT as LRESULT,
        }
    }

    unsafe fn update_overlay_position(parent: HWND) {
        let mut client = unsafe { std::mem::zeroed::<RECT>() };
        if unsafe { GetClientRect(parent, &mut client) } == 0 {
            return;
        }
        let client_width = client.right - client.left;
        let client_height = client.bottom - client.top;
        let dpi = unsafe { GetDpiForWindow(parent) };

        let (overlay, bounds) = {
            let mut overlays = OVERLAYS.lock().expect("snap layout state poisoned");
            let Some(state) = overlays.get_mut(&(parent as isize)) else {
                return;
            };
            let bounds = state
                .logical_bounds
                .and_then(|logical| physical_bounds(logical, dpi, client_width, client_height));
            state.physical_bounds = bounds;
            (state.overlay as HWND, bounds)
        };

        unsafe {
            match bounds {
                Some(rect) => {
                    SetWindowPos(
                        overlay,
                        HWND_TOP,
                        rect.x,
                        rect.y,
                        rect.width,
                        rect.height,
                        SWP_ASYNCWINDOWPOS | SWP_SHOWWINDOW | SWP_NOACTIVATE,
                    );
                }
                None => {
                    SetWindowPos(
                        overlay,
                        HWND_TOP,
                        0,
                        0,
                        0,
                        0,
                        SWP_ASYNCWINDOWPOS | SWP_HIDEWINDOW | SWP_NOACTIVATE,
                    );
                }
            }
        }
    }

    unsafe fn remove_overlay(parent: HWND) {
        unsafe {
            RemoveWindowSubclass(parent, Some(parent_subclass_proc), SUBCLASS_ID);
        }
        let state = OVERLAYS
            .lock()
            .expect("snap layout state poisoned")
            .remove(&(parent as isize));
        if let Some(state) = state {
            unsafe {
                DestroyWindow(state.overlay as HWND);
            }
        }
    }

    fn with_overlay<R>(parent: HWND, action: impl FnOnce(&mut OverlayState) -> R) -> Option<R> {
        let mut overlays = OVERLAYS.lock().expect("snap layout state poisoned");
        overlays
            .get_mut(&(parent as isize))
            .map(action)
    }

    fn emit_button_event(parent: HWND, event: &'static str) {
        let window = with_overlay(parent, |state| state.window.clone());
        if let Some(window) = window {
            let _ = window.emit(SNAP_BUTTON_EVENT, event);
        }
    }

    unsafe extern "system" fn parent_subclass_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _subclass_id: usize,
        _ref_data: usize,
    ) -> LRESULT {
        match msg {
            WM_SIZE | WM_DPICHANGED => unsafe {
                update_overlay_position(hwnd);
            },
            WM_CLOSE => unsafe {
                remove_overlay(hwnd);
            },
            _ => {}
        }

        unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
    }

    unsafe extern "system" fn overlay_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_NCHITTEST => {
                let parent = unsafe { GetParent(hwnd) };
                if parent.is_null() {
                    return HTTRANSPARENT as LRESULT;
                }
                let mut point = POINT {
                    x: (lparam as i16) as i32,
                    y: ((lparam >> 16) as i16) as i32,
                };
                unsafe {
                    ScreenToClient(parent, &mut point);
                }
                let bounds = with_overlay(parent, |state| state.physical_bounds).flatten();
                return hit_test_client_point(point.x, point.y, bounds);
            }
            WM_NCMOUSEMOVE => {
                let parent = unsafe { GetParent(hwnd) };
                if !parent.is_null() {
                    let entered = with_overlay(parent, |state| {
                        let entered = !state.hovering;
                        state.hovering = true;
                        entered
                    });
                    if entered.unwrap_or(false) {
                        emit_button_event(parent, "mouseenter");
                    }

                    let mut track = TRACKMOUSEEVENT {
                        cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                        dwFlags: TME_LEAVE | TME_NONCLIENT,
                        hwndTrack: hwnd,
                        dwHoverTime: 0,
                    };
                    unsafe {
                        TrackMouseEvent(&mut track);
                    }
                }
                return 0;
            }
            WM_NCMOUSELEAVE => {
                let parent = unsafe { GetParent(hwnd) };
                if !parent.is_null() {
                    let left = with_overlay(parent, |state| {
                        let was_hovering = state.hovering;
                        state.hovering = false;
                        state.pressing = false;
                        was_hovering
                    });
                    if left.unwrap_or(false) {
                        emit_button_event(parent, "mouseleave");
                    }
                }
                return 0;
            }
            WM_NCLBUTTONDOWN => {
                let parent = unsafe { GetParent(hwnd) };
                if !parent.is_null() {
                    with_overlay(parent, |state| state.pressing = true);
                    emit_button_event(parent, "mousedown");
                }
                return 0;
            }
            WM_NCLBUTTONUP => {
                let parent = unsafe { GetParent(hwnd) };
                if !parent.is_null() {
                    let clicked = with_overlay(parent, |state| {
                        let clicked = state.pressing;
                        state.pressing = false;
                        clicked
                    })
                    .unwrap_or(false);
                    emit_button_event(parent, "mouseup");
                    if clicked {
                        emit_button_event(parent, "click");
                    }
                }
                return 0;
            }
            _ => {}
        }

        unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn logical(x: f64, y: f64, width: f64, height: f64) -> LogicalRect {
            LogicalRect::new(x, y, width, height).expect("bounds are valid")
        }

        #[test]
        fn classifies_client_points_against_maximize_bounds() {
            let bounds = physical_bounds(logical(908.0, 0.0, 46.0, 42.0), 96, 1000, 600);

            assert_eq!(
                hit_test_client_point(908, 0, bounds),
                HTMAXBUTTON as LRESULT
            );
            assert_eq!(
                hit_test_client_point(953, 41, bounds),
                HTMAXBUTTON as LRESULT
            );
            assert_eq!(
                hit_test_client_point(907, 0, bounds),
                HTTRANSPARENT as LRESULT
            );
            assert_eq!(
                hit_test_client_point(954, 0, bounds),
                HTTRANSPARENT as LRESULT
            );
            assert_eq!(
                hit_test_client_point(908, 42, bounds),
                HTTRANSPARENT as LRESULT
            );
            assert_eq!(
                hit_test_client_point(908, 0, None),
                HTTRANSPARENT as LRESULT
            );
        }

        #[test]
        fn scales_bounds_at_common_windows_display_scalings() {
            let button = logical(908.0, 0.0, 46.0, 42.0);

            assert_eq!(
                physical_bounds(button, 96, 1000, 600),
                Some(PhysicalRect {
                    x: 908,
                    y: 0,
                    width: 46,
                    height: 42,
                })
            );
            assert_eq!(
                physical_bounds(button, 120, 1250, 750),
                Some(PhysicalRect {
                    x: 1135,
                    y: 0,
                    width: 58,
                    height: 53,
                })
            );
            assert_eq!(
                physical_bounds(button, 144, 1500, 900),
                Some(PhysicalRect {
                    x: 1362,
                    y: 0,
                    width: 69,
                    height: 63,
                })
            );
        }

        #[test]
        fn keeps_bounds_on_any_horizontal_window_side() {
            let right_to_left_button = logical(0.0, 0.0, 46.0, 42.0);

            assert_eq!(
                physical_bounds(right_to_left_button, 120, 1250, 750),
                Some(PhysicalRect {
                    x: 0,
                    y: 0,
                    width: 58,
                    height: 53,
                })
            );
        }

        #[test]
        fn clamps_or_drops_bounds_outside_the_client_area() {
            let partial = logical(990.0, 0.0, 46.0, 42.0);
            assert_eq!(
                physical_bounds(partial, 96, 1000, 600),
                Some(PhysicalRect {
                    x: 990,
                    y: 0,
                    width: 10,
                    height: 42,
                })
            );
            assert_eq!(
                physical_bounds(logical(1000.0, 0.0, 46.0, 42.0), 96, 1000, 600),
                None
            );
            assert_eq!(
                physical_bounds(logical(-46.0, 0.0, 46.0, 42.0), 96, 1000, 600),
                None
            );
            assert_eq!(
                physical_bounds(logical(908.0, 0.0, 0.0, 42.0), 96, 1000, 600),
                None
            );
            assert_eq!(physical_bounds(partial, 0, 1000, 600), None);
        }

        #[test]
        fn rejects_invalid_logical_bounds() {
            assert!(LogicalRect::new(f64::NAN, 0.0, 46.0, 42.0).is_none());
            assert!(LogicalRect::new(0.0, f64::INFINITY, 46.0, 42.0).is_none());
            assert!(LogicalRect::new(0.0, 0.0, -1.0, 42.0).is_none());
            assert!(LogicalRect::new(0.0, 0.0, 46.0, -1.0).is_none());
        }
    }
}

/// Installs the native maximize button hit target for the main window.
pub fn install(window: &WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        windows::install(window)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
        Ok(())
    }
}

/// Places the native hit target over the maximize button rect measured in CSS pixels.
#[tauri::command]
pub fn set_maximize_button_bounds(
    window: WebviewWindow,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        windows::set_maximize_button_bounds(&window, x, y, width, height)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (window, x, y, width, height);
        Ok(())
    }
}
