use super::*;

use std::{
    io,
    path::{Path, PathBuf},
    process::{Child, Command},
};
pub(super) struct Pending {
    pub slot: usize,
    child: Process,
    start: Instant,
}
fn path(var: &str) -> io::Result<PathBuf> {
    std::env::var_os(var)
        .map(PathBuf::from)
        .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, var.to_owned()))
}
const ROOT: &str = r"C:\project\freebuff\local";
fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, "Pick a local project folder again.")
}
fn inside(root: &Path, selected: &Path) -> io::Result<PathBuf> {
    if !selected.is_absolute() || !selected.is_dir() {
        return Err(invalid());
    }
    let root = root.canonicalize()?;
    let target = selected.canonicalize().map_err(|_| invalid())?;
    if target == root || target.parent() == Some(root.as_path()) {
        Ok(selected.to_owned())
    } else {
        Err(invalid())
    }
}
fn workspace(selected: &Path) -> io::Result<PathBuf> {
    let root = PathBuf::from(ROOT);
    std::fs::create_dir_all(&root)?;
    inside(&root, selected)
}
fn choose(local: &Path, root: &Path) -> io::Result<PathBuf> {
    std::fs::create_dir_all(root)?;
    let file = local.join(r"Deebuff\cli\selected.txt");
    if !file.exists() {
        return inside(root, root);
    }
    let raw = std::fs::read_to_string(file).map_err(|_| invalid())?;
    let raw = raw.trim();
    inside(root, if raw.is_empty() { root } else { Path::new(raw) })
}
pub(super) fn selection() -> io::Result<PathBuf> {
    choose(&path("LOCALAPPDATA")?, Path::new(ROOT))
}
pub(super) unsafe fn title(h: HWND) {
    let name = selection()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| "Pick a project again".to_owned());
    SetWindowTextW(
        h,
        wide(&format!(
            "Deebuff  ·  CLI   /   New sessions   →   {}",
            name
        ))
        .as_ptr(),
    );
}
fn open(cli: bool, slot: usize, login: bool) -> io::Result<Process> {
    let letter = ["A", "B", "C", "D"][slot];
    let local = path("LOCALAPPDATA")?;
    let root = if cli {
        selection()?
    } else {
        workspace(std::path::Path::new(ROOT))?
    };
    if cli {
        let dir = local.join(r"Deebuff\cli\profiles").join(letter);
        std::fs::create_dir_all(&dir)?;
        let bin = path("USERPROFILE")?.join(r".config\manicode\freebuff.exe");
        if !bin.is_file() {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                "Install Freebuff CLI first.",
            ));
        }
        console(
            &format!(
                r#""{}"{}"#,
                bin.display(),
                if login { " login" } else { "" }
            ),
            root,
            dir,
        )
    } else {
        let mut c = Command::new(local.join(r"Programs\@codebufffreebuff-desktop\Freebuff.exe"));
        if slot != 0 {
            let dir = local.join(r"Deebuff\RemoteTrial").join(letter);
            std::fs::create_dir_all(&dir)?;
            c.env("FREEBUFF_DESKTOP_STATE_PATH", dir.join("state"))
                .arg(format!(
                    "--user-data-dir={}",
                    dir.join("userdata").display()
                ));
        }
        c.current_dir(root).spawn().map(Process::App)
    }
}
unsafe extern "system" fn find(h: HWND, data: LPARAM) -> i32 {
    let target = &mut *(data as *mut (u32, HWND));
    if pid(h) == target.0
        && IsWindowVisible(h) != 0
        && GetParent(h).is_null()
        && bounds(h).right > 100
    {
        target.1 = h;
        return 0;
    }
    1
}
unsafe fn direct(id: u32) -> HWND {
    let mut result: (u32, HWND) = (id, null_mut());
    EnumWindows(Some(find), &mut result as *mut _ as isize);
    result.1
}
impl Deck {
    pub(super) unsafe fn launch(&self, h: HWND, slot: usize, login: bool) {
        if self.pending.borrow().iter().any(|p| p.slot == slot) {
            return;
        }
        match open(self.cli, slot, login) {
            Ok(child) => {
                self.pending.borrow_mut().push(Pending {
                    slot,
                    child,
                    start: Instant::now(),
                });
                SetTimer(h, 71, 180, None);
                InvalidateRect(h, null(), 0);
            }
            Err(e) => {
                MessageBoxW(
                    h,
                    wide(&e.to_string()).as_ptr(),
                    wide("Open profile").as_ptr(),
                    MB_OK,
                );
            }
        }
    }
    pub(super) unsafe fn check(&self, h: HWND) {
        let mut queue = std::mem::take(&mut *self.pending.borrow_mut());
        let mut issue = false;
        for mut p in queue.drain(..) {
            let child = if self.cli {
                window(p.child.id())
            } else {
                direct(p.child.id())
            };
            if !child.is_null() {
                if let Some(page) = Page::attach(h, child, p.slot) {
                    let mut pages = self.pages.borrow_mut();
                    pages.retain(|x| x.slot != p.slot);
                    pages.push(page);
                    pages.sort_by_key(|x| x.slot);
                    self.selected.set(p.slot);
                } else {
                    issue = true
                }
            } else if p.start.elapsed().as_secs() < 25 && matches!(p.child.try_wait(), Ok(None)) {
                self.pending.borrow_mut().push(p);
                continue;
            } else {
                issue = true
            }
            self.layout(h);
        }
        if self.pending.borrow().is_empty() {
            KillTimer(h, 71);
        }
        if issue {
            MessageBoxW(h,wide("Could not dock this window. Check whether the profile is already running separately.").as_ptr(),wide("Deebuff").as_ptr(),MB_OK);
        }
    }
}
#[test]
fn workspace_fixture() {
    let base = std::env::temp_dir().join(format!("deebuff-workspace-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&base);
    let root = base.join("local");
    let child = root.join("Alpha");
    let deep = child.join("Deep");
    let outside = base.join("Outside");
    let local = base.join("appdata");
    std::fs::create_dir_all(&deep).unwrap();
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::create_dir_all(local.join(r"Deebuff\cli")).unwrap();
    std::fs::write(root.join("note.txt"), "x").unwrap();
    let saved = local.join(r"Deebuff\cli\selected.txt");
    assert_eq!(inside(&root, &root).unwrap(), root);
    assert_eq!(inside(&root, &child).unwrap(), child);
    assert_eq!(choose(&local, &root).unwrap(), root);
    std::fs::write(&saved, format!("{}\r\n", child.display())).unwrap();
    assert_eq!(choose(&local, &root).unwrap(), child);
    std::fs::write(&saved, " \n").unwrap();
    assert_eq!(choose(&local, &root).unwrap(), root);
    for bad in [deep.clone(), outside.clone(), root.join("missing"), root.join("note.txt")] {
        assert!(inside(&root, &bad).is_err());
        std::fs::write(&saved, bad.display().to_string()).unwrap();
        assert!(choose(&local, &root).is_err());
    }
    assert!(inside(&root, Path::new("Alpha")).is_err());
    std::fs::write(&saved, "Alpha").unwrap();
    assert!(choose(&local, &root).is_err());
    std::fs::write(&saved, [0xff, 0xfe]).unwrap();
    assert_eq!(choose(&local, &root).unwrap_err().to_string(), invalid().to_string());
    let upper = PathBuf::from(child.to_string_lossy().to_uppercase());
    assert_eq!(inside(&root, &upper).unwrap(), upper);
    let _ = std::fs::remove_dir_all(&base);
}
#[test]
fn console_fixture() {
    unsafe {
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let child = console(
            r"C:\Windows\System32\cmd.exe /d /c ping -n 4 127.0.0.1",
            std::env::temp_dir(),
            std::env::temp_dir(),
        )
        .unwrap();
        let mut w = null_mut();
        for _ in 0..20 {
            std::thread::sleep(std::time::Duration::from_millis(100));
            w = window(child.id());
            if !w.is_null() {
                break;
            }
        }
        let host = CreateWindowExW(
            0,
            wide("STATIC").as_ptr(),
            null(),
            WS_OVERLAPPEDWINDOW,
            0,
            0,
            800,
            600,
            null_mut(),
            null_mut(),
            null_mut(),
            null(),
        );
        assert!(!w.is_null(), "console window absent");
        let page = Page::attach(host, w, 0).expect("console attachment");
        assert!(page.live());
        assert!(page.restore());
        DestroyWindow(host);
    }
}

unsafe fn window(id: u32) -> HWND {
    use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
    let w = direct(id);
    if !w.is_null() {
        return w;
    }
    let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if snap == INVALID_HANDLE_VALUE {
        return null_mut();
    }
    let mut entry: PROCESSENTRY32W = zeroed();
    entry.dwSize = size_of::<PROCESSENTRY32W>() as u32;
    let mut ok = Process32FirstW(snap, &mut entry);
    let mut result = null_mut();
    while ok != 0 {
        if entry.th32ParentProcessID == id {
            result = direct(entry.th32ProcessID);
            if !result.is_null() {
                break;
            }
        }
        ok = Process32NextW(snap, &mut entry);
    }
    CloseHandle(snap);
    result
}

use std::os::windows::{
    ffi::OsStrExt,
    io::{AsRawHandle, FromRawHandle, OwnedHandle},
};
enum Process {
    App(Child),
    Console(OwnedHandle, u32),
}
impl Process {
    fn id(&self) -> u32 {
        match self {
            Self::App(c) => c.id(),
            Self::Console(_, id) => *id,
        }
    }
    fn try_wait(&mut self) -> io::Result<Option<()>> {
        match self {
            Self::App(c) => Ok(c.try_wait()?.map(|_| ())),
            Self::Console(h, _) => Ok((unsafe { WaitForSingleObject(h.as_raw_handle(), 0) }
                != WAIT_TIMEOUT)
                .then_some(())),
        }
    }
}
fn console(args: &str, root: PathBuf, dir: PathBuf) -> io::Result<Process> {
    let exe = path("SystemRoot")?.join(r"System32\conhost.exe");
    let mut cmd = wide(&format!(r#""{}" {}"#, exe.display(), args));
    let mut vars: Vec<_> = std::env::vars_os()
        .filter(|(k, _)| {
            !k.to_string_lossy()
                .eq_ignore_ascii_case("FREEBUFF_CONFIG_DIR")
        })
        .collect();
    vars.push(("FREEBUFF_CONFIG_DIR".into(), dir.into_os_string()));
    vars.sort_by_key(|(k, _)| k.to_string_lossy().to_uppercase());
    let mut env = vec![];
    for (k, v) in vars {
        env.extend(k.encode_wide());
        env.push(61);
        env.extend(v.encode_wide());
        env.push(0)
    }
    env.push(0);
    unsafe {
        let mut st: STARTUPINFOW = zeroed();
        st.cb = size_of::<STARTUPINFOW>() as u32;
        let mut info: PROCESS_INFORMATION = zeroed();
        if CreateProcessW(
            wide(&exe.to_string_lossy()).as_ptr(),
            cmd.as_mut_ptr(),
            null(),
            null(),
            0,
            CREATE_UNICODE_ENVIRONMENT | DETACHED_PROCESS,
            env.as_ptr().cast(),
            wide(&root.to_string_lossy()).as_ptr(),
            &st,
            &mut info,
        ) == 0
        {
            return Err(io::Error::last_os_error());
        }
        CloseHandle(info.hThread);
        Ok(Process::Console(
            OwnedHandle::from_raw_handle(info.hProcess),
            info.dwProcessId,
        ))
    }
}
