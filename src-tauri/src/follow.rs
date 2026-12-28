//! 只在用户开启 Bellora 且场景可用时接收输入。每帧合并为左右爪动作，不传出键码。
use crate::engine::PersistedState;
use std::sync::atomic::{AtomicBool, Ordering};

static LOCKED: AtomicBool = AtomicBool::new(true);

pub fn set_locked(locked: bool) -> bool {
    LOCKED.swap(locked, Ordering::Relaxed) != locked
}

pub fn allowed(state: &PersistedState) -> bool {
    let rt = &state.runtime;
    state.settings.follow_input && rt.pc_on && !rt.off_work && !rt.away && !rt.mini
}

#[derive(Default, Clone, Copy, serde::Serialize, PartialEq, Debug)]
struct Motion {
    left: bool,
    right: bool,
    action: Option<&'static str>,
    modifier: Option<bool>,
    dx: i8,
    dy: i8,
    wheel: i8,
    press: bool,
    release: bool,
}

impl Motion {
    fn keyboard(&mut self, key: u16, up: bool) {
        // 左右区域各保留一拍。字符、顺序、按键次数均不进入消息。
        match key {
            0x10..=0x12 | 0xa0..=0xa5 => self.modifier = Some(!up),
            _ if up => (),
            0x08 | 0x2e => self.action = Some("erase"),
            0x0d => self.action = Some("enter"),
            0x20 => self.action = Some("space"),
            0x25..=0x28 => self.action = Some("arrow"),
            0x60..=0x6f => self.action = Some("pad"),
            0x09
            | 0x1b
            | 0x31..=0x35
            | 0x41..=0x47
            | 0x51..=0x54
            | 0x56..=0x58
            | 0x5a
            | 0x70..=0x75
            | 0xc0 => self.left = true,
            0x30
            | 0x36..=0x39
            | 0x48..=0x50
            | 0x55
            | 0x59
            | 0x76..=0x7b
            | 0xba..=0xbf
            | 0xdb..=0xde => self.right = true,
            _ => (),
        }
    }
}

#[cfg(windows)]
pub use win::configure;

#[cfg(not(windows))]
pub fn configure(_: tauri::WebviewWindow, _: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::{cell::RefCell, mem::size_of, ptr::null_mut};
    use tauri::{Emitter, WebviewWindow};
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Input::{
                GetRawInputData, RegisterRawInputDevices, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER,
                RIDEV_INPUTSINK, RIDEV_REMOVE, RID_INPUT, RIM_TYPEKEYBOARD, RIM_TYPEMOUSE,
            },
            Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
            WindowsAndMessaging::{
                IsIconic, IsWindowVisible, KillTimer, SetTimer, RI_KEY_BREAK,
                RI_MOUSE_LEFT_BUTTON_DOWN, RI_MOUSE_LEFT_BUTTON_UP, RI_MOUSE_WHEEL, WM_INPUT,
                WM_TIMER,
            },
        },
    };

    const ID: usize = 0x584d;
    struct Scene {
        window: WebviewWindow,
        pending: Motion,
        scheduled: bool,
    }
    thread_local! {
        static SCENE: RefCell<Option<Scene>> = const { RefCell::new(None) };
    }

    fn receive(handle: LPARAM, pending: &mut Motion) {
        let mut data = RAWINPUT::default();
        let mut size = size_of::<RAWINPUT>() as u32;
        // 只接受固定大小的键盘或鼠标数据包，交还给窗口原本的消息处理流程。
        unsafe {
            let n = GetRawInputData(
                handle as _,
                RID_INPUT,
                (&mut data as *mut RAWINPUT).cast(),
                &mut size,
                size_of::<RAWINPUTHEADER>() as u32,
            );
            if n == u32::MAX || n != data.header.dwSize || n > size_of::<RAWINPUT>() as u32 {
                return;
            }
            match data.header.dwType {
                RIM_TYPEKEYBOARD => {
                    let key = data.data.keyboard;
                    pending.keyboard(key.VKey, u32::from(key.Flags) & RI_KEY_BREAK != 0);
                }
                RIM_TYPEMOUSE => {
                    let mouse = data.data.mouse;
                    let buttons = u32::from(mouse.Anonymous.Anonymous.usButtonFlags);
                    if buttons & RI_MOUSE_LEFT_BUTTON_DOWN != 0 {
                        pending.press = true;
                        pending.release = false;
                    }
                    pending.release |= buttons & RI_MOUSE_LEFT_BUTTON_UP != 0;
                    if mouse.lLastX != 0 {
                        pending.dx = mouse.lLastX.signum() as i8;
                    }
                    if mouse.lLastY != 0 {
                        pending.dy = mouse.lLastY.signum() as i8;
                    }
                    if buttons & RI_MOUSE_WHEEL != 0 {
                        // 滚动只传方向，和移动鼠标分开，不携带滚动量。
                        pending.wheel =
                            -(mouse.Anonymous.Anonymous.usButtonData as i16).signum() as i8;
                    }
                }
                _ => (),
            }
        }
    }

    unsafe extern "system" fn procedure(
        hwnd: HWND,
        msg: u32,
        w: WPARAM,
        l: LPARAM,
        _: usize,
        _: usize,
    ) -> LRESULT {
        let flush = msg == WM_TIMER && w == ID;
        if msg == WM_INPUT || flush {
            let active = !LOCKED.load(Ordering::Relaxed)
                && IsWindowVisible(hwnd) != 0
                && IsIconic(hwnd) == 0;
            let send = SCENE.with(|slot| {
                let mut slot = slot.try_borrow_mut().ok()?;
                let scene = slot.as_mut()?;
                if flush {
                    KillTimer(hwnd, ID);
                    scene.scheduled = false;
                    let frame = std::mem::take(&mut scene.pending);
                    return (active && frame != Motion::default())
                        .then(|| (scene.window.clone(), frame));
                }
                if active {
                    receive(l, &mut scene.pending);
                    if !scene.scheduled && scene.pending != Motion::default() {
                        scene.scheduled = SetTimer(hwnd, ID, 32, None) != 0;
                    }
                }
                None
            });
            if let Some((window, frame)) = send {
                let _ = window.emit_to("main", "paw-motion", frame);
            }
        }
        DefSubclassProc(hwnd, msg, w, l)
    }

    pub fn configure(window: WebviewWindow, enabled: bool) -> Result<(), String> {
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                let Ok(handle) = target.hwnd() else { return };
                let hwnd = handle.0 as HWND;
                if SCENE.with(|slot| slot.borrow().is_some()) == enabled {
                    return;
                }
                // 仅在窗口所属线程安装、移除。关闭后立即丢弃尚未送出的那一帧。
                unsafe {
                    let devices = [2, 6].map(|usage| RAWINPUTDEVICE {
                        usUsagePage: 1,
                        usUsage: usage,
                        dwFlags: if enabled {
                            RIDEV_INPUTSINK
                        } else {
                            RIDEV_REMOVE
                        },
                        hwndTarget: if enabled { hwnd } else { null_mut() },
                    });
                    let install = !enabled || SetWindowSubclass(hwnd, Some(procedure), ID, 0) != 0;
                    let ok = install
                        && RegisterRawInputDevices(
                            devices.as_ptr(),
                            2,
                            size_of::<RAWINPUTDEVICE>() as u32,
                        ) != 0;
                    if enabled && ok {
                        SCENE.with(|slot| {
                            slot.replace(Some(Scene {
                                window: target.clone(),
                                pending: Motion::default(),
                                scheduled: false,
                            }))
                        });
                    } else {
                        KillTimer(hwnd, ID);
                        SCENE.with(|slot| slot.replace(None));
                        RemoveWindowSubclass(hwnd, Some(procedure), ID);
                    }
                    if !ok {
                        let _ = target.emit_to("main", "follow-error", ());
                    }
                }
            })
            .map_err(|err| err.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grouping_discards_characters_and_order() {
        let mut a = Motion::default();
        let mut b = Motion::default();
        for key in [0x41, 0x42, 0x4b] {
            a.keyboard(key, false);
        }
        for key in [0x4c, 0x51] {
            b.keyboard(key, false);
        }
        assert_eq!(a, b);
        assert!(a.left && a.right);
        a.keyboard(0x08, true);
        assert_eq!(a, b);
        a.keyboard(0x08, false);
        assert_eq!(a.action, Some("erase"));
        a.keyboard(0x10, true);
        assert_eq!(a.modifier, Some(false));
    }

    #[test]
    fn follow_is_opt_in_and_only_at_work() {
        let mut s = PersistedState::default();
        s.runtime.pc_on = true;
        assert!(!allowed(&s));
        s.settings.follow_input = true;
        assert!(allowed(&s));
        s.runtime.mini = true;
        assert!(!allowed(&s));
        s.runtime.mini = false;
        s.runtime.away = true;
        assert!(!allowed(&s));
        s.runtime.away = false;
        s.runtime.pc_on = false;
        assert!(!allowed(&s));
    }
}
