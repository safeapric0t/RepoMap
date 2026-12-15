//! Metni harf ve rakam sınırlarına göre böler, kelimeleri küçük harfe çevirir.
//! Belgeler ve sorgu aynı dönüşümü kullandığı için “Rust!” ile “rust” eşleşir.
pub fn split(text: &str) -> Vec<String> {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|s| !s.is_empty())
        .map(str::to_lowercase)
        .collect()
}

#[test]
fn punctuation() {
    assert_eq!(split("Rust, CLI!"), ["rust", "cli"]);
}
