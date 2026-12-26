//! 设置面板外点击关闭：低级鼠标钩子判断真实按下位置，非失焦、非移动。
//! 只在设置面板打开时监听，隐藏后立即解除。

#[cfg(windows)]
mod imp {
    use std::cell::RefCell;

    use tauri::{AppHandle, Manager};
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetWindowRect, SetWindowsHookExW, UnhookWindowsHookEx, HHOOK,
        MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_LBUTTONDOWN, WM_NCLBUTTONDOWN, WM_NCRBUTTONDOWN,
        WM_RBUTTONDOWN,
    };

    thread_local! {
        static HOOK: RefCell<Option<(HHOOK, AppHandle)>> = const { RefCell::new(None) };
    }

    /// 判断点击是否落在设置面板外。直接用窗口矩形而非 WindowFromPoint：
    /// 系统可能返回盖在面板上的透明/分层窗口，导致面板内点击被误判成外部点击。
    fn clicked_outside(pt: POINT, app: &AppHandle) -> bool {
        let Some(settings) = app.get_webview_window("settings") else {
            return false;
        };
        if !settings.is_visible().unwrap_or(false) {
            return false;
        }
        let Ok(hwnd) = settings.hwnd() else {
            return false;
        };
        let mut rect = RECT::default();
        if unsafe { GetWindowRect(hwnd.0, &mut rect) } == 0 {
            return false;
        }
        !(pt.x >= rect.left && pt.x < rect.right && pt.y >= rect.top && pt.y < rect.bottom)
    }

    unsafe extern "system" fn hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code >= 0
            && matches!(
                wparam as u32,
                WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_NCLBUTTONDOWN | WM_NCRBUTTONDOWN
            )
        {
            let info = &*(lparam as *const MSLLHOOKSTRUCT);
            // 隐藏面板时会解除钩子，先释放线程局部借用。
            let app = HOOK.with(|slot| slot.borrow().as_ref().map(|(_, app)| app.clone()));
            if let Some(app) = app {
                if clicked_outside(info.pt, &app) {
                    let _ = crate::app::close_settings(app);
                }
            }
        }
        CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
    }

    pub fn watch(app: &AppHandle, visible: bool) {
        let target = app.clone();
        let _ = app.run_on_main_thread(move || {
            HOOK.with(|slot| {
                if !visible {
                    if let Some((hook, _)) = slot.take() {
                        unsafe {
                            UnhookWindowsHookEx(hook);
                        }
                    }
                } else if slot.borrow().is_none() {
                    // 钩子必须在有消息循环的窗口线程上安装和移除。
                    let hook = unsafe {
                        SetWindowsHookExW(
                            WH_MOUSE_LL,
                            Some(hook_proc),
                            GetModuleHandleW(std::ptr::null()),
                            0,
                        )
                    };
                    if !hook.is_null() {
                        slot.replace(Some((hook, target)));
                    }
                }
            });
        });
    }
}

#[cfg(windows)]
pub use imp::watch;

#[cfg(not(windows))]
pub fn watch(_: &tauri::AppHandle, _: bool) {}
