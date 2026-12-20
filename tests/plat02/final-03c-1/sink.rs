{
    use std::io::Write;
    let mut audit = std::fs::OpenOptions::new().create(true).append(true)
        .open(dir.join("qa.txt")).map_err(|_|"audit")?;
    writeln!(audit,"called").map_err(|_|"audit")?;
    if bytes != vec![65u8;131072] {return Err("bytes".into())}
    update.verify(&bytes).map_err(|_|"signature")?;
    writeln!(audit,"verified").map_err(|_|"audit")?;
    if dir.join("refuse").exists(){return Err("QA refusal".into())}
    writeln!(audit,"inert").map_err(|_|"audit")?;
    Ok(())
}
