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
    '" title="Kodu kopyala">' +
    icon("copy", 15) +
    '</button><button data-wide="' +
    [f.id, line || first] +
    '" title="Geniş görünüm">' +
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
  const what = docs[0]
    ? esc(docs[0])
    : (first
        ? "Tanımlanan semboller arasında " + names(f.symbols) + " var. "
        : "") +
      (f.out.length
        ? "Bu dosya " +
          names(f.out.map((e) => files[e.to])) +
          " ile bağlantılı."
        : "Bu dosyadan başka bir proje dosyasına giden bağlantı bulunamadı.");
  const why =
    demo && docs[1]
      ? esc(docs.slice(1).join(" "))
      : upstream
        ? "Buradaki değişiklik " +
          upstream +
          " dosyayı etkileyebilir. Önce " +
          names(f.inc.map((e) => files[e.from])) +
          " içindeki kullanımları kontrol et."
        : f.symbols.some((s) => s.name === "main")
          ? "main uygulamanın giriş noktasıdır. Çalışma akışını anlamak için ilk çağrıları burada izle."
          : "Bu dosyaya gelen yerel bağımlılık bulunamadı. Dinamik çağrılar veya dış kullanıcılar olabilir.";
  let html =
    heading("book", "Ne yapıyor?") +
    "<p>" +
    what +
    "</p>" +
    (docs.length
      ? "<small>Kaynak · " + esc(f.name) + " içindeki yorum</small>"
      : "") +
    heading("bulb", demo ? "Neden böyle?" : "Neden önemli?") +
    "<p>" +
    why +
    "</p>";
  const l = first?.line || f.out[0]?.refs[0].line || 1;
  html +=
    heading("code", "Kodda nerede?") +
    snippet(f, l, Math.min(first?.end > l ? first.end : l + 5, l + 7), l) +
    '<button class="link" data-loc="' +
    [f.id, l] +
    '">Kaynakta aç ' +
    icon("next", 14) +
    "</button>";
  if (demo)
    html +=
      heading("terminal", "Örnek") +
      '<div class="example">' +
      esc(examples[f.stem]) +
      '</div><button class="link" data-run="1">Sorguyu değiştir ve dene ' +
      icon("play", 14) +
      "</button>";
  if (!demo && f.symbols.length)
    html +=
      heading("box", "Sembolü incele") +
      f.symbols
        .slice(0, 8)
        .map((s) => symbolButton(f, s))
        .join("");
  if (test)
    html += heading("play", "Test örneği") + snippet(f, test.line, test.end);
  else if (caller) {
    const ref = caller.refs[0];
    html +=
      heading(
        "route",
        ref.kind === "call" ? "Kullanım örneği" : "İçe aktarma örneği",
      ) + snippet(files[caller.from], ref.line - 1, ref.line + 1, ref.line);
  } else if (!demo)
    html +=
      heading("route", "Kullanım örneği") +
      "<p>Bu dosya için yerel bir kullanım örneği bulunamadı.</p>";
  if (f.out.length)
    html +=
      heading("map", "Kullandığı dosyalar") + f.out.map(edgeItem).join("");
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
    '</small></div><button id="star" title="Yer işareti" style="color:' +
    (marks.has(cur) ? "#cb8300" : "#687571") +
    '">' +
    (marks.has(cur) ? "★" : icon("star", 19)) +
    '</button><button id="closeinfo" title="Kapat">' +
    icon("close") +
    "</button></div>";
  $("star").onclick = () => {
    marks.has(cur) ? marks.delete(cur) : marks.add(cur);
    tree();
    inspect();
  };
  $("closeinfo").onclick = () => document.body.classList.remove("info");
  $("tabs").innerHTML = ["Genel bakış", "Kod", "Bağlantılar"]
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
    heading("route", "Gelen · " + f.inc.length) +
    (f.inc.map(edgeItem).join("") || "<p>Gelen bağlantı bulunamadı.</p>") +
    heading("map", "Giden · " + f.out.length) +
    (f.out.map(edgeItem).join("") || "<p>Giden bağlantı bulunamadı.</p>") +
    heading("impact", "Olası etki") +
    "<p>" +
    (related.size - 1) +
    ' dosya bu dosyaya doğrudan veya dolaylı bağlı.</p><button class="link" data-mode="1">Etki haritasına geç →</button>' +
    (f.mods.length
      ? heading("folder", "Modül bildirimleri") +
        "<p>Bildirim tek başına kullanım göstermez.</p>" +
        f.mods.map((r) => item(files[r.id], "mod · L" + r.line)).join("")
      : "");
  const detail = $("detail");
  detail.innerHTML =
    (tab === 0
      ? summary(f)
      : tab === 1
        ? heading("code", "Kaynak · " + f.lines.length + " satır") +
          snippet(f, 1, f.lines.length, selectedLine) +
          heading("box", "Semboller · " + f.symbols.length) +
          sym
        : links) +
    '<p style="margin-top:22px"><small>' +
    (f.ast
      ? "Rust · syn ile sözdizimi analizi"
      : "Sezgisel eşleştirme · eksikler olabilir") +
    "</small></p>";
  detail.scrollTop = 0;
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
    '</h2><button title="Kapat" id="dismiss">' +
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
        ? " içinde bir modül çağrısı bulundu."
        : " içinde yerel bir içe aktarma bulundu. Bu satır tek başına bir çağrı olduğunu göstermez.") +
      "</p>" +
      e.refs
        .slice(0, 15)
        .map((r) => snippet(f, r.line - 1, r.line + 1, r.line))
        .join("") +
      item(g, "Hedefe git"),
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
      "Keşif · " + (i + 1) + " / " + order.length,
      "<h3>" +
        badge(f) +
        esc(f.path) +
        "</h3><p>" +
        esc(
          f.lines.find((l) => l.startsWith("//!"))?.slice(3) ||
            "Bu dosyadan " + f.out.length + " yerel bağlantı çıkıyor.",
        ) +
        "</p>" +
        (demo
          ? '<div class="example">' + esc(examples[f.stem]) + "</div>"
          : "") +
        snippet(f, s?.line || 1, (s?.line || 1) + 6) +
        '<div class="row"><button id="prev" ' +
        (!i ? "disabled" : "") +
        '>← Geri</button><button class="grow" data-file="' +
        f.id +
        '">Haritada aç</button><button class="dark" id="next">' +
        (i === order.length - 1 ? "Bitir" : "İleri →") +
        "</button></div>",
    );
    $("prev").onclick = () => show(i - 1);
    $("next").onclick = () =>
      i + 1 === order.length ? modal.close() : show(i + 1);
  }
  show(step);
}
