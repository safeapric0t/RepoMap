//! Sorgudaki kelimelerin her belgede kaç defa geçtiğini sayar ve sonuçları azalan puana göre sıralar.
//! Sıfır puanlı belgeleri dışarıda bırakarak yalnızca eşleşen sonuçları gösterir.
use std::collections::HashMap;

pub fn sorted<'a>(
    docs: &[&'a str],
    index: &HashMap<String, Vec<usize>>,
    terms: &[String],
) -> Vec<(usize, &'a str)> {
    let mut counts = vec![0; docs.len()];
    for term in terms {
        if let Some(ids) = index.get(term) {
            for &id in ids {
                counts[id] += 1;
            }
        }
    }
    let mut hits: Vec<_> = counts
        .into_iter()
        .enumerate()
        .filter(|&(_, n)| n > 0)
        .map(|(id, n)| (n, docs[id]))
        .collect();
    hits.sort_by_key(|hit| std::cmp::Reverse(hit.0));
    hits
}
