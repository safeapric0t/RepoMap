function syntax(s) {
  return s
    .split(
      /(\/\/.*|# .*|"(?:\\.|[^"\\])*"|\b(?:let|pub|fn|struct|enum|mod|use|crate|mut|as|for|in|if|while|else|return|impl|const|function|import|export|from|class|def|async|await|trait|self|match|Some|None|true|false)\b|\b\w+(?=\())/g,
    )
    .map((t, i) =>
      i % 2
        ? '<span class="' +
          (/^\/\/|^#/.test(t)
            ? "comment"
            : t.startsWith('"')
              ? "str"
              : s.includes(t + "(")
                ? "fn"
                : "kw") +
          '">' +
          esc(t) +
          "</span>"
        : esc(t),
    )
    .join("");
}
function snippet(f, start, end, line = 0) {
  const first = Math.max(1, start),
    last = Math.min(f.lines.length, end);
  return (
    '<div class="code"><div class="codebar"><span class="grow">' +
    esc(f.name) +
    " · " +
    first +
    "–" +
    last +
    '</span><button data-copy="' +
    [f.id, first, last] +
    T('" title="Kodu kopyala">', '" title="Copy code">') +
    icon("copy", 15) +
    '</button><button data-wide="' +
    [f.id, line || first] +
    T('" title="Geniş görünüm">', '" title="Expand">') +
    icon("expand", 15) +
    "</button></div><pre>" +
    f.lines
      .slice(first - 1, last)
      .map(
        (s, i) =>
          '<span class="line ' +
          (first + i === line ? "hl" : "") +
          '"><span class="ln" data-loc="' +
          [f.id, first + i] +
          '">' +
          (first + i) +
          "</span>" +
          syntax(s) +
          "</span>",
      )
      .join("") +
    "</pre></div>"
  );
}
function item(f, desc = "", line = 0) {
  return (
    '<button class="full item" data-file="' +
    f.id +
    '" data-line="' +
    line +
    '" title="' +
    esc(f.path) +
    '">' +
    badge(f, true) +
    '<span class="grow">' +
    esc(f.name) +
    "</span><small>" +
    esc(desc) +
    "</small>" +
    icon("next", 14) +
    "</button>"
  );
}
function heading(i, s) {
  return "<h3>" + icon(i, 17) + esc(s) + "</h3>";
}
function edgeItem(e) {
  const other = files[cur === e.from ? e.to : e.from];
  return (
    '<button class="full item" data-edge="' +
    [e.from, e.to] +
    '">' +
    badge(other, true) +
    '<span class="grow">' +
    esc(other.name) +
    "</span><small>" +
    esc(e.refs[0].kind) +
    " · L" +
    e.refs[0].line +
    "</small>" +
    icon("next", 14) +
    "</button>"
  );
}
const examples = {
  main: "cargo run -- rust\n→ 2  Rust ile Rust\n→ 1  Rust ile arama",
  args: 'cargo run -- rust arama\n→ "rust arama"',
  query: 'parse("Rust, rust!")\n→ ["rust"]',
  index: 'build(&["Rust", "Rust Rust"])\n→ {"rust": [0, 1, 1]}',
  token: 'split("Rust, CLI!")\n→ ["rust", "cli"]',
  rank: 'Belgeler  ["Rust", "Rust Rust"]\nİndeks    rust → [0, 1, 1]\nPuanlar   [1, 2]\nİlk sonuç (2, "Rust Rust")',
  search:
    'find(&["Rust ile arama", "Rust ile Rust"], "rust")\n→ 2  Rust ile Rust\n→ 1  Rust ile arama',
  output: 'print(&[(2, "Rust ile Rust")])\n→ 2  Rust ile Rust',
};
function summary(f) {
  const docs = [];
  for (const l of f.lines) {
    if (!l.trim()) continue;
    if (!/^\s*(?:\/\/[!\/]|# )/.test(l)) break;
    docs.push(l.replace(/^\s*(?:\/\/[!\/]|#)\s*/, ""));
  }
  const upstream = walk(f.id, true).size - 1,
    first = f.symbols[0],
    test = f.symbols.find((s) => s.kind === "test"),
    caller = f.inc.find((e) => e.refs[0].kind === "call") || f.inc[0];
  const names = (list) =>
    esc(
      list
        .slice(0, 3)
        .map((x) => x.name)
        .join(", "),
    ) + (list.length > 3 ? " …" : "");
  if (demo && english && englishDemo[f.stem])
    docs.splice(0, docs.length, ...englishDemo[f.stem]);
  const what = docs[0]
    ? esc(docs[0])
    : (first
        ? T("Tanımlanan semboller arasında ", "Defined symbols include ") +
          names(f.symbols) +
          T(" var. ", ". ")
        : "") +
      (f.out.length
        ? T("Bu dosya ", "This file uses ") +
          names(f.out.map((e) => files[e.to])) +
          T(" ile bağlantılı.", ". ")
        : T(
            "Bu dosyadan başka bir proje dosyasına giden bağlantı bulunamadı.",
            "No outgoing local dependency found.",
          ));
  const why =
    demo && docs[1]
      ? esc(docs.slice(1).join(" "))
      : upstream
        ? T("Buradaki değişiklik ", "A change here could affect ") +
          upstream +
          T(" dosyayı etkileyebilir. Önce ", " files. Check uses in ") +
          names(f.inc.map((e) => files[e.from])) +
          T(" içindeki kullanımları kontrol et.", " first.")
        : f.symbols.some((s) => s.name === "main")
          ? T(
              "main uygulamanın giriş noktasıdır. Çalışma akışını anlamak için ilk çağrıları burada izle.",
              "Start with the calls inside main to understand program flow.",
            )
          : T(
              "Bu dosyaya gelen yerel bağımlılık bulunamadı. Dinamik çağrılar veya dış kullanıcılar olabilir.",
              "No incoming links found. External consumers or dynamic calls may exist.",
            );
  let html =
    heading("book", T("Ne yapıyor?", "What does it do?")) +
    "<p>" +
    what +
    "</p>" +
    (docs.length
      ? T("<small>Kaynak · ", "<small>Source · ") +
        esc(f.name) +
        T(" içindeki yorum</small>", " comment</small>")
      : "") +
    heading(
      "bulb",
      demo
        ? T("Neden böyle?", "Why this design?")
        : T("Neden önemli?", "Why does it matter?"),
    ) +
    "<p>" +
    why +
    "</p>";
  const l = first?.line || f.out[0]?.refs[0].line || 1;
  html +=
    heading("code", T("Kodda nerede?", "Where in the code?")) +
    snippet(f, l, Math.min(first?.end > l ? first.end : l + 5, l + 7), l) +
    '<button class="link" data-loc="' +
    [f.id, l] +
    T('">Kaynakta aç ', '">View source ') +
    icon("next", 14) +
    "</button>";
  if (demo)
    html +=
      heading("terminal", T("Örnek", "Example")) +
      '<div class="example">' +
      esc(examples[f.stem]) +
      T(
        '</div><button class="link" data-run="1">Sorguyu değiştir ve dene ',
        '</div><button class="link" data-run="1">Try a different query ',
      ) +
      icon("play", 14) +
      "</button>";
  if (!demo && f.symbols.length)
    html +=
      heading("box", T("Sembolü incele", "Inspect symbol")) +
      f.symbols
        .slice(0, 8)
        .map((s) => symbolButton(f, s))
        .join("");
  if (test)
    html +=
      heading("play", T("Test örneği", "Test example")) +
      snippet(f, test.line, test.end);
  else if (caller) {
    const ref = caller.refs[0];
    html +=
      heading(
        "route",
        ref.kind === "call"
          ? T("Kullanım örneği", "Usage example")
          : T("İçe aktarma örneği", "Import example"),
      ) + snippet(files[caller.from], ref.line - 1, ref.line + 1, ref.line);
  } else if (!demo)
    html +=
      heading("route", T("Kullanım örneği", "Usage example")) +
      T(
        "<p>Bu dosya için yerel bir kullanım örneği bulunamadı.</p>",
        "<p>No local usage example found.</p>",
      );
  if (f.out.length)
    html +=
      heading("map", T("Kullandığı dosyalar", "Dependencies")) +
      f.out.map(edgeItem).join("");
  return html;
}
function inspect() {
  const f = files[cur];
  $("head").innerHTML =
    '<div class="row">' +
    badge(f) +
    '<div style="flex:1"><h2>' +
    esc(f.name) +
    "</h2><small>" +
    esc(f.path) +
    T(
      '</small></div><button id="star" title="Yer işareti" style="color:',
      '</small></div><button id="star" title="Bookmark" style="color:',
    ) +
    (marks.has(cur) ? "#cb8300" : "#687571") +
    '">' +
    (marks.has(cur) ? "★" : icon("star", 19)) +
    T(
      '</button><button id="closeinfo" title="Kapat">',
      '</button><button id="closeinfo" title="Close">',
    ) +
    icon("close") +
    "</button></div>";
  $("star").onclick = () => {
    marks.has(cur) ? marks.delete(cur) : marks.add(cur);
    prefs.stars = [...marks].map((i) => files[i].path);
    persist();
    tree();
    inspect();
  };
  $("closeinfo").onclick = () => document.body.classList.remove("info");
  $("tabs").innerHTML = [
    T("Genel bakış", "Overview"),
    T("Kod", "Code"),
    T("Bağlantılar", "Links"),
  ]
    .map(
      (s, i) =>
        '<button data-tab="' +
        i +
        '" class="' +
        (i === tab ? "active" : "") +
        '">' +
        s +
        "</button>",
    )
    .join("");
  const sym = f.symbols.map((s) => symbolButton(f, s)).join("");
  const related = walk(cur, true);
  const links =
    heading("route", T("Gelen · ", "Incoming · ") + f.inc.length) +
    (f.inc.map(edgeItem).join("") ||
      T("<p>Gelen bağlantı bulunamadı.</p>", "<p>No incoming links.</p>")) +
    heading("map", T("Giden · ", "Outgoing · ") + f.out.length) +
    (f.out.map(edgeItem).join("") ||
      T("<p>Giden bağlantı bulunamadı.</p>", "<p>No outgoing links.</p>")) +
    heading("impact", T("Olası etki", "Potential impact")) +
    "<p>" +
    (related.size - 1) +
    T(
      ' dosya bu dosyaya doğrudan veya dolaylı bağlı.</p><button class="link" data-mode="1">Etki haritasına geç →</button>',
      ' files depend on this file.</p><button class="link" data-mode="1">Show impact →</button>',
    ) +
    (f.mods.length
      ? heading("folder", T("Modül bildirimleri", "Module declarations")) +
        T(
          "<p>Bildirim tek başına kullanım göstermez.</p>",
          "<p>A declaration alone does not imply use.</p>",
        ) +
        f.mods.map((r) => item(files[r.id], "mod · L" + r.line)).join("")
      : "");
  const detail = $("detail");
  detail.innerHTML =
    (tab === 0
      ? explanation(f)
      : tab === 1
        ? heading(
            "code",
            T("Kaynak · ", "Source · ") +
              f.lines.length +
              T(" satır", " lines"),
          ) +
          snippet(f, 1, f.lines.length, selectedLine) +
          heading("box", T("Semboller · ", "Symbols · ") + f.symbols.length) +
          sym
        : links) +
    '<p style="margin-top:22px"><small>' +
    (f.ast
      ? f.path.endsWith(".rs")
        ? "Rust · syn AST"
        : "Tree-sitter AST" + (f.ast.partial ? " · partial" : "")
      : T(
          "Sezgisel eşleştirme · eksikler olabilir",
          "Heuristic match · may be incomplete",
        )) +
    "</small></p>";
  detail.scrollTop = 0;
  quickActions();
  if (tab === 1) scrollLine(detail);
}
function scrollLine(el) {
  const h = el.querySelector(".hl");
  if (h)
    h.parentElement.scrollTop = h.offsetTop - h.parentElement.offsetTop - 80;
}
function popup(title, body, wide = false) {
  modal.className = wide ? "wide" : "";
  modal.innerHTML =
    '<div class="row"><h2 class="grow">' +
    esc(title) +
    T(
      '</h2><button title="Kapat" id="dismiss">',
      '</h2><button title="Close" id="dismiss">',
    ) +
    icon("close", 20) +
    "</button></div>" +
    body;
  $("dismiss").onclick = () => modal.close();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function edgeInfo(e) {
  const f = files[e.from],
    g = files[e.to],
    call = e.refs.find((r) => r.kind === "call");
  popup(
    f.name + " → " + g.name,
    "<p>" +
      esc(f.path) +
      (call
        ? T(" içinde bir modül çağrısı bulundu.", " contains a qualified call.")
        : T(
            " içinde yerel bir içe aktarma bulundu. Bu satır tek başına bir çağrı olduğunu göstermez.",
            " contains an import. This alone does not establish a call.",
          )) +
      "</p>" +
      e.refs
        .slice(0, 15)
        .map((r) => snippet(f, r.line - 1, r.line + 1, r.line))
        .join("") +
      item(g, T("Hedefe git", "Open target")),
  );
}
function list(title, items, empty) {
  popup(
    title,
    '<div class="results">' +
      (items.map((f) => item(f, f.dir)).join("") ||
        "<p>" + esc(empty) + "</p>") +
      "</div>",
  );
}
function tour(step) {
  const order = demo
    ? [
        "main",
        "args",
        "search",
        "query",
        "token",
        "index",
        "rank",
        "output",
      ].map((s) => files.find((f) => f.stem === s))
    : Array.from(walk(cur).keys()).map((i) => files[i]);
  function show(i) {
    const f = order[i],
      s = f.symbols[0];
    popup(
      T("Keşif · ", "Explore · ") + (i + 1) + " / " + order.length,
      "<h3>" +
        badge(f) +
        esc(f.path) +
        "</h3><p>" +
        esc(
          (demo && english ? englishDemo[f.stem]?.[0] : null) ||
            f.lines.find((l) => l.startsWith("//!"))?.slice(3) ||
            T("Bu dosyadan ", "This file has ") +
              f.out.length +
              T(" yerel bağlantı çıkıyor.", " local dependencies."),
        ) +
        "</p>" +
        (demo
          ? '<div class="example">' + esc(examples[f.stem]) + "</div>"
          : "") +
        snippet(f, s?.line || 1, (s?.line || 1) + 6) +
        '<div class="row"><button id="prev" ' +
        (!i ? "disabled" : "") +
        T(
          '>← Geri</button><button class="grow" data-file="',
          '>← Back</button><button class="grow" data-file="',
        ) +
        f.id +
        T(
          '">Haritada aç</button><button class="dark" id="next">',
          '">Show on map</button><button class="dark" id="next">',
        ) +
        (i === order.length - 1
          ? T("Bitir", "Finish")
          : T("İleri →", "Next →")) +
        "</button></div>",
    );
    $("prev").onclick = () => show(i - 1);
    $("next").onclick = () =>
      i + 1 === order.length ? modal.close() : show(i + 1);
  }
  show(step);
}
