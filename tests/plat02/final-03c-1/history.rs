use minisign_verify::{PublicKey, Signature};
use std::io::Read;

fn main() {
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let (key, text) = input.split_once('\0').unwrap();
    let key = PublicKey::decode(key).unwrap();
    let signature = Signature::decode(text).unwrap();
    let mut data = std::fs::read(std::env::args_os().nth(1).unwrap()).unwrap();
    key.verify(&data, &signature, true).unwrap();
    data[0] ^= 1;
    assert!(key.verify(&data, &signature, true).is_err());
    let present = signature.trusted_comment().split('\t').any(|s| s.starts_with("version:"));
    println!("signedVersion={present}");
}
