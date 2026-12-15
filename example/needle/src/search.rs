//! Arama sorgusunu kelimelere ayırır, belgeleri indeksler ve eşleşmeleri puan sırasına dizer.
//! İndeks ve sıralama aynı giriş noktasında birleşir. Puanlama kuralını değiştirirken çağıran kod aynı kalır.
use crate::{index, query, rank};

/// En çok eşleşen belgeyi önce döndürür.
pub fn find<'a>(docs: &[&'a str], text: &str) -> Vec<(usize, &'a str)> {
    let terms = query::parse(text);
    let postings = index::build(docs);
    rank::sorted(docs, &postings, &terms)
}

#[test]
fn repeated_word_wins() {
    let hits = find(&["Rust ile arama", "Rust ile Rust"], "rust");
    assert_eq!(hits, [(2, "Rust ile Rust"), (1, "Rust ile arama")]);
}
