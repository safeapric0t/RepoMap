//! Komut satırından gelen sorguyu örnek belgeler üzerinde çalıştırır.
//! Girdi, arama ve çıktı ayrı modüllerde tutulduğu için arama motoru terminal olmadan da kullanılabilir.
mod args;
mod index;
mod output;
mod query;
mod rank;
mod search;
mod token;

fn main() {
    let docs = ["Rust ile arama", "Rust ile Rust", "Hızlı arama"];
    let text = args::read();
    let hits = search::find(&docs, &text);
    output::print(&hits);
}
