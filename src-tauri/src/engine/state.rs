use serde::{Deserialize, Serialize};

pub const INTERVAL_MIN: u32 = 5;
pub const INTERVAL_MAX: u32 = 180;
pub const WATER_GOAL_MIN: u32 = 1;
pub const WATER_GOAL_MAX: u32 = 20;

fn default_water_color() -> String {
    "#328cff".into()
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    #[default]
    Auto,
    Zh,
    En,
}

/// 右键菜单的关闭行为：隐藏到托盘（默认）或直接退出程序。
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum CloseAction {
    #[default]
    Hide,
    Quit,
}

// 旧存档沿用 Bellora 的原工位，遇到未知的款式只还原对应部件。
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Animal {
    Calico,
    Shiba,
    Rabbit,
    Panda,
    Fox,
    Koala,
    Otter,
    Hamster,
    Deer,
    Penguin,
    #[default]
    #[serde(other)]
    Xiaoman,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Suite {
    Garden,
    Lagoon,
    Orbit,
    Vinyl,
    #[default]
    #[serde(other)]
    Classic,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(default)]
pub struct Appearance {
    pub pet: Animal,
    pub table: Suite,
    pub chair: Suite,
    pub computer: Suite,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub interval: u32,
    pub sound: bool,
    pub volume: u32,
    pub scale: f32,
    /// 空字符串沿用当前语言的默认名字。
    pub pet_name: String,
    pub appearance: Appearance,
    pub water_on: bool,
    pub water_goal: u32,
    pub water_color: String,
    pub show_work: bool,
    pub lang: Lang,
    /// Launch the widget when the user logs in. Off by default.
    pub auto_start: bool,
    /// 智能休息检测开关：空闲超阈值自动离座。
    pub smart_away: bool,
    /// 显式开启后，工作中的 Bellora 响应其他应用里的键鼠动作。
    pub follow_input: bool,
    /// 空闲离座阈值（分钟），1–10。
    pub away_idle_minutes: u32,
    /// 右键菜单的关闭行为。
    pub close_action: CloseAction,
    /// 全屏应用在前台时不弹卡片、不发通知、不响提示音。
    pub fullscreen_dnd: bool,
    /// 工作中的随机小动作；关闭后保留必要的提醒动作。
    pub idle_actions: bool,
    pub notifications: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            interval: 30,
            sound: true,
            volume: 70,
            scale: 1.0,
            pet_name: String::new(),
            appearance: Appearance::default(),
            water_on: true,
            water_goal: 8,
            water_color: default_water_color(),
            show_work: true,
            lang: Lang::Auto,
            auto_start: false,
            smart_away: true,
            follow_input: false,
            away_idle_minutes: 2,
            close_action: CloseAction::Hide,
            fullscreen_dnd: true,
            idle_actions: true,
            notifications: true,
        }
    }
}

impl Settings {
    pub fn normalize(&mut self) {
        self.interval = self.interval.clamp(INTERVAL_MIN, INTERVAL_MAX);
        self.volume = self.volume.min(100);
        self.water_goal = self.water_goal.clamp(WATER_GOAL_MIN, WATER_GOAL_MAX);
        if self.water_color.len() != 7
            || !self.water_color.starts_with('#')
            || !self
                .water_color
                .bytes()
                .skip(1)
                .all(|c| c.is_ascii_hexdigit())
        {
            self.water_color = default_water_color();
        }
        self.water_color.make_ascii_lowercase();
        if !self.scale.is_finite() {
            self.scale = 1.0;
        }
        self.scale = self.scale.clamp(0.5, 3.0);
        self.pet_name.retain(|c| !c.is_control());
        self.pet_name = self
            .pet_name
            .trim()
            .chars()
            .take(12)
            .collect::<String>()
            .trim_end()
            .to_owned();
        self.away_idle_minutes = self.away_idle_minutes.clamp(1, 10);
    }
}

/// 键鼠空闲时长和会话锁定状态；由主进程采样，测试直接注入。
#[derive(Debug, Clone, Copy)]
pub struct InputActivity {
    pub idle_ms: u32,
    pub locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct DayState {
    pub day_key: String,
    pub drinks: u32,
    pub water_ms: i64,
    pub worked_ms: i64,
    pub full_since: Option<i64>,
    /// 已确认“我站起来了”的次数，用于每日聚合。
    pub stand_acks: u32,
}

impl DayState {
    pub fn fresh(day_key: String) -> Self {
        Self {
            day_key,
            drinks: 0,
            water_ms: 0,
            worked_ms: 0,
            full_since: None,
            stand_acks: 0,
        }
    }
}

impl Default for DayState {
    fn default() -> Self {
        Self::fresh(String::new())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct RuntimeState {
    pub(crate) phase: Phase,
    pub(crate) cup_retried: bool,
    pub pc_on: bool,
    pub away: bool,
    /// 仅标记离座来源，不另设状态机；重启后仍可自动恢复。
    pub auto_away: bool,
    pub off_work: bool,
    pub paused_until: Option<i64>,
    pub next_due_at: Option<i64>,
    pub mini: bool,
}

/// 保存提醒阶段，避免重启时丢失重试期限。
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
pub(crate) enum Phase {
    #[default]
    Idle,
    Shown {
        shown_at: i64,
    },
    WaitingRetry {
        retry_at: i64,
    },
    RetryShown {
        shown_at: i64,
    },
}

/// Bottom-right corner of the widget window, in physical screen pixels.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Pos {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DayRecord {
    pub day_key: String,
    pub worked_ms: i64,
    pub drinks: u32,
    pub stand_acks: u32,
}

impl DayRecord {
    pub fn from_day(day: &DayState) -> Self {
        Self {
            day_key: day.day_key.clone(),
            worked_ms: day.worked_ms,
            drinks: day.drinks,
            stand_acks: day.stand_acks,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct PersistedState {
    pub settings: Settings,
    pub day: DayState,
    pub runtime: RuntimeState,
    pub pos: Option<Pos>,
    /// 仅保存每天总量：在座时长、喝水杯数、站立确认次数。
    pub history: Vec<DayRecord>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_fields_use_the_same_defaults_as_a_new_install() {
        let saved: PersistedState = serde_json::from_str(
            r#"{"settings":{},"day":{},"runtime":{},"unknownLegacyField":42}"#,
        )
        .unwrap();
        assert_eq!(saved.settings, Settings::default());
        assert_eq!(saved.day, DayState::default());
        assert_eq!(saved.runtime, RuntimeState::default());
        assert!(saved.pos.is_none());
        assert!(saved.history.is_empty());
    }

    #[test]
    fn close_action_defaults_to_hide_and_roundtrips() {
        let settings = Settings::default();
        assert_eq!(settings.close_action, CloseAction::Hide);
        let json = serde_json::to_string(&settings).unwrap();
        assert!(json.contains("\"closeAction\":\"hide\""));
        let restored: Settings = serde_json::from_str(&json).unwrap();
        assert_eq!(restored.close_action, CloseAction::Hide);
        let quit: Settings = serde_json::from_str(r#"{"closeAction":"quit"}"#).unwrap();
        assert_eq!(quit.close_action, CloseAction::Quit);
        // 旧存档没有该字段时使用默认隐藏。
        let legacy: Settings = serde_json::from_str("{}").unwrap();
        assert_eq!(legacy.close_action, CloseAction::Hide);
        assert!(legacy.idle_actions);
    }

    #[test]
    fn idle_actions_default_on_and_roundtrip() {
        let settings: Settings = serde_json::from_str(r#"{"idleActions":false}"#).unwrap();
        assert!(!settings.idle_actions);
        let json = serde_json::to_string(&settings).unwrap();
        assert!(json.contains("\"idleActions\":false"));
        assert!(
            !serde_json::from_str::<Settings>(&json)
                .unwrap()
                .idle_actions
        );
    }

    #[test]
    fn water_color_defaults_validates_and_roundtrips() {
        let mut settings: Settings = serde_json::from_str(r#"{"waterGoal":6}"#).unwrap();
        assert_eq!(settings.water_color, "#328cff");
        for invalid in ["", "1234567", "#abc", "#fff00000", "#12zz34", "#蓝色"] {
            settings.water_color = invalid.into();
            settings.normalize();
            assert_eq!(settings.water_color, "#328cff");
        }
        settings.water_color = "#A76dFF".into();
        settings.normalize();
        let json = serde_json::to_string(&settings).unwrap();
        assert_eq!(
            serde_json::from_str::<Settings>(&json).unwrap().water_color,
            "#a76dff"
        );
        assert_eq!(settings.water_goal, 6);
    }

    #[test]
    fn appearance_roundtrips_and_falls_back_per_piece() {
        let legacy: Settings = serde_json::from_str(r#"{"petName":"栗子"}"#).unwrap();
        assert_eq!(legacy.appearance, Appearance::default());
        let saved: Settings = serde_json::from_str(
            r#"{"petName":"栗子","waterGoal":6,"appearance":{"pet":"rabbit","table":"vinyl","chair":"garden","computer":"orbit"}}"#,
        )
        .unwrap();
        assert_eq!(saved.appearance.pet, Animal::Rabbit);
        assert_eq!(saved.appearance.table, Suite::Vinyl);
        assert_eq!(saved.appearance.chair, Suite::Garden);
        assert_eq!(saved.appearance.computer, Suite::Orbit);
        assert_eq!(saved.water_goal, 6);
        assert_eq!(saved.pet_name, legacy.pet_name);
        let encoded = serde_json::to_string(&saved).unwrap();
        assert_eq!(serde_json::from_str::<Settings>(&encoded).unwrap(), saved);
        let partial: Settings = serde_json::from_str(
            r#"{"appearance":{"pet":"unknown","table":"lagoon","chair":"future"}}"#,
        )
        .unwrap();
        assert_eq!(partial.appearance.pet, Animal::Xiaoman);
        assert_eq!(partial.appearance.table, Suite::Lagoon);
        assert_eq!(partial.appearance.chair, Suite::Classic);
        assert_eq!(partial.appearance.computer, Suite::Classic);
    }

    #[test]
    fn companion_name_roundtrip_and_legacy_default() {
        let mut settings: Settings = serde_json::from_str(r#"{"uiFont":28}"#).unwrap();
        assert_eq!(settings.pet_name, "");
        settings.pet_name = "  豆\n包🦝  ".into();
        settings.normalize();
        assert_eq!(settings.pet_name, "豆包🦝");
        let json = serde_json::to_string(&settings).unwrap();
        assert_eq!(serde_json::from_str::<Settings>(&json).unwrap(), settings);
        settings.pet_name = "    \t".into();
        settings.normalize();
        assert!(settings.pet_name.is_empty());
        settings.pet_name = "浣".repeat(13);
        settings.normalize();
        assert_eq!(settings.pet_name, "浣".repeat(12));
    }

    #[test]
    fn legacy_settings_without_autostart_defaults_off() {
        let json = r#"{"interval":45,"sound":false,"volume":50,"scale":1.5,"uiFont":28,"waterOn":true,"waterGoal":6,"showWork":false,"lang":"zh"}"#;
        let settings: Settings = serde_json::from_str(json).expect("legacy settings parse");
        assert!(!settings.auto_start);
        assert!(settings.smart_away);
        assert!(!settings.follow_input);
        assert_eq!(settings.away_idle_minutes, 2);
        assert_eq!(settings.interval, 45);
        assert_eq!(settings.lang, Lang::Zh);
    }

    #[test]
    fn legacy_background_is_ignored_and_idle_settings_normalize() {
        let mut settings: Settings =
            serde_json::from_str(r#"{"bgOpacity":101,"smartAway":false,"awayIdleMinutes":0}"#)
                .unwrap();
        settings.normalize();
        assert_eq!(settings.away_idle_minutes, 1);
        assert!(!settings.smart_away);
        settings.follow_input = true;
        settings.away_idle_minutes = 99;
        settings.normalize();
        assert_eq!(settings.away_idle_minutes, 10);
        let json = serde_json::to_string(&settings).unwrap();
        assert!(!json.contains("bgOpacity"));
        assert!(json.contains("\"followInput\":true"));
        assert!(json.contains("\"smartAway\":false"));
        assert!(json.contains("\"awayIdleMinutes\":10"));
        let restored: Settings = serde_json::from_str(&json).unwrap();
        assert_eq!(restored, settings);
    }

    #[test]
    fn autostart_serializes_camel_case_and_roundtrips() {
        let settings = Settings {
            auto_start: true,
            ..Settings::default()
        };
        let json = serde_json::to_string(&settings).expect("serialize");
        assert!(json.contains("\"autoStart\":true"));
        let back: Settings = serde_json::from_str(&json).expect("parse");
        assert!(back.auto_start);
    }
}
