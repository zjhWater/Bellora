use chrono::{Datelike, Local, TimeZone};

use super::state::{DayState, InputActivity, PersistedState, Phase, Settings};

pub const SEGMENT_LIMIT_MS: i64 = 120_000;
pub const CUP_MS: i64 = 60 * 60 * 1000;
pub const REMIND_ACK_WINDOW_MS: i64 = 60_000;
pub const REMIND_RETRY_DELAY_MS: i64 = 600_000;
pub const CUP_RETRY_DELAY_MS: i64 = 600_000;
pub const SNOOZE_MS: i64 = 5 * 60_000;
pub const MISSED_QUIET_MS: i64 = 5 * 60_000;

/// 勿扰事件的出口类型：`Event` 走原前端/通知路径，`Quiet` 走托盘气泡。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DesktopEvent {
    Event(Event),
    QuietStand,
    QuietCup,
}

impl DesktopEvent {
    pub fn event(self) -> Option<Event> {
        match self {
            DesktopEvent::Event(event) => Some(event),
            _ => None,
        }
    }
}

/// 检测注入点：正常路径复用原状态机；勿扰屏蔽卡片/通知出口并记住待补提醒，
/// 退出全屏后每类最多补发一次。
pub fn tick_with_desktop(
    timer: &mut Timer,
    now: i64,
    input: Option<InputActivity>,
    fullscreen: bool,
) -> Vec<DesktopEvent> {
    let enabled = timer.state.settings.fullscreen_dnd && fullscreen;
    timer.fullscreen = enabled;
    let mut output = Vec::new();
    if !enabled {
        // 退出勿扰：先照常推进一轮，再按记住的待提醒各补发一次（不重复弹同一张卡）。
        output.extend(
            timer
                .tick_with_input(now, input)
                .into_iter()
                .map(DesktopEvent::Event),
        );
        if timer.deferred_cup
            && timer.cup_active()
            && timer.state.day.full_since.is_some()
            && !output
                .iter()
                .any(|event| matches!(event, DesktopEvent::Event(Event::CupFull | Event::CupRetry)))
        {
            output.push(DesktopEvent::Event(Event::CupFull));
        }
        if timer.cup_active() {
            timer.deferred_cup = false;
        }
        if timer.deferred_stand
            && timer.state.runtime.phase == Phase::Idle
            && !output.iter().any(|event| {
                matches!(
                    event,
                    DesktopEvent::Event(Event::Remind | Event::RetryRemind | Event::ReminderHide)
                )
            })
            && timer.reminder_active(now)
            && !timer.state.runtime.mini
        {
            timer.state.runtime.phase = Phase::Shown { shown_at: now };
            timer.state.runtime.next_due_at = None;
            output.push(DesktopEvent::Event(Event::Remind));
        }
        timer.deferred_stand = false;
        return output;
    }

    // 勿扰期间先挂起阶段，再复用累计/满杯检测；到期只记 Quiet，不弹卡。
    if matches!(
        timer.state.runtime.phase,
        Phase::Shown { .. } | Phase::RetryShown { .. }
    ) {
        timer.deferred_stand = true;
        timer.state.runtime.phase = Phase::Idle;
        output.push(DesktopEvent::Event(Event::ReminderHide));
    }
    for event in timer.tick_with_input(now, input) {
        if matches!(event, Event::CupFull | Event::CupRetry) {
            timer.deferred_cup = true;
            output.push(DesktopEvent::QuietCup);
        } else {
            // 锁屏等状态变化仍走原状态机，但正常提醒出口被屏蔽。
            output.push(DesktopEvent::Event(event));
        }
    }
    if timer.reminder_active(now)
        && !timer.state.runtime.mini
        && (timer
            .state
            .runtime
            .next_due_at
            .is_some_and(|due| now >= due)
            || matches!(timer.state.runtime.phase, Phase::WaitingRetry { retry_at } if now >= retry_at))
        && !timer.deferred_stand
    {
        timer.deferred_stand = true;
        timer.state.runtime.phase = Phase::Idle;
        output.push(DesktopEvent::QuietStand);
    }
    output
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    Remind,
    RetryRemind,
    ReminderHide,
    CupFull,
    CupRetry,
}

impl Event {
    pub fn name(self) -> &'static str {
        match self {
            Event::Remind => "Remind",
            Event::RetryRemind => "RetryRemind",
            Event::ReminderHide => "ReminderHide",
            Event::CupFull => "CupFull",
            Event::CupRetry => "CupRetry",
        }
    }
}

pub fn now_ms() -> i64 {
    Local::now().timestamp_millis()
}

pub fn day_key(now: i64) -> String {
    match Local.timestamp_millis_opt(now).single() {
        Some(dt) => format!("{}-{}-{}", dt.year(), dt.month(), dt.day()),
        None => String::new(),
    }
}

fn end_of_day(now: i64) -> Option<i64> {
    let dt = Local.timestamp_millis_opt(now).single()?;
    let tomorrow = dt.date_naive().succ_opt()?;
    let midnight = tomorrow.and_hms_opt(0, 0, 0)?;
    Local
        .from_local_datetime(&midnight)
        .earliest()
        .map(|local| local.timestamp_millis())
}

pub struct Timer {
    state: PersistedState,
    last_tick: Option<i64>,
    locked: bool,
    fullscreen: bool,
    deferred_stand: bool,
    deferred_cup: bool,
}

impl Timer {
    pub fn new(mut state: PersistedState, now: i64) -> Self {
        state.settings.normalize();
        // 存档可能来自较旧版本或手动编辑，不让无效的离座标记影响下一次上班。
        state.runtime.away &= state.runtime.pc_on;
        state.runtime.auto_away &= state.runtime.away;
        state.day.water_ms = state.day.water_ms.max(0);
        state.day.worked_ms = state.day.worked_ms.max(0);
        let mut timer = Self {
            state,
            last_tick: None,
            locked: false,
            fullscreen: false,
            deferred_stand: false,
            deferred_cup: false,
        };
        timer.ensure_day(now);
        timer.state.runtime.mini &= timer.state.settings.water_on;
        timer.dismiss_lost_card();
        // 旧存档可能只存下空期限，恢复时从完整间隔重新开始。
        if timer.reminder_active(now)
            && timer.state.runtime.phase == Phase::Idle
            && timer.state.runtime.next_due_at.is_none()
        {
            timer.state.runtime.next_due_at = Some(now + timer.interval_ms());
        }
        timer
    }

    pub fn snapshot(&self) -> PersistedState {
        self.state.clone()
    }

    /// 持有应用锁时直接借用，只有跨线程发送快照才需要复制历史记录。
    pub fn state(&self) -> &PersistedState {
        &self.state
    }

    pub fn settings(&self) -> &Settings {
        &self.state.settings
    }

    fn interval_ms(&self) -> i64 {
        i64::from(self.state.settings.interval) * 60_000
    }

    fn ensure_day(&mut self, now: i64) -> bool {
        let key = day_key(now);
        if self.state.day.day_key == key {
            return false;
        }
        if !self.state.day.day_key.is_empty() {
            super::history::push_record(
                &mut self.state.history,
                super::state::DayRecord::from_day(&self.state.day),
            );
        }
        self.state.day = DayState::fresh(key);
        self.last_tick = None;
        self.state.runtime.pc_on = false;
        self.state.runtime.away = false;
        self.state.runtime.auto_away = false;
        self.state.runtime.off_work = false;
        self.state.runtime.paused_until = None;
        self.state.runtime.next_due_at = None;
        self.state.runtime.phase = Phase::Idle;
        self.state.runtime.cup_retried = false;
        self.deferred_stand = false;
        self.deferred_cup = false;
        true
    }

    fn reminder_active(&self, now: i64) -> bool {
        let rt = &self.state.runtime;
        if !rt.pc_on || rt.away || rt.off_work {
            return false;
        }
        match rt.paused_until {
            Some(until) => now >= until,
            None => true,
        }
    }

    pub fn tick_with_input(&mut self, now: i64, activity: Option<InputActivity>) -> Vec<Event> {
        // 先处理跨天，避免旧的输入状态重新激活已收工的挂件。
        let mut events = Vec::new();
        if let Some(input) = activity {
            self.locked = input.locked;
        }
        if self.ensure_day(now) {
            return events;
        }
        if self.state.runtime.pc_on {
            if let Some(input) = activity {
                let idle = self.state.settings.smart_away
                    && input.idle_ms >= self.state.settings.away_idle_minutes * 60_000;
                // 关闭空闲检测后仍不累计锁屏时间。
                if (input.locked || idle) && !self.state.runtime.away {
                    events = self.set_away(true, now);
                    self.state.runtime.auto_away = true;
                } else if !input.locked && !idle && self.state.runtime.auto_away {
                    // 新输入使空闲时长回落到阈值以下，不依赖恰好采到 0 秒。
                    events = self.set_away(false, now);
                }
            }
        }
        self.accumulate(now);
        self.check_cup(now, &mut events);
        self.advance_reminder(now, &mut events);
        events
    }

    pub fn tick(&mut self, now: i64) -> Vec<Event> {
        self.tick_with_input(now, None)
    }

    // 计时条件变化前，按旧状态结算到用户操作的时刻。
    fn accumulate(&mut self, now: i64) {
        if let Some(prev) = self.last_tick {
            let dt = now - prev;
            if dt > 0
                && dt < SEGMENT_LIMIT_MS
                && self.state.runtime.pc_on
                && !self.state.runtime.away
            {
                self.state.day.worked_ms = self.state.day.worked_ms.saturating_add(dt);
                if self.state.settings.water_on && !self.state.runtime.off_work {
                    self.state.day.water_ms = self.state.day.water_ms.saturating_add(dt);
                }
            }
        }
        self.last_tick = Some(now);
    }

    // 重启或收起后已没有可操作的卡片，仍保留原定重试。
    fn dismiss_lost_card(&mut self) {
        let interval = self.interval_ms();
        let rt = &mut self.state.runtime;
        match rt.phase {
            Phase::Shown { shown_at } => {
                rt.phase = Phase::WaitingRetry {
                    retry_at: shown_at.saturating_add(REMIND_ACK_WINDOW_MS + REMIND_RETRY_DELAY_MS),
                };
                rt.next_due_at = None;
            }
            Phase::RetryShown { shown_at } => {
                rt.phase = Phase::Idle;
                rt.next_due_at = Some(shown_at.saturating_add(REMIND_ACK_WINDOW_MS + interval));
            }
            _ => {}
        }
    }

    fn cup_active(&self) -> bool {
        let rt = &self.state.runtime;
        self.state.settings.water_on
            && rt.pc_on
            && !rt.away
            && !(rt.mini && self.state.day.drinks >= self.state.settings.water_goal)
    }

    fn check_cup(&mut self, now: i64, events: &mut Vec<Event>) {
        if !self.cup_active() {
            return;
        }
        if self.state.day.full_since.is_none() && self.state.day.water_ms >= CUP_MS {
            self.state.day.full_since = Some(now);
            self.state.runtime.cup_retried = false;
            events.push(Event::CupFull);
            return;
        }
        if let Some(since) = self.state.day.full_since {
            if !self.state.runtime.cup_retried && now.saturating_sub(since) >= CUP_RETRY_DELAY_MS {
                self.state.runtime.cup_retried = true;
                events.push(Event::CupRetry);
            }
        }
    }

    fn advance_reminder(&mut self, now: i64, events: &mut Vec<Event>) {
        if self.fullscreen {
            return;
        }
        if self.state.runtime.mini {
            return;
        }
        if !self.reminder_active(now) {
            if self.state.runtime.phase != Phase::Idle {
                self.state.runtime.phase = Phase::Idle;
                events.push(Event::ReminderHide);
            }
            return;
        }

        for _ in 0..8 {
            let interval = self.interval_ms();
            match self.state.runtime.phase {
                Phase::Idle => {
                    let Some(due) = self.state.runtime.next_due_at else {
                        // 勿扰期间切换迷你模式可能取消一条待补发的提醒。
                        self.state.runtime.next_due_at = Some(now + interval);
                        break;
                    };
                    if now < due {
                        break;
                    }
                    if now.saturating_sub(due) > MISSED_QUIET_MS {
                        self.state.runtime.next_due_at = Some(now + interval);
                        break;
                    }
                    self.state.runtime.phase = Phase::Shown { shown_at: now };
                    events.push(Event::Remind);
                }
                Phase::Shown { shown_at } => {
                    if now - shown_at < REMIND_ACK_WINDOW_MS {
                        break;
                    }
                    self.state.runtime.phase = Phase::WaitingRetry {
                        retry_at: shown_at + REMIND_ACK_WINDOW_MS + REMIND_RETRY_DELAY_MS,
                    };
                    self.state.runtime.next_due_at = None;
                    events.push(Event::ReminderHide);
                }
                Phase::WaitingRetry { retry_at } => {
                    if now < retry_at {
                        break;
                    }
                    if now.saturating_sub(retry_at) > MISSED_QUIET_MS {
                        self.state.runtime.phase = Phase::Idle;
                        self.state.runtime.next_due_at = Some(now + interval);
                        break;
                    }
                    self.state.runtime.phase = Phase::RetryShown { shown_at: now };
                    events.push(Event::RetryRemind);
                }
                Phase::RetryShown { shown_at } => {
                    if now - shown_at < REMIND_ACK_WINDOW_MS {
                        break;
                    }
                    self.state.runtime.phase = Phase::Idle;
                    events.push(Event::ReminderHide);
                    self.state.runtime.next_due_at = Some(now + interval);
                }
            }
        }
    }

    pub fn power(&mut self, on: bool, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        if self.state.runtime.pc_on == on {
            return Vec::new();
        }
        self.accumulate(now);
        self.deferred_cup = false;
        self.deferred_stand = false;
        self.state.runtime.auto_away = false;
        let mut events = Vec::new();
        let interval = self.interval_ms();
        if on {
            let rt = &mut self.state.runtime;
            rt.pc_on = true;
            rt.away = false;
            rt.off_work = false;
            self.state.runtime.next_due_at = self.reminder_active(now).then_some(now + interval);
            self.state.runtime.phase = Phase::Idle;
        } else {
            if self.state.runtime.phase != Phase::Idle {
                events.push(Event::ReminderHide);
            }
            let rt = &mut self.state.runtime;
            rt.pc_on = false;
            rt.away = false;
            rt.off_work = true;
            rt.next_due_at = None;
            self.state.runtime.phase = Phase::Idle;
        }
        events
    }

    pub fn set_away(&mut self, away: bool, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        if !self.state.runtime.pc_on || self.state.runtime.away == away {
            return Vec::new();
        }
        self.accumulate(now);
        self.deferred_stand = false;
        self.state.runtime.auto_away = false;
        let mut events = Vec::new();
        let interval = self.interval_ms();
        if away {
            if self.state.runtime.phase != Phase::Idle {
                events.push(Event::ReminderHide);
            }
            self.state.runtime.phase = Phase::Idle;
            self.state.runtime.away = true;
            self.state.runtime.next_due_at = None;
        } else {
            self.state.runtime.away = false;
            if self.reminder_active(now) {
                self.state.runtime.next_due_at = Some(now + interval);
                self.state.runtime.phase = Phase::Idle;
            }
        }
        events
    }

    pub fn drink(&mut self, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        self.record_drinks(self.state.day.drinks.saturating_add(1), now);
        Vec::new()
    }

    fn record_drinks(&mut self, count: u32, now: i64) {
        self.accumulate(now);
        self.state.day.drinks = count;
        self.state.day.water_ms = 0;
        self.state.day.full_since = None;
        self.state.runtime.cup_retried = false;
        self.deferred_cup = false;
    }

    /// 过期卡片和通知不能重复记账。
    pub fn drink_full(&mut self, since: i64, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        if self.state.day.full_since == Some(since) && self.state.settings.water_on {
            return self.drink(now);
        }
        Vec::new()
    }

    pub fn drink_to(&mut self, cup: u32, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        let goal = self.state.settings.water_goal;
        let target = cup.min(goal);
        if target > self.state.day.drinks {
            self.record_drinks(target, now);
        }
        Vec::new()
    }

    pub fn ack(&mut self, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        let mut events = Vec::new();
        if self.state.runtime.phase != Phase::Idle {
            self.state.day.stand_acks = self.state.day.stand_acks.saturating_add(1);
        }
        self.deferred_stand = false;
        if self.state.runtime.phase != Phase::Idle {
            events.push(Event::ReminderHide);
        }
        self.state.runtime.phase = Phase::Idle;
        if self.reminder_active(now) {
            self.state.runtime.next_due_at = Some(now + self.interval_ms());
        }
        events
    }

    pub fn snooze(&mut self, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        let mut events = Vec::new();
        if self.state.runtime.phase != Phase::Idle {
            events.push(Event::ReminderHide);
        }
        self.deferred_stand = false;
        self.state.runtime.phase = Phase::Idle;
        self.state.runtime.next_due_at = Some(now + SNOOZE_MS);
        events
    }

    pub fn pause_today(&mut self, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        let mut events = Vec::new();
        if self.state.runtime.phase != Phase::Idle {
            events.push(Event::ReminderHide);
        }
        self.state.runtime.phase = Phase::Idle;
        self.deferred_stand = false;
        self.state.runtime.paused_until = end_of_day(now).or(Some(now + 86_400_000));
        self.state.runtime.next_due_at = None;
        events
    }

    pub fn resume(&mut self, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        self.state.runtime.paused_until = None;
        if self.reminder_active(now) {
            self.state.runtime.phase = Phase::Idle;
            self.state.runtime.next_due_at = Some(now + self.interval_ms());
        }
        Vec::new()
    }

    pub fn update_settings(&mut self, mut settings: Settings, now: i64) -> Vec<Event> {
        self.ensure_day(now);
        let old_interval = self.state.settings.interval;
        let disabled_idle = self.state.settings.smart_away && !settings.smart_away;
        if self.state.settings.water_on != settings.water_on {
            self.accumulate(now);
        }
        settings.normalize();
        self.state.settings = settings;
        if !self.state.settings.water_on {
            self.deferred_cup = false;
            self.state.runtime.mini = false;
        }
        if disabled_idle && !self.locked && self.state.runtime.auto_away {
            return self.set_away(false, now);
        }
        if self.state.settings.interval != old_interval
            && self.reminder_active(now)
            && self.state.runtime.phase == Phase::Idle
        {
            self.deferred_stand = false;
            self.state.runtime.next_due_at = Some(now + self.interval_ms());
        }
        Vec::new()
    }

    pub fn set_mini(&mut self, mini: bool) {
        self.state.runtime.mini = mini && self.state.settings.water_on;
        if self.state.runtime.mini {
            self.deferred_stand = false;
            self.dismiss_lost_card();
        }
    }

    pub fn set_pos(&mut self, pos: super::state::Pos) {
        self.state.pos = Some(pos);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::state::Settings;

    fn at(day: u32, hour: u32, minute: u32) -> i64 {
        Local
            .with_ymd_and_hms(2026, 3, day, hour, minute, 0)
            .earliest()
            .expect("valid local datetime")
            .timestamp_millis()
    }

    fn powered(now: i64, settings: Settings) -> Timer {
        let mut timer = Timer::new(PersistedState::default(), now);
        timer.update_settings(settings, now);
        timer.power(true, now);
        timer
    }

    #[test]
    fn out_of_range_saved_timestamps_do_not_stop_reminders() {
        let t = at(10, 9, 0);
        let mut state = powered(t, Settings::default()).snapshot();
        state.runtime.next_due_at = Some(i64::MIN);
        state.day.full_since = Some(i64::MIN);
        state.day.water_ms = CUP_MS;
        let mut timer = Timer::new(state, t);
        assert_eq!(timer.tick(t), vec![Event::CupRetry]);
        assert_eq!(
            timer.state().runtime.next_due_at,
            Some(t + timer.interval_ms())
        );
    }

    #[test]
    fn invalid_durations_and_inconsistent_breaks_are_repaired_on_load() {
        let t = at(10, 9, 0);
        let mut state = Timer::new(PersistedState::default(), t).snapshot();
        state.day.water_ms = -1;
        state.day.worked_ms = -1;
        state.runtime.away = true;
        state.runtime.auto_away = true;
        let timer = Timer::new(state, t);
        assert_eq!(timer.state().day.water_ms, 0);
        assert_eq!(timer.state().day.worked_ms, 0);
        assert!(!timer.state().runtime.away);
        assert!(!timer.state().runtime.auto_away);
    }

    #[test]
    fn manual_break_accounts_for_the_last_partial_second() {
        let t = at(10, 9, 0);
        let mut timer = powered(t, Settings::default());
        timer.tick(t + 1_000);
        timer.set_away(true, t + 1_350);
        timer.set_away(false, t + 8_000);
        timer.tick(t + 9_000);
        assert_eq!(timer.snapshot().day.worked_ms, 2_350);
        assert_eq!(timer.snapshot().day.water_ms, 2_350);
    }

    #[test]
    fn water_resets_at_the_click_not_the_previous_tick() {
        let t = at(10, 9, 0);
        let mut timer = powered(t, Settings::default());
        timer.drink(t + 400);
        timer.tick(t + 1_000);
        assert_eq!(timer.snapshot().day.water_ms, 600);
        timer.drink_to(3, t + 1_900);
        timer.tick(t + 2_000);
        assert_eq!(timer.snapshot().day.water_ms, 100);
        assert_eq!(timer.snapshot().day.worked_ms, 2_000);
    }

    #[test]
    fn water_switch_splits_a_tick_without_affecting_work() {
        let t = at(10, 9, 0);
        let mut timer = powered(t, Settings::default());
        let mut settings = timer.settings().clone();
        settings.water_on = false;
        timer.update_settings(settings, t + 200);
        timer.tick(t + 1_000);
        timer.update_settings(Settings::default(), t + 1_700);
        timer.tick(t + 2_000);
        assert_eq!(timer.snapshot().day.worked_ms, 2_000);
        assert_eq!(timer.snapshot().day.water_ms, 500);
    }

    #[test]
    fn stale_break_commands_and_invalid_cup_do_nothing() {
        let t = at(10, 9, 0);
        let mut timer = powered(t, Settings::default());
        let original = timer.snapshot();
        timer.drink_to(0, t + 100);
        timer.set_away(false, t + 200);
        assert_eq!(timer.snapshot().day, original.day);
        assert_eq!(timer.snapshot().runtime, original.runtime);
        timer.power(false, t + 300);
        timer.set_away(true, t + 400);
        assert!(!timer.snapshot().runtime.away);
    }

    #[test]
    fn pause_today_survives_clocking_back_in() {
        let t = at(10, 9, 0);
        let mut timer = powered(t, Settings::default());
        timer.pause_today(t);
        timer.power(false, t + 1_000);
        timer.power(true, t + 2_000);
        assert_eq!(timer.snapshot().runtime.paused_until, end_of_day(t));
        assert_eq!(timer.snapshot().runtime.next_due_at, None);
        assert!(timer.tick(t + 2_000 + timer.interval_ms()).is_empty());
        timer.tick(at(11, 0, 0));
        assert_eq!(timer.snapshot().runtime.paused_until, None);
    }

    #[test]
    fn unrelated_settings_change_does_not_resume_a_locked_session() {
        let t = at(10, 9, 0);
        let settings = Settings {
            smart_away: false,
            ..Settings::default()
        };
        let mut timer = powered(t, settings.clone());
        timer.tick_with_input(t + 1_000, input(0, true));
        timer.update_settings(
            Settings {
                volume: 20,
                ..settings
            },
            t + 1_300,
        );
        assert!(timer.snapshot().runtime.auto_away);
        assert!(timer.snapshot().runtime.away);
    }

    #[test]
    fn accumulates_work_and_water_only_while_active() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0 + 30_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, 30_000);
        assert_eq!(snapshot.day.water_ms, 30_000);

        timer.set_away(true, t0 + 30_000);
        timer.tick(t0 + 90_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, 30_000);
        assert_eq!(snapshot.day.water_ms, 30_000);

        timer.set_away(false, t0 + 90_000);
        timer.tick(t0 + 120_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, 60_000);
        assert_eq!(snapshot.day.water_ms, 60_000);
    }

    #[test]
    fn ignores_segments_outside_valid_window() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0);
        timer.tick(t0 - 5_000);
        timer.tick(t0 + 120_000);
        timer.tick(t0 + 239_999);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, 119_999);
        assert_eq!(snapshot.day.water_ms, 119_999);
    }

    #[test]
    fn water_can_be_disabled_independently() {
        let t0 = at(10, 9, 0);
        let settings = Settings {
            water_on: false,
            ..Settings::default()
        };
        let mut timer = powered(t0, settings);
        timer.tick(t0 + 60_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, 60_000);
        assert_eq!(snapshot.day.water_ms, 0);
    }

    #[test]
    fn remind_fires_when_due_even_with_accumulated_ticks() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        let _ = timer.tick(due - 119_000);
        assert_eq!(timer.tick(due), vec![Event::Remind]);
    }

    #[test]
    fn unacked_reminder_hides_then_retries_then_next_round() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        assert_eq!(timer.tick(due), vec![Event::Remind]);

        let hide_at = due + REMIND_ACK_WINDOW_MS;
        assert_eq!(timer.tick(hide_at), vec![Event::ReminderHide]);
        assert_eq!(timer.snapshot().runtime.next_due_at, None);

        let retry_at = hide_at + REMIND_RETRY_DELAY_MS;
        assert_eq!(timer.tick(retry_at), vec![Event::RetryRemind]);

        let retry_hide = retry_at + REMIND_ACK_WINDOW_MS;
        assert_eq!(timer.tick(retry_hide), vec![Event::ReminderHide]);
        let next_due = retry_hide + 30 * 60_000;
        assert_eq!(timer.snapshot().runtime.next_due_at, Some(next_due));

        assert_eq!(timer.tick(next_due), vec![Event::Remind]);
    }

    #[test]
    fn ack_restarts_interval() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        timer.tick(due);
        let ack_time = due + 10_000;
        assert_eq!(timer.ack(ack_time), vec![Event::ReminderHide]);
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(ack_time + 30 * 60_000)
        );
        assert!(timer.tick(ack_time + 30 * 60_000 - 1_000).is_empty());
        assert_eq!(timer.tick(ack_time + 30 * 60_000), vec![Event::Remind]);
    }

    #[test]
    fn snooze_delays_five_minutes() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        timer.tick(due);
        let snoozed_at = due + 5_000;
        assert_eq!(timer.snooze(snoozed_at), vec![Event::ReminderHide]);
        let resume_at = snoozed_at + SNOOZE_MS;
        assert_eq!(timer.snapshot().runtime.next_due_at, Some(resume_at));
        assert!(timer.tick(resume_at - 1_000).is_empty());
        assert_eq!(timer.tick(resume_at), vec![Event::Remind]);
    }

    #[test]
    fn pause_today_suppresses_reminders_but_keeps_counters() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0 + 60_000);
        timer.pause_today(t0 + 60_000);
        let paused = timer.snapshot().runtime.paused_until.expect("paused");
        assert!(
            paused > t0 + 10 * 3_600_000,
            "pause should last until midnight"
        );

        timer.tick(t0 + 120_000);
        assert_eq!(timer.snapshot().day.worked_ms, 120_000);

        let due = t0 + 30 * 60_000;
        assert!(timer.tick(due).is_empty(), "paused must not remind");

        timer.resume(due + 1_000);
        assert_eq!(timer.snapshot().runtime.paused_until, None);
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(due + 1_000 + 30 * 60_000)
        );
    }

    #[test]
    fn missed_reminder_beyond_five_minutes_is_quietly_rescheduled() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        let late = due + MISSED_QUIET_MS + 1;
        assert!(timer.tick(late).is_empty());
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(late + 30 * 60_000)
        );
    }

    #[test]
    fn reminder_exactly_five_minutes_late_still_fires() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        assert_eq!(timer.tick(due + MISSED_QUIET_MS), vec![Event::Remind]);
    }

    #[test]
    fn cup_full_fires_once_then_retries_once() {
        let t0 = at(10, 9, 0);
        let settings = Settings {
            interval: 180,
            ..Settings::default()
        };
        let mut timer = powered(t0, settings);

        let mut cup_event_at = None;
        for i in 1..=60 {
            let events = timer.tick(t0 + i * 60_000);
            if events.contains(&Event::CupFull) {
                cup_event_at = Some(t0 + i * 60_000);
            }
        }
        let full_at = cup_event_at.expect("cup full event");
        assert_eq!(timer.snapshot().day.water_ms, CUP_MS);
        assert_eq!(timer.snapshot().day.full_since, Some(full_at));

        assert_eq!(
            timer.tick(full_at + CUP_RETRY_DELAY_MS),
            vec![Event::CupRetry]
        );
        assert!(timer.tick(full_at + CUP_RETRY_DELAY_MS + 60_000).is_empty());
    }

    #[test]
    fn drink_resets_water_progress() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0 + 60_000);
        timer.tick(t0 + 120_000);
        assert!(timer.snapshot().day.water_ms > 0);
        timer.drink(t0 + 120_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.drinks, 1);
        assert_eq!(snapshot.day.water_ms, 0);
        assert_eq!(snapshot.day.full_since, None);
        assert_eq!(snapshot.day.worked_ms, 120_000);
    }

    #[test]
    fn drink_to_marks_unrecorded_cups_and_clamps_to_goal() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.drink_to(3, t0);
        assert_eq!(timer.snapshot().day.drinks, 3);
        timer.drink_to(2, t0);
        assert_eq!(timer.snapshot().day.drinks, 3);
        timer.drink_to(99, t0);
        assert_eq!(timer.snapshot().day.drinks, 8);
    }

    #[test]
    fn day_rollover_clears_progress_and_powers_off() {
        let t0 = at(10, 23, 50);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0 + 60_000);
        assert!(timer.snapshot().day.worked_ms > 0);

        let next_day = at(11, 0, 0) + 30_000;
        let events = timer.tick(next_day);
        assert!(events.is_empty());
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.day_key, "2026-3-11");
        assert_eq!(snapshot.day.worked_ms, 0);
        assert_eq!(snapshot.day.water_ms, 0);
        assert_eq!(snapshot.day.drinks, 0);
        assert!(!snapshot.runtime.pc_on);
    }

    #[test]
    fn same_day_shifts_keep_totals_and_exclude_time_off() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick(t0 + 60_000);
        let worked = timer.snapshot().day.worked_ms;
        assert_eq!(worked, 60_000);

        timer.power(false, t0 + 60_350);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, worked + 350);
        assert!(snapshot.runtime.off_work);
        timer.tick(t0 + 180_000);
        assert_eq!(timer.snapshot().day.worked_ms, worked + 350);

        timer.power(true, t0 + 240_000);
        timer.tick(t0 + 241_000);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.day.worked_ms, worked + 1_350);
        assert_eq!(snapshot.day.water_ms, worked + 1_350);
        assert_eq!(snapshot.day.drinks, 0);
        assert!(snapshot.runtime.pc_on);
        assert!(!snapshot.runtime.off_work);
        assert_eq!(
            snapshot.runtime.next_due_at,
            Some(t0 + 240_000 + 30 * 60_000)
        );
    }

    #[test]
    fn away_pauses_counters_and_reminders_then_back_reschedules() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        timer.set_away(true, t0 + 60_000);
        assert_eq!(timer.snapshot().runtime.next_due_at, None);
        assert!(timer.tick(due).is_empty());

        let back_at = due + 1_000;
        timer.set_away(false, back_at);
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(back_at + 30 * 60_000)
        );
        assert_eq!(timer.tick(back_at + 30 * 60_000), vec![Event::Remind]);
    }

    #[test]
    fn interval_change_reschedules_while_idle() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let settings = Settings {
            interval: 60,
            ..Settings::default()
        };
        timer.update_settings(settings, t0 + 60_000);
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(t0 + 60_000 + 60 * 60_000)
        );
        assert_eq!(timer.snapshot().settings.interval, 60);
    }

    #[test]
    fn settings_are_clamped_on_update() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let settings = Settings {
            interval: 1,
            water_goal: 40,
            volume: 101,
            ..Settings::default()
        };
        timer.update_settings(settings, t0);
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.settings.interval, 5);
        assert_eq!(snapshot.settings.water_goal, 20);
        assert_eq!(snapshot.settings.volume, 100);
    }

    #[test]
    fn day_key_uses_local_natural_day() {
        let t0 = at(10, 9, 0);
        assert_eq!(day_key(t0), "2026-3-10");
        assert_eq!(day_key(t0 + 24 * 3_600_000), "2026-3-11");
    }

    #[test]
    fn mini_flag_roundtrips_in_snapshot() {
        let t0 = at(10, 9, 0);
        let mut timer = Timer::new(PersistedState::default(), t0);
        assert!(!timer.snapshot().runtime.mini);
        timer.set_mini(true);
        assert!(timer.snapshot().runtime.mini);
    }

    #[test]
    fn turning_water_off_leaves_mini_mode() {
        let t0 = at(10, 9, 0);
        let mut timer = Timer::new(PersistedState::default(), t0);
        timer.set_mini(true);
        let settings = Settings {
            water_on: false,
            ..Settings::default()
        };
        timer.update_settings(settings, t0);
        assert!(!timer.snapshot().runtime.mini);
    }

    fn input(idle_ms: u32, locked: bool) -> Option<InputActivity> {
        Some(InputActivity { idle_ms, locked })
    }

    #[test]
    fn smart_away_pauses_at_threshold_and_input_restarts_interval() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick_with_input(t0 + 60_000, input(60_000, false));
        timer.tick_with_input(t0 + 119_999, input(119_999, false));
        assert!(!timer.snapshot().runtime.away);
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        let away = timer.snapshot();
        assert!(away.runtime.away);
        assert!(away.runtime.auto_away);
        assert_eq!(away.runtime.next_due_at, None);
        assert!(timer
            .tick_with_input(t0 + 180_000, input(180_000, false))
            .is_empty());
        assert_eq!(timer.snapshot().day, away.day);

        // 采样延迟到输入后 1.5 秒仍须恢复，不能依赖恰好采到 0 秒。
        let back_at = t0 + 181_500;
        timer.tick_with_input(back_at, input(1_500, false));
        let back = timer.snapshot();
        assert!(!back.runtime.away);
        assert!(!back.runtime.auto_away);
        assert_eq!(back.runtime.next_due_at, Some(back_at + 30 * 60_000));
        assert_eq!(back.day, away.day);
        timer.tick_with_input(back_at + 1_000, input(2_500, false));
        assert_eq!(timer.snapshot().day.worked_ms, away.day.worked_ms + 1_000);
        assert_eq!(timer.snapshot().day.water_ms, away.day.water_ms + 1_000);
    }

    #[test]
    fn smart_away_uses_configured_threshold() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                away_idle_minutes: 10,
                ..Settings::default()
            },
        );
        timer.tick_with_input(t0 + 599_999, input(599_999, false));
        assert!(!timer.snapshot().runtime.away);
        timer.tick_with_input(t0 + 600_000, input(600_000, false));
        assert!(timer.snapshot().runtime.away);
    }

    #[test]
    fn disabled_idle_detection_still_pauses_during_lock() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                smart_away: false,
                ..Settings::default()
            },
        );
        timer.tick_with_input(t0 + 60_000, input(600_000, false));
        assert!(!timer.snapshot().runtime.away);
        timer.tick_with_input(t0 + 61_000, input(0, true));
        assert!(timer.snapshot().runtime.away);
        let day = timer.snapshot().day;
        timer.tick_with_input(t0 + 90_000, input(0, true));
        assert_eq!(timer.snapshot().day, day);
        timer.tick_with_input(t0 + 91_000, input(600_000, false));
        assert!(!timer.snapshot().runtime.away);
    }

    #[test]
    fn lock_pauses_immediately_and_ignores_lock_screen_input() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick_with_input(t0 + 30_000, input(0, false));
        timer.tick_with_input(t0 + 31_000, input(0, true));
        assert!(timer.snapshot().runtime.away);
        let day = timer.snapshot().day;
        for second in 32..=100 {
            timer.tick_with_input(t0 + second * 1_000, input(0, true));
        }
        assert_eq!(timer.snapshot().day, day);
        timer.tick_with_input(t0 + 101_000, input(100, false));
        assert!(!timer.snapshot().runtime.away);
        assert_eq!(timer.snapshot().day, day);
    }

    #[test]
    fn smart_away_does_not_override_manual_away_even_after_lock() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.set_away(true, t0);
        timer.tick_with_input(t0 + 1_000, input(0, false));
        timer.tick_with_input(t0 + 2_000, input(0, true));
        timer.tick_with_input(t0 + 3_000, input(0, false));
        assert!(timer.snapshot().runtime.away);
        assert!(!timer.snapshot().runtime.auto_away);
        timer.set_away(false, t0 + 4_000);
        assert!(!timer.snapshot().runtime.away);
    }

    #[test]
    fn smart_away_off_and_new_day_never_power_on() {
        let t0 = at(10, 9, 0);
        let mut timer = Timer::new(PersistedState::default(), t0);
        timer.tick_with_input(t0 + 1_000, input(600_000, true));
        assert!(!timer.snapshot().runtime.away);
        assert!(!timer.snapshot().runtime.pc_on);
        timer.power(true, t0 + 2_000);
        timer.tick_with_input(t0 + 3_000, input(600_000, false));
        assert!(timer.snapshot().runtime.auto_away);
        timer.tick_with_input(at(11, 9, 0), input(600_000, true));
        let rt = timer.snapshot().runtime;
        assert!(!rt.pc_on);
        assert!(!rt.away);
        assert!(!rt.auto_away);
        assert_eq!(rt.next_due_at, None);
    }

    #[test]
    fn automatic_away_provenance_survives_restart() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        let json = serde_json::to_string(&timer.snapshot()).unwrap();
        let saved = serde_json::from_str(&json).unwrap();
        let mut restarted = Timer::new(saved, t0 + 130_000);
        restarted.tick_with_input(t0 + 131_000, input(1_000, false));
        assert!(!restarted.snapshot().runtime.away);
        assert!(!restarted.snapshot().runtime.auto_away);
    }

    #[test]
    fn disabling_smart_away_recovers_only_automatic_away() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        let settings = Settings {
            smart_away: false,
            ..Settings::default()
        };
        timer.update_settings(settings.clone(), t0 + 121_000);
        assert!(!timer.snapshot().runtime.away);
        timer.set_away(true, t0 + 122_000);
        timer.update_settings(settings, t0 + 123_000);
        assert!(timer.snapshot().runtime.away);
    }

    #[test]
    fn unavailable_input_preserves_away_and_does_not_reset_reminders() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = timer.snapshot().runtime.next_due_at;
        timer.tick_with_input(t0 + 1_000, input(0, false));
        timer.tick_with_input(t0 + 2_000, None);
        assert_eq!(timer.snapshot().runtime.next_due_at, due);
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        timer.tick_with_input(t0 + 121_000, None);
        assert!(timer.snapshot().runtime.away);
        assert!(timer.snapshot().runtime.auto_away);
    }

    #[test]
    fn smart_away_hides_reminder_and_paused_return_stays_paused() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        assert_eq!(
            timer.tick_with_input(due, input(0, false)),
            vec![Event::Remind]
        );
        assert_eq!(
            timer.tick_with_input(due + 1_000, input(0, true)),
            vec![Event::ReminderHide]
        );
        timer.pause_today(due + 2_000);
        let paused_until = timer.snapshot().runtime.paused_until;
        timer.tick_with_input(due + 3_000, input(0, false));
        assert_eq!(timer.snapshot().runtime.paused_until, paused_until);
        assert!(timer
            .tick_with_input(due + 30 * 60_000, input(0, false))
            .is_empty());
    }

    #[test]
    fn away_suppresses_cup_retry_until_return() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                interval: 180,
                ..Settings::default()
            },
        );
        for minute in 1..=60 {
            timer.tick_with_input(t0 + minute * 60_000, input(0, false));
        }
        timer.tick_with_input(t0 + CUP_MS + 1_000, input(0, true));
        assert!(timer
            .tick_with_input(t0 + CUP_MS + CUP_RETRY_DELAY_MS, input(0, true))
            .is_empty());
        assert_eq!(
            timer.tick_with_input(t0 + CUP_MS + CUP_RETRY_DELAY_MS + 1_000, input(0, false)),
            vec![Event::CupRetry]
        );
    }

    #[test]
    fn mini_mode_uses_smart_away_without_stand_up_reminders() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.set_mini(true);
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        assert!(timer.snapshot().runtime.away);
        timer.tick_with_input(t0 + 121_000, input(0, false));
        assert!(!timer.snapshot().runtime.away);
        assert!(timer
            .tick_with_input(t0 + 121_000 + 30 * 60_000, input(0, false))
            .is_empty());
    }

    #[test]
    fn power_off_clears_automatic_away() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.tick_with_input(t0 + 120_000, input(120_000, false));
        timer.power(false, t0 + 121_000);
        assert!(!timer.snapshot().runtime.auto_away);
        timer.tick_with_input(t0 + 122_000, input(0, false));
        assert!(!timer.snapshot().runtime.pc_on);
    }

    #[test]
    fn pos_roundtrips_in_snapshot() {
        let t0 = at(10, 9, 0);
        let mut timer = Timer::new(PersistedState::default(), t0);
        assert_eq!(timer.snapshot().pos, None);
        timer.set_pos(super::super::state::Pos { x: 120, y: 480 });
        assert_eq!(
            timer.snapshot().pos,
            Some(super::super::state::Pos { x: 120, y: 480 })
        );
    }

    fn desktop(timer: &mut Timer, now: i64, fullscreen: bool) -> Vec<Event> {
        tick_with_desktop(timer, now, None, fullscreen)
            .into_iter()
            .filter_map(DesktopEvent::event)
            .collect()
    }

    #[test]
    fn day_rollover_archives_before_reset() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        timer.drink(t0);
        timer.tick(t0 + 60_000);
        timer.tick(t0 + 30 * 60_000);
        timer.ack(t0 + 31 * 60_000);
        timer.tick(at(11, 0, 0));
        let snapshot = timer.snapshot();
        assert_eq!(snapshot.history.len(), 1);
        assert_eq!(snapshot.history[0].day_key, "2026-3-10");
        assert_eq!(snapshot.history[0].drinks, 1);
        assert_eq!(snapshot.history[0].stand_acks, 1);
        assert_eq!(snapshot.history[0].worked_ms, 60_000);
        assert_eq!(snapshot.day.drinks, 0);
        assert_eq!(snapshot.day.stand_acks, 0);
    }

    #[test]
    fn fullscreen_dnd_defers_each_reminder_once_without_losing_progress() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                interval: 5,
                ..Settings::default()
            },
        );
        let due = t0 + 5 * 60_000;
        assert!(desktop(&mut timer, due, true)
            .into_iter()
            .all(|event| event == Event::ReminderHide));
        assert!(desktop(&mut timer, due + 60_000, true).is_empty());
        assert_eq!(
            desktop(&mut timer, due + 61_000, false),
            vec![Event::Remind]
        );
        // 补发后正常推进，退出全屏本身不会重复轰炸。
        assert!(desktop(&mut timer, due + 62_000, false).is_empty());
        timer.ack(due + 63_000);
        assert_eq!(timer.snapshot().day.stand_acks, 1);
    }

    #[test]
    fn fullscreen_dnd_keeps_existing_card_hidden_and_releases_on_return() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let due = t0 + 30 * 60_000;
        assert_eq!(timer.tick(due), vec![Event::Remind]);
        assert_eq!(
            desktop(&mut timer, due + 1_000, true),
            vec![Event::ReminderHide]
        );
        assert_eq!(desktop(&mut timer, due + 2_000, false), vec![Event::Remind]);
    }

    #[test]
    fn fullscreen_dnd_releases_one_full_cup_without_double_chime() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                interval: 180,
                ..Settings::default()
            },
        );
        for minute in 1..=60 {
            assert!(desktop(&mut timer, t0 + minute * 60_000, true).is_empty());
        }
        assert!(timer.snapshot().day.full_since.is_some());
        assert_eq!(
            desktop(&mut timer, t0 + CUP_MS + 1_000, false),
            vec![Event::CupFull]
        );
        assert!(desktop(&mut timer, t0 + CUP_MS + 2_000, false).is_empty());
        timer.drink(t0 + CUP_MS + 3_000);
        assert_eq!(timer.snapshot().day.full_since, None);
    }

    #[test]
    fn disabled_fullscreen_dnd_keeps_normal_notifications() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(
            t0,
            Settings {
                fullscreen_dnd: false,
                ..Settings::default()
            },
        );
        assert_eq!(
            desktop(&mut timer, t0 + 30 * 60_000, true),
            vec![Event::Remind]
        );
    }

    #[test]
    fn fullscreen_dnd_keeps_lock_and_input_recovery() {
        let t0 = at(10, 9, 0);
        let mut timer = powered(t0, Settings::default());
        let events = tick_with_desktop(&mut timer, t0 + 1_000, input(0, true), true);
        assert!(timer.snapshot().runtime.away);
        assert!(events.iter().all(|event| event.event().is_none()));
        tick_with_desktop(&mut timer, t0 + 2_000, input(0, false), true);
        assert!(!timer.snapshot().runtime.away);
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(t0 + 2_000 + 30 * 60_000)
        );
    }

    #[test]
    fn waiting_retry_survives_restart_and_mini_and_skips_stale_retry() {
        let t0 = at(10, 9, 0);
        let due = t0 + 30 * 60_000;
        let hide = due + REMIND_ACK_WINDOW_MS;
        let retry = hide + REMIND_RETRY_DELAY_MS;
        let mut timer = powered(t0, Settings::default());
        timer.tick(due);
        timer.tick(hide);
        let json = serde_json::to_string(&timer.snapshot()).unwrap();
        let restore = || Timer::new(serde_json::from_str(&json).unwrap(), hide + 1);
        let mut resumed = restore();
        assert_eq!(resumed.tick(retry), [Event::RetryRemind]);
        timer.set_mini(true);
        timer.tick(hide + 1);
        timer.set_mini(false);
        assert_eq!(timer.tick(retry), [Event::RetryRemind]);
        let mut late = restore();
        let now = retry + MISSED_QUIET_MS + 1;
        assert!(late.tick(now).is_empty());
        assert_eq!(late.snapshot().runtime.next_due_at, Some(now + 30 * 60_000));
    }

    #[test]
    fn legacy_missing_deadline_and_invalid_mini_recover() {
        let start = at(10, 9, 0);
        let mut state = powered(start, Settings::default()).snapshot();
        state.settings.water_on = false;
        state.runtime.mini = true;
        state.runtime.next_due_at = None;
        let mut timer = Timer::new(state, start);
        timer.set_mini(true);
        assert!(!timer.snapshot().runtime.mini);
        assert_eq!(timer.tick(start + 30 * 60_000), [Event::Remind]);
    }

    #[test]
    fn mini_drink_preserves_stands_and_stops_at_goal() {
        let start = at(10, 9, 0);
        let mut timer = powered(start, Settings::default());
        let due = start + 30 * 60_000;
        timer.tick(due);
        timer.ack(due);
        timer.set_mini(true);
        timer.drink_to(8, due);
        assert_eq!(timer.snapshot().day.stand_acks, 1);
        for minute in 1..=71 {
            assert!(timer.tick(due + minute * 60_000).is_empty());
        }
        timer.power(false, at(10, 11, 0));
        timer.power(true, at(10, 12, 0));
        assert_eq!(timer.snapshot().day.stand_acks, 1);
        assert_eq!(timer.snapshot().day.drinks, 8);
    }

    #[test]
    fn cup_retry_and_actions_are_idempotent_across_restart() {
        let start = at(10, 9, 0);
        let mut timer = powered(start, Settings::default());
        timer.set_mini(true);
        for minute in 1..70 {
            timer.tick(start + minute * 60_000);
        }
        let now = start + 70 * 60_000;
        assert_eq!(timer.tick(now), [Event::CupRetry]);
        let mut timer = Timer::new(timer.snapshot(), now + 1);
        assert!(timer.tick(now + 2).is_empty());
        let token = timer.snapshot().day.full_since.unwrap();
        timer.drink_full(token - 1, now + 3);
        assert_eq!(timer.snapshot().day.drinks, 0);
        timer.drink_full(token, now + 4);
        timer.drink_full(token, now + 5);
        assert_eq!(timer.snapshot().day.drinks, 1);
    }

    #[test]
    fn deferred_reminders_recheck_lock_and_new_sitting_interval() {
        let start = at(10, 9, 0);
        let mut state = powered(start, Settings::default()).snapshot();
        state.day.water_ms = CUP_MS;
        let now = start + 30 * 60_000;
        let mut timer = Timer::new(state, now);
        let quiet = tick_with_desktop(&mut timer, now, None, true);
        assert!(quiet.contains(&DesktopEvent::QuietCup));
        assert!(quiet.contains(&DesktopEvent::QuietStand));
        assert!(tick_with_desktop(&mut timer, now + 1, input(0, true), false).is_empty());
        assert_eq!(
            tick_with_desktop(&mut timer, now + 2, input(0, false), false),
            [DesktopEvent::Event(Event::CupFull)]
        );
        assert_eq!(
            timer.snapshot().runtime.next_due_at,
            Some(now + 2 + 30 * 60_000)
        );
    }

    #[test]
    fn switching_to_mini_during_deferred_retry_rearms_on_expand() {
        let start = at(10, 9, 0);
        let mut timer = powered(start, Settings::default());
        let due = start + 30 * 60_000;
        timer.tick(due);
        timer.tick(due + REMIND_ACK_WINDOW_MS);
        let retry = due + REMIND_ACK_WINDOW_MS + REMIND_RETRY_DELAY_MS;
        desktop(&mut timer, retry, true);
        timer.set_mini(true);
        desktop(&mut timer, retry + 1000, false);
        timer.set_mini(false);
        let back = retry + 2000;
        assert!(desktop(&mut timer, back, false).is_empty());
        assert_eq!(
            desktop(&mut timer, back + 30 * 60_000, false),
            [Event::Remind]
        );
    }

    #[test]
    fn event_names_match_frontend_contract() {
        assert_eq!(Event::Remind.name(), "Remind");
        assert_eq!(Event::RetryRemind.name(), "RetryRemind");
        assert_eq!(Event::ReminderHide.name(), "ReminderHide");
        assert_eq!(Event::CupFull.name(), "CupFull");
        assert_eq!(Event::CupRetry.name(), "CupRetry");
    }
}
