use crate::analyze;
use serde_json::{json, Value};
use std::{fs, path::Path};

/// Only regular, visible source files. Never execute project code.
pub fn collect(root: &Path) -> (Vec<Value>, usize) {
    let mut files = vec![];
    let mut skipped = 0;
    let mut total = 0;
    let walker = ignore::WalkBuilder::new(root)
        .require_git(false)
        .follow_links(false)
        .filter_entry(|e| {
            e.depth() == 0
                || !matches!(
                    e.file_name().to_str(),
                    Some(
                        "target"
                            | "node_modules"
                            | "dist"
                            | "build"
                            | "vendor"
                            | "coverage"
                            | "__pycache__"
                            | "venv"
                    )
                )
        })
        .build();
    for result in walker {
        let Ok(e) = result else {
            skipped += 1;
            continue;
        };
        if !e.file_type().is_some_and(|t| t.is_file()) {
            continue;
        }
        let path = e.path();
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
        if !matches!(ext, "rs" | "js" | "jsx" | "ts" | "tsx" | "mjs" | "py") {
            continue;
        }
        let size = e.metadata().map(|m| m.len()).unwrap_or(u64::MAX);
        if size > 256 * 1024 || total + size > 12 * 1024 * 1024 || files.len() >= 1500 {
            skipped += 1;
            continue;
        }
        let Ok(code) = fs::read_to_string(path) else {
            skipped += 1;
            continue;
        };
        total += size;
        let path = path
            .strip_prefix(root)
            .unwrap()
            .to_string_lossy()
            .replace('\\', "/");
        files.push(file(&path, &code));
    }
    files.sort_by(|a, b| a["path"].as_str().cmp(&b["path"].as_str()));
    (files, skipped)
}
pub fn file(path: &str, code: &str) -> Value {
    let ext = path.rsplit('.').next().unwrap_or("");
    let ast = if ext == "rs" {
        analyze::parse(code)
    } else {
        crate::syntax::parse(ext, code)
    };
    json!({"path":path,"code":code,"ast":ast})
}
