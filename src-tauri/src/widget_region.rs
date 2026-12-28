//! 把 Bellora 外侧透明区让给桌面。只在布局切换时更新，不需要轮询系统鼠标。
use tauri::WebviewWindow;

// Tao 的无边框窗口仍带有标题栏样式。设置异形区域后，失焦会触发系统重绘标题按钮。
// 只处理主挂件，并在窗口显隐、重设样式时保持无边框。
#[cfg(windows)]
pub fn remove_frame(window: &WebviewWindow) {
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Shell::{DefSubclassProc, SetWindowSubclass},
            WindowsAndMessaging::{
                GetWindowLongW, SetWindowLongW, SetWindowPos, GWL_STYLE, STYLESTRUCT,
                SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
                WM_NCACTIVATE, WM_NCPAINT, WM_STYLECHANGING, WS_CAPTION, WS_MAXIMIZEBOX,
                WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
            },
        },
    };

    fn frameless(style: u32) -> u32 {
        let frame = WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
        (style & !frame) | WS_POPUP
    }

    unsafe extern "system" fn procedure(
        hwnd: HWND,
        msg: u32,
        w: WPARAM,
        l: LPARAM,
        _: usize,
        _: usize,
    ) -> LRESULT {
        // 异形窗口即便没有标题按钮，失焦时系统仍会绘制一条标题栏底色。
        // 传递激活状态，-1 只禁止 DefWindowProc 重绘非客户区。
        if msg == WM_NCACTIVATE {
            return DefSubclassProc(hwnd, msg, w, -1);
        }
        if msg == WM_NCPAINT {
            return 0;
        }
        if msg == WM_STYLECHANGING && w as i32 == GWL_STYLE && l != 0 {
            let style = &mut *(l as *mut STYLESTRUCT);
            style.styleNew = frameless(style.styleNew);
        }
        DefSubclassProc(hwnd, msg, w, l)
    }

    let Ok(handle) = window.hwnd() else { return };
    let hwnd = handle.0 as HWND;
    // setup 在窗口所属线程执行。保留置顶、焦点、窗口位置和原有消息处理。
    unsafe {
        SetWindowSubclass(hwnd, Some(procedure), 0x5846, 0);
        let style = GetWindowLongW(hwnd, GWL_STYLE);
        SetWindowLongW(hwnd, GWL_STYLE, frameless(style as u32) as i32);
        SetWindowPos(
            hwnd,
            std::ptr::null_mut(),
            0,
            0,
            0,
            0,
            SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER,
        );
    }
}

// 其他置顶窗口后来居上时，WS_EX_TOPMOST 仍可能存在。只在被遮挡或丢失置顶时修复。
#[cfg(windows)]
pub fn restore_topmost(window: &WebviewWindow) {
    use windows_sys::Win32::{
        Foundation::{HWND, RECT},
        System::Threading::GetCurrentProcessId,
        UI::WindowsAndMessaging::{
            GetWindow, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsIconic,
            IsWindowVisible, SetWindowPos, GWL_EXSTYLE, GW_HWNDPREV, HWND_TOPMOST,
            SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE,
            WS_EX_TOPMOST,
        },
    };

    let Ok(handle) = window.hwnd() else { return };
    let hwnd = handle.0 as HWND;
    unsafe {
        let mut bounds = RECT::default();
        if IsWindowVisible(hwnd) == 0
            || IsIconic(hwnd) != 0
            || GetWindowRect(hwnd, &mut bounds) == 0
        {
            return;
        }
        let mut covered = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST == 0;
        let mut above = hwnd;
        // 有界遍历，避免在枚举期间其他窗口销毁或重排造成死循环。
        for _ in 0..64 {
            above = GetWindow(above, GW_HWNDPREV);
            if above.is_null() {
                break;
            }
            let mut r = RECT::default();
            if IsWindowVisible(above) == 0
                || IsIconic(above) != 0
                || GetWindowRect(above, &mut r) == 0
                || r.left >= bounds.right
                || r.top >= bounds.bottom
                || r.right <= bounds.left
                || r.bottom <= bounds.top
            {
                continue;
            }
            let mut pid = 0;
            GetWindowThreadProcessId(above, &mut pid);
            // 保持设置、周报、右键菜单和提醒在 Bellora 前面。
            if pid == GetCurrentProcessId() {
                return;
            }
            covered = true;
        }
        if covered {
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS,
            );
        }
    }
}

#[tauri::command]
pub fn widget_region(window: WebviewWindow, rects: Vec<[i32; 4]>) -> Result<(), String> {
    if window.label() != "main" || rects.len() > 256 {
        return Err("无效的挂件范围".into());
    }
    #[cfg(windows)]
    {
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                if let Ok(handle) = target.hwnd() {
                    apply(handle.0 as _, &rects);
                }
            })
            .map_err(|err| err.to_string())?;
    }
    Ok(())
}

#[cfg(windows)]
fn apply(hwnd: windows_sys::Win32::Foundation::HWND, rects: &[[i32; 4]]) {
    use windows_sys::Win32::Graphics::Gdi::{
        CombineRgn, CreateRectRgn, DeleteObject, SetWindowRgn, RGN_OR,
    };

    // 成功后区域归 Windows 管理。创建或合并失败时恢复矩形，避免截掉按钮。
    unsafe {
        if !rects.is_empty() {
            let region = CreateRectRgn(0, 0, 0, 0);
            if !region.is_null() {
                let ok = rects.iter().all(|&[l, t, r, b]| {
                    let part = CreateRectRgn(l, t, r, b);
                    if part.is_null() {
                        return false;
                    }
                    let merged = CombineRgn(region, region, part, RGN_OR);
                    DeleteObject(part);
                    merged != 0
                });
                if ok && SetWindowRgn(hwnd, region, 1) != 0 {
                    return;
                }
                DeleteObject(region);
            }
        }
        SetWindowRgn(hwnd, std::ptr::null_mut(), 1);
    }
}
