#![forbid(unsafe_code)]
//! Command line entry: `maxldale-ssg [--root DIR] [--out DIR] [--include-drafts]`.

use std::path::PathBuf;
use std::process::ExitCode;

use maxldale_ssg::{koban_gen::cli_args_policy as cli_pol, BuildOptions};

fn parse_args(args: &[String]) -> Result<(PathBuf, Option<PathBuf>, BuildOptions), String> {
    let (mut root, mut out, mut opts) = (PathBuf::from("."), None, BuildOptions::default());
    let mut it = args.iter();
    while let Some(flag) = it.next() {
        let value = |it: &mut std::slice::Iter<String>| it.next().map(PathBuf::from).ok_or_else(|| format!("{flag} needs a directory"));
        let mut ctx = cli_pol::Context {
            is_root: flag == "--root", is_out: flag == "--out",
            is_drafts: flag == "--include-drafts", is_help: flag == "-h" || flag == "--help",
        };
        match cli_pol::try_step(cli_pol::State::INITIAL, cli_pol::Event::ParseFlag, &mut ctx).map_err(|e| format!("{e}"))?.next {
            cli_pol::State::SetRoot => root = value(&mut it)?,
            cli_pol::State::SetOut => out = Some(value(&mut it)?),
            cli_pol::State::EnableDrafts => opts.include_drafts = true,
            cli_pol::State::ShowHelp => return Err("usage: maxldale-ssg [--root DIR] [--out DIR] [--include-drafts]".into()),
            _ => return Err(format!("unknown argument: {flag}")),
        }
    }
    Ok((root, out, opts))
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (root, out, opts) = match parse_args(&args) {
        Ok(v) => v,
        Err(msg) => { eprintln!("{msg}"); return ExitCode::from(2); }
    };
    let out = out.unwrap_or_else(|| root.join("dist"));
    match maxldale_ssg::build_with_options(&root, &out, opts) {
        Ok(r) => {
            println!(
                "{{\"ok\":true,\"pages\":{},\"memoirs\":{},\"research_papers\":{},\"drafts_skipped\":{},\"redirects\":{},\"assets\":{},\"public_files\":{},\"compat_verified\":{},\"elapsed_ms\":{}}}",
                r.pages, r.memoirs, r.research_papers, r.drafts_skipped, r.redirects, r.assets, r.public_files, r.compat_verified, r.elapsed_ms
            );
            ExitCode::SUCCESS
        }
        Err(msg) => { eprintln!("build failed: {msg}"); ExitCode::FAILURE }
    }
}
