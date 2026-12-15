//! Sorguyu normalleştirir ve tekrarlanan kelimeleri çıkarır.
//! Aynı kelimeyi iki kez yazmak o kelimenin puanını iki katına çıkarmamalı.
use crate::token;

pub fn parse(text: &str) -> Vec<String> {
    let mut terms = token::split(text);
    terms.sort();
    terms.dedup();
    terms
}

#[test]
fn unique_terms() {
    assert_eq!(parse("Rust, rust!"), ["rust"]);
}
