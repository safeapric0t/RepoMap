//! Program adını atlar ve kalan argümanları tek bir sorguya dönüştürür.
//! Böylece birden fazla kelimeyi tırnak kullanmadan yazabilirsin.
pub fn read() -> String {
    std::env::args().skip(1).collect::<Vec<_>>().join(" ")
}
