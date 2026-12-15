function search() {
  popup(
    "Projede ara",
    '<input id="q" placeholder="Dosya adı, fonksiyon veya ifade…" autocomplete="off"><div class="results" id="results"></div>',
  );
  const input = $("q");
  input.focus();
  input.oninput = () => {
    const q = input.value.trim().toLowerCase(),
      rows = [];
    for (const f of files) {
      if (f.path.toLowerCase().includes(q)) rows.push(item(f, f.dir));
      if (q) {
        for (const s of f.symbols)
          if (s.name.toLowerCase().includes(q))
            rows.push(item(f, s.name + " · L" + s.line, s.line));
        for (let i = 0; i < f.lines.length && rows.length < 75; i++)
          if (f.lines[i].toLowerCase().includes(q))
            rows.push(
              item(
                f,
                "L" + (i + 1) + " · " + f.lines[i].trim().slice(0, 38),
                i + 1,
              ),
            );
      }
      if (rows.length >= 75) break;
    }
    $("results").innerHTML = rows.join("") || "<p>Sonuç yok.</p>";
  };
  input.oninput();
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("results").querySelector("button")?.click();
    }
  };
}
function help() {
  popup(
    "RepoMap kılavuzu",
    "<h3>Haritayı oku</h3><p>Ok, kullanan dosyadan kullanılan dosyaya gider. Çizgiye tıklayarak eşleşen satırları incele. Boş alanı sürükle, tekerlekle yakınlaştır.</p><p>Etki, seçili dosyaya ulaşabilen dosyaları gösterir. Rota, seçili dosyadan hedefe giden en kısa yönlü yolu bulur. Bu yollar çalışma zamanı sırasını garanti etmez.</p><h3>Analiz sınırları</h3><p>Rust CLI, .rs dosyalarını syn ile ayrıştırır. Tarayıcıdan açılan projelerde ve diğer dillerde metin örüntüleri kullanılır. Modül çözümleme sezgiseldir. Takma adlar, makrolar, çok satırlı importlar ve dinamik çağrılar atlanabilir.</p><p>En çok 1.500 dosya, dosya başına 256 KiB ve toplam 12 MiB okunur. Harita aynı anda en fazla 42 dosya gösterir. Okuma hataları ve sınırı aşan kaynaklar atlanır.</p><h3>Kısayollar</h3><p>Ctrl K veya / · Ara<br>F · Haritayı sığdır<br>1 / 2 / 3 · Harita, etki, rota<br>Esc · Paneli kapat</p><p>İçerik cihazda işlenir. HTML ve kaynak JSON dosyalarını paylaşırken içerdikleri koda dikkat et.</p>",
  );
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = "repomap." + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$("save").onclick = () => {
  popup(
    "Dışa aktar",
    '<p>Bağlantı listesi dosya yollarını ve satır numaralarını içerir. HTML ayrıca okunan tüm kaynak kodunu içerir.</p><button class="full" id="json">Bağlantılar · JSON</button><button class="full" id="mermaid">Diyagram · Mermaid</button><button class="full" id="html">Çevrimdışı harita · HTML</button>',
  );
  $("json").onclick = () =>
    download(
      "json",
      JSON.stringify(
        files.map((f) => ({
          path: f.path,
          symbols: f.symbols,
          uses: f.out.map((e) => ({ path: files[e.to].path, refs: e.refs })),
        })),
        null,
        2,
      ),
      "application/json",
    );
  $("mermaid").onclick = () =>
    download(
      "mmd",
      "flowchart TD\n" +
        files
          .map(
            (f) =>
              "  f" +
              f.id +
              '["' +
              f.path.replace(/[^\w./ -]/g, "_") +
              '"]\n' +
              f.out.map((e) => "  f" + f.id + " --> f" + e.to).join("\n"),
          )
          .join("\n"),
      "text/plain",
    );
  $("html").onclick = () => {
    const doc = document.documentElement.cloneNode(true);
    for (const id of [
      "modal",
      "world",
      "tree",
      "head",
      "detail",
      "hint",
      "project",
      "bottom",
      "tabs",
      "modes",
      "legend",
      "toast",
    ])
      doc.querySelector("#" + id).innerHTML = "";
    doc.querySelector("#modal").removeAttribute("open");
    doc.querySelector("#toast").hidden = true;
    doc.querySelector("body").className = "";
    const script = doc.querySelector("script");
    script.textContent =
      "const initial=" +
      JSON.stringify(data).replaceAll("<", "\\u003c") +
      ";\n" +
      script.textContent.slice(script.textContent.indexOf("\n") + 1);
    download("html", "<!doctype html>" + doc.outerHTML, "text/html");
  };
};
$("help").onclick = help;
$("search").onclick = search;
$("open").onclick = () => {
  popup(
    "Yerel proje aç",
    '<p>Rust, Python, JavaScript ve TypeScript kaynaklarını bilgisayarında tara. Seçtiğin klasörün içeriği bir sunucuya gönderilmez.</p><p>Tarayıcı hızlı tarama yapar ve .gitignore kurallarını okumaz. Rust için ayrıntılı analiz istiyorsan klasörü repomap.exe üzerine sürükle.</p><button class="dark" id="pick">' +
      icon("folder") +
      'Klasör seç</button> <button id="reload">İlk projeye dön</button>',
  );
  $("pick").onclick = () => $("picker").click();
  $("reload").onclick = () => {
    modal.close();
    load(initial);
  };
};
$("picker").onchange = async (e) => {
  const input = e.target,
    all = [...input.files];
  input.value = "";
  if (!all.length) return;
  const project = {
    name: all[0].webkitRelativePath.split("/")[0],
    files: [],
    skipped: 0,
  };
  let total = 0;
  modal.close();
  toast("Kaynaklar okunuyor…");
  for (const file of all) {
    const path = file.webkitRelativePath.split("/").slice(1).join("/");
    if (
      !/\.(rs|[jt]sx?|mjs|py)$/.test(path) ||
      /(^|\/)(\.|(?:target|dist|node_modules|build|vendor|venv|coverage|__pycache__)\/)/.test(
        path,
      )
    )
      continue;
    if (
      file.size > 262144 ||
      file.size + total > 12582912 ||
      project.files.length >= 1500
    ) {
      project.skipped++;
      continue;
    }
    try {
      project.files.push({ path, code: await file.text() });
      total += file.size;
    } catch {
      project.skipped++;
    }
  }
  if (!project.files.length)
    return toast("Desteklenen kaynak dosyası bulunamadı.");
  project.files.sort((a, b) => a.path.localeCompare(b.path));
  load(project);
  toast(project.files.length + " dosya açıldı");
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button,[data-edge]");
  if (!b) return;
  const d = b.dataset;
  if (d.file != null || d.loc) {
    modal.close();
    const [id, line] = d.loc ? d.loc.split(",") : [d.file, d.line || 0];
    choose(id, line);
  } else if (d.tab != null) {
    tab = +d.tab;
    inspect();
  } else if (d.mode != null) {
    mode = +d.mode;
    if (mode === 2) target = [...walk(cur).keys()].at(-1);
    document.body.classList.remove("info");
    graph();
  } else if (d.edge) {
    const [a, z] = d.edge.split(",");
    edgeInfo(files[a].out.find((x) => x.to === +z));
  } else if (d.wide) {
    const [i, l] = d.wide.split(",").map(Number),
      f = files[i];
    popup(f.path, snippet(f, 1, f.lines.length, l), true);
    scrollLine(modal);
  } else if (d.copy) {
    const [i, a, z] = d.copy.split(",").map(Number);
    try {
      await navigator.clipboard.writeText(
        files[i].lines.slice(a - 1, z).join("\n"),
      );
      b.textContent = "✓";
    } catch {
      b.textContent = "Elle seç";
    }
  }
});
document.onkeydown = (e) => {
  if (modal.open) return;
  if (
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") ||
    e.key === "/"
  ) {
    e.preventDefault();
    search();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === "SELECT")
    return;
  if (e.key === "Escape")
    document.body.classList.remove("files", "focus", "info");
  if (e.key === "f") fit();
  if (/^[123]$/.test(e.key)) $("modes").children[+e.key - 1].click();
};
function symbolButton(f, s) {
  return (
    '<button class="full item" data-symbol="' +
    [f.id, s.line] +
    '"><small>' +
    esc(s.kind) +
    '</small><span class="grow">' +
    esc(s.name) +
    "</span><small>L" +
    s.line +
    "</small>" +
    icon("next", 14) +
    "</button>"
  );
}
function symbolInfo(f, line) {
  const s = f.symbols.find((s) => s.line === line);
  const meanings = {
    fn: "Rust fonksiyonu",
    function: "Fonksiyon",
    def: "Python fonksiyonu",
    test: "Otomatik test",
    struct: "Veri yapısı",
    enum: "Numaralandırma",
    trait: "Ortak davranış tanımı",
    class: "Sınıf",
    interface: "Arayüz",
    type: "Tür",
    const: "Sabit",
  };
  const doc = [];
  for (
    let j = line - 2;
    j >= 0 && /^\s*(\/\/\/|# |\/\/ )/.test(f.lines[j]);
    j--
  )
    doc.unshift(f.lines[j].replace(/^\s*(\/\/\/?|#)\s*/, ""));
  const refs = [];
  const pattern = new RegExp(
    "(?:^|[^\\w$])" + s.name.replaceAll("$", "\\$") + "(?![\\w$])",
  );
  for (const other of files) {
    if (refs.length >= 12) break;
    other.lines.forEach((l, j) => {
      if (
        refs.length < 12 &&
        !(other.id === f.id && line === j + 1) &&
        pattern.test(l) &&
        !l.trim().startsWith("//")
      )
        refs.push(
          item(other, "L" + (j + 1) + " · " + l.trim().slice(0, 28), j + 1),
        );
    });
  }
  popup(
    s.name,
    "<p>" +
      esc(meanings[s.kind] || s.kind) +
      " · " +
      esc(f.path) +
      " · L" +
      line +
      "</p>" +
      (doc.length ? "<p>" + esc(doc.join(" ")) + "</p>" : "") +
      snippet(
        f,
        line,
        s.end > line ? Math.min(line + 24, s.end) : line + 5,
        line,
      ) +
      '<button class="link" data-loc="' +
      [f.id, line] +
      '">Tanıma git →</button>' +
      heading("search", "Adın geçtiği diğer satırlar") +
      "<p>İlk 12 metin eşleşmesi gösterilir. Aynı adlı farklı semboller olabilir.</p>" +
      (refs.join("") || "<p>Başka eşleşme yok.</p>"),
  );
}
function playground() {
  popup(
    "Aramayı dene",
    '<p>Needle örneğinin tarayıcı simülasyonu. Bir kelime belgede her geçtiğinde bir puan kazandırır. Aynı kelimeyi sorguda tekrarlamak puanı değiştirmez.</p><input id="terms" aria-label="Arama sorgusu" maxlength="180" value="rust"><div id="score"></div>',
  );
  const input = $("terms");
  const split = (t) =>
    t
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map((w) => w.toLowerCase());
  const link = (stem) => {
    const f = files.find((x) => x.stem === stem);
    return (
      '<button class="link" data-loc="' +
      [f.id, f.symbols[0]?.line || 1] +
      '">' +
      stem +
      ".rs ↗</button>"
    );
  };
  input.oninput = () => {
    const terms = [...new Set(split(input.value))].sort();
    const docs = ["Rust ile arama", "Rust ile Rust", "Hızlı arama"];
    const results = docs
      .map((title) => {
        const tokens = split(title),
          counts = terms.map((t) => tokens.filter((s) => s === t).length);
        return { title, counts, n: counts.reduce((a, b) => a + b, 0) };
      })
      .sort((a, b) => b.n - a.n);
    $("score").innerHTML =
      heading("code", "1 · Tekil kelimeler") +
      "<p>" +
      esc(terms.join(" · ") || "Kelime yok") +
      "</p>" +
      link("query") +
      " " +
      link("token") +
      heading("sort", "2 · Her belgenin puanı") +
      results
        .map(
          (r) =>
            '<div class="example"><strong>' +
            esc(r.title) +
            " · " +
            r.n +
            " puan</strong><br>" +
            esc(terms.map((t, i) => t + " × " + r.counts[i]).join(" + ")) +
            '<div style="height:4px;background:#ec6537;margin-top:6px;width:' +
            (r.n * 100) / 3 +
            '%"></div></div>',
        )
        .join("") +
      link("index") +
      " " +
      link("rank") +
      heading("terminal", "3 · Terminal çıktısı") +
      '<div class="example">' +
      esc(
        results
          .filter((r) => r.n)
          .map((r) => r.n + "  " + r.title)
          .join("\n") || "Eşleşme yok",
      ) +
      "</div>" +
      link("output");
  };
  input.oninput();
  input.select();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.symbol) {
    const [i, l] = b.dataset.symbol.split(",");
    symbolInfo(files[i], +l);
  }
  if (b.id === "try" || b.dataset.run) playground();
});
load(initial);
