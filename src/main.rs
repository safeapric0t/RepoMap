mod analyze;
mod scan;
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
        println!("repomap <project> [output.html|output.json]\nWindows: Proje klasörünü repomap.exe üzerine sürükleyin.");
        return Ok(());
    };
    if first == "--help" || first == "-h" {
        println!("repomap <project> [output.html|output.json]\nIncludes source code. Keep the output private.");
        return Ok(());
    }
    let root = PathBuf::from(first).canonicalize()?;
    if !root.is_dir() {
        return Err(io::Error::other("Expected a folder"));
    }
    let name = root.file_name().unwrap_or_default().to_string_lossy();
    let dest = args.next().map(PathBuf::from);
    let auto = dest.is_none();
    let out = dest.unwrap_or_else(|| {
        root.join(format!(
            "repomap-{}.html",
            std::time::UNIX_EPOCH
                .elapsed()
                .unwrap_or_default()
                .as_millis()
        ))
    });
    let (files, skipped) = scan::collect(&root);
    if files.is_empty() {
        return Err(io::Error::other("No supported source files"));
    }
    let data = json!({"name":name,"files":files,"skipped":skipped}).to_string();
    let body = match out.extension().and_then(|x| x.to_str()) {
        Some("json") => data,
        Some("html") => include_str!("../web/index.html")
            .replace("/*STYLE*/", include_str!("../web/style.css"))
            .replace(
                "/*SCRIPT*/",
                concat!(
                    include_str!("../web/model.js"),
                    "\n",
                    include_str!("../web/app.js"),
                    "\n",
                    include_str!("../web/detail.js"),
                    "\n",
                    include_str!("../web/actions.js")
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
