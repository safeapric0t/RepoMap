use std::{fs, process::Command};
#[test]
fn compare_without_checkout() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    let git = |a: &[&str]| {
        let out = Command::new("git")
            .current_dir(dir)
            .args(a)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    };
    git(&["init", "-b", "main"]);
    git(&["config", "user.name", "Test"]);
    git(&["config", "user.email", "test@example.invalid"]);
    git(&["config", "commit.gpgsign", "false"]);
    fs::write(dir.join("main.rs"), "fn main() {}").unwrap();
    git(&["add", "main.rs"]);
    git(&["commit", "-m", "initial"]);
    git(&["branch", "base"]);
    fs::write(dir.join("main.rs"), "fn main(){println!(\"hello\")}").unwrap();
    git(&["commit", "-am", "change"]);
    fs::write(dir.join("main.rs"), "// unsaved workspace").unwrap();
    let output = dir.join("map.json");
    let status = Command::new(env!("CARGO_BIN_EXE_repomap"))
        .arg(dir)
        .arg(&output)
        .args(["--base", "base"])
        .status()
        .unwrap();
    assert!(status.success());
    let v: serde_json::Value = serde_json::from_slice(&fs::read(output).unwrap()).unwrap();
    assert_eq!(v["git"]["frames"].as_array().unwrap().len(), 2);
    assert_eq!(v["git"]["pool"].as_object().unwrap().len(), 2);
    assert_eq!(v["git"]["base"]["sha"], git(&["rev-parse", "base"]));
    assert_eq!(
        fs::read_to_string(dir.join("main.rs")).unwrap(),
        "// unsaved workspace"
    );
    assert_eq!(git(&["branch", "--show-current"]), "main");
}
