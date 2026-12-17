#![windows_subsystem = "windows"]
use std::{
    cell::Cell,
    mem::{size_of, zeroed},
    ptr::{null, null_mut},
    time::Instant,
};
use windows_sys::Win32::{
    Foundation::*,
    Graphics::Gdi::*,
    System::Threading::*,
    UI::{HiDpi::*, WindowsAndMessaging::*},
};
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}
fn rect(x: i32, y: i32, w: i32, h: i32) -> RECT {
    RECT {
        left: x,
        top: y,
        right: x + w,
        bottom: y + h,
    }
}
unsafe fn bounds(h: HWND) -> RECT {
    let mut r = zeroed();
    GetClientRect(h, &mut r);
    r
}
unsafe fn pid(h: HWND) -> u32 {
    let mut p = 0;
    GetWindowThreadProcessId(h, &mut p);
    p
}
unsafe fn official(h: HWND, expected: u32) -> bool {
    if expected == 0 || pid(h) != expected || GetParent(h) != null_mut() {
        return false;
    }
    let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, expected);
    if p.is_null() {
        return false;
    }
    let mut path = [0u16; 1024];
    let mut n = 1024;
    let ok = QueryFullProcessImageNameW(p, 0, path.as_mut_ptr(), &mut n);
    CloseHandle(p);
    let root = std::env::var("LOCALAPPDATA").unwrap_or_default();
    ok != 0
        && String::from_utf16_lossy(&path[..n as usize]).eq_ignore_ascii_case(&format!(
            r"{}\Programs\@codebufffreebuff-desktop\Freebuff.exe",
            root
        ))
}
struct Page {
    h: HWND,
    frame: HWND,
    process: u32,
    style: isize,
    placement: WINDOWPLACEMENT,
    slot: usize,
    attached: Cell<bool>,
    visible: Cell<bool>,
    geometry: Cell<Option<(i32, i32, i32, i32)>>,
}
impl Page {
    unsafe fn attach(parent: HWND, h: HWND, slot: usize) -> Option<Self> {
        if IsWindow(h) == 0
            || IsHungAppWindow(h) != 0
            || AreDpiAwarenessContextsEqual(
                GetWindowDpiAwarenessContext(h),
                GetWindowDpiAwarenessContext(parent),
            ) == 0
        {
            return None;
        }
        let mut placement: WINDOWPLACEMENT = zeroed();
        placement.length = size_of::<WINDOWPLACEMENT>() as u32;
        if GetWindowPlacement(h, &mut placement) == 0 {
            return None;
        }
        let style = GetWindowLongPtrW(h, GWL_STYLE);
        let frame = CreateWindowExW(
            0,
            wide("STATIC").as_ptr(),
            null(),
            WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS,
            0,
            0,
            1,
            1,
            parent,
            null_mut(),
            null_mut(),
            null(),
        );
        if frame.is_null() {
            return None;
        }
        if IsIconic(h) != 0 || IsZoomed(h) != 0 {
            ShowWindow(h, SW_RESTORE);
        }
        let embedded = (style as u32
            & !(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_MINIMIZE | WS_MAXIMIZE))
            | WS_CHILD;
        SetWindowLongPtrW(h, GWL_STYLE, embedded as isize);
        SetParent(h, frame);
        if GetParent(h) != frame {
            SetWindowLongPtrW(h, GWL_STYLE, style);
            SetWindowPlacement(h, &placement);
            DestroyWindow(frame);
            return None;
        }
        Some(Self {
            h,
            frame,
            process: pid(h),
            style,
            placement,
            slot,
            attached: Cell::new(true),
            visible: Cell::new(false),
            geometry: Cell::new(None),
        })
    }
    unsafe fn live(&self) -> bool {
        self.attached.get() && pid(self.h) == self.process && GetParent(self.h) == self.frame
    }
    unsafe fn restore(&self) -> bool {
        if !self.live() {
            return true;
        }
        SetParent(self.h, null_mut());
        if GetParent(self.h) == self.frame {
            return false;
        }
        self.attached.set(false);
        SetWindowLongPtrW(self.h, GWL_STYLE, self.style);
        SetWindowPos(
            self.h,
            null_mut(),
            0,
            0,
            0,
            0,
            SWP_NOZORDER | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
        SetWindowPlacement(self.h, &self.placement);
        true
    }
}
const NAMES: [&str; 4] = ["Profile A", "Profile B", "Profile C", "Profile D"];
const COLORS: [u32; 4] = [0xaceda1, 0xffb57f, 0xfa9fd9, 0x72bdff];
struct Deck {
    pages: Vec<Page>,
    selected: Cell<usize>,
    tiles: Cell<bool>,
}
fn tile(i: i32, n: i32, w: i32, h: i32) -> RECT {
    let cols = if n == 1 { 1 } else { 2 };
    let rows = (n + cols - 1) / cols;
    let x = i % cols;
    let y = i / cols;
    rect(
        x * w / cols,
        y * h / rows,
        (x + 1) * w / cols - x * w / cols,
        (y + 1) * h / rows - y * h / rows,
    )
}
unsafe fn bar(h: HWND) -> i32 {
    (GetDpiForWindow(h) * 56 / 96) as i32
}
unsafe fn tabwidth(h: HWND) -> i32 {
    ((bounds(h).right - 310) / 4).clamp(85, 194)
}
unsafe fn fill(dc: HDC, r: RECT, c: u32) {
    let b = CreateSolidBrush(c);
    FillRect(dc, &r, b);
    DeleteObject(b);
}
unsafe fn label(dc: HDC, mut r: RECT, text: &str, c: u32) {
    SetTextColor(dc, c);
    DrawTextW(
        dc,
        wide(text).as_ptr(),
        -1,
        &mut r,
        DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
    );
}
impl Deck {
    unsafe fn layout(&self, h: HWND) {
        let r = bounds(h);
        let top = bar(h);
        if r.bottom <= top {
            return;
        }
        let n = if self.tiles.get() {
            self.pages.iter().filter(|p| p.live()).count() as i32
        } else {
            1
        };
        let mut i = 0;
        let mut batch = BeginDeferWindowPos(4);
        let mut visibility = |frame: HWND, flag: u32| {
            if !batch.is_null() {
                batch = DeferWindowPos(
                    batch,
                    frame,
                    null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | flag,
                );
            }
        };
        for p in &self.pages {
            let show = (self.tiles.get() || self.selected.get() == p.slot) && p.live();
            if !show {
                if p.visible.replace(false) {
                    visibility(p.frame, SWP_HIDEWINDOW);
                }
                continue;
            }
            let cell = if self.tiles.get() {
                tile(i, n, r.right, r.bottom - top)
            } else {
                rect(0, 0, r.right, r.bottom - top)
            };
            let gap = if self.tiles.get() { 3 } else { 0 };
            let w = cell.right - cell.left - 2 * gap;
            let height = cell.bottom - cell.top - 2 * gap;
            let geo = (cell.left + gap, top + cell.top + gap, w, height);
            let changed = p.geometry.replace(Some(geo)) != Some(geo);
            if changed {
                SetWindowPos(
                    p.frame,
                    null_mut(),
                    cell.left + gap,
                    top + cell.top + gap,
                    w,
                    height,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            if changed || !p.visible.get() {
                let old = bounds(p.h);
                if old.right != w
                    || old.bottom != height
                    || IsIconic(p.h) != 0
                    || IsZoomed(p.h) != 0
                {
                    if IsIconic(p.h) != 0 || IsZoomed(p.h) != 0 {
                        ShowWindow(p.h, SW_RESTORE);
                    }
                    SetWindowPos(
                        p.h,
                        null_mut(),
                        0,
                        0,
                        w,
                        height,
                        SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
                    );
                }
            }
            if !p.visible.replace(true) {
                visibility(p.frame, SWP_SHOWWINDOW);
            }
            i += 1;
        }
        if batch.is_null() || EndDeferWindowPos(batch) == 0 {
            for p in &self.pages {
                ShowWindow(p.frame, if p.visible.get() { SW_SHOWNA } else { SW_HIDE });
            }
        }
        InvalidateRect(h, null(), 0);
    }
    unsafe fn paint(&self, h: HWND) {
        let mut ps = zeroed();
        let dc = BeginPaint(h, &mut ps);
        let r = bounds(h);
        let bh = bar(h);
        let tw = tabwidth(h);
        fill(dc, ps.rcPaint, 0x181311);
        let f = CreateFontW(
            -bh * 15 / 56,
            0,
            0,
            0,
            600,
            0,
            0,
            0,
            1,
            0,
            0,
            5,
            0,
            wide("Segoe UI").as_ptr(),
        );
        let old = SelectObject(dc, f);
        SetBkMode(dc, TRANSPARENT as i32);
        label(dc, rect(0, 0, 128, bh), "✦  Deebuff", 0xfff5ec);
        for slot in 0..4 {
            let x = 128 + slot as i32 * tw;
            let active = self.pages.iter().any(|p| p.slot == slot && p.live());
            let chosen = active && (self.tiles.get() || self.selected.get() == slot);
            let ink = if active { COLORS[slot] } else { 0x776e6a };
            fill(
                dc,
                rect(x + 3, 7, tw - 6, bh - 14),
                if chosen { 0x3b302a } else { 0x251e1b },
            );
            if chosen {
                fill(dc, rect(x + 4, bh - 9, tw - 8, 2), ink)
            }
            let name = if active { NAMES[slot] } else { "Empty" };
            label(
                dc,
                rect(x + 4, 0, tw - 8, bh),
                &format!("{}   {}", (b'A' + slot as u8) as char, name),
                ink,
            )
        }
        label(
            dc,
            rect(r.right - 174, 0, 80, bh),
            "▦  Tile",
            if self.tiles.get() { 0xaceda1 } else { 0xfff5ec },
        );
        label(dc, rect(r.right - 94, 0, 90, bh), "Detach", 0xc7bfb9);
        if !self
            .pages
            .iter()
            .any(|p| p.live() && (self.tiles.get() || self.selected.get() == p.slot))
        {
            label(
                dc,
                rect(0, bh, r.right, r.bottom - bh),
                "Window closed. Select another account or detach.",
                0xfff5ec,
            )
        }
        SelectObject(dc, old);
        DeleteObject(f);
        EndPaint(h, &ps);
    }
}
unsafe extern "system" fn handler(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    let state = GetWindowLongPtrW(h, GWLP_USERDATA) as *const Deck;
    if m == WM_GETMINMAXINFO {
        let p = &mut *(l as *mut MINMAXINFO);
        p.ptMinTrackSize = POINT { x: 790, y: 500 };
        return 0;
    }
    if let Some(deck) = state.as_ref() {
        match m {
            WM_SIZE if w != SIZE_MINIMIZED as usize => {
                deck.layout(h);
                return 0;
            }
            WM_PAINT => {
                deck.paint(h);
                return 0;
            }
            WM_ERASEBKGND => return 1,
            WM_LBUTTONDOWN => {
                let x = (l as i16) as i32;
                let y = ((l >> 16) as i16) as i32;
                let right = bounds(h).right;
                if y < bar(h) && y >= 0 {
                    if x >= right - 94 {
                        PostMessageW(h, WM_CLOSE, 0, 0);
                    } else if x >= right - 174 {
                        deck.tiles.set(!deck.tiles.get());
                        deck.layout(h);
                    } else if x >= 128 {
                        let slot = ((x - 128) / tabwidth(h)) as usize;
                        if deck.pages.iter().any(|p| p.slot == slot && p.live()) {
                            deck.tiles.set(false);
                            deck.selected.set(slot);
                            deck.layout(h);
                        }
                    }
                }
                return 0;
            }
            WM_CLOSE | WM_QUERYENDSESSION => {
                let mut ok = true;
                for p in &deck.pages {
                    ok &= p.restore();
                }
                if !ok {
                    MessageBoxW(
                        h,
                        wide("A window is still attached. Try Detach again.").as_ptr(),
                        wide("Deebuff").as_ptr(),
                        MB_OK,
                    );
                    return 0;
                }
                if m == WM_QUERYENDSESSION {
                    return 1;
                }
                SetWindowLongPtrW(h, GWLP_USERDATA, 0);
                DestroyWindow(h);
                return 0;
            }
            _ => {}
        }
    }
    if m == WM_DESTROY {
        PostQuitMessage(0);
        return 0;
    }
    DefWindowProcW(h, m, w, l)
}
fn main() {
    unsafe {
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let args: Vec<_> = std::env::args().skip(1).collect();
        let test = args.iter().any(|a| a == "--self-test");
        if !test {
            for arg in &args {
                let parts: Vec<_> = arg.split('=').collect();
                if parts.len() != 3 {
                    continue;
                }
                let h = parts[2].parse::<usize>().unwrap_or(0) as HWND;
                if official(h, parts[1].parse().unwrap_or(0)) {
                    SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(h));
                    break;
                }
            }
        }
        let class = wide(if test {
            "DeebuffTestHost"
        } else {
            "DeebuffAccountHost"
        });
        let other = FindWindowW(class.as_ptr(), null());
        if !other.is_null() {
            ShowWindow(other, SW_RESTORE);
            SetForegroundWindow(other);
            return;
        }
        let mut wc: WNDCLASSW = zeroed();
        wc.lpfnWndProc = Some(handler);
        wc.lpszClassName = class.as_ptr();
        wc.hCursor = LoadCursorW(null_mut(), IDC_ARROW);
        if RegisterClassW(&wc) == 0 {
            return;
        }
        let host = CreateWindowExW(
            0,
            class.as_ptr(),
            wide("Deebuff  ·  Workspaces").as_ptr(),
            WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            1260,
            820,
            null_mut(),
            null_mut(),
            null_mut(),
            null(),
        );
        if host.is_null() {
            return;
        }
        let mut pages = vec![];
        if test {
            for slot in 0..4 {
                let h = CreateWindowExW(
                    0,
                    wide("STATIC").as_ptr(),
                    wide("Fictional workspace").as_ptr(),
                    WS_OVERLAPPEDWINDOW,
                    100,
                    100,
                    450,
                    330,
                    null_mut(),
                    null_mut(),
                    null_mut(),
                    null(),
                );
                ShowWindow(
                    h,
                    if slot == 1 {
                        SW_SHOWMINNOACTIVE
                    } else {
                        SW_SHOWNA
                    },
                );
                pages.push(Page::attach(host, h, slot).unwrap());
            }
        } else {
            for arg in args {
                let parts: Vec<_> = arg.split('=').collect();
                if parts.len() != 3 {
                    continue;
                }
                let Some(slot) = ["A", "B", "C", "D"].iter().position(|s| *s == parts[0]) else {
                    continue;
                };
                let process = parts[1].parse().unwrap_or(0);
                let h = parts[2].parse::<usize>().unwrap_or(0) as HWND;
                if official(h, process) && !pages.iter().any(|p| p.slot == slot) {
                    if let Some(page) = Page::attach(host, h, slot) {
                        pages.push(page);
                    }
                }
            }
        }
        if pages.is_empty() {
            MessageBoxW(
                null_mut(),
                wide("No compatible Freebuff windows found. Open Desktop first.").as_ptr(),
                wide("Deebuff").as_ptr(),
                MB_OK,
            );
            return;
        }
        let deck = Box::new(Deck {
            selected: Cell::new(pages[0].slot),
            tiles: Cell::new(false),
            pages,
        });
        SetWindowLongPtrW(host, GWLP_USERDATA, (&*deck as *const Deck) as isize);
        ShowWindow(host, SW_SHOWMAXIMIZED);
        deck.layout(host);
        if test {
            let start = Instant::now();
            for i in 0..100 {
                deck.selected.set(i % 4);
                deck.layout(host);
                assert!(IsWindowVisible(deck.pages[i % 4].h) != 0)
            }
            let elapsed = start.elapsed();
            deck.tiles.set(true);
            deck.layout(host);
            for p in &deck.pages {
                assert!(IsWindowVisible(p.h) != 0)
            }
            SendMessageW(host, WM_CLOSE, 0, 0);
            for p in &deck.pages {
                assert!(IsWindow(p.h) != 0 && GetParent(p.h).is_null());
                assert_eq!(IsIconic(p.h) != 0, p.slot == 1);
                let mut after: WINDOWPLACEMENT = zeroed();
                after.length = size_of::<WINDOWPLACEMENT>() as u32;
                GetWindowPlacement(p.h, &mut after);
                assert_eq!(
                    after.rcNormalPosition.left,
                    p.placement.rcNormalPosition.left
                );
                assert_eq!(
                    after.rcNormalPosition.right,
                    p.placement.rcNormalPosition.right
                );
                DestroyWindow(p.h);
            }
            std::fs::write(std::env::temp_dir().join("deebuff-deck-test.txt"),format!("PASS 4 fictional windows restored; 100 layout switches {:?} excluding frame presentation",elapsed)).unwrap();
            return;
        }
        let mut msg = zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        for p in &deck.pages {
            p.restore();
        }
    }
}
