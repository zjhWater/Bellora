//! 主挂件的物理坐标、窗口缩放、停靠与位置保存。
use super::Shared;
use crate::engine::{layout, now_ms, PersistedState, Pos};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, SyncSender};
use std::time::Duration;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

const SNAP_SETTLE: Duration = Duration::from_millis(150);
const SNAP_THRESHOLD_LOGICAL: f64 = 48.0;
static MOVED_SUPPRESS_UNTIL_MS: AtomicU64 = AtomicU64::new(0);

fn suppress_moved_persist(ms: u64) {
    MOVED_SUPPRESS_UNTIL_MS.store(now_ms() as u64 + ms, Ordering::Relaxed);
}

struct MoveSignal(SyncSender<()>);

pub(super) fn moved(app: &AppHandle) {
    // 程序调整尺寸时也会触发移动事件，此时还不能取到最终外框。
    if (now_ms() as u64) < MOVED_SUPPRESS_UNTIL_MS.load(Ordering::Relaxed) && !left_button_down() {
        return;
    }
    if let Some(signal) = app.try_state::<MoveSignal>() {
        let _ = signal.0.try_send(());
    }
}

pub(super) fn watch(app: AppHandle) {
    // 仅保留一次待处理的移动信号。没有拖动时阻塞等待，不定时唤醒。
    let (send, moves) = mpsc::sync_channel(1);
    app.manage(MoveSignal(send));
    std::thread::spawn(move || {
        while moves.recv().is_ok() {
            while moves.recv_timeout(SNAP_SETTLE).is_ok() || left_button_down() {}
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Some(window) = handle.get_webview_window("main") {
                    let _ = snap_main_window(&handle, &window);
                }
            });
        }
    });
}

#[cfg(windows)]
fn left_button_down() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    unsafe { (GetAsyncKeyState(i32::from(VK_LBUTTON)) as u16 & 0x8000) != 0 }
}

#[cfg(not(windows))]
fn left_button_down() -> bool {
    false
}

fn snap_main_window(app: &AppHandle, window: &WebviewWindow) -> tauri::Result<()> {
    if window.is_minimized()? {
        return Ok(());
    }
    let pos = window.outer_position()?;
    let size = window.outer_size()?;
    let center = (
        pos.x + size.width as i32 / 2,
        pos.y + size.height as i32 / 2,
    );
    let Some(work) = work_area_for(window, center) else {
        return Ok(());
    };
    let scale = window.scale_factor().unwrap_or(1.0);
    let threshold = (SNAP_THRESHOLD_LOGICAL * scale).round() as i32;
    let (x, y) = layout::snap_to_corner((pos.x, pos.y), (size.width, size.height), work, threshold)
        .unwrap_or((pos.x, pos.y));
    if pos.x != x || pos.y != y {
        suppress_moved_persist(500);
        window.set_position(PhysicalPosition::new(x, y))?;
    }
    persist_pos(app, window, (x + size.width as i32, y + size.height as i32));
    Ok(())
}

pub(super) fn persist_pos(app: &AppHandle, window: &WebviewWindow, corner: (i32, i32)) {
    let Some(shared) = app.try_state::<Shared>() else {
        return;
    };
    let corner = match work_area_for(window, (corner.0 - 1, corner.1 - 1)) {
        Some(work) => layout::clamp_corner(corner, work),
        None => corner,
    };
    let Ok(mut guard) = shared.lock() else {
        return;
    };
    let pos = Pos {
        x: corner.0,
        y: corner.1,
    };
    if guard.timer.state().pos == Some(pos) {
        return;
    }
    guard.timer.set_pos(pos);
    let _ = guard.save();
}

/// Work area (physical pixels) of the monitor containing `point`: prefers the
/// work-area hit, then the monitor bounds, then the window's/primary monitor.
fn work_area_for(window: &WebviewWindow, point: (i32, i32)) -> Option<(i32, i32, u32, u32)> {
    let pick = |m: &tauri::Monitor| {
        let wa = m.work_area();
        (wa.position.x, wa.position.y, wa.size.width, wa.size.height)
    };
    let within = |x: i32, y: i32, w: u32, h: u32| {
        point.0 >= x && point.0 < x + w as i32 && point.1 >= y && point.1 < y + h as i32
    };
    let monitors = window.available_monitors().ok()?;
    if let Some(m) = monitors.iter().find(|m| {
        let (x, y, w, h) = pick(m);
        within(x, y, w, h)
    }) {
        return Some(pick(m));
    }
    if let Some(m) = monitors.iter().find(|m| {
        let p = m.position();
        let s = m.size();
        within(p.x, p.y, s.width, s.height)
    }) {
        return Some(pick(m));
    }
    let fallback = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    Some(pick(&fallback))
}

pub(super) fn restore_position(
    window: &WebviewWindow,
    state: &PersistedState,
) -> tauri::Result<()> {
    match state.pos {
        Some(pos) => {
            let size = window.outer_size()?;
            let corner =
                match work_area_for(window, (pos.x.saturating_sub(1), pos.y.saturating_sub(1))) {
                    Some(work) => {
                        layout::clamp_window_corner((pos.x, pos.y), (size.width, size.height), work)
                    }
                    None => (pos.x, pos.y),
                };
            let x = corner.0 - size.width as i32;
            let y = corner.1 - size.height as i32;
            window.set_position(PhysicalPosition::new(x, y))
        }
        None => place_default(window),
    }
}

fn place_default(window: &WebviewWindow) -> tauri::Result<()> {
    // 取挂件当前所在显示器（首次启动即主显示器），避免多屏时按主屏坐标放到左上角。
    let monitor = window.current_monitor()?.or(window.primary_monitor()?);
    let Some(monitor) = monitor else {
        return Ok(());
    };
    let size = window.outer_size()?;
    let scale = monitor.scale_factor();
    let wa = monitor.work_area();
    let margin_x = (28.0 * scale).round() as i32;
    let margin_y = (160.0 * scale).round() as i32;
    let x = wa.position.x + wa.size.width as i32 - size.width as i32 - margin_x;
    let y = wa.position.y + wa.size.height as i32 - size.height as i32 - margin_y;
    window.set_position(PhysicalPosition::new(x, y))
}

/// Resize keeping the bottom-right corner fixed on screen, clamped into the
/// monitor work area.
pub(super) fn resize_anchored(
    app: &AppHandle,
    window: &WebviewWindow,
    width: f64,
    height: f64,
) -> tauri::Result<()> {
    let (width, height) = layout::clamp_size(width, height);
    let scale = window.scale_factor()?;
    let old_pos = window.outer_position()?;
    let old_size = window.outer_size()?;
    let new_w = (width * scale).round().max(1.0) as u32;
    let new_h = (height * scale).round().max(1.0) as u32;
    let center = (
        old_pos.x + old_size.width as i32 / 2,
        old_pos.y + old_size.height as i32 / 2,
    );
    let work = work_area_for(window, center);
    let (left, top) = work.map(|w| (w.0, w.1)).unwrap_or_default();
    let (x, y) = layout::anchored_position(
        (old_pos.x - left, old_pos.y - top),
        (old_size.width, old_size.height),
        (new_w, new_h),
    );
    let corner = (left + x + new_w as i32, top + y + new_h as i32);
    let corner = match work {
        Some(area) => layout::clamp_window_corner(corner, (new_w, new_h), area),
        None => corner,
    };
    suppress_moved_persist(500);
    window.set_position(PhysicalPosition::new(
        corner.0 - new_w as i32,
        corner.1 - new_h as i32,
    ))?;
    window.set_size(PhysicalSize::new(new_w, new_h))?;
    persist_pos(app, window, corner);
    Ok(())
}
