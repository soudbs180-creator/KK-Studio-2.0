//! Elect one visible workbench per Windows desktop, before touching its project data.
use std::io;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::ptr::{null, null_mut};
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{WAIT_ABANDONED, WAIT_OBJECT_0, WAIT_TIMEOUT},
    System::{
        StationsAndDesktops::{GetThreadDesktop, GetUserObjectInformationW, UOI_NAME},
        Threading::{CreateMutexW, GetCurrentThreadId, WaitForSingleObject},
    },
    UI::WindowsAndMessaging::{
        FindWindowW, FlashWindowEx, IsIconic, SetForegroundWindow, ShowWindowAsync, FLASHWINFO,
        FLASHW_TRAY, SW_RESTORE,
    },
};

pub(crate) fn acquire(switching: bool) -> io::Result<Option<OwnedHandle>> {
    let desktop = unsafe { GetThreadDesktop(GetCurrentThreadId()) };
    let mut bytes = 0;
    unsafe { GetUserObjectInformationW(desktop, UOI_NAME, null_mut(), 0, &mut bytes) };
    if bytes < 2 {
        return Err(io::Error::last_os_error());
    }
    let mut name: Vec<u16> = "Local\\KKDesign.Workbench.".encode_utf16().collect();
    let prefix = name.len();
    name.resize(prefix + (bytes as usize).div_ceil(2), 0);
    if unsafe {
        GetUserObjectInformationW(
            desktop,
            UOI_NAME,
            name[prefix..].as_mut_ptr().cast(),
            bytes,
            &mut bytes,
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    let raw = unsafe { CreateMutexW(null(), 0, name.as_ptr()) };
    if raw.is_null() {
        return Err(io::Error::last_os_error());
    }
    let mutex = unsafe { OwnedHandle::from_raw_handle(raw) };
    let class: Vec<u16> = "KKDesign.Workbench\0".encode_utf16().collect();
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        match unsafe { WaitForSingleObject(mutex.as_raw_handle(), 50) } {
            WAIT_OBJECT_0 | WAIT_ABANDONED => return Ok(Some(mutex)),
            WAIT_TIMEOUT => {}
            _ => return Err(io::Error::last_os_error()),
        }
        if !switching {
            let window = unsafe { FindWindowW(class.as_ptr(), null()) };
            if !window.is_null() {
                unsafe {
                    if IsIconic(window) != 0 {
                        ShowWindowAsync(window, SW_RESTORE);
                    }
                    if SetForegroundWindow(window) == 0 {
                        FlashWindowEx(&FLASHWINFO {
                            cbSize: size_of::<FLASHWINFO>() as u32,
                            hwnd: window,
                            dwFlags: FLASHW_TRAY,
                            uCount: 2,
                            dwTimeout: 0,
                        });
                    }
                }
                return Ok(None);
            }
        }
        if Instant::now() >= deadline {
            return Err(io::Error::new(io::ErrorKind::TimedOut, "工作台尚未就绪"));
        }
    }
}
