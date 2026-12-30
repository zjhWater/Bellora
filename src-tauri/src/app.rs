mod position;

use position::{persist_pos, resize_anchored, restore_position};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewWindow, WindowEvent};
use tauri_plugin_notification::{Action, ActionType, NotificationExt};

use crate::engine::history;
use crate::engine::layout;
use crate::engine::timer::tick_with_desktop;
use crate::engine::{
    now_ms, CloseAction, DesktopEvent, Event, HistoryReport, InputActivity, Lang, PersistedState,
    Settings, Storage, Timer,
};
use crate::windows_input::InputMonitor;
use crate::windows_shell::{fullscreen_active, Balloon};

pub struct AppInner {
    timer: Timer,
    storage: Storage,
    unsaved_ticks: u32,
    _state_lock: std::fs::File,
}

impl AppInner {
    fn save(&mut self) -> Result<(), String> {
        static WARNED: AtomicBool = AtomicBool::new(false);
        let result = self.storage.save(self.timer.state());
        // 写入失败时保留待保存标记，即便下班后也会重试。
        self.unsaved_ticks = u32::from(result.is_err());
        if let Err(err) = &result {
            if !WARNED.swap(true, Ordering::Relaxed) {
                let message = format!(
                    "存档失败 / Save failed\n{}\n{err}",
                    self.storage.path().display()
                );
                std::thread::spawn(move || warn(&message));
            }
        } else {
            WARNED.store(false, Ordering::Relaxed);
        }
        result.map_err(|err| err.to_string())
    }
}

type Shared = Mutex<AppInner>;

fn warn(message: &str) {
    eprintln!("{message}");
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONWARNING};
        let text: Vec<_> = message.encode_utf16().chain([0]).collect();
        // 字符串在同步对话框关闭前保持有效。
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                windows_sys::w!("Bellora"),
                MB_ICONWARNING,
            );
        }
    }
}

fn save_and_quit(app: &AppHandle) {
    // 松开鼠标后立即退出时，位置可能还没到延迟保存的时刻。
    let corner = app.get_webview_window("main").and_then(|window| {
        if window.is_minimized().ok()? {
            return None;
        }
        let pos = window.outer_position().ok()?;
        let size = window.outer_size().ok()?;
        Some(crate::engine::Pos {
            x: pos.x + size.width as i32,
            y: pos.y + size.height as i32,
        })
    });
    let shared = app.state::<Shared>();
    let Ok(mut guard) = shared.lock() else { return };
    if let Some(corner) = corner {
        guard.timer.set_pos(corner);
    }
    if guard.save().is_err() {
        return;
    }
    drop(guard);
    app.exit(0);
}

const SAVE_EVERY_TICKS: u32 = 15;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .on_page_load(|window, payload| {
            // 配置窗口在 setup 状态注册前可能已开始加载；页面加载完成后再初始化。
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
                && window.app_handle().try_state::<Shared>().is_some()
            {
                let _ = window.eval("window.dispatchEvent(new Event('app-page-loaded'))");
            }
        })
        .setup(|app| {
            // 隔离存档：仅当显式设置环境变量时启用，便于 UI/勿扰冒烟测试，
            // 不污染真实 %APPDATA%\Reminder4Health\state.json。默认行为不变。
            let storage = match std::env::var_os("REMINDER4HEALTH_STATE") {
                Some(dir) => Storage::new(std::path::PathBuf::from(dir).join("state.json")),
                None => Storage::new(Storage::default_path()),
            };

            let state_lock = match storage.lock() {
                Ok(lock) => lock,
                Err(err) => {
                    if err.kind() == std::io::ErrorKind::WouldBlock {
                        warn("程序已在运行，请从托盘打开。\nAlready running. Open the widget from the tray.");
                    } else {
                        warn(&format!("无法打开存档 / Cannot open state file\n{err}"));
                    }
                    app.handle().exit(0);
                    return Ok(());
                }
            };
            let load = match storage.load() {
                Ok(load) => load,
                Err(err) => {
                    warn(&format!("无法读取或备份存档，已停止启动 / Cannot read or back up save file\n{}\n{err}", storage.path().display()));
                    app.handle().exit(1);
                    return Ok(());
                }
            };
            if let Some(issue) = &load.issue {
                warn(issue);
            }
            let timer = Timer::new(load.state, now_ms());
            let snapshot = timer.snapshot();
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(windows)]
                crate::widget_region::remove_frame(&window);
                let _ = restore_position(&window, &snapshot);
                if snapshot.runtime.mini {
                    let (width, height) = layout::mini_size(
                        snapshot.settings.water_goal,
                        snapshot.settings.scale,
                    );
                    let _ = resize_anchored(app.handle(), &window, width, height);
                }
            }
            app.manage(Shared::new(AppInner {
                timer,
                storage,
                // 首次运行、跨日或恢复旧存档时，初始规范化结果也要保存一次。
                unsaved_ticks: 1,
                _state_lock: state_lock,
            }));
            // 状态就绪后再通知预创建页面；即使错过加载事件也能安全重读。
            for label in ["main", "settings", "summary"] {
                if let Some(window) = app.get_webview_window(label) {
                    let _ = window.eval("window.dispatchEvent(new Event('app-page-loaded'))");
                }
            }
            // Re-save the (possibly clamped) corner so an off-screen position
            // from an older build heals on disk as well.
            if let Some(window) = app.get_webview_window("main") {
                if let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) {
                    let corner = (pos.x + size.width as i32, pos.y + size.height as i32);
                    persist_pos(app.handle(), &window, corner);
                }
            }
            // 隔离测试实例不读写日常自启注册表。
            if std::env::var_os("REMINDER4HEALTH_STATE").is_none() {
                if let Err(err) = apply_autostart(app.handle(), snapshot.settings.auto_start) {
                    eprintln!("[reminder4health] autostart sync failed: {err}");
                }
            }
            build_tray(app.handle())?;
            localize_tray(app.handle(), snapshot.settings.lang);
            configure_notifications(app.handle());
            spawn_ticker(app.handle().clone());
            position::watch(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
                // 配置窗口常驻：所有窗口关闭都转为隐藏，避免销毁后无法重新打开。
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    if window.label() == "settings" {
                        let _ = close_settings(window.app_handle().clone());
                    } else {
                        let _ = window.hide();
                    }
                }
                WindowEvent::Moved(_) if window.label() == "main" => {
                    position::moved(window.app_handle());
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_state,
            follow_scene,
            crate::widget_region::widget_region,
            power,
            away,
            back,
            drink,
            drink_to,
            ack,
            snooze,
            pause_today,
            resume,
            update_settings,
            set_mini,
            close_from_button,
            resize_window,
            adjust_scale,
            history_report,
            open_summary,
            open_settings,
            close_settings,
            hide_toast,
            open_from_toast
        ])
        .run(tauri::generate_context!())
        .expect("failed to run reminder4health");
}

fn apply<F>(app: &AppHandle, shared: State<'_, Shared>, mutate: F) -> Result<PersistedState, String>
where
    F: FnOnce(&mut Timer) -> Vec<Event>,
{
    let (events, snapshot, saved) = {
        let mut guard = shared.lock().map_err(|err| err.to_string())?;
        let events = mutate(&mut guard.timer);
        let snapshot = guard.timer.snapshot();
        (events, snapshot, guard.save())
    };
    after_change(app, &events, &snapshot);
    saved.map(|_| snapshot)
}

fn after_change(app: &AppHandle, events: &[Event], snapshot: &PersistedState) {
    // 先发布对应快照，避免卡片读取上一杯的标识。
    let _ = app.emit("state-changed", snapshot);
    // 同时到期时先显示站立卡，满杯操作排队到站立卡关闭。
    let is_cup = |event: &&Event| matches!(event, Event::CupFull | Event::CupRetry);
    for event in events
        .iter()
        .filter(|event| !is_cup(event))
        .chain(events.iter().filter(is_cup))
    {
        let _ = app.emit("timer-event", event.name());
    }
    let stand = events
        .iter()
        .find(|event| matches!(event, Event::Remind | Event::RetryRemind));
    let cup = events.iter().find(is_cup);
    if let Some(event) = stand.or(cup) {
        notify(app, event, snapshot, stand.is_some() && cup.is_some());
    }
}

#[derive(Clone, serde::Serialize)]
struct ToastPayload<'a> {
    title: &'a str,
    body: &'a str,
}

fn chinese(lang: Lang) -> bool {
    match lang {
        Lang::Zh => true,
        Lang::En => false,
        #[cfg(windows)]
        Lang::Auto => unsafe {
            windows_sys::Win32::Globalization::GetUserDefaultUILanguage() & 0x3ff == 4
        },
        #[cfg(not(windows))]
        Lang::Auto => false,
    }
}

fn notifications_enabled(app: &AppHandle) -> bool {
    #[cfg(windows)]
    {
        use windows::UI::Notifications::{NotificationSetting, ToastNotificationManager};
        let id = windows::core::HSTRING::from(&app.config().identifier);
        use windows_sys::Win32::UI::Shell::{
            SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS,
        };
        let mut status = 0;
        // 系统忙、演示或勿扰时，隐藏的挂件需要独立提示。
        if unsafe { SHQueryUserNotificationState(&mut status) } == 0
            && status != QUNS_ACCEPTS_NOTIFICATIONS
        {
            return false;
        }
        ToastNotificationManager::CreateToastNotifierWithId(&id)
            .and_then(|notifier| notifier.Setting())
            .is_ok_and(|setting| setting == NotificationSetting::Enabled)
    }
    #[cfg(not(windows))]
    true
}

fn notify(app: &AppHandle, event: &Event, snapshot: &PersistedState, both: bool) {
    let zh = chinese(snapshot.settings.lang);
    let (title, body) = match (event, zh) {
        (_, true) if both => ("该起身喝水啦", "站起来活动一下，顺便接杯水吧。"),
        (_, false) if both => (
            "Time to stand and drink",
            "Take a walk and refill your glass.",
        ),
        (Event::Remind, true) => ("该站起来活动一下了", "起来走走，活动一下腰背。"),
        (Event::Remind, false) => ("Time to stand", "Take a short walk and stretch."),
        (Event::RetryRemind, true) => {
            ("再次提醒：起来活动", "上一次提醒还没确认，记得站起来活动。")
        }
        (Event::RetryRemind, false) => ("Stand-up reminder", "Remember to get up and move around."),
        (Event::CupFull | Event::CupRetry, true) => ("该喝水啦", "已经专注一小时，去接杯水吧。"),
        (Event::CupFull | Event::CupRetry, false) => (
            "Time for water",
            "An hour at your desk. Take a water break.",
        ),
        (Event::ReminderHide, _) => return,
    };
    let hidden = app
        .get_webview_window("main")
        .is_some_and(|window| !window.is_visible().unwrap_or(true));
    let title = if snapshot.settings.pet_name.is_empty() {
        title.to_owned()
    } else {
        format!("{} · {title}", snapshot.settings.pet_name)
    };
    let mut notification = app.notification().builder().title(&title).body(body);
    if both || matches!(event, Event::CupFull | Event::CupRetry) {
        notification = notification
            .action_type_id(if zh { "drink" } else { "drink-en" })
            .extra("fullSince", snapshot.day.full_since);
    }
    // Windows 可能在提交后静默过滤，先检查系统允许状态。
    let submitted = snapshot.settings.notifications
        && (!hidden || notifications_enabled(app))
        && notification.show().is_ok();
    if hidden && !submitted {
        show_toast(app, &title, body);
    }
}

fn show_toast(app: &AppHandle, title: &str, body: &str) {
    let Some(window) = app.get_webview_window("toast") else {
        return;
    };
    let _ = app.emit_to("toast", "toast-show", ToastPayload { title, body });
    position_toast(&window);
    let _ = window.show();
}

fn hide_toast_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("toast") {
        let _ = window.hide();
    }
}

/// 贴在主屏右下角任务栏上方，和 Windows 通知的位置一致。
fn position_toast(window: &WebviewWindow) {
    let Ok(Some(monitor)) = window.primary_monitor() else {
        return;
    };
    let Ok(size) = window.outer_size() else {
        return;
    };
    let area = monitor.work_area();
    let margin = (12.0 * monitor.scale_factor()).round() as i32;
    let x = area.position.x + area.size.width as i32 - size.width as i32 - margin;
    let y = area.position.y + area.size.height as i32 - size.height as i32 - margin;
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

fn configure_notifications(app: &AppHandle) {
    // 插件 2.8.1 在 Windows toast 显示期间支持按钮回调；通知中心旧通知不保证回调。
    let action = Action::builder("drink", "已喝一杯").build();
    let english = Action::builder("drink", "I drank a cup").build();
    if let Err(err) = app.notification().register_action_types(vec![
        ActionType::builder("drink").actions(vec![action]).build(),
        ActionType::builder("drink-en")
            .actions(vec![english])
            .build(),
    ]) {
        eprintln!("[reminder4health] notification action registration failed: {err}");
        return;
    }
    let action_app = app.clone();
    let _ = app.notification().on_action(move |action| {
        if action.action_id() != "drink" {
            return;
        }
        let Some(since) = action
            .notification()
            .and_then(|n| n.extra().get("fullSince"))
            .and_then(|v| v.as_i64())
        else {
            return;
        };
        let _ = apply(&action_app, action_app.state::<Shared>(), |timer| {
            timer.drink_full(since, now_ms())
        });
    });
}

fn fullscreen_quiet_hint(app: &AppHandle, event: &DesktopEvent, lang: Lang) {
    let zh = chinese(lang);
    let body = match event {
        DesktopEvent::QuietStand => {
            if zh {
                "退出全屏后将提醒你起身。"
            } else {
                "Stand-up reminder deferred until you leave fullscreen."
            }
        }
        DesktopEvent::QuietCup => {
            if zh {
                "退出全屏后将提醒你喝水。"
            } else {
                "Water reminder deferred until you leave fullscreen."
            }
        }
        DesktopEvent::Event(_) => return,
    };
    if let Some(balloon) = app.try_state::<Balloon>() {
        balloon.show("Bellora", body);
    }
}

struct TrayLabels([MenuItem<tauri::Wry>; 4]);

fn localize_tray(app: &AppHandle, lang: Lang) {
    let labels = if chinese(lang) {
        ["显示挂件", "暂停/恢复", "本周小结", "退出"]
    } else {
        ["Show widget", "Pause / Resume", "This week", "Quit"]
    };
    if let Some(items) = app.try_state::<TrayLabels>() {
        for (item, label) in items.0.iter().zip(labels) {
            let _ = item.set_text(label);
        }
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示挂件", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "toggle-pause", "暂停/恢复", true, None::<&str>)?;
    let summary = MenuItem::with_id(app, "summary", "本周小结 / This week", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &pause, &summary, &quit])?;

    app.manage(TrayLabels([show, pause, summary, quit]));
    let mut builder = TrayIconBuilder::new()
        .tooltip("Bellora")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::DoubleClick {
                    button: MouseButton::Left,
                    ..
                }
            ) {
                show_main(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            "summary" => show_summary(app),
            "toggle-pause" => toggle_pause(app),
            "quit" => save_and_quit(app),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn open_summary(app: AppHandle) {
    show_summary(&app);
}

fn show_summary(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("summary") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.emit("refresh-summary", ());
    }
}

/// 打开设置面板：独立窗口，定位在挂件旁边的空余位置，不遮挡挂件。
#[tauri::command]
fn open_settings(app: AppHandle) -> Result<(), String> {
    let main = app
        .get_webview_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let pos = main.outer_position().map_err(|e| e.to_string())?;
    let size = main.outer_size().map_err(|e| e.to_string())?;
    let monitor = main
        .current_monitor()
        .map_err(|e| e.to_string())?
        .or(main.primary_monitor().map_err(|e| e.to_string())?)
        .ok_or_else(|| "no monitor".to_string())?;
    let wa = monitor.work_area();
    let scale = monitor.scale_factor();
    let window = app
        .get_webview_window("settings")
        .ok_or_else(|| "settings window not found".to_string())?;
    // 用面板窗口的真实外框尺寸定位（含标题栏装饰），避免按逻辑尺寸估算出现重叠。
    let panel_size = window.outer_size().map_err(|e| e.to_string())?;
    // 跟随挂件：优先上方，空间不足时依次下方、左侧、右侧，再就近钳制。
    let gap = (12.0 * scale).round() as i32;
    let (x, y) = layout::panel_position(
        (pos.x, pos.y, size.width, size.height),
        (panel_size.width, panel_size.height),
        (wa.position.x, wa.position.y, wa.size.width, wa.size.height),
        gap,
    );
    // 最小化状态的窗口 show 不会自动还原，先取消最小化再显示。
    let _ = window.unminimize();
    // 尺寸和坐标系都是物理像素，直接用 PhysicalPosition 定位。
    window
        .set_position(tauri::PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    crate::outside_click::watch(&app, true);
    let _ = app.emit_to("main", "settings-visible", true);
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn close_settings(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("settings") {
        window.hide().map_err(|e| e.to_string())?;
        crate::outside_click::watch(&app, false);
        let _ = app.emit_to("main", "settings-visible", false);
    }
    Ok(())
}

fn toggle_pause(app: &AppHandle) {
    let now = now_ms();
    let _ = apply(app, app.state::<Shared>(), |timer| {
        if timer
            .state()
            .runtime
            .paused_until
            .is_some_and(|until| now < until)
        {
            timer.resume(now)
        } else {
            timer.pause_today(now)
        }
    });
}

struct Tick {
    quiet: bool,
    events: Vec<DesktopEvent>,
    snapshot: Option<PersistedState>,
}

impl AppInner {
    fn tick(&mut self, now: i64, input: Option<InputActivity>, fullscreen: bool) -> Tick {
        // 每秒只比较计时器会修改的字段，历史数据只在需要通知界面时复制。
        let before = self.timer.state();
        let runtime = before.runtime.clone();
        let day = before.day.clone();
        let events = tick_with_desktop(&mut self.timer, now, input, fullscreen);
        let state = self.timer.state();
        let transition = runtime != state.runtime
            || day.day_key != state.day.day_key
            || day.full_since != state.day.full_since;
        if day != state.day || self.unsaved_ticks > 0 {
            self.unsaved_ticks += 1;
        }
        let publish = transition || self.unsaved_ticks >= SAVE_EVERY_TICKS;
        if publish {
            let _ = self.save();
        }
        Tick {
            quiet: fullscreen && self.timer.settings().fullscreen_dnd,
            snapshot: (publish || !events.is_empty()).then(|| self.timer.snapshot()),
            events,
        }
    }
}
fn spawn_ticker(app: AppHandle) {
    std::thread::spawn(move || {
        let mut input = InputMonitor::default();
        let mut quiet = false;
        let balloon = Balloon::new();
        if let Some(balloon) = balloon {
            // 气泡通道只承载勿扰提示，图标保持隐藏。
            let _ = app.manage(balloon);
        }
        loop {
            std::thread::sleep(Duration::from_secs(1));
            let now = now_ms();
            let fullscreen = fullscreen_active();
            let activity = input.sample();
            // 查询失败（None）时保持上次已知锁定状态，不误判为锁屏而停掉动画和跟随。
            let locked = activity
                .as_ref()
                .map_or_else(|| input.is_locked(), |a| a.locked);
            if crate::follow::set_locked(locked) {
                let _ = app.emit_to("main", "follow-locked", locked);
            }
            let Tick {
                quiet: dnd,
                events,
                snapshot,
            } = {
                let shared = app.state::<Shared>();
                let Ok(mut guard) = shared.lock() else {
                    continue;
                };
                guard.tick(now, activity, fullscreen)
            };
            #[cfg(windows)]
            if !locked && !dnd {
                if let Some(main) = app.get_webview_window("main") {
                    crate::widget_region::restore_topmost(&main);
                }
            }
            if dnd != quiet {
                quiet = dnd;
                if quiet {
                    hide_toast_window(&app);
                }
                let _ = app.emit_to("main", "fullscreen-quiet", quiet);
            }
            let Some(snapshot) = snapshot else { continue };
            if dnd {
                // 勿扰只抑制提醒出口；计时与自动离座事件照常通知前端。
                for event in &events {
                    if let Some(event) = event.event() {
                        if event != Event::ReminderHide {
                            continue;
                        }
                        let _ = app.emit("timer-event", event.name());
                    } else if snapshot.settings.notifications {
                        fullscreen_quiet_hint(&app, event, snapshot.settings.lang);
                    }
                }
                let _ = app.emit("state-changed", &snapshot);
            } else {
                let normal: Vec<Event> = events.iter().filter_map(|e| e.event()).collect();
                after_change(&app, &normal, &snapshot);
            }
        }
    });
}

#[tauri::command]
fn get_state(shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let guard = shared.lock().map_err(|err| err.to_string())?;
    Ok(guard.timer.snapshot())
}

#[tauri::command]
async fn follow_scene(
    window: WebviewWindow,
    shared: State<'_, Shared>,
    active: bool,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("仅限主挂件".into());
    }
    // 异步命令运行在线程池，configure 等待主线程结果时不会自等死锁。
    let enabled = {
        let guard = shared.lock().map_err(|e| e.to_string())?;
        active && crate::follow::allowed(guard.timer.state())
    };
    crate::follow::configure(window, enabled)
}

#[tauri::command]
fn power(app: AppHandle, shared: State<'_, Shared>, on: bool) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.power(on, now))
}

#[tauri::command]
fn away(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.set_away(true, now))
}

#[tauri::command]
fn back(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.set_away(false, now))
}

#[tauri::command]
fn drink(
    app: AppHandle,
    shared: State<'_, Shared>,
    full_since: Option<i64>,
) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| match full_since {
        Some(since) => timer.drink_full(since, now),
        None => timer.drink(now),
    })
}

#[tauri::command]
fn drink_to(app: AppHandle, shared: State<'_, Shared>, cup: u32) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, move |timer| timer.drink_to(cup, now))
}

/// 文字提示自动消失，或点击后打开挂件。
#[tauri::command]
fn hide_toast(app: AppHandle) {
    hide_toast_window(&app);
}

#[tauri::command]
fn open_from_toast(app: AppHandle) {
    hide_toast_window(&app);
    show_main(&app);
}

#[tauri::command]
fn ack(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.ack(now))
}

#[tauri::command]
fn snooze(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.snooze(now))
}

#[tauri::command]
fn pause_today(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.pause_today(now))
}

#[tauri::command]
fn resume(app: AppHandle, shared: State<'_, Shared>) -> Result<PersistedState, String> {
    let now = now_ms();
    apply(&app, shared, |timer| timer.resume(now))
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    shared: State<'_, Shared>,
    settings: Settings,
) -> Result<PersistedState, String> {
    let now = now_ms();
    let (auto_start_changed, language_changed) = {
        let guard = shared.lock().map_err(|err| err.to_string())?;
        let old = guard.timer.settings();
        (
            old.auto_start != settings.auto_start,
            old.lang != settings.lang,
        )
    };
    if auto_start_changed && std::env::var_os("REMINDER4HEALTH_STATE").is_none() {
        apply_autostart(&app, settings.auto_start)?;
    }
    let snapshot = apply(&app, shared, move |timer| {
        timer.update_settings(settings, now)
    })?;
    if language_changed {
        localize_tray(&app, snapshot.settings.lang);
    }
    Ok(snapshot)
}

fn apply_autostart(app: &AppHandle, enable: bool) -> Result<(), String> {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    let result = if enable {
        manager.enable()
    } else {
        manager.disable()
    };
    result.map_err(|err| format!("开机自启设置失败: {err}"))
}

#[tauri::command]
fn set_mini(
    app: AppHandle,
    shared: State<'_, Shared>,
    mini: bool,
) -> Result<PersistedState, String> {
    // 窗口统一由前端根据最新内容调整，避免两次缩放造成跳动。
    apply(&app, shared, |timer| {
        timer.set_mini(mini);
        Vec::new()
    })
}

/// 右键菜单的关闭项按设置决定隐藏到托盘还是退出。
/// 退出前先保存一次存档，保证当天进度不丢。
#[tauri::command]
fn close_from_button(app: AppHandle, shared: State<'_, Shared>) -> Result<(), String> {
    let action = {
        let guard = shared.lock().map_err(|err| err.to_string())?;
        guard.timer.settings().close_action
    };
    if let Some(window) = app.get_webview_window("main") {
        match action {
            CloseAction::Hide => {
                let _ = window.hide();
            }
            CloseAction::Quit => save_and_quit(&app),
        }
    }
    Ok(())
}

#[tauri::command]
fn history_report(shared: State<'_, Shared>) -> Result<HistoryReport, String> {
    let guard = shared.lock().map_err(|err| err.to_string())?;
    let snapshot = guard.timer.state();
    Ok(history::report(
        now_ms(),
        &snapshot.day,
        &snapshot.history,
        &snapshot.settings,
    ))
}

#[tauri::command]
fn adjust_scale(
    app: AppHandle,
    shared: State<'_, Shared>,
    step: i32,
) -> Result<PersistedState, String> {
    if !matches!(step, -1 | 1) {
        return Err("缩放步长无效".into());
    }
    apply(&app, shared, |timer| {
        let mut settings = timer.settings().clone();
        settings.scale = ((settings.scale * 100.0).round() + (step * 5) as f32) / 100.0;
        timer.update_settings(settings, now_ms())
    })
}

#[tauri::command]
fn resize_window(
    app: AppHandle,
    window: WebviewWindow,
    width: f64,
    height: f64,
) -> Result<(), String> {
    resize_anchored(&app, &window, width, height).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Local, TimeZone};

    #[test]
    fn idle_ticks_skip_disk_and_snapshots_but_transitions_save_immediately() {
        let t = Local
            .with_ymd_and_hms(2026, 3, 10, 12, 0, 0)
            .unwrap()
            .timestamp_millis();
        let dir = std::env::temp_dir().join(format!("reminder4health-tick-{}", std::process::id()));
        let storage = Storage::new(dir.join("state.json"));
        let mut app = AppInner {
            timer: Timer::new(PersistedState::default(), t),
            _state_lock: storage.lock().unwrap(),
            storage,
            unsaved_ticks: 0,
        };
        for i in 1..=60 {
            let tick = app.tick(t + i * 1000, None, true);
            assert!(tick.quiet);
            assert!(tick.snapshot.is_none());
        }
        assert!(!app.storage.path().exists());
        let start = t + 61_000;
        app.timer.power(true, start);
        for i in 1..15 {
            assert!(app.tick(start + i * 1000, None, false).snapshot.is_none());
        }
        assert!(!app.storage.path().exists());
        let tick = app.tick(start + 15_000, None, false);
        assert_eq!(tick.snapshot.unwrap().day.worked_ms, 15_000);
        assert_eq!(app.storage.load().unwrap().state.day.worked_ms, 15_000);
        let lock = InputActivity {
            idle_ms: 0,
            locked: true,
        };
        let tick = app.tick(start + 16_000, Some(lock), false);
        assert!(tick.snapshot.unwrap().runtime.away);
        assert!(app.storage.load().unwrap().state.runtime.away);
        for i in 17..=60 {
            assert!(app
                .tick(start + i * 1000, Some(lock), false)
                .snapshot
                .is_none());
        }
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
