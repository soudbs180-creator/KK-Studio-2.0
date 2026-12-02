#[cfg(not(windows))]
use std::io;

#[cfg(windows)]
mod windows {
    use std::io::{self, ErrorKind};
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use std::sync::Mutex;
    use windows_sys::Win32::{
        Foundation::INVALID_HANDLE_VALUE,
        System::{
            Power::{
                PowerClearRequest, PowerCreateRequest, PowerRequestSystemRequired, PowerSetRequest,
            },
            Threading::{POWER_REQUEST_CONTEXT_SIMPLE_STRING, REASON_CONTEXT, REASON_CONTEXT_0},
        },
    };
    use winreg::{
        enums::{HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE},
        RegKey,
    };

    static AWAKE: Mutex<Option<OwnedHandle>> = Mutex::new(None);
    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const NAME: &str = "KK Design";

    fn our_command() -> io::Result<String> {
        let exe = std::env::current_exe()?;
        let path = exe
            .to_str()
            .ok_or_else(|| io::Error::other("安装路径无法注册"))?;
        Ok(format!("\"{path}\""))
    }
    fn current(key: &RegKey) -> io::Result<Option<String>> {
        match key.get_value(NAME) {
            Ok(value) => Ok(Some(value)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }
    pub(super) fn startup(enabled: Option<bool>) -> io::Result<bool> {
        let root = RegKey::predef(HKEY_CURRENT_USER);
        let key = match enabled {
            Some(true) => {
                root.create_subkey_with_flags(RUN, KEY_READ | KEY_SET_VALUE)?
                    .0
            }
            _ => match root.open_subkey_with_flags(
                RUN,
                if enabled.is_some() {
                    KEY_READ | KEY_SET_VALUE
                } else {
                    KEY_READ
                },
            ) {
                Ok(key) => key,
                Err(e) if e.kind() == ErrorKind::NotFound => return Ok(false),
                Err(e) => return Err(e),
            },
        };
        startup_at(&key, enabled, &our_command()?)
    }
    fn startup_at(key: &RegKey, enabled: Option<bool>, command: &str) -> io::Result<bool> {
        let value = current(key)?;
        let ours = value
            .as_deref()
            .is_some_and(|v| v.eq_ignore_ascii_case(command));
        match enabled {
            Some(true) if value.is_some() && !ours => Err(io::Error::other(
                "开机启动项已指向其他安装，请先在 Windows 中核对。",
            )),
            Some(true) if !ours => {
                key.set_value(NAME, &command)?;
                Ok(true)
            }
            Some(false) if ours => {
                key.delete_value(NAME)?;
                Ok(false)
            }
            _ => Ok(ours),
        }
    }
    pub(super) fn awake(active: bool) -> io::Result<()> {
        let mut state = AWAKE
            .lock()
            .map_err(|_| io::Error::other("电源状态不可用"))?;
        if active && state.is_none() {
            let mut reason: Vec<u16> = "KK Design 正在执行创作任务"
                .encode_utf16()
                .chain(Some(0))
                .collect();
            let context = REASON_CONTEXT {
                Version: 0,
                Flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING,
                Reason: REASON_CONTEXT_0 {
                    SimpleReasonString: reason.as_mut_ptr(),
                },
            };
            let raw = unsafe { PowerCreateRequest(&context) };
            if raw.is_null() || raw == INVALID_HANDLE_VALUE {
                return Err(io::Error::last_os_error());
            }
            let owned = unsafe { OwnedHandle::from_raw_handle(raw) };
            if unsafe { PowerSetRequest(owned.as_raw_handle(), PowerRequestSystemRequired) } == 0 {
                return Err(io::Error::last_os_error());
            }
            *state = Some(owned);
        } else if !active {
            if let Some(owned) = state.take() {
                if unsafe { PowerClearRequest(owned.as_raw_handle(), PowerRequestSystemRequired) }
                    == 0
                {
                    return Err(io::Error::last_os_error());
                }
            }
        }
        Ok(())
    }
    #[test]
    fn scoped_startup_changes_preserve_other_installs() {
        let root = RegKey::predef(HKEY_CURRENT_USER);
        let name = format!(r"Software\KKDesignTests-{}", uuid::Uuid::new_v4());
        let (key, _) = root.create_subkey(&name).unwrap();
        let cmd = r#""C:\Program Files\KK Design\test.exe""#;
        let result = (|| -> io::Result<()> {
            assert!(!startup_at(&key, None, cmd)?);
            assert!(startup_at(&key, Some(true), cmd)?);
            assert!(startup_at(&key, None, cmd)?);
            assert!(startup_at(&key, Some(true), "different").is_err());
            assert!(!startup_at(&key, Some(false), "different")?);
            assert!(startup_at(&key, None, cmd)?);
            assert!(!startup_at(&key, Some(false), cmd)?);
            Ok(())
        })();
        drop(key);
        root.delete_subkey(&name).unwrap();
        result.unwrap();
    }
}

#[tauri::command]
pub(crate) fn desktop_startup(enabled: Option<bool>) -> Result<bool, String> {
    #[cfg(windows)]
    {
        windows::startup(enabled).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = enabled;
        Err(io::Error::from(io::ErrorKind::Unsupported).to_string())
    }
}
#[tauri::command]
pub(crate) fn desktop_task_awake(active: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        windows::awake(active).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = active;
        Err(io::Error::from(io::ErrorKind::Unsupported).to_string())
    }
}
