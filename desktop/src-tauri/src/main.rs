// The window of BIRT Studio. It starts server/launch.mjs, which starts the rest, and shows its page.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod closing;

use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// What the window started. It ends by itself when its input closes: also when this program crashes.
struct Service(Mutex<Option<Child>>);

/// Windows gives this folder as `\\?\C:\...`, which Java does not understand.
fn plain(path: PathBuf) -> PathBuf {
    match path.to_str().and_then(|p| p.strip_prefix(r"\\?\")) {
        Some(rest) if !rest.starts_with("UNC") => PathBuf::from(rest),
        _ => path,
    }
}

fn start_service(app: &AppHandle) -> Result<Child, String> {
    let folder = plain(app.path().resource_dir().map_err(|e| e.to_string())?).join("app");
    let node = folder.join("runtime").join(if cfg!(windows) { "node.exe" } else { "node" });
    let logs = app.path().app_log_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&logs).map_err(|e| e.to_string())?;
    let log = File::create(logs.join("birt-studio.log")).map_err(|e| e.to_string())?;
    let mut command = Command::new(&node);
    command
        .arg(folder.join("server").join("launch.mjs"))
        .current_dir(&folder)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(log);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.spawn().map_err(|e| format!("{}: {e}", node.display()))
}

/// The one line that `launch.mjs` says: the address of the page, or why there is none.
fn read_address(child: &mut Child) -> Result<Url, String> {
    let out = child.stdout.take().ok_or("no output")?;
    let mut line = String::new();
    BufReader::new(out).read_line(&mut line).map_err(|e| e.to_string())?;
    let said: serde_json::Value = serde_json::from_str(&line).map_err(|_| "BIRT Studio stopped while it was starting.".to_string())?;
    match said["url"].as_str() {
        Some(url) => Url::parse(url).map_err(|e| e.to_string()),
        None => Err(said["error"].as_str().unwrap_or("unknown").to_string()),
    }
}

fn start(app: AppHandle, window: WebviewWindow, service: Result<Child, String>) {
    std::thread::spawn(move || {
        let address = service.and_then(|mut child| {
            let address = read_address(&mut child);
            *app.state::<Service>().0.lock().unwrap() = Some(child);
            address
        });
        let shown = address.and_then(|url| window.navigate(url).map_err(|e| e.to_string()));
        if let Err(why) = shown {
            let _ = window.eval(format!("window.failed({})", serde_json::Value::String(why)));
        }
    });
}

fn stop(app: &AppHandle) {
    let Some(mut child) = app.state::<Service>().0.lock().unwrap().take() else { return };
    drop(child.stdin.take());
    let began = Instant::now();
    while began.elapsed() < Duration::from_secs(4) {
        if matches!(child.try_wait(), Ok(Some(_))) {
            return;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    let _ = child.kill();
}

/// The pages of BIRT Studio itself. Everything else belongs in the browser of the user.
fn is_own(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "blob" | "about" | "data" => true,
        "http" | "https" => matches!(url.host_str(), Some("127.0.0.1" | "tauri.localhost")),
        _ => false,
    }
}

fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

/// `name.pdf`, or `name (2).pdf` when there is already one
fn free_name(folder: &Path, name: &Path) -> PathBuf {
    let stem = name.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let end = name.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let first = folder.join(format!("{stem}{end}"));
    if !first.exists() {
        return first;
    }
    (2..).map(|i| folder.join(format!("{stem} ({i}){end}"))).find(|p| !p.exists()).unwrap()
}

/// Tauri gives Windows one large picture and lets it shrink. The title bar and the taskbar
/// get the picture drawn for their size instead, from the icon inside the program.
#[cfg(windows)]
fn sharp_icons(window: &WebviewWindow) {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi};
    use windows::Win32::UI::WindowsAndMessaging::{
        LoadImageW, SendMessageW, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_DEFAULTCOLOR, SM_CXICON, SM_CXSMICON, WM_SETICON,
    };
    // The number tauri-build gives to the icon
    const APP_ICON: usize = 32512;
    let Ok(hwnd) = window.hwnd() else { return };
    unsafe {
        let Ok(program) = GetModuleHandleW(None) else { return };
        let dpi = GetDpiForWindow(hwnd);
        for (kind, width) in [(ICON_SMALL, SM_CXSMICON), (ICON_BIG, SM_CXICON)] {
            let size = GetSystemMetricsForDpi(width, dpi);
            if let Ok(icon) = LoadImageW(Some(program.into()), PCWSTR(APP_ICON as *const u16), IMAGE_ICON, size, size, LR_DEFAULTCOLOR) {
                SendMessageW(hwnd, WM_SETICON, Some(WPARAM(kind as usize)), Some(LPARAM(icon.0 as isize)));
            }
        }
    }
}

fn open_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let (links, pages) = (app.clone(), app.clone());
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("BIRT Studio")
        .inner_size(1440.0, 900.0)
        .min_inner_size(900.0, 600.0)
        .prevent_overflow()
        .center()
        // The page has its own: elements and files are dragged inside it
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            let own = is_own(url);
            if !own {
                open_outside(&links, url);
            }
            own
        })
        .on_new_window(move |url, _| {
            if is_own(&url) {
                return NewWindowResponse::Allow;
            }
            open_outside(&pages, &url);
            NewWindowResponse::Deny
        })
        .on_download(|webview, event| {
            if let DownloadEvent::Requested { destination, .. } = event {
                if let Ok(folder) = webview.path().download_dir() {
                    let name = destination.file_name().map(PathBuf::from).unwrap_or_else(|| "BIRT Studio".into());
                    *destination = free_name(&folder, &name);
                }
            }
            true
        })
        .build()?;
    #[cfg(windows)]
    sharp_icons(&window);
    closing::ask_before(&window);
    Ok(window)
}

fn main() {
    tauri::Builder::default()
        // Must be the first: a second start only shows the window that is already there
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .manage(Service(Mutex::new(None)))
        .setup(|app| {
            // First, and the window opens meanwhile: on Windows it takes about a second
            let service = start_service(app.handle());
            #[cfg(target_os = "macos")]
            closing::quit_asks(app.handle())?;
            let window = open_window(app.handle())?;
            start(app.handle().clone(), window, service);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("BIRT Studio could not open its window")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                stop(app);
            }
        });
}
