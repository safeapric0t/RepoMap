//! Extract declarations from JS, TS, TSX and Python. Import matching lives in web/model.js.
use serde_json::{json, Value};
pub fn parse(ext: &str, src: &str) -> Option<Value> {
    let language = match ext {
        "py" => tree_sitter_python::LANGUAGE,
        "ts" => tree_sitter_typescript::LANGUAGE_TYPESCRIPT,
        "tsx" => tree_sitter_typescript::LANGUAGE_TSX,
        _ => tree_sitter_javascript::LANGUAGE,
    };
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(&language.into()).ok()?;
    let tree = parser.parse(src, None)?;
    let mut c = tree.walk();
    let mut symbols = vec![];
    let mut imports = vec![];
    loop {
        let n = c.node();
        let kind = match n.kind() {
            "function_definition" => "def",
            "function_declaration" | "method_definition" | "generator_function_declaration" => {
                "function"
            }
            "class_definition" | "class_declaration" => "class",
            "interface_declaration" => "interface",
            "type_alias_declaration" => "type",
            "variable_declarator" => {
                if n.child_by_field_name("value")
                    .is_some_and(|v| matches!(v.kind(), "arrow_function" | "function_expression"))
                {
                    "function"
                } else {
                    "const"
                }
            }
            _ => "",
        };
        if !kind.is_empty() {
            if let Some(name) = n
                .child_by_field_name("name")
                .and_then(|x| x.utf8_text(src.as_bytes()).ok())
            {
                symbols.push(json!({"name":name,"kind":kind,"line":n.start_position().row+1,"end":n.end_position().row+1}))
            }
        }
        if matches!(
            n.kind(),
            "import_statement" | "export_statement" | "import_from_statement" | "call_expression"
        ) {
            let source = n.child_by_field_name("source").or_else(|| {
                if n.child_by_field_name("function")
                    .and_then(|v| v.utf8_text(src.as_bytes()).ok())
                    .is_some_and(|s| matches!(s, "import" | "require"))
                {
                    n.child_by_field_name("arguments")?.named_child(0)
                } else {
                    None
                }
            });
            if let Some(path) = source.and_then(|x| x.utf8_text(src.as_bytes()).ok()) {
                let path = path.trim_matches(['\'', '"']);
                if path.starts_with('.') {
                    imports
                        .push(json!({"kind":"import","line":n.start_position().row+1,"path":path}))
                }
            }
        }
        if c.goto_first_child() {
            continue;
        }
        while !c.goto_next_sibling() {
            if !c.goto_parent() {
                return Some(
                    json!({"symbols":symbols,"refs":imports,"python":ext=="py","partial":tree.root_node().has_error()}),
                );
            }
        }
    }
}
#[test]
fn ts_import() {
    let r = parse(
        "ts",
        "import {\n foo } from './foo';\nexport const f = () => foo();",
    )
    .unwrap();
    assert_eq!(r["symbols"][0]["name"], "f");
    assert_eq!(r["refs"][0]["path"], "./foo")
}
