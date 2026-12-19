#![forbid(unsafe_code)]
//! Command line entry: `maxldale-ssg [--root DIR] [--out DIR]`.

use std::path::PathBuf;
use std::process::ExitCode;

fn parse_args(args: &[String]) -> Result<(PathBuf, Option<PathBuf>), String> {
    let (mut root, mut out) = (PathBuf::from("."), None);
    let mut it = args.iter();
    while let Some(flag) = it.next() {
        let value = |it: &mut std::slice::Iter<String>| it.next().map(PathBuf::from).ok_or_else(|| format!("{flag} needs a directory"));
        match flag.as_str() {
            "--root" => root = value(&mut it)?,
            "--out" => out = Some(value(&mut it)?),
            "-h" | "--help" => return Err("usage: maxldale-ssg [--root DIR] [--out DIR]".into()),
            other => return Err(format!("unknown argument: {other}")),
        }
    }
    Ok((root, out))
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (root, out) = match parse_args(&args) {
        Ok(v) => v,
        Err(msg) => { eprintln!("{msg}"); return ExitCode::from(2); }
    };
    let out = out.unwrap_or_else(|| root.join("dist"));
    match maxldale_ssg::build(&root, &out) {
        Ok(r) => {
            println!(
                "{{\"ok\":true,\"pages\":{},\"redirects\":{},\"assets\":{},\"public_files\":{},\"compat_verified\":{},\"elapsed_ms\":{}}}",
                r.pages, r.redirects, r.assets, r.public_files, r.compat_verified, r.elapsed_ms
            );
            ExitCode::SUCCESS
        }
        Err(msg) => { eprintln!("build failed: {msg}"); ExitCode::FAILURE }
    }
}
