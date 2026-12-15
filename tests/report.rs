use std::{fs, process::Command};

#[test]
fn html_keeps_code_inert_and_refuses_to_overwrite() {
    let dir = std::env::temp_dir().join(format!("repomap-test-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let html = dir.join("out.html");
    fs::write(
        dir.join("main.rs"),
        "// </script><script>demo</script>\nfn main() {}",
    )
    .unwrap();
    fs::create_dir(dir.join("target")).unwrap();
    fs::write(dir.join("target/generated.rs"), "fn ignored() {}").unwrap();
    let run = || {
        Command::new(env!("CARGO_BIN_EXE_repomap"))
            .arg(&dir)
            .arg(&html)
            .output()
            .unwrap()
    };
    assert!(run().status.success());
    let body = fs::read_to_string(&html).unwrap();
    assert!(body.contains("\\u003c/script>"));
    assert!(!body.contains("generated.rs"));
    assert!(!run().status.success());
    assert_eq!(body, fs::read_to_string(&html).unwrap());
    fs::remove_file(html).unwrap();
    fs::remove_file(dir.join("main.rs")).unwrap();
    fs::remove_file(dir.join("target/generated.rs")).unwrap();
    fs::remove_dir(dir.join("target")).unwrap();
    fs::remove_dir(dir).unwrap();
}
