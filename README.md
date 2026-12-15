# RepoMap

**Explore a codebase visually.** Click a dependency to see the exact source line, rewind Git history, or inspect the potential impact of a change before touching a file.

[Download v1.0.0](https://github.com/safeapric0t/RepoMap/releases/tag/v1.0.0) · [Interactive demo (download HTML)](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap.html) · [Türkçe](#türkçe)

## RepoMap in 40 seconds

| [English · Download MP4](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-EN.mp4) | [Türkçe · MP4 indir](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-TR.mp4) |
| --- | --- |
| [![English demo with captions showing the dependencies of search.rs](media/RepoMap-EN.jpg)](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-EN.mp4) | [![Türkçe sesli ve altyazılı tanıtımda search.rs bağlantıları](media/RepoMap-TR.jpg)](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-TR.mp4) |

Follow a call to line 14, replay five Git snapshots and preview what might break if you remove the tokenizer. Both videos include narration and on-screen captions.

[Full-size map](preview.png)

## Start with a question

- **Where do I begin?** Open the demo, select Onboarding, then follow the entry point to its dependencies. Click a file or a connection to see the underlying source. In Needle, try the query `rust rust` and inspect how duplicates are removed.
- **What if I remove a module?** Right-click it, choose the deletion preview, then inspect incoming links, indirect dependents and separate Rust module declarations. The experiment never deletes project files.
- **What changed?** Paste a public GitHub PR URL into PR / Diff. Inspect added, removed and changed source files, compare unmatched lines and review added or lost dependency edges. You can also select another local folder as the baseline.
- **How did this grow?** Open Time Machine. Play or step through snapshots, switch between branch tips, select the change count for a comparison, or export a GIF or VP8 WebM. The downloadable Needle example includes five demonstration commits assembled for the walkthrough.

## Run locally

Download the Windows x64 executable, or build with a recent stable Rust toolchain and a C compiler. Git is required for repository history and URL imports in the CLI. The resulting HTML opens in a modern browser without a server.

```sh
cargo build --release --locked
cargo run --release -- example/needle needle.html
cargo run --release -- . history.html --history 40
cargo run --release -- . changes.html --base main --ref feature
cargo run --release -- https://github.com/dtolnay/itoa itoa.html
```

The first argument can also be `https://github.com/OWNER/REPO/pull/NUMBER`. On Windows you can drag a project folder onto repomap.exe. Without an output filename the CLI creates a timestamped report and asks Windows to open it. Existing output files are protected. Use a .json suffix for the CLI data bundle.

**Keep private reports private.** CLI HTML and JSON embed source, and by default include Git history, commit subjects, author names and branch snapshots. This may include previously deleted source. Use `--history 0` for a current-only scan. Review reports before sharing. Prefer SVG or the browser metadata export when full source is unnecessary.

## Explore

| Tool | What it shows |
| --- | --- |
| Map, Impact, Route | File dependencies, reverse reachability and a shortest directed path. Drag nodes, pan, zoom, or use the minimap. |
| Code DNA | File types, lines, symbols, most referenced files, technology name matches and contributions. |
| Architecture X-Ray | Likely layers and cross-layer links inferred from paths. MVC is flagged when model, view and controller folders coexist. |
| Code Health | Strongly connected components, missing incoming references, high coupling, long definitions, possible duplicate bodies and uncertain test links. Select a finding to inspect the line. |
| Calls and data flow | Likely local call sites, argument expressions, and links to matching definitions. Names are resolved heuristically. |
| Git layers | Churn and most frequent contributor over observed file changes. The initial snapshot is not credited to one author. |
| Learn | Beginner, standard and expert views, guided tour, task-based onboarding, quizzes, bookmarks and browser-local notes. |
| Export | Standalone HTML, JSON metadata, Mermaid, SVG, PNG, iframe and README snippets. Movie output samples at most 48 snapshots and 30 files per frame. WebM requires WebCodecs with VP8. |

Use **Ctrl K** to search paths, code and symbols, **Ctrl P** for commands, **F** to fit, and **1 / 2 / 3** to switch the map mode. Right-click a node for contextual tools. Switch between English and Turkish at the top. Source comments and file names remain in the project's language. Folder watching uses a browser directory handle and checks for changes every three seconds where supported.

### Optional AI tutor

All analysis works without a key. Select AI, choose a provider, enter a model ID, inspect the preview and click Send. Only that action sends the selected excerpt (at most 80 lines and 8,000 characters), filename, question and level to the provider. OpenAI, Claude, Gemini and local Ollama adapters are included. Hosted providers require your own credentials and may charge for requests. Browser policies, CORS, model access and local Ollama origin settings can prevent requests. Keys are not persisted. Treat explanations as suggestions and check cited lines.

### Git and analysis boundaries

- The CLI uses syn for Rust and Tree-sitter for JavaScript, TypeScript, TSX and Python declarations. Python imports, browser directory scans, past snapshots and both sides of a diff use heuristic matching. A browser folder scan skips common generated directories but does not read .gitignore. The working-tree CLI scanner respects ignore rules.
- This is a static, file-level map. Aliases, macros, dynamic imports, overloaded names, workspaces and re-exports can yield missing or inaccurate links. Argument expressions are not runtime values. Test signals do not measure coverage. Branch scores count conditional and loop tokens. Diff highlighting matches line occurrences rather than calculating a minimal patch.
- CLI history reads first-parent snapshots at a Git root (24 by default, up to 300 with `--history`) and up to 12 local branch tips. Branch selection does not change the checkout. With `--base` the report compares committed code at the merge base and head. For a shallow clone, increase depth or use a full local clone. PR target lookup uses public GitHub metadata via curl when available, otherwise the default branch. Use `--base` to override.
- Browser GitHub import uses the public GitHub API and raw content, without authentication. It samples up to six recent commits or both PR endpoints. Large repositories may take time and are subject to GitHub limits. For longer histories use the CLI.
- Limits are 256 KiB per file, 1,500 source files and 12 MiB per snapshot, 32 MiB of distinct historical source, and 42 files on the interactive canvas. Search to refocus. Historical snapshots can be partial. Supported extensions are rs, js, mjs, jsx, ts, tsx and py.

## VS Code and Docker

Install the VSIX from Releases, set **repomap.executable** to the CLI path and run **RepoMap: Explore Workspace** or **RepoMap: Compare With Branch**. The extension opens a report in the external browser. Its storage contains the report source. Use the editor icon in a report to navigate to a local file.

```sh
docker build -t repomap .
mkdir -p result
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/repo:ro" -v "$PWD/result:/out" repomap /repo /out/map.html
```

## Development

Rust collects source, parses declarations, and reads Git objects without checking out the inspected code. JavaScript resolves the file graph, computes metrics and renders reports. Assets are compiled into one executable. No npm build is needed.

```sh
cargo test --locked
cargo test --locked --manifest-path example/needle/Cargo.toml
node --test tests/model.cjs
```

## Türkçe

[40 saniyelik Türkçe tanıtımı indir](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-TR.mp4) · [İngilizce sürüm](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap-EN.mp4)

[Örnek HTML dosyasını indir](https://github.com/safeapric0t/RepoMap/releases/download/v1.0.0/RepoMap.html) ve tarayıcıda aç. **Proje aç** ile yerel klasör veya herkese açık GitHub adresi seç. Windows'ta proje klasörünü repomap.exe üzerine sürükleyerek Git geçmişini ve sözdizimi analizini de ekleyebilirsin.

**Aramayı dene** ile örnek sorguyu değiştir. Haritadaki bir oka tıklayarak bağlantının kaynak satırını gör. Sağ tık menüsünde **Silsem ne olur?** dosyaları değiştirmeden etkiyi gösterir. **Time Machine** geçmişi, **PR / Diff** iki sürüm arasındaki farkı açar. **Ctrl P** komutları, **Ctrl K** aramayı açar.

HTML raporları kaynak kodu ve varsa geçmiş sürümleri içerir. Özel projelerin raporlarını paylaşmadan önce kontrol et. AI öğretmeni isteğe bağlıdır. Gönder düğmesine bastığında önizlenen kod ve soru seçtiğin sağlayıcıya iletilir.
