//! Her kelimeyi geçtiği belgelerin sıra numaralarıyla eşleştirir.
//! Belge numarasını her geçişte yeniden kaydederek kelime sıklığını korur.
use crate::token;
use std::collections::HashMap;

pub fn build(docs: &[&str]) -> HashMap<String, Vec<usize>> {
    let mut map = HashMap::new();
    for (id, doc) in docs.iter().enumerate() {
        for word in token::split(doc) {
            map.entry(word).or_insert_with(Vec::new).push(id);
        }
    }
    map
}
