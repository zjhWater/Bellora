use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use super::state::PersistedState;

pub struct Storage {
    path: PathBuf,
}

pub struct LoadResult {
    pub state: PersistedState,
    pub issue: Option<String>,
}

impl Storage {
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Self { path: path.into() }
    }

    pub fn default_path() -> PathBuf {
        directories::BaseDirs::new()
            .map(|base| base.config_dir().join("Reminder4Health").join("state.json"))
            .or_else(|| {
                std::env::var_os("APPDATA").map(|dir| {
                    PathBuf::from(dir)
                        .join("Reminder4Health")
                        .join("state.json")
                })
            })
            .unwrap_or_else(|| PathBuf::from("Reminder4Health-state.json"))
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn backup_path(&self) -> PathBuf {
        self.path.with_extension("json.bak")
    }

    /// 存档通过重命名替换，用单独的锁文件覆盖整个应用生命周期。
    pub fn lock(&self) -> io::Result<fs::File> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)?;
        }
        let file = fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.path.with_extension("lock"))?;
        file.try_lock()?;
        Ok(file)
    }

    /// 只有文件不存在或损坏内容已成功备份，才允许从默认状态继续写入。
    pub fn load(&self) -> io::Result<LoadResult> {
        let raw = match fs::read(&self.path) {
            Ok(data) => data,
            Err(err) if err.kind() == io::ErrorKind::NotFound => {
                return Ok(LoadResult {
                    state: PersistedState::default(),
                    issue: None,
                });
            }
            Err(err) => return Err(err),
        };
        match serde_json::from_slice::<PersistedState>(&raw) {
            Ok(mut state) => {
                state.settings.normalize();
                Ok(LoadResult { state, issue: None })
            }
            Err(err) => {
                let stamp = chrono::Local::now().format("%Y%m%d%H%M%S%9f");
                let backup = self.path.with_extension(format!("json.corrupt-{stamp}"));
                if backup.try_exists()? {
                    return Err(io::Error::new(
                        io::ErrorKind::AlreadyExists,
                        "备份文件已存在",
                    ));
                }
                fs::rename(&self.path, &backup)?;
                let bak_path = self.backup_path();
                let recovered = fs::read(&bak_path)
                    .ok()
                    .and_then(|bytes| serde_json::from_slice::<PersistedState>(&bytes).ok());
                if let Some(mut state) = recovered {
                    state.settings.normalize();
                    return Ok(LoadResult {
                        state,
                        issue: Some(format!(
                            "state.json 解析失败({err})，已备份到 {}，并从 {} 恢复设置与历史记录",
                            backup.display(),
                            bak_path.display()
                        )),
                    });
                }
                Ok(LoadResult {
                    state: PersistedState::default(),
                    issue: Some(format!(
                        "state.json 解析失败({err})，已备份到 {}，使用默认值",
                        backup.display()
                    )),
                })
            }
        }
    }

    pub fn save(&self, state: &PersistedState) -> io::Result<()> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)?;
        }
        let data = serde_json::to_vec_pretty(state)
            .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
        let tmp = self.path.with_extension("json.tmp");
        write_synced(&tmp, &data)?;
        fs::rename(&tmp, &self.path)?;
        // 上一份良好快照：主文件因掉电变成全零时用它恢复设置与历史。备份失败不影响主存档。
        let bak = self.backup_path();
        let bak_tmp = self.path.with_extension("json.bak.tmp");
        if write_synced(&bak_tmp, &data).is_ok() {
            let _ = fs::rename(&bak_tmp, &bak);
        }
        Ok(())
    }
}

// NTFS 在异常断电时会先落盘文件长度、后落数据页；重命名前必须刷盘避免全零文件。
fn write_synced(path: &Path, data: &[u8]) -> io::Result<()> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)?;
    file.write_all(data)?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::state::{DayState, Settings};

    fn temp_storage(name: &str) -> (Storage, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "reminder4health-storage-test-{}-{name}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        (Storage::new(dir.join("state.json")), dir)
    }

    #[test]
    fn only_one_writer_per_state_directory() {
        let (storage, dir) = temp_storage("lock");
        let lock = storage.lock().unwrap();
        assert_eq!(
            storage.lock().unwrap_err().kind(),
            io::ErrorKind::WouldBlock
        );
        drop(lock);
        drop(storage.lock().unwrap());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn save_and_load_roundtrip() {
        let (storage, dir) = temp_storage("roundtrip");
        let state = PersistedState {
            settings: Settings {
                interval: 45,
                sound: false,
                water_goal: 10,
                ..Settings::default()
            },
            day: DayState {
                day_key: "2026-3-10".into(),
                drinks: 3,
                water_ms: 123_000,
                worked_ms: 456_000,
                full_since: Some(1_000),
                stand_acks: 0,
            },
            ..PersistedState::default()
        };
        storage.save(&state).unwrap();
        let loaded = storage.load().unwrap();
        assert!(loaded.issue.is_none());
        assert_eq!(loaded.state.settings.interval, 45);
        assert!(!loaded.state.settings.sound);
        assert_eq!(loaded.state.day.drinks, 3);
        assert_eq!(loaded.state.day.water_ms, 123_000);
        assert_eq!(loaded.state.day.full_since, Some(1_000));
        assert!(!dir.join("state.json.tmp").exists());
        assert!(!dir.join("state.json.bak.tmp").exists());
        assert!(dir.join("state.json.bak").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn zero_filled_save_recovers_settings_and_history_from_last_good_backup() {
        use crate::engine::state::DayRecord;
        let (storage, dir) = temp_storage("zerofill-recovery");
        let state = PersistedState {
            settings: Settings {
                follow_input: true,
                auto_start: true,
                interval: 45,
                ..Settings::default()
            },
            history: vec![DayRecord {
                day_key: "2026-12-29".into(),
                worked_ms: 100_000,
                drinks: 7,
                stand_acks: 4,
            }],
            ..PersistedState::default()
        };
        storage.save(&state).unwrap();
        // 模拟掉电后 NTFS 只留下长度、数据全为 0x00 的文件。
        fs::write(storage.path(), vec![0_u8; 4096]).unwrap();

        let loaded = storage.load().unwrap();
        assert!(loaded.issue.is_some());
        assert!(loaded.state.settings.follow_input);
        assert!(loaded.state.settings.auto_start);
        assert_eq!(loaded.state.settings.interval, 45);
        assert_eq!(loaded.state.history.len(), 1);
        assert_eq!(loaded.state.history[0].drinks, 7);
        assert!(loaded.issue.unwrap().contains("恢复设置与历史记录"));

        storage.save(&loaded.state).unwrap();
        let reloaded = storage.load().unwrap();
        assert!(reloaded.issue.is_none());
        assert!(reloaded.state.settings.follow_input);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_uses_defaults_without_issue() {
        let (storage, dir) = temp_storage("missing");
        let loaded = storage.load().unwrap();
        assert!(loaded.issue.is_none());
        assert_eq!(loaded.state.settings.interval, 30);
        assert_eq!(loaded.state.day.drinks, 0);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn unreadable_path_is_never_moved_as_a_corrupt_save() {
        let (storage, dir) = temp_storage("unreadable");
        fs::create_dir_all(storage.path()).unwrap();
        let marker = storage.path().join("keep");
        fs::write(&marker, b"untouched").unwrap();
        assert!(storage.load().is_err());
        assert_eq!(fs::read(marker).unwrap(), b"untouched");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn corrupt_file_is_backed_up_and_defaults_used() {
        let (storage, dir) = temp_storage("corrupt");
        fs::create_dir_all(&dir).unwrap();
        fs::write(storage.path(), b"{ not json").unwrap();
        let loaded = storage.load().unwrap();
        assert!(loaded.issue.is_some());
        assert_eq!(loaded.state.settings.water_goal, 8);
        assert!(!storage.path().exists());
        let backups: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(|entry| entry.ok())
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .contains(".json.corrupt-")
            })
            .collect();
        assert_eq!(backups.len(), 1);
        assert_eq!(fs::read(backups[0].path()).unwrap(), b"{ not json");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn settings_from_disk_are_normalized() {
        let (storage, dir) = temp_storage("normalize");
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            storage.path(),
            br#"{"settings":{"interval":999,"volume":250,"waterGoal":0,"scale":9.0}}"#,
        )
        .unwrap();
        let loaded = storage.load().unwrap();
        assert_eq!(loaded.state.settings.interval, 180);
        assert_eq!(loaded.state.settings.volume, 100);
        assert_eq!(loaded.state.settings.water_goal, 1);
        assert_eq!(loaded.state.settings.scale, 3.0);
        assert!(loaded.state.settings.sound);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn default_path_points_to_appdata() {
        let path = Storage::default_path();
        let text = path.to_string_lossy().to_lowercase();
        assert!(
            text.ends_with("reminder4health\\state.json")
                || text.ends_with("reminder4health/state.json")
        );
    }
}
