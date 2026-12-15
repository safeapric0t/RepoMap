//! Inspect Git objects without checking them out or evaluating project code.
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    io::{self, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

fn git(dir: &Path, args: &[&str]) -> io::Result<Vec<u8>> {
    let o = Command::new("git")
        .current_dir(dir)
        .env("GIT_TERMINAL_PROMPT", "0")
        .args(["--no-pager", "--no-optional-locks"])
        .args(args)
        .output()?;
    if !o.status.success() {
        return Err(io::Error::other(
            String::from_utf8_lossy(&o.stderr).trim().to_owned(),
        ));
    }
    Ok(o.stdout)
}
fn line(dir: &Path, args: &[&str]) -> io::Result<String> {
    Ok(String::from_utf8_lossy(&git(dir, args)?).trim().to_string())
}
pub fn github(url: &str) -> io::Result<(String, Option<String>)> {
    let parts: Vec<_> = url
        .strip_prefix("https://github.com/")
        .unwrap_or("")
        .trim_end_matches('/')
        .split('/')
        .collect();
    if !(parts.len() == 2
        || parts.len() == 4 && parts[2] == "pull" && parts[3].parse::<u32>().is_ok())
        || parts[..2].iter().any(|s| {
            s.is_empty()
                || s.starts_with('.')
                || !s
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
        })
    {
        return Err(io::Error::other(
            "Expected https://github.com/owner/repo or /pull/123",
        ));
    }
    Ok((
        format!("{}/{}", parts[0], parts[1].trim_end_matches(".git")),
        parts.get(3).map(|x| x.to_string()),
    ))
}
pub fn clone_bare(
    parent: &Path,
    slug: &str,
    depth: usize,
    pr: Option<&str>,
) -> io::Result<PathBuf> {
    git(
        parent,
        &[
            "clone",
            "--bare",
            "--single-branch",
            "--no-tags",
            "--depth",
            &depth.to_string(),
            "--",
            &format!("https://github.com/{slug}.git"),
            "objects.git",
        ],
    )?;
    let dir = parent.join("objects.git");
    if let Some(n) = pr {
        git(
            &dir,
            &[
                "fetch",
                "--no-tags",
                "--depth",
                &depth.to_string(),
                "origin",
                &format!("refs/pull/{n}/head:refs/heads/repomap-pr-{n}"),
            ],
        )?;
    }
    Ok(dir)
}
/// Use public PR metadata when available. A merged PR's head may already be
/// contained in the target branch, so use its first commit's parent then.
pub fn pr_target(slug: &str, n: &str) -> Option<String> {
    let fetch = |suffix: &str| -> Option<Value> {
        let url = format!("https://api.github.com/repos/{slug}/pulls/{n}{suffix}");
        let output = Command::new("curl")
            .args(["-q", "-fsS", "--max-time", "12", &url])
            .output()
            .ok()?;
        serde_json::from_slice(&output.stdout).ok()
    };
    let pr = fetch("")?;
    if pr["merged"].as_bool() == Some(true) {
        return fetch("/commits?per_page=1")?[0]["parents"][0]["sha"]
            .as_str()
            .map(str::to_owned);
    }
    pr["base"]["ref"].as_str().map(str::to_owned)
}
pub fn fetch_missing(dir: &Path, r: &str, depth: usize) -> io::Result<String> {
    if resolve(dir, r).is_ok() {
        return Ok(r.into());
    }
    if r.starts_with('-') || r.contains(':') || r.contains('*') || r.is_empty() {
        return Err(io::Error::other("Invalid ref"));
    }
    git(
        dir,
        &[
            "fetch",
            "--depth",
            &depth.to_string(),
            "--no-tags",
            "origin",
            r,
        ],
    )?;
    resolve(dir, "FETCH_HEAD")
}
pub fn active(dir: &Path) -> bool {
    line(dir, &["rev-parse", "--show-prefix"]).is_ok_and(|s| s.is_empty())
        && line(dir, &["rev-parse", "--verify", "HEAD"]).is_ok()
}
fn safe_file(path: &str) -> bool {
    path.split('/').all(|s| {
        !s.starts_with('.')
            && !matches!(
                s,
                "target"
                    | "node_modules"
                    | "build"
                    | "dist"
                    | "vendor"
                    | "venv"
                    | "coverage"
                    | "__pycache__"
            )
    }) && matches!(
        path.rsplit('.').next(),
        Some("rs" | "py" | "ts" | "tsx" | "js" | "jsx" | "mjs")
    )
}
fn resolve(dir: &Path, r: &str) -> io::Result<String> {
    line(
        dir,
        &[
            "rev-parse",
            "--verify",
            "--end-of-options",
            &format!("{r}^{{commit}}"),
        ],
    )
}
struct Store<'a> {
    dir: &'a Path,
    pool: BTreeMap<String, String>,
    bytes: usize,
    limited: bool,
}
impl Store<'_> {
    fn frame(&mut self, sha: &str, label: &str) -> io::Result<Value> {
        let meta = line(self.dir, &["show", "-s", "--format=%cs%x1f%an%x1f%s", sha])?;
        let mut fields = meta.splitn(3, '\x1f');
        let raw = git(self.dir, &["ls-tree", "-rlz", sha])?;
        let mut pairs = Vec::new();
        let mut need = BTreeSet::new();
        let mut size = 0;
        for row in raw.split(|b| *b == 0) {
            let Ok(text) = std::str::from_utf8(row) else {
                continue;
            };
            let Some((head, path)) = text.split_once('\t') else {
                continue;
            };
            if !head.starts_with("100") || !safe_file(path) {
                continue;
            }
            let parts: Vec<_> = head.split_whitespace().collect();
            let Some(n) = parts.get(3).and_then(|s| s.parse::<usize>().ok()) else {
                continue;
            };
            let oid = parts[2];
            if n > 262144 || size + n > 12 * 1024 * 1024 || pairs.len() >= 1500 {
                self.limited = true;
                continue;
            }
            if !self.pool.contains_key(oid) && !need.contains(oid) {
                if self.bytes + n > 32 * 1024 * 1024 {
                    self.limited = true;
                    continue;
                }
                self.bytes += n;
                need.insert(oid);
            }
            size += n;
            pairs.push((path, oid));
        }
        if !need.is_empty() {
            let mut child = Command::new("git")
                .current_dir(self.dir)
                .args(["cat-file", "--batch"])
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?;
            let mut input = child.stdin.take().unwrap();
            let request = need.iter().map(|id| format!("{id}\n")).collect::<String>();
            let send = std::thread::spawn(move || input.write_all(request.as_bytes()));
            let result = child.wait_with_output()?;
            send.join().map_err(|_| io::Error::other("git input"))??;
            let mut bytes = &result.stdout[..];
            for oid in need {
                let header = bytes
                    .iter()
                    .position(|b| *b == 10)
                    .ok_or(io::Error::other("Missing object"))?;
                let n = String::from_utf8_lossy(&bytes[..header])
                    .split_whitespace()
                    .last()
                    .and_then(|s| s.parse::<usize>().ok())
                    .ok_or(io::Error::other("Unknown object"))?;
                bytes = &bytes[header + 1..];
                if bytes.len() <= n {
                    return Err(io::Error::other("Incomplete object"));
                }
                if let Ok(text) = std::str::from_utf8(&bytes[..n]) {
                    self.pool.insert(oid.to_string(), text.to_string());
                } else {
                    self.limited = true
                }
                bytes = &bytes[n + 1..];
            }
        }
        pairs.retain(|(_, id)| self.pool.contains_key(*id));
        Ok(
            json!({"sha":sha,"label":label,"date":fields.next(),"author":fields.next(),"message":fields.next(),"tree":pairs}),
        )
    }
}
pub fn read(dir: &Path, depth: usize, head: &str, base: Option<&str>) -> io::Result<Value> {
    let sha = resolve(dir, head)?;
    let mut store = Store {
        dir,
        pool: BTreeMap::new(),
        bytes: 0,
        limited: false,
    };
    let revs = line(
        dir,
        &[
            "rev-list",
            "--first-parent",
            &format!("--max-count={depth}"),
            &sha,
        ],
    )?;
    let mut frames = Vec::new();
    let mut branches = Vec::new();
    for id in revs.lines() {
        frames.push(store.frame(id, "")?);
    }
    frames.reverse();
    let mut comparison = Value::Null;
    if let Some(reference) = base {
        let other = resolve(dir, reference)?;
        let merge = line(dir, &["merge-base", &other, &sha]).map_err(|_| {
            io::Error::other(
                "Merge base unavailable. Increase --history or use a full local clone.",
            )
        })?;
        comparison = store.frame(&merge, reference)?;
    }
    if depth > 1 {
        let refs = line(
            dir,
            &[
                "for-each-ref",
                "--count=12",
                "--sort=-committerdate",
                "--format=%(objectname) %(refname:short)",
                "refs/heads",
            ],
        )?;
        for row in refs.lines() {
            if let Some((id, label)) = row.split_once(' ') {
                branches.push(store.frame(id, label)?)
            }
        }
    }
    Ok(
        json!({"frames":frames,"pool":store.pool,"branches":branches,"base":comparison,"limited":store.limited,"head":head}),
    )
}
pub fn latest(history: &Value) -> Vec<Value> {
    history["frames"].as_array().unwrap().last().unwrap()["tree"]
        .as_array()
        .unwrap()
        .iter()
        .map(|pair| {
            let path = pair[0].as_str().unwrap();
            let code = history["pool"][pair[1].as_str().unwrap()].as_str().unwrap();
            crate::scan::file(path, code)
        })
        .collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn url_rules() {
        assert!(github("https://github.com/x/y/pull/72")
            .unwrap()
            .1
            .is_some());
        for bad in [
            "http://github.com/x/y",
            "https://github.com/../x",
            "https://github.com/x/y?key",
            "https://github.com/x/y/pull/a",
        ] {
            assert!(github(bad).is_err())
        }
    }
}
