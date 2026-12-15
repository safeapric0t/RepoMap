mod analyze;
mod history;
mod scan;
mod syntax;
use serde_json::json;
use std::{
    env, fs,
    io::{self, Write},
    path::PathBuf,
};

fn main() {
    if let Err(e) = run() {
        eprintln!("RepoMap: {e}");
        std::process::exit(1)
    }
}
fn run() -> io::Result<()> {
    let mut args = env::args_os().skip(1);
    let Some(first) = args.next() else {
        println!("{HELP}");
        return Ok(());
    };
    if first == "--help" || first == "-h" {
        println!("{HELP}");
        return Ok(());
    }
    let mut depth = 24usize;
    let mut base = None;
    let mut head = None;
    let mut dest = None;
    while let Some(a) = args.next() {
        let mut next = || {
            args.next()
                .and_then(|v| v.into_string().ok())
                .ok_or(io::Error::other(HELP))
        };
        match a.to_str() {
            Some("--history") => {
                depth = next()?
                    .parse::<usize>()
                    .ok()
                    .filter(|n| *n <= 300)
                    .ok_or(io::Error::other(HELP))?
            }
            Some("--base") => base = Some(next()?),
            Some("--ref") => head = Some(next()?),
            _ if dest.is_none() => dest = Some(PathBuf::from(a)),
            _ => return Err(io::Error::other(HELP)),
        }
    }
    let remote = first.to_string_lossy().starts_with("https://");
    let temp = tempfile::tempdir()?;
    let mut slug = String::new();
    let root = if remote {
        let (repo, pr) = history::github(&first.to_string_lossy())?;
        slug = repo;
        if let Some(n) = &pr {
            head = Some(format!("repomap-pr-{n}"));
            if base.is_none() {
                base = Some(history::pr_target(&slug,n).unwrap_or_else(||{
                 eprintln!("PR metadata unavailable. Comparing against the default branch. Override with --base.");
                 "HEAD".into()
                }))
            }
        }
        let bare = history::clone_bare(temp.path(), &slug, depth.max(1), pr.as_deref())?;
        if let Some(r) = &head {
            head = Some(history::fetch_missing(&bare, r, depth.max(1))?)
        }
        if let Some(r) = &base {
            base = Some(history::fetch_missing(&bare, r, depth.max(1))?)
        }
        bare
    } else {
        PathBuf::from(first).canonicalize()?
    };
    if !root.is_dir() {
        return Err(io::Error::other("Expected a folder"));
    }
    let name = if remote {
        slug.clone()
    } else {
        root.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    };
    if base.is_some() && depth == 0 {
        return Err(io::Error::other(
            "Comparisons require --history 1 or higher",
        ));
    }
    let snapshot = remote || head.is_some() || base.is_some();
    let dir = if remote {
        env::current_dir()?
    } else {
        root.clone()
    };
    let auto = dest.is_none();
    let out = dest.unwrap_or_else(|| {
        dir.join(format!(
            "repomap-{}.html",
            std::time::UNIX_EPOCH
                .elapsed()
                .unwrap_or_default()
                .as_millis()
        ))
    });
    let mut git = if snapshot || depth > 0 && history::active(&root) {
        history::read(
            &root,
            depth.max(1),
            head.as_deref().unwrap_or("HEAD"),
            base.as_deref(),
        )?
    } else {
        serde_json::Value::Null
    };
    let (files, skipped) = if snapshot {
        (history::latest(&git), 0)
    } else {
        scan::collect(&root)
    };
    if depth == 0 {
        git = serde_json::Value::Null;
    }
    if files.is_empty() {
        return Err(io::Error::other("No supported source files"));
    }
    let data =
        json!({"name":name,"files":files,"skipped":skipped,"git":git,"slug":slug}).to_string();
    let body = match out.extension().and_then(|x| x.to_str()) {
        Some("json") => data,
        Some("html") => include_str!("../web/index.html")
            .replace(
                "/*STYLE*/",
                concat!(
                    include_str!("../web/style.css"),
                    include_str!("../web/studio.css")
                ),
            )
            .replace(
                "/*SCRIPT*/",
                concat!(
                    include_str!("../web/model.js"),
                    "\n",
                    include_str!("../web/app.js"),
                    "\n",
                    include_str!("../web/detail.js"),
                    "\n",
                    include_str!("../web/actions.js"),
                    "\n",
                    include_str!("../web/insights.js"),
                    "\n",
                    include_str!("../web/timeline.js"),
                    "\n",
                    include_str!("../web/studio.js"),
                    include_str!("../web/export.js"),
                    "\n",
                    include_str!("../web/en.js"),
                    "\n",
                    "load(initial);"
                ),
            )
            .replace("/*DATA*/null", &data.replace('<', "\\u003c")),
        _ => return Err(io::Error::other("Use .html or .json")),
    };
    fs::File::create_new(&out)?.write_all(body.as_bytes())?;
    println!(
        "{} files, {skipped} skipped. Source included in {}",
        files.len(),
        out.display()
    );
    #[cfg(windows)]
    if auto {
        use std::os::windows::ffi::OsStrExt;
        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: usize,
                operation: *const u16,
                file: *const u16,
                params: *const u16,
                dir: *const u16,
                show: i32,
            ) -> isize;
        }
        let path: Vec<u16> = out.as_os_str().encode_wide().chain([0]).collect();
        // Only the generated HTML is opened, with no command interpreter.
        unsafe {
            ShellExecuteW(
                0,
                std::ptr::null(),
                path.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            );
        }
    }
    #[cfg(not(windows))]
    let _ = auto;
    Ok(())
}
const HELP:&str="RepoMap 1.0.0 | repomap <folder|https://github.com/owner/repo[/pull/N]> [out.html|out.json] [--history 0..300] [--ref branch] [--base branch]\nIncludes source and up to 24 Git snapshots by default. Use --history 0 for current files only.";
