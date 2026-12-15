//! Her eşleşmenin puanını ve belge metnini terminale yazar.
//! Çıktı biçimi değiştiğinde sıralama algoritmasını değiştirmek gerekmez.
pub fn print(hits: &[(usize, &str)]) {
    for (score, title) in hits {
        println!("{score}  {title}");
    }
}
