#[test]
fn registered_facts() {
    const USER: Key = 0x80000001u32 as i32 as Key;
    const MACHINE: Key = 0x80000002u32 as i32 as Key;
    let views = [read(USER,256).unwrap(),read(USER,512).unwrap(),
                 read(MACHINE,256).unwrap(),read(MACHINE,512).unwrap()];
    let entry = views[0].as_ref().unwrap();
    assert!(entry.version == "1.4.9");
    let dir = unquote(&entry.dir).trim_end_matches('\\');
    assert!(dir.starts_with(r"C:\") && !dir.contains(".."));
    let exe = format!(r"{dir}\DarkWest.exe");
    // NSIS marker is hypothetical. No personal executable is loaded or read.
    assert!(classify("1.4.9",&exe,true,true,&views));
    assert!(!classify("1.4.10",&exe,true,true,&views));
    assert!(!classify("1.4.9",r"C:\QA\DarkWest.exe",true,true,&views));
    assert!(std::path::Path::new(&exe).is_file());
    assert!(std::path::Path::new(dir).join("uninstall.exe").is_file());
}
