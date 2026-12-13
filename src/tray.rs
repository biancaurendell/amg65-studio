//! Windows notification area: keep the existing WebView, drafts and server alive.
//! The tray observes verified status responses. Only when normal UI polling goes
//! quiet does a worker ask the same manager for another read (never a write).
use std::ptr::{null, null_mut};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::Value;
use tao::event_loop::{ControlFlow, EventLoopProxy};
use tao::platform::windows::WindowExtWindows;
use tao::window::Window;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows_sys::Win32::UI::Shell::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;
use windows_sys::core::w;

use super::{App, Caption, ICON};

const POLL: Duration = Duration::from_secs(15);
const EXPIRES: Duration = Duration::from_secs(30);
const ID: u32 = 65;
const CALLBACK: u32 = WM_APP + 0x65;
const KEY_SELECT: u32 = NIN_SELECT + 1;

fn wireless_level(status: &Value) -> Option<u8> {
    if status["connection"] != "dongle"
        || status["linked"] != true
        || status["busy"] == true
        || status["checking"] == true
        || !status["error"].is_null()
    {
        return None;
    }
    // This receiver's zero byte means "not reported", not a flat battery.
    status["battery"]
        .as_u64()
        .filter(|v| (1..=100).contains(v))
        .map(|v| v as u8)
}

#[derive(Clone)]
struct Sample {
    device: String,
    request: Instant,
    at: Instant,
    level: Option<u8>,
}

#[derive(Default)]
pub(crate) struct Feed(Mutex<Option<Sample>>);

impl Feed {
    pub(crate) fn select(&self, id: &str) -> Instant {
        let mut state = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();
        match state.as_mut() {
            Some(s) if s.device == id => s.request = now,
            _ => {
                *state = Some(Sample {
                    device: id.into(),
                    request: now,
                    at: now,
                    level: None,
                })
            }
        }
        now
    }

    pub(crate) fn observe(&self, id: &str, request: Instant, status: &Value) {
        let mut state = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(s) = state.as_mut()
            && s.device == id
            && s.request == request
        {
            s.at = Instant::now();
            s.level = wireless_level(status);
        }
    }

    fn sample(&self, now: Instant, read: impl FnOnce(&str) -> Option<Value>) -> Option<u8> {
        let snapshot = self.0.lock().unwrap_or_else(|e| e.into_inner()).clone()?;
        if now.saturating_duration_since(snapshot.request) >= POLL
            && now.saturating_duration_since(snapshot.at) >= POLL
        {
            // No lock across a device operation; a foreground device switch wins.
            let result = read(&snapshot.device).unwrap_or(Value::Null);
            self.observe(&snapshot.device, snapshot.request, &result);
        }
        let state = self.0.lock().unwrap_or_else(|e| e.into_inner());
        state
            .as_ref()
            .filter(|s| now.saturating_duration_since(s.at) < EXPIRES)?
            .level
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum Action {
    Open,
    Menu(i32, i32),
    Recreate,
    Refresh(Option<u8>, bool),
}

struct Hook {
    proxy: EventLoopProxy<Caption>,
    taskbar_created: u32,
}

fn action(message: u32, wparam: WPARAM, lparam: LPARAM, created: u32) -> Option<Action> {
    if message == created && created != 0 {
        return Some(Action::Recreate);
    }
    if message != CALLBACK {
        return None;
    }
    let code = lparam as u32 & 0xffff;
    let id = (lparam as u32) >> 16;
    match (id, code) {
        (ID, NIN_SELECT | KEY_SELECT) => Some(Action::Open),
        (ID, WM_CONTEXTMENU) => Some(Action::Menu(
            wparam as i16 as i32,
            (wparam >> 16) as i16 as i32,
        )),
        // Legacy callback layout if Explorer rejected NIM_SETVERSION.
        (0, WM_LBUTTONUP) if wparam == ID as usize => Some(Action::Open),
        (0, WM_RBUTTONUP) if wparam == ID as usize => Some(Action::Menu(-1, -1)),
        _ => None,
    }
}

unsafe extern "system" fn hook(
    hwnd: HWND,
    msg: u32,
    wp: WPARAM,
    lp: LPARAM,
    _id: usize,
    data: usize,
) -> LRESULT {
    // SAFETY: the stable Box is installed and removed on the owning window's
    // thread. We never mutate/re-enter tray state from this callback.
    let listener = unsafe { &*(data as *const Hook) };
    if let Some(event) = action(msg, wp, lp, listener.taskbar_created) {
        let _ = listener.proxy.send_event(Caption::Tray(event));
    }
    if msg == CALLBACK {
        return 0;
    }
    // SAFETY: forward the original parameters to the next native listener.
    unsafe { DefSubclassProc(hwnd, msg, wp, lp) }
}

// Draw at 2x for Explorer's 16 px slot. Leave the original mark untouched
// when no reading exists. The wireless icon reserves three logical pixels for
// the gauge; a thin plum edge stays visible against either taskbar colour.
fn tray_pixels(level: Option<u8>) -> Option<image::RgbaImage> {
    use image::imageops::{FilterType::Lanczos3, overlay};
    use image::{Rgba, RgbaImage};

    let logo = image::load_from_memory(ICON).ok()?;
    let Some(percent) = level else {
        return Some(logo.resize_exact(32, 32, Lanczos3).to_rgba8());
    };

    let mut out = RgbaImage::new(32, 32);
    let heart = logo.resize_exact(28, 28, Lanczos3).to_rgba8();
    // The first two rows of the scaled mark are transparent padding.
    overlay(&mut out, &heart, 2, -2);
    let fill = (24.0 * f32::from(percent) / 100.0).max(1.0);
    for y in 26..32 {
        for x in 3..29 {
            let (cx, cy) = (x as f32 + 0.5, y as f32 + 0.5);
            let radius = (cx - cx.clamp(6.0, 26.0)).hypot(cy - 29.0);
            let alpha = (3.5 - radius).clamp(0.0, 1.0);
            let inside = (2.5 - radius).clamp(0.0, 1.0);
            let lit = (fill + 4.5 - cx).clamp(0.0, 1.0);
            let t = ((cx - 4.0) / 24.0).clamp(0.0, 1.0);
            let ink = [71.0, 62.0, 95.0];
            let rail = [105.0, 98.0, 129.0];
            let pink = [255.0, 134.0, 171.0];
            let blue = [101.0, 227.0, 250.0];
            let mut pixel = [0; 4];
            for i in 0..3 {
                let colour = pink[i] + t * (blue[i] - pink[i]);
                let bar = rail[i] + lit * (colour - rail[i]);
                pixel[i] = (ink[i] + inside * (bar - ink[i])).round() as u8;
            }
            pixel[3] = (255.0 * alpha).round() as u8;
            out.put_pixel(x, y, Rgba(pixel));
        }
    }
    Some(out)
}

struct TrayIcon(HICON);

impl TrayIcon {
    fn new(level: Option<u8>) -> Option<Self> {
        let img = tray_pixels(level)?;
        let mut bgra = img.into_raw();
        let mut mask = [0u8; 32 * 4];
        for (i, p) in bgra.chunks_exact_mut(4).enumerate() {
            p.swap(0, 2);
            if p[3] == 0 {
                mask[i / 8] |= 0x80 >> (i % 8);
            }
        }
        // SAFETY: 32 rows of 4 bytes (1-bit mask) and 128 bytes (BGRA)
        // respectively; both buffers live through this copying call.
        let h = unsafe { CreateIcon(null_mut(), 32, 32, 1, 32, mask.as_ptr(), bgra.as_ptr()) };
        (!h.is_null()).then_some(Self(h))
    }
}

impl Drop for TrayIcon {
    fn drop(&mut self) {
        // SAFETY: only our own CreateIcon result, never a shared resource.
        unsafe {
            DestroyIcon(self.0);
        }
    }
}

pub(super) struct Tray {
    _hook: Box<Hook>,
    data: NOTIFYICONDATAW,
    icon: TrayIcon,
    level: Option<u8>,
    english: bool,
    registered: bool,
    stop: std::sync::mpsc::Sender<()>,
}

fn tip(level: Option<u8>) -> String {
    match level {
        Some(p) => format!("AMG65 · {p}%"),
        None => "AMG65 Studio".into(),
    }
}

struct TrayMenu(HMENU);

impl TrayMenu {
    fn new(level: Option<u8>, english: bool) -> Option<Self> {
        let open = if english {
            w!("Open AMG65 Studio")
        } else {
            w!("打开 AMG65 Studio")
        };
        let quit = if english { w!("Exit") } else { w!("退出") };
        // SAFETY: menu strings are NUL-terminated and copied by AppendMenuW.
        // Keep the same command IDs regardless of the optional status row.
        unsafe {
            let handle = CreatePopupMenu();
            if handle.is_null() {
                return None;
            }
            let menu = Self(handle);
            if let Some(percent) = level {
                let label = if english {
                    format!("Battery {percent}%")
                } else {
                    format!("电量 {percent}%")
                };
                let text: Vec<_> = label.encode_utf16().chain([0]).collect();
                if AppendMenuW(handle, MF_STRING | MF_GRAYED, 3, text.as_ptr()) == 0
                    || AppendMenuW(handle, MF_SEPARATOR, 0, null()) == 0
                {
                    return None;
                }
            }
            if AppendMenuW(handle, MF_STRING, 1, open) == 0
                || AppendMenuW(handle, MF_SEPARATOR, 0, null()) == 0
                || AppendMenuW(handle, MF_STRING, 2, quit) == 0
            {
                return None;
            }
            Some(menu)
        }
    }
}

impl Drop for TrayMenu {
    fn drop(&mut self) {
        // SAFETY: this handle was created and is owned by TrayMenu.
        unsafe {
            DestroyMenu(self.0);
        }
    }
}

impl Tray {
    pub(super) fn install(
        window: &Window,
        proxy: EventLoopProxy<Caption>,
        app: &Arc<App>,
    ) -> Option<Self> {
        let hwnd = window.hwnd() as HWND;
        let icon = TrayIcon::new(None)?;
        let listener = Box::new(Hook {
            proxy: proxy.clone(),
            // SAFETY: static, NUL-terminated UTF-16 Windows broadcast name.
            taskbar_created: unsafe { RegisterWindowMessageW(w!("TaskbarCreated")) },
        });
        let data = NOTIFYICONDATAW {
            cbSize: size_of::<NOTIFYICONDATAW>() as u32,
            hWnd: hwnd,
            uID: ID,
            uCallbackMessage: CALLBACK,
            uFlags: NIF_ICON | NIF_TIP | NIF_MESSAGE | NIF_SHOWTIP,
            hIcon: icon.0,
            ..Default::default()
        };
        let (stop, rx) = std::sync::mpsc::channel();
        // SAFETY: the main window belongs to this thread. The pointee remains
        // stable when the Box moves and is removed before its allocation drops.
        if unsafe {
            SetWindowSubclass(
                hwnd,
                Some(hook),
                ID as usize,
                (&*listener as *const Hook) as usize,
            )
        } == 0
        {
            return None;
        }
        let mut tray = Self {
            _hook: listener,
            data,
            icon,
            level: None,
            english: false,
            registered: false,
            stop,
        };
        tray.refresh(None, false, true);
        let app = Arc::downgrade(app);
        std::thread::Builder::new()
            .name("studio-tray".into())
            .spawn(move || {
                loop {
                    let Some(app) = app.upgrade() else { break };
                    let english = app
                        .manager
                        .state
                        .get("_app", "language")
                        .as_ref()
                        .and_then(Value::as_str)
                        == Some("en");
                    let level = if app.manager.demo() {
                        None
                    } else {
                        app.tray_feed.sample(Instant::now(), |id| {
                            if !app.can_poll_tray() {
                                return None;
                            }
                            app.manager.status(id).ok()
                        })
                    };
                    if proxy
                        .send_event(Caption::Tray(Action::Refresh(level, english)))
                        .is_err()
                    {
                        break;
                    }
                    if !matches!(
                        rx.recv_timeout(Duration::from_secs(2)),
                        Err(std::sync::mpsc::RecvTimeoutError::Timeout)
                    ) {
                        break;
                    }
                }
            })
            .ok()?;
        Some(tray)
    }

    fn notify(&self, op: NOTIFY_ICON_MESSAGE) -> bool {
        // SAFETY: the data owns a live HWND and HICON until after NIM_DELETE.
        unsafe { Shell_NotifyIconW(op, &self.data) != 0 }
    }

    fn refresh(&mut self, level: Option<u8>, english: bool, force: bool) {
        if !force && self.registered && self.level == level && self.english == english {
            return;
        }
        if level != self.level {
            let Some(icon) = TrayIcon::new(level) else {
                return;
            };
            self.icon = icon;
            self.data.hIcon = self.icon.0;
            self.level = level;
        }
        self.english = english;
        self.data.szTip.fill(0);
        for (dst, ch) in self
            .data
            .szTip
            .iter_mut()
            .take(127)
            .zip(tip(level).encode_utf16())
        {
            *dst = ch;
        }
        if self.registered && self.notify(NIM_MODIFY) {
            return;
        }
        // Explorer may have restarted, or already recovered before the broadcast.
        self.registered = self.notify(NIM_ADD) || self.notify(NIM_MODIFY);
        if self.registered {
            self.data.Anonymous.uVersion = NOTIFYICON_VERSION_4;
            self.notify(NIM_SETVERSION);
        }
    }

    pub(super) fn available(&self) -> bool {
        self.registered
    }

    pub(super) fn handle(&mut self, action: Action, window: &Window, flow: &mut ControlFlow) {
        match action {
            Action::Refresh(level, en) => self.refresh(level, en, false),
            Action::Recreate => {
                self.registered = false;
                self.refresh(self.level, self.english, true);
            }
            Action::Open => restore(window),
            Action::Menu(x, y) => match self.menu(x, y) {
                1 => restore(window),
                2 => *flow = ControlFlow::Exit,
                _ => {
                    self.notify(NIM_SETFOCUS);
                }
            },
        }
        if !self.registered && !window.is_visible() {
            restore(window);
        }
    }

    fn menu(&self, x: i32, y: i32) -> i32 {
        let Some(menu) = TrayMenu::new(self.level, self.english) else {
            return 0;
        };
        let mut pt = POINT { x, y };
        // SAFETY: the local menu lives through this synchronous call and the
        // target is our own live window on the current thread.
        unsafe {
            if x == -1 && y == -1 {
                GetCursorPos(&mut pt);
            }
            SetForegroundWindow(self.data.hWnd);
            let id = TrackPopupMenu(
                menu.0,
                TPM_RIGHTBUTTON | TPM_RETURNCMD | TPM_NONOTIFY | TPM_BOTTOMALIGN | TPM_RIGHTALIGN,
                pt.x,
                pt.y,
                0,
                self.data.hWnd,
                null(),
            );
            PostMessageW(self.data.hWnd, WM_NULL, 0, 0);
            id
        }
    }
}

impl Drop for Tray {
    fn drop(&mut self) {
        let _ = self.stop.send(());
        if self.registered {
            self.notify(NIM_DELETE);
        }
        // SAFETY: detach before Box<Hook> is released, on the installing thread.
        unsafe {
            RemoveWindowSubclass(self.data.hWnd, Some(hook), ID as usize);
        }
    }
}

pub(super) fn restore(window: &Window) {
    window.set_visible(true);
    if window.is_minimized() {
        window.set_minimized(false);
    }
    // SAFETY: live top-level window. If Windows denies foreground activation,
    // use the ordinary taskbar attention indicator instead of simulating keystrokes.
    unsafe {
        let hwnd = window.hwnd() as HWND;
        if SetForegroundWindow(hwnd) == 0 {
            let info = FLASHWINFO {
                cbSize: std::mem::size_of::<FLASHWINFO>() as u32,
                hwnd,
                dwFlags: FLASHW_TRAY,
                uCount: 2,
                dwTimeout: 0,
            };
            FlashWindowEx(&info);
        }
    }
}

pub(super) fn close(window: &Window, tray: Option<&mut Tray>, flow: &mut ControlFlow) {
    if let Some(tray) = tray {
        // Probe the icon before hiding; don't leave an inaccessible process if
        // Explorer is unavailable or has just restarted.
        tray.refresh(tray.level, tray.english, true);
        if tray.registered {
            window.set_visible(false);
            return;
        }
    }
    *flow = ControlFlow::Exit;
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn wireless(level: u8) -> Value {
        json!({"connection":"dongle","linked":true,"battery":level})
    }

    #[test]
    fn show_only_fresh_valid_wireless_readings() {
        for p in 1..=100 {
            assert_eq!(wireless_level(&wireless(p)), Some(p));
            assert_eq!(tip(Some(p)), format!("AMG65 · {p}%"));
        }
        assert_eq!(tip(None), "AMG65 Studio");
        for status in [
            wireless(0),
            wireless(101),
            Value::Null,
            json!({"connection":"wired","linked":true,"battery":100}),
            json!({"connection":"dongle","linked":false,"battery":90}),
            json!({"connection":"dongle","linked":true,"battery":90,"busy":true}),
            json!({"connection":"dongle","linked":true,"battery":90,"checking":true}),
            json!({"connection":"dongle","linked":true,"battery":-1}),
            json!({"connection":"dongle","linked":true,"battery":"88"}),
            json!({"connection":"dongle","linked":true,"battery":4.5}),
            json!({"connection":"dongle","linked":true,"battery":null}),
            json!({"connection":"dongle","linked":true}),
        ] {
            assert_eq!(wireless_level(&status), None, "{status}");
        }
    }

    #[test]
    fn idle_refresh_reuses_the_selected_device_and_invalidates_on_disconnect() {
        let feed = Feed::default();
        let no_read = |_: &str| -> Option<Value> { panic!("unexpected poll") };
        assert!(feed.sample(Instant::now(), no_read).is_none());
        let at = feed.select("a");
        feed.observe("a", at, &wireless(67));
        assert_eq!(
            feed.sample(Instant::now(), |_| panic!("redundant read")),
            Some(67)
        );
        let when = Instant::now() + POLL + Duration::from_millis(1);
        assert_eq!(
            feed.sample(when, |id| {
                assert_eq!(id, "a");
                Some(wireless(66))
            }),
            Some(66)
        );
        assert_eq!(feed.sample(when, |_| None), None);
        let requested = feed.select("a");
        feed.observe("a", requested, &wireless(77));
        assert_eq!(
            feed.sample(when, |_| {
                let b = feed.select("b");
                feed.observe("b", b, &json!({"connection":"wired","linked":true}));
                Some(wireless(76))
            }),
            None
        );
        feed.observe("a", requested, &wireless(99));
        assert_eq!(
            feed.sample(Instant::now(), |_| panic!("recent wired")),
            None
        );
    }

    #[test]
    fn delayed_status_cannot_revive_an_expired_percentage() {
        let feed = Feed::default();
        let req = feed.select("a");
        feed.observe("a", req, &wireless(91));
        let now = Instant::now();
        {
            let mut state = feed.0.lock().unwrap();
            let s = state.as_mut().unwrap();
            s.request = now;
            s.at = now - EXPIRES;
        }
        assert_eq!(
            feed.sample(now, |_| panic!("a foreground request is pending")),
            None
        );
    }

    #[test]
    fn native_menu_and_clicks_are_not_web_commands() {
        let packed = |code: u32| ((ID << 16) | code) as isize;
        assert_eq!(
            action(CALLBACK, 0, packed(NIN_SELECT), 0),
            Some(Action::Open)
        );
        assert_eq!(
            action(CALLBACK, 0, packed(KEY_SELECT), 0),
            Some(Action::Open)
        );
        assert_eq!(
            action(CALLBACK, 0x0140fff0, packed(WM_CONTEXTMENU), 0),
            Some(Action::Menu(-16, 320))
        );
        assert_eq!(action(CALLBACK, 0, packed(WM_LBUTTONUP), 0), None);
        assert_eq!(action(0xc042, 0, 0, 0xc042), Some(Action::Recreate));
        for value in ["tray:exit", "caption:exit", "caption:tray", "battery:100"] {
            assert!(super::super::caption_action(value).is_none());
        }
    }

    #[test]
    fn tray_icons_are_distinct_and_create_real_win32_handles() {
        let original = image::load_from_memory(ICON)
            .unwrap()
            .resize_exact(32, 32, image::imageops::FilterType::Lanczos3)
            .to_rgba8();
        assert_eq!(tray_pixels(None).unwrap(), original);
        assert!(TrayIcon::new(None).is_some());
        let reference = tray_pixels(Some(100)).unwrap();
        let mut previous = 0;
        for p in 1..=100 {
            let img = tray_pixels(Some(p)).unwrap();
            // Neither colour nor geometry of the heart changes with charge.
            assert_eq!(
                &img.as_raw()[..26 * 32 * 4],
                &reference.as_raw()[..26 * 32 * 4]
            );
            let charge: u32 = (4..28)
                .map(|x| {
                    let [r, g, b, _] = img.get_pixel(x, 28).0;
                    u32::from(r) + u32::from(g) + u32::from(b)
                })
                .sum();
            assert!(charge >= previous, "gauge shrank at {p}%");
            if p > 5 {
                assert!(charge > previous);
            }
            previous = charge;
            assert!(TrayIcon::new(Some(p)).is_some());
        }
    }

    #[test]
    fn native_menu_only_has_a_disabled_header_for_known_charge() {
        for (level, english, expected) in [
            (None, false, None),
            (None, true, None),
            (Some(100), false, Some("电量 100%")),
            (Some(8), true, Some("Battery 8%")),
        ] {
            let menu = TrayMenu::new(level, english).unwrap();
            let start = if level.is_some() { 2 } else { 0 };
            // SAFETY: the actual native HMENU is owned until the end of this iteration.
            unsafe {
                assert_eq!(GetMenuItemCount(menu.0), start + 3);
                assert_eq!(GetMenuItemID(menu.0, start), 1);
                assert_eq!(GetMenuItemID(menu.0, start + 2), 2);
                if let Some(label) = expected {
                    assert_eq!(GetMenuItemID(menu.0, 0), 3);
                    assert_ne!(GetMenuState(menu.0, 3, MF_BYCOMMAND) & MF_GRAYED, 0);
                    let mut buf = [0u16; 64];
                    let len =
                        GetMenuStringW(menu.0, 3, buf.as_mut_ptr(), buf.len() as i32, MF_BYCOMMAND);
                    assert_eq!(String::from_utf16_lossy(&buf[..len as usize]), label);
                }
            }
        }
    }

    #[test]
    fn gauge_remains_visible_at_native_taskbar_sizes() {
        use image::imageops::{FilterType::Triangle, overlay, resize};
        use image::{Rgba, RgbaImage};
        let mut proof = RgbaImage::new(6 * 56, 2 * 144);
        for (row, bg) in [[30, 32, 39, 255], [240, 242, 247, 255]]
            .into_iter()
            .enumerate()
        {
            let mut panel = RgbaImage::from_pixel(6 * 56, 144, Rgba(bg));
            for (col, level) in [None, Some(1), Some(20), Some(50), Some(80), Some(100)]
                .into_iter()
                .enumerate()
            {
                let icon = tray_pixels(level).unwrap();
                for (i, size) in [16, 20, 24, 32].into_iter().enumerate() {
                    let sample = resize(&icon, size, size, Triangle);
                    if level.is_some() {
                        assert!(sample.get_pixel(size / 2, size - 2)[3] > 200);
                        assert!(sample.pixels().take((size * size * 3 / 4) as usize).any(|p| p[3] > 200));
                        if level == Some(100) {
                            // Full-charge gauge keeps both ends legible independently of the app mark.
                            let pink = sample.get_pixel(size / 4, size - 2);
                            let blue = sample.get_pixel(size * 3 / 4, size - 2);
                            assert!(pink[0] > pink[2] && blue[2] > blue[0]);
                        }
                    }
                    overlay(
                        &mut panel,
                        &sample,
                        col as i64 * 56 + 28 - i64::from(size / 2),
                        i as i64 * 36 + 18 - i64::from(size / 2),
                    );
                }
            }
            overlay(&mut proof, &panel, 0, row as i64 * 144);
        }
        if let Some(path) = std::env::var_os("AMG65_TRAY_PROOF") {
            proof.save(path).unwrap();
        }
    }
}
