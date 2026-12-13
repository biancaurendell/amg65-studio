//! The native window: the system web view (WebView2 on Windows, WebKit on macOS, WebKitGTK on Linux)
//! showing the local UI.

use std::process::ExitCode;
use std::sync::Arc;

use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::ControlFlow;
#[cfg(not(windows))]
use tao::event_loop::EventLoop;
#[cfg(windows)]
use tao::event_loop::EventLoopBuilder;
#[cfg(windows)]
use tao::window::ResizeDirection;
use tao::window::{Icon, WindowBuilder};
use wry::{WebContext, WebViewBuilder};

use crate::paths;
use crate::server::App;

#[cfg(windows)]
#[path = "tray.rs"]
pub(crate) mod tray;

static ICON: &[u8] = include_bytes!("../assets/logo.png");

fn icon() -> Option<Icon> {
    let img = image::load_from_memory(ICON)
        .ok()?
        .resize(64, 64, image::imageops::FilterType::Lanczos3)
        .to_rgba8();
    let (w, h) = img.dimensions();
    Icon::from_rgba(img.into_raw(), w, h).ok()
}

// Only this small set of window operations is exposed to the local main page.
// Native tray actions are never parsed as web commands or exposed over HTTP.
#[cfg(windows)]
#[derive(Debug, Clone, Copy, PartialEq)]
enum Caption {
    Ready,
    Minimize,
    Toggle,
    Close,
    Drag,
    Resize(ResizeDirection),
    Tray(tray::Action),
    Activate,
}

#[cfg(windows)]
fn caption_action(input: &str) -> Option<Caption> {
    use ResizeDirection::*;
    Some(match input {
        "caption:ready" => Caption::Ready,
        "caption:minimize" => Caption::Minimize,
        "caption:toggle" => Caption::Toggle,
        "caption:close" => Caption::Close,
        "caption:drag" => Caption::Drag,
        "caption:n" => Caption::Resize(North),
        "caption:s" => Caption::Resize(South),
        "caption:e" => Caption::Resize(East),
        "caption:w" => Caption::Resize(West),
        "caption:ne" => Caption::Resize(NorthEast),
        "caption:nw" => Caption::Resize(NorthWest),
        "caption:se" => Caption::Resize(SouthEast),
        "caption:sw" => Caption::Resize(SouthWest),
        _ => return None,
    })
}

pub fn run(
    url: &str,
    app: Arc<App>,
    #[cfg(windows)] instance: crate::instance::Instance,
) -> ExitCode {
    #[cfg(not(windows))]
    let event_loop = EventLoop::new();
    #[cfg(windows)]
    let event_loop = EventLoopBuilder::<Caption>::with_user_event().build();
    let window = match WindowBuilder::new()
        .with_title("AMG65 Studio · Liquid Glass")
        .with_inner_size(LogicalSize::new(1280.0, 860.0))
        .with_min_inner_size(LogicalSize::new(900.0, 640.0))
        .with_window_icon(icon())
        .with_background_color((0, 0, 0, 255))
        .build(&event_loop)
    {
        Ok(w) => w,
        Err(e) => {
            eprintln!("amg65-studio: could not open a window ({e})");
            return ExitCode::from(1);
        }
    };
    // Keep the web view's own data (cache, local storage) with AMG65 Studio's files, not next to the executable.
    let mut context = WebContext::new(Some(paths::home().join("webview")));
    // The window only ever shows AMG65 Studio's own page: no other sites, pop-ups or downloads.
    let origin = url.to_string(); // "http://127.0.0.1:<port>/"
    let builder = WebViewBuilder::new_with_web_context(&mut context)
        .with_url(url)
        .with_background_color((0, 0, 0, 255))
        .with_devtools(cfg!(debug_assertions))
        .with_navigation_handler(move |to| to.starts_with(&origin))
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_download_started_handler(|_, _| false);
    #[cfg(windows)]
    let builder = {
        let proxy = event_loop.create_proxy();
        let trusted = url.to_string();
        builder
            .with_initialization_script("window.__amg65NativeCaption = true;")
            .with_ipc_handler(move |request| {
                if request.uri().to_string().starts_with(&trusted) {
                    if let Some(action) = caption_action(request.body()) {
                        let _ = proxy.send_event(action);
                    }
                }
            })
    };
    #[cfg(not(target_os = "linux"))]
    let webview = builder.build(&window);
    // On Linux the web view (WebKitGTK) goes inside the window's GTK container, which also makes it work on Wayland.
    #[cfg(target_os = "linux")]
    let webview = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        builder.build_gtk(
            window
                .default_vbox()
                .expect("tao windows on Linux have a GTK box"),
        )
    };
    let webview = match webview {
        Ok(v) => v,
        Err(e) => {
            eprintln!(
                "amg65-studio: could not start the web view ({e}). On Windows this needs the Microsoft Edge WebView2 runtime."
            );
            return ExitCode::from(1);
        }
    };
    #[cfg(windows)]
    let mut tray = tray::Tray::install(&window, event_loop.create_proxy(), &app);
    #[cfg(windows)]
    let mut activation = {
        use tao::platform::windows::WindowExtWindows;
        let proxy = event_loop.create_proxy();
        match instance.listen(window.hwnd() as _, move || {
            proxy.send_event(Caption::Activate).is_ok()
        }) {
            Ok(listener) => Some(listener),
            Err(e) => {
                eprintln!("amg65-studio: could not listen for another launch ({e})");
                return ExitCode::from(1);
            }
        }
    };
    event_loop.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        let _keep_alive = (&webview, &app);
        #[cfg(windows)]
        {
            let _instance = &instance;
            let sync = || {
                let _ = webview.evaluate_script(if window.is_maximized() {
                    "window.amg65CaptionSync?.(true)"
                } else {
                    "window.amg65CaptionSync?.(false)"
                });
            };
            let tray_label = |available| {
                let _ = webview.evaluate_script(if available {
                    "window.amg65TraySync?.(true)"
                } else {
                    "window.amg65TraySync?.(false)"
                });
            };
            match &event {
                Event::UserEvent(action) => match *action {
                    Caption::Ready => {
                        // Retain standard controls if the local interface never loads.
                        window.set_decorations(false);
                        tray_label(tray.as_ref().is_some_and(tray::Tray::available));
                        sync();
                    }
                    Caption::Minimize => window.set_minimized(true),
                    Caption::Toggle => window.set_maximized(!window.is_maximized()),
                    Caption::Close => tray::close(&window, tray.as_mut(), flow),
                    Caption::Activate => tray::restore(&window),
                    Caption::Tray(action) => {
                        if let Some(tray) = &mut tray {
                            let before = tray.available();
                            tray.handle(action, &window, flow);
                            if before != tray.available() {
                                tray_label(tray.available());
                            }
                        }
                    }
                    Caption::Drag => {
                        let _ = window.drag_window();
                    }
                    Caption::Resize(direction) if !window.is_maximized() => {
                        let _ = window.drag_resize_window(direction);
                    }
                    Caption::Resize(_) => {}
                },
                Event::WindowEvent {
                    event: WindowEvent::Resized(_),
                    ..
                } => sync(),
                Event::LoopDestroyed => {
                    drop(activation.take());
                    drop(tray.take());
                }
                _ => {}
            }
        }
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            #[cfg(windows)]
            tray::close(&window, tray.as_mut(), flow);
            #[cfg(not(windows))]
            {
                *flow = ControlFlow::Exit;
            }
        }
    })
}

#[cfg(all(test, windows))]
#[test]
fn caption_accepts_only_known_commands() {
    assert_eq!(caption_action("caption:close"), Some(Caption::Close));
    for edge in ["n", "s", "e", "w", "ne", "nw", "se", "sw"] {
        assert!(matches!(
            caption_action(&format!("caption:{edge}")),
            Some(Caption::Resize(_))
        ));
    }
    for invalid in [
        "close",
        "caption:",
        "caption:open",
        "caption:activate",
        "caption:close extra",
    ] {
        assert_eq!(caption_action(invalid), None);
    }
}
