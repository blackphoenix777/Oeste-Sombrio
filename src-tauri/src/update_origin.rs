//! Apenas a instalação deste produto. Valores do Registro nunca são executados.
const NAME: &str = "Dark West Character Sheet";

#[derive(Clone, PartialEq, Eq)]
struct Entry {
    name: String,
    publisher: String,
    version: String,
    dir: String,
    product_dir: String,
    icon: String,
    uninstall: String,
    msi: bool,
}

fn unquote(s: &str) -> &str {
    s.strip_prefix('"')
        .and_then(|x| x.strip_suffix('"'))
        .unwrap_or(s)
}

fn classify(
    version: &str,
    exe: &str,
    nsis: bool,
    adjacent: bool,
    views: &[Option<Entry>; 4],
) -> bool {
    let [user64, user32, None, None] = views else {
        return false;
    };
    let Some(e) = user64.as_ref().or(user32.as_ref()) else {
        return false;
    };
    if !nsis || !adjacent || e.msi || user64.is_some() && user32.is_some() && user64 != user32 {
        return false;
    }
    let dir = unquote(&e.dir).trim_end_matches('\\');
    let icon = unquote(e.icon.strip_suffix(",0").unwrap_or(&e.icon));
    dir.as_bytes().get(1..3) == Some(b":\\")
        && e.name == NAME
        && e.publisher.eq_ignore_ascii_case("stefano")
        && e.version == version
        && unquote(&e.product_dir).trim_end_matches('\\') == dir
        && exe == format!(r"{dir}\DarkWest.exe")
        && icon == exe
        && unquote(&e.uninstall) == format!(r"{dir}\uninstall.exe")
}

#[cfg(all(windows, target_arch = "x86_64"))]
mod windows {
    use super::*;
    use std::ptr::{null, null_mut};
    type Key = isize;
    #[link(name = "advapi32")]
    extern "system" {
        fn RegOpenKeyExW(h: Key, sub: *const u16, options: u32, access: u32, out: *mut Key) -> i32;
        fn RegCloseKey(h: Key) -> i32;
        fn RegQueryValueExW(
            h: Key,
            name: *const u16,
            reserved: *const u32,
            ty: *mut u32,
            buf: *mut u8,
            len: *mut u32,
        ) -> i32;
    }
    struct ReadKey(Key);
    impl Drop for ReadKey {
        fn drop(&mut self) {
            unsafe {
                RegCloseKey(self.0);
            }
        }
    }
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain([0]).collect()
    }
    impl ReadKey {
        fn open(root: Key, view: u32, sub: &str) -> Result<Option<Self>, ()> {
            let mut key = 0;
            // KEY_QUERY_VALUE and the requested WOW64 view only.
            match unsafe { RegOpenKeyExW(root, wide(sub).as_ptr(), 0, 1 | view, &mut key) } {
                0 => Ok(Some(Self(key))),
                2 => Ok(None),
                _ => Err(()),
            }
        }
        fn text(&self, name: &str) -> Result<String, ()> {
            let mut data = [0u16; 4096];
            let (mut ty, mut len) = (0, 8192);
            let rc = unsafe {
                RegQueryValueExW(
                    self.0,
                    wide(name).as_ptr(),
                    null(),
                    &mut ty,
                    data.as_mut_ptr().cast(),
                    &mut len,
                )
            };
            if rc != 0 || ty != 1 || len < 2 || len % 2 != 0 || len > 8192 {
                return Err(());
            }
            let s = &data[..len as usize / 2];
            if s.last() != Some(&0) || s[..s.len() - 1].contains(&0) {
                return Err(());
            }
            String::from_utf16(&s[..s.len() - 1]).map_err(|_| ())
        }
        fn msi(&self) -> Result<bool, ()> {
            let (mut ty, mut len, mut value) = (0, 4, 0u32);
            match unsafe {
                RegQueryValueExW(
                    self.0,
                    wide("WindowsInstaller").as_ptr(),
                    null_mut(),
                    &mut ty,
                    (&mut value as *mut u32).cast(),
                    &mut len,
                )
            } {
                2 => Ok(false),
                0 if ty == 4 && len == 4 => Ok(value != 0),
                _ => Err(()),
            }
        }
    }
    fn read(root: Key, view: u32) -> Result<Option<Entry>, ()> {
        let u = ReadKey::open(
            root,
            view,
            &format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{NAME}"),
        )?;
        let p = ReadKey::open(root, view, &format!(r"Software\stefano\{NAME}"))?;
        match (u, p) {
            (None, None) => Ok(None),
            (Some(u), Some(p)) => Ok(Some(Entry {
                name: u.text("DisplayName")?,
                publisher: u.text("Publisher")?,
                version: u.text("DisplayVersion")?,
                dir: u.text("InstallLocation")?,
                product_dir: p.text("")?,
                icon: u.text("DisplayIcon")?,
                uninstall: u.text("UninstallString")?,
                msi: u.msi()?,
            })),
            _ => Err(()),
        }
    }
    pub(super) fn inspect(version: &str) -> Result<bool, ()> {
        const USER: Key = 0x80000001u32 as i32 as Key;
        const MACHINE: Key = 0x80000002u32 as i32 as Key;
        let file = std::env::current_exe().map_err(|_| ())?;
        let exe = file.to_str().ok_or(())?;
        let nsis = matches!(
            tauri::utils::platform::bundle_type(),
            Some(tauri::utils::config::BundleType::Nsis)
        );
        Ok(classify(
            version,
            exe,
            nsis,
            file.with_file_name("uninstall.exe").is_file(),
            &[
                read(USER, 256)?,
                read(USER, 512)?,
                read(MACHINE, 256)?,
                read(MACHINE, 512)?,
            ],
        ))
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
pub fn eligible(version: &str) -> bool {
    windows::inspect(version).unwrap_or(false)
}
#[cfg(not(all(windows, target_arch = "x86_64")))]
pub fn eligible(_: &str) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn synthetic_views() {
        let exe = r"C:\QA\DarkWest.exe";
        let e = Entry {
            name: NAME.into(),
            publisher: "stefano".into(),
            version: "1.4.10".into(),
            dir: r"C:\QA".into(),
            product_dir: r"C:\QA".into(),
            icon: exe.into(),
            uninstall: r#""C:\QA\uninstall.exe""#.into(),
            msi: false,
        };
        let one = |x| [Some(x), None, None, None];
        let check = |v| classify("1.4.10", exe, true, true, &v);
        let a = Some(e.clone());
        assert!(check(one(e.clone())));
        assert!(check([a.clone(), a.clone(), None, None]));
        assert!(!check([None, None, None, None]));
        assert!(!check([a.clone(), None, a.clone(), None]));
        assert!(!check([
            a.clone(),
            Some(Entry {
                dir: "D:\\Other".into(),
                ..e.clone()
            }),
            None,
            None
        ]));
        assert!(!classify(
            "1.4.10",
            r"C:\Portable\DarkWest.exe",
            true,
            true,
            &one(e.clone())
        ));
        assert!(!classify("1.4.10", exe, false, true, &one(e.clone())));
        assert!(!classify("1.4.10", exe, true, false, &one(e.clone())));
        assert!(!check(one(Entry {
            msi: true,
            ..e.clone()
        })));
        assert!(!check(one(Entry {
            version: "1.4.9".into(),
            ..e.clone()
        })));
        assert!(!check(one(Entry {
            product_dir: String::new(),
            ..e.clone()
        })));
        assert!(!check(one(Entry {
            uninstall: "msiexec.exe".into(),
            ..e
        })));
    }
}
