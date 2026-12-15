use serde_json::{json, Value};
use syn::{
    spanned::Spanned,
    visit::{self, Visit},
    UseTree,
};

#[derive(Default)]
struct Index {
    symbols: Vec<Value>,
    refs: Vec<Value>,
}
impl Index {
    fn symbol(&mut self, id: &syn::Ident, kind: &str, end: usize) {
        self.symbols.push(
            json!({"name":id.to_string(),"line":id.span().start().line,"kind":kind,"end":end}),
        );
    }
    fn reference(&mut self, parts: Vec<String>, line: usize, kind: &str) {
        self.refs
            .push(json!({"parts":parts,"line":line,"kind":kind}));
    }
    fn imports(&mut self, tree: &UseTree, mut parts: Vec<String>) {
        match tree {
            UseTree::Path(p) => {
                parts.push(p.ident.to_string());
                self.imports(&p.tree, parts)
            }
            UseTree::Group(g) => {
                for item in &g.items {
                    self.imports(item, parts.clone())
                }
            }
            leaf => {
                if let UseTree::Name(n) = leaf {
                    parts.push(n.ident.to_string())
                }
                if let UseTree::Rename(n) = leaf {
                    parts.push(n.ident.to_string())
                }
                self.reference(parts, leaf.span().start().line, "use");
            }
        }
    }
}
impl<'ast> Visit<'ast> for Index {
    fn visit_item_fn(&mut self, x: &'ast syn::ItemFn) {
        self.symbol(
            &x.sig.ident,
            if x.attrs.iter().any(|a| a.path().is_ident("test")) {
                "test"
            } else {
                "fn"
            },
            x.span().end().line,
        );
        visit::visit_item_fn(self, x)
    }
    fn visit_impl_item_fn(&mut self, x: &'ast syn::ImplItemFn) {
        self.symbol(&x.sig.ident, "fn", x.span().end().line);
        visit::visit_impl_item_fn(self, x)
    }
    fn visit_item_struct(&mut self, x: &'ast syn::ItemStruct) {
        self.symbol(&x.ident, "struct", x.span().end().line)
    }
    fn visit_item_enum(&mut self, x: &'ast syn::ItemEnum) {
        self.symbol(&x.ident, "enum", x.span().end().line)
    }
    fn visit_item_trait(&mut self, x: &'ast syn::ItemTrait) {
        self.symbol(&x.ident, "trait", x.span().end().line)
    }
    fn visit_item_use(&mut self, x: &'ast syn::ItemUse) {
        self.imports(&x.tree, vec![])
    }
    fn visit_item_mod(&mut self, x: &'ast syn::ItemMod) {
        if x.content.is_none() {
            self.reference(
                vec![x.ident.to_string()],
                x.ident.span().start().line,
                "mod",
            )
        }
        visit::visit_item_mod(self, x)
    }
    fn visit_expr_call(&mut self, x: &'ast syn::ExprCall) {
        if let syn::Expr::Path(p) = &*x.func {
            let parts: Vec<_> = p
                .path
                .segments
                .iter()
                .map(|s| s.ident.to_string())
                .collect();
            if parts.len() > 1 {
                self.reference(parts, p.span().start().line, "call")
            }
        }
        visit::visit_expr_call(self, x)
    }
}
pub fn parse(code: &str) -> Option<Value> {
    let file = syn::parse_file(code).ok()?;
    let mut i = Index::default();
    i.visit_file(&file);
    Some(json!({"symbols":i.symbols,"refs":i.refs}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_import_and_call() {
        let data = parse("use crate::{a,b};\nfn run(){ a::go(); /* b::skip() */ }").unwrap();
        assert_eq!(data["refs"].as_array().unwrap().len(), 3);
        assert_eq!(data["refs"][2]["line"], 2);
        assert_eq!(data["symbols"][0]["name"], "run");
    }
    #[test]
    fn incomplete_file() {
        assert!(parse("fn (").is_none())
    }
}
