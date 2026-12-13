//! One native desktop instance per Windows session, profile and mode.
//! Reopening is a parameter-free OS signal, never an HTTP or hardware command.

use std::io;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::path::Path;
use std::ptr::null;
use std::sync::Arc;
use std::thread::{self, JoinHandle};
use windows_sys::Win32::Foundation::{
    HANDLE, HWND, LPARAM, WAIT_ABANDONED, WAIT_OBJECT_0, WAIT_TIMEOUT,
};
use windows_sys::Win32::System::Threading::{
    CreateEventW, CreateMutexW, INFINITE, ReleaseMutex, SetEvent, WaitForMultipleObjects,
    WaitForSingleObject,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    AllowSetForegroundWindow, EnumWindows, GetPropW, GetWindowThreadProcessId, RemovePropW,
    SetPropW,
};

pub(crate) struct Instance {
    lock: OwnedHandle,
    wake: Arc<OwnedHandle>,
    property: Vec<u16>,
}

pub(crate) struct Listener {
    stop: Arc<OwnedHandle>,
    worker: Option<JoinHandle<()>>,
    hwnd: HWND,
    property: Vec<u16>,
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn owned(raw: HANDLE) -> io::Result<OwnedHandle> {
    if raw.is_null() {
        Err(io::Error::last_os_error())
    } else {
        // SAFETY: successful Create* returns a new, owned kernel handle.
        Ok(unsafe { OwnedHandle::from_raw_handle(raw) })
    }
}

fn event(name: *const u16) -> io::Result<OwnedHandle> {
    // SAFETY: name is null (unnamed) or a live, NUL-terminated name.
    owned(unsafe { CreateEventW(null(), 0, 0, name) })
}

fn namespace(profile: &str, demo: bool) -> String {
    // Version-independent FNV-1a keeps filenames and product versions out of
    // the identity while keeping distinct profiles and live/demo separate.
    let id = profile
        .as_bytes()
        .iter()
        .fold(0xcbf29ce484222325u64, |h, b| {
            (h ^ u64::from(*b)).wrapping_mul(0x100000001b3)
        });
    let mode = if demo { "demo" } else { "live" };
    format!("AMG65Studio.Desktop.{mode}.{id:016x}")
}

impl Instance {
    pub(crate) fn claim(profile: &Path, demo: bool) -> io::Result<Option<Self>> {
        std::fs::create_dir_all(profile)?;
        let path = std::fs::canonicalize(profile)?;
        let base = namespace(&path.to_string_lossy().to_lowercase(), demo);
        let lock_name = wide(&format!("Local\\{base}.Lock"));
        let wake_name = wide(&format!("Local\\{base}.Wake"));
        let property = wide(&base);
        // Create the auto-reset event first so it can retain a request made
        // before the primary has a window or starts its listener.
        let wake = Arc::new(event(wake_name.as_ptr())?);
        // SAFETY: defaults for security and initial ownership; NUL-terminated name.
        let lock = owned(unsafe { CreateMutexW(null(), 0, lock_name.as_ptr()) })?;
        match unsafe { WaitForSingleObject(lock.as_raw_handle(), 0) } {
            WAIT_OBJECT_0 | WAIT_ABANDONED => Ok(Some(Self {
                lock,
                wake,
                property,
            })),
            WAIT_TIMEOUT => {
                // A shell launch may be allowed to transfer foreground rights.
                // Only grant to the specific published window, never ASFW_ANY.
                allow_foreground(&property);
                if unsafe { SetEvent(wake.as_raw_handle()) } == 0 {
                    return Err(io::Error::last_os_error());
                }
                Ok(None)
            }
            _ => Err(io::Error::last_os_error()),
        }
    }

    pub(crate) fn listen<F>(&self, hwnd: HWND, activate: F) -> io::Result<Listener>
    where
        F: Fn() -> bool + Send + 'static,
    {
        let stop = Arc::new(event(null())?);
        let mut listener = Listener {
            stop: stop.clone(),
            worker: None,
            hwnd,
            property: self.property.clone(),
        };
        // The property only associates the existing HWND with this profile
        // for foreground permission. The event works even if it cannot be set.
        unsafe { SetPropW(hwnd, listener.property.as_ptr(), 1 as HANDLE) };
        let wake = self.wake.clone();
        listener.worker = Some(
            thread::Builder::new()
                .name("studio-activate".into())
                .spawn(move || {
                    // SAFETY: this worker owns references to both handles until it stops.
                    let handles = [stop.as_raw_handle(), wake.as_raw_handle()];
                    while unsafe { WaitForMultipleObjects(2, handles.as_ptr(), 0, INFINITE) }
                        == WAIT_OBJECT_0 + 1
                    {
                        if !activate() {
                            break;
                        }
                    }
                })?,
        );
        Ok(listener)
    }
}

impl Drop for Instance {
    fn drop(&mut self) {
        // The native event loop runs on the thread that claimed the mutex.
        unsafe { ReleaseMutex(self.lock.as_raw_handle()) };
    }
}

impl Drop for Listener {
    fn drop(&mut self) {
        // Stop before dropping the handles and unpublish the native window.
        unsafe {
            RemovePropW(self.hwnd, self.property.as_ptr());
            SetEvent(self.stop.as_raw_handle());
        }
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}

fn allow_foreground(property: &[u16]) {
    unsafe extern "system" fn find(hwnd: HWND, property: LPARAM) -> i32 {
        // SAFETY: EnumWindows invokes this synchronously while the name is alive.
        unsafe {
            if GetPropW(hwnd, property as *const u16).is_null() {
                return 1;
            }
            let mut pid = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid != 0 {
                AllowSetForegroundWindow(pid);
            }
            0
        }
    }
    unsafe { EnumWindows(Some(find), property.as_ptr() as LPARAM) };
}

#[cfg(test)]
#[test]
fn scope_is_stable_and_separates_profiles_and_modes() {
    assert_eq!(
        namespace("", false),
        "AMG65Studio.Desktop.live.cbf29ce484222325"
    );
    assert_ne!(namespace("profile-a", false), namespace("profile-b", false));
    assert_ne!(namespace("profile-a", false), namespace("profile-a", true));
}
