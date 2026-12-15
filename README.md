# RepoMap

Explore a local codebase as a map. Select an edge to see the source line that connects two files. Trace paths, explore reverse dependencies, and inspect symbols without running the project.

The interface and the included walkthrough are in Turkish. The generated HTML works offline. No API key, remote service or JavaScript build step is required.

![RepoMap with the Needle example](preview.png)

## Quick start

Use stable Rust with a working linker. From the repository directory, run the following commands with a new output filename each time.

```sh
cargo build --release --locked
cargo run --release -- example/needle needle.html
cargo run --release -- /path/to/project map.html
```

Open the HTML file in a modern browser. On Windows you can also drop a folder onto repomap.exe. With no output path the CLI writes a timestamped HTML file inside that folder and requests the default browser on Windows. Existing files are never overwritten.

**Keep reports private.** HTML and CLI JSON embed source code, potentially including secrets. Check your Git status before committing. Browser JSON export contains paths and dependency metadata. Mermaid export contains the graph.

## Türkçe kullanım

1. Haritada **search.rs** dosyasını seç. Sağda açıklamayı, kodu ve testi gör. **Kod** sekmesindeki bir sembole tıklayarak tanımını ve adının geçtiği diğer satırları aç.
2. **main.rs → search.rs** çizgisine tıkla. Çağrının kaynak satırını incele. Ok kullanan dosyadan kullanılan dosyaya gider.
3. **Aramayı dene** bölümüne `rust arama` yaz. Aynı kelimeyi iki kere yazınca ne olduğunu incele. Bu bölüm örneği tarayıcıda simüle eder. Gerçek programı çalıştırmak için aşağıdaki komutu kullan.
4. **token.rs** dosyasını seçip **Etki** görünümünü aç. Sorgunun ve indeksin aynı kelime ayırıcıya bağlı olduğunu görebilirsin. **Rota** bir hedefe en kısa yönlü bağımlılık yolunu gösterir.
5. **Proje aç** ile kendi klasörünü seç. Ctrl K ile kod, dosya veya sembol ara. F tuşu haritayı sığdırır. 1, 2 ve 3 görünüm değiştirir. Yıldızlar yalnızca geçerli oturumda saklanır.
6. **Adım adım keşfet** örnek projede elle hazırlanmış bir tur sunar. Diğer projelerde seçilen dosyadan başlayıp erişilebilen bağımlılıkları genişlik öncelikli sırayla gezer.

```sh
cargo run --manifest-path example/needle/Cargo.toml -- rust arama
```

## How it works

- `src/scan.rs` filters local files. The CLI respects ignore rules. Browser folder selection skips common generated directories and hidden paths but does not read .gitignore.
- `src/analyze.rs` uses syn and source spans to find Rust symbols, use trees, mod declarations and qualified calls. The Rust CLI emits this intermediate representation with source text when given a .json output path.
- `web/model.js` matches local paths, deduplicates edges and computes routes and impact. Module declarations appear separately. Browser-only scans, failed Rust parses, Python, JavaScript and TypeScript use heuristic text matching.
- `web/detail.js` displays leading comments, examples, tests and source evidence. Design rationale in Needle comes from its own documentation. Other projects get structural observations and potential impact, without guessing author intent. No AI model is bundled or contacted.
- `web/app.js` and `web/actions.js` handle navigation, the interactive example, export and controls. Assets are compiled into the executable.

### Limits

This is a file-level static map. Alias resolution, workspaces, macro-generated code, methods, dynamic imports, re-exports and complex paths can produce missing or inaccurate edges. A route is not an execution trace. Same-name text matches are not verified references. Only local dependencies are drawn. Files must fit within 256 KiB each and 12 MiB total, with a maximum of 1,500 files. At most 42 files appear on the canvas at once. Use search to refocus.

## Tests

```sh
cargo test --locked
cargo test --locked --manifest-path example/needle/Cargo.toml
node --test tests/model.cjs
```

Node is only needed for the graph tests. The HTML and the CLI run without it.
