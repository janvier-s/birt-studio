//! The question before the window closes. Neither WebView2 nor WKWebView ask it here: a closed window takes the page with it,
//! and `beforeunload` cannot stop that. So the window stays, and asks the page (web/src/lib/app-close.ts).
use std::{
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::{WebviewWindow, WindowEvent};

/// A page silent for so long is frozen: closing once more no longer waits for it
const SILENCE: Duration = Duration::from_secs(5);
const AGAIN: Duration = Duration::from_millis(150);

/// No page of BIRT Studio (it is starting, or could not): nothing to lose. During the question, it only means that the page reloads.
fn question(first: bool) -> String {
    let none = if first { "close" } else { "stay" };
    format!("typeof birtMayClose === 'function' ? birtMayClose({first}) : '{none}'")
}

/// `Ok(None)`: no reply yet. `Err`: there is no window any more
fn answer(window: &WebviewWindow, first: bool) -> tauri::Result<Option<String>> {
    let (tell, told) = mpsc::channel();
    window.eval_with_callback(question(first), move |said| drop(tell.send(said)))?;
    Ok(told.recv_timeout(SILENCE).ok().and_then(|said| serde_json::from_str(&said).ok()))
}

/// Until the page says yes or no, also when it was frozen for a while. True: close
fn page_agrees(window: &WebviewWindow, heard: &Mutex<Option<Instant>>) -> bool {
    let (mut first, mut waits) = (true, 0);
    loop {
        match answer(window, first) {
            Err(_) => return false,
            Ok(None) => {}
            Ok(Some(said)) => {
                if said != "wait" {
                    return said == "close";
                }
                *heard.lock().unwrap() = Some(Instant::now());
                waits += 1;
                // Closed from the taskbar: the question must be seen
                if waits == 2 {
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
        }
        first = false;
        std::thread::sleep(AGAIN);
    }
}

pub fn ask_before(window: &WebviewWindow) {
    // While it asks: when the page was last heard
    let heard: Arc<Mutex<Option<Instant>>> = Arc::default();
    let asked = window.clone();
    window.on_window_event(move |event| {
        let WindowEvent::CloseRequested { api, .. } = event else { return };
        let mut last = heard.lock().unwrap();
        if last.is_some_and(|at| at.elapsed() > SILENCE) {
            return;
        }
        api.prevent_close();
        if last.is_some() {
            let _ = asked.set_focus();
            return;
        }
        *last = Some(Instant::now());
        let (window, heard) = (asked.clone(), heard.clone());
        std::thread::spawn(move || {
            let close = page_agrees(&window, &heard);
            *heard.lock().unwrap() = None;
            if close {
                let _ = window.destroy();
            }
        });
    });
}

/// "Quit" of the Mac menu ends the app at once, without a word to its window: here it closes the window instead.
#[cfg(target_os = "macos")]
pub fn quit_asks(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::{
        menu::{Menu, MenuItem},
        Manager,
    };
    let menu = Menu::default(app)?;
    if let Some(own) = menu.items()?.first().and_then(|first| first.as_submenu().cloned()) {
        if let Some(quit) = own.items()?.last().and_then(|last| last.as_predefined_menuitem().cloned()) {
            let ours = MenuItem::with_id(app, "quit", quit.text()?, true, Some("Cmd+Q"))?;
            own.remove(&quit)?;
            own.append(&ours)?;
        }
    }
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id() == "quit" {
            match app.get_webview_window("main") {
                Some(window) => drop(window.close()),
                None => app.exit(0),
            }
        }
    });
    Ok(())
}
