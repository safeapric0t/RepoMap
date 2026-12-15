// Static evidence is kept separate from suggestions and actual execution.
const layerNames = () => [
  T("Bağımlılıklar", "Dependencies"),
  T("Mimari", "Architecture"),
  T("Çağrılar", "Calls"),
  T("Veri akışı", "Data flow"),
  T("Değişim", "Churn"),
  T("Katkıcılar", "Ownership"),
  T("Karmaşıklık", "Complexity"),
  T("Testler", "Tests"),
  T("Silme deneyi", "Deletion"),
  T("Farklar", "Changes"),
  T("Kod sağlığı", "Health"),
];
const roleNames = () => [
  T("Giriş", "Entry"),
  T("Arayüz", "Interface"),
  T("Mantık", "Logic"),
  T("Veri", "Data"),
  T("Altyapı", "Infrastructure"),
  T("Test", "Tests"),
];
const hue = ["#248670", "#985ba7", "#4f74cc", "#c67c19", "#577d89", "#b94c38"];
let issues = [],
  calls = [],
  cycles = [],
  stats,
  layer = 0,
  level = 1,
  deleted,
  comparison;
function role(f) {
  const p = f.path.toLowerCase();
  if (/(^|\/)(tests?|specs?)\/|(^|[./_])(tests?|spec)[._]/.test(p)) return 5;
  if (/^(main|app|server|__main__|cli)$/.test(f.stem)) return 0;
  if (
    /(view|ui|page|output|component|screen|args|route|controller)|[jt]sx$/.test(
      p,
    )
  )
    return 1;
  if (/(database|index\.rs|store|model|schema|repo|entity|db\.|cache)/.test(p))
    return 3;
  if (/(adapter|client|config|transport|infra|http|network|storage)/.test(p))
    return 4;
  return 2;
}
function countBy(values) {
  const m = new Map();
  for (const v of values) m.set(v, (m.get(v) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
function analyzeFiles() {
  stats = new Map();
  issues = [];
  calls = [];
  cycles = [];
  let prev;
  for (const frame of historyFrames()) {
    const current = new Map(frame.tree);
    if (prev)
      for (const [p, oid] of current)
        if (prev.get(p) !== oid) {
          if (!stats.has(p)) stats.set(p, []);
          stats.get(p).push(frame.author);
        }
    prev = current;
    if (frame === currentFrame) break;
  }
  const bodies = new Map();
  for (const f of files) {
    f.role = role(f);
    f.churn = stats.get(f.path)?.length || 0;
    f.owner = countBy(stats.get(f.path) || [])[0]?.[0] || "—";
    f.branch =
      1 +
      (
        f.code.match(
          /\b(if|else|while|for|case|catch|match|elif)\b|&&|\|\|/g,
        ) || []
      ).length;
    f.tests =
      f.role === 5 ||
      f.symbols.some((s) => s.kind === "test" || /^test_/.test(s.name)) ||
      /\b(it|test|describe)\s*\(|#\[test\]/.test(f.code);
    f.issue = 0;
    if (
      !f.inc.length &&
      f.role !== 0 &&
      f.role !== 5 &&
      !["lib", "index", "mod"].includes(f.stem) &&
      !files.some((x) => x.mods.some((m) => m.id === f.id))
    )
      issues.push([1, f.id, 1]);
    if (f.out.length + f.inc.length >= 6) issues.push([2, f.id, 1]);
    for (const [i, s] of f.symbols.entries()) {
      const end =
        s.end > s.line
          ? s.end
          : (f.symbols[i + 1]?.line || f.lines.length + 1) - 1;
      if (end - s.line >= 60) issues.push([3, f.id, s.line]);
      if (end - s.line >= 5) {
        const key = f.lines.slice(s.line, end).join("").replace(/\s/g, "");
        if (key.length >= 80) {
          if (bodies.has(key)) issues.push([4, f.id, s.line, bodies.get(key)]);
          else bodies.set(key, f.id);
        }
      }
    }
  }
  for (const f of files) {
    if (!f.tests && !f.inc.some((e) => files[e.from].tests))
      issues.push([5, f.id, 1]);
    const candidates = new Map();
    for (const dest of [f, ...f.out.map((e) => files[e.to])])
      for (const s of dest.symbols)
        if (["fn", "def", "function", "test"].includes(s.kind)) {
          if (!candidates.has(s.name)) candidates.set(s.name, []);
          candidates.get(s.name).push([dest.id, s.line]);
        }
    f.lines.forEach((line, i) => {
      if (/^\s*(\/\/|#)/.test(line)) return;
      for (const m of line
        .replace(/"[^"]*"|'[^']*'|\/\/.*/g, "")
        .matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(/g)) {
        const name = m[1],
          hits = candidates.get(name);
        if (hits?.length !== 1) continue;
        const [to, l] = hits[0];
        if (to === f.id && l === i + 1) continue;
        const owner = f.symbols.findLast(
          (s) => s.line <= i + 1 && (s.end === s.line || s.end >= i + 1),
        );
        calls.push({
          from: f.id,
          to,
          line: i + 1,
          l,
          name,
          owner: owner?.name || f.name,
          args: line
            .slice(m.index + m[0].length)
            .split(")")[0]
            .slice(0, 90),
        });
      }
    });
  }
  // Tarjan strongly connected components.
  let n = 0;
  const stack = [],
    active = new Set(),
    num = [],
    low = [];
  function visit(v) {
    num[v] = low[v] = ++n;
    stack.push(v);
    active.add(v);
    for (const { to: w } of files[v].out) {
      if (!num[w]) {
        visit(w);
        low[v] = Math.min(low[v], low[w]);
      } else if (active.has(w)) low[v] = Math.min(low[v], num[w]);
    }
    if (low[v] === num[v]) {
      const group = [];
      let w;
      do {
        w = stack.pop();
        active.delete(w);
        group.push(w);
      } while (w !== v);
      if (group.length > 1) {
        cycles.push(group);
        for (const id of group)
          issues.push([
            0,
            id,
            files[id].out.find((e) => group.includes(e.to)).refs[0].line,
          ]);
      }
    }
  }
  for (const f of files) if (!num[f.id]) visit(f.id);
  for (const [, id] of issues) files[id].issue++;
}
function layerView(visible, edges, hint) {
  if (layer === 2 || layer === 3) {
    edges = edges.filter(
      (e) =>
        calls.some((c) => c.from === e.from && c.to === e.to) ||
        e.refs.some((r) => r.kind === "call"),
    );
    hint =
      (layer === 3
        ? T("Argüman akışı", "Argument flow")
        : T("Olası çağrılar", "Inferred calls")) +
      ' <button data-tool="calls">↗</button>';
  }
  if (layer === 8 && deleted) {
    visible = [...deleted.keys()].slice(0, 42).map((i) => files[i]);
    const ids = new Set(visible.map((f) => f.id));
    edges = visible.flatMap((f) => f.out.filter((e) => ids.has(e.to)));
    hint =
      T("Silme simülasyonu", "Deletion preview") +
      " · " +
      esc(files[deleted.keys().next().value].name) +
      " · " +
      (deleted.size - 1) +
      T(" olası etki", " potentially affected") +
      ' <button data-tool="reset">×</button>';
  }
  if (layer === 9 && comparison) {
    const ids = new Set([...comparison.changed, ...comparison.added]);
    const focus = files.filter((f) => ids.has(f.path));
    if (focus.length) {
      visible = [
        ...new Set([
          ...focus,
          ...focus.flatMap((f) => f.inc.map((e) => files[e.from])),
          ...visible,
        ]),
      ].slice(0, 42);
      const keep = new Set(visible.map((f) => f.id));
      edges = visible.flatMap((f) => f.out.filter((e) => keep.has(e.to)));
    }
    hint = diffLabel(comparison) + ' <button data-tool="diff">↗</button>';
  }
  if ([4, 5].includes(layer) && historyFrames().length < 2)
    hint = T(
      "En az iki Git kaydı gerekli.",
      "At least two Git snapshots required.",
    );
  if (layer === 1)
    hint =
      T("Tahmini katmanlar", "Inferred layers") +
      ' <button data-tool="arch">↗</button>';
  if (layer === 10)
    hint =
      T("İnceleme adayları", "Review candidates") +
      ' <button data-tool="health">↗</button>';
  return { visible, edges, hint };
}
function decorate(visible) {
  const max = Math.max(1, ...files.map((f) => f.churn));
  for (const b of world.querySelectorAll(".node")) {
    const f = files[+b.dataset.file];
    let text = "",
      color = hue[f.role];
    if (layer === 1) text = roleNames()[f.role];
    if (layer === 2) {
      text =
        calls.filter((c) => c.from === f.id).length + T(" çağrı", " calls");
      color = hue[2];
    }
    if (layer === 3) {
      text =
        calls
          .filter((c) => c.to === f.id && c.args)
          .map((c) => c.args)
          .join(" · ") || "—";
      color = hue[0];
      b.title += " · " + text;
    }
    if (layer === 4) {
      text = f.churn + T(" değişim", " changes");
      color = "hsl(" + (140 - (f.churn / max) * 135) + " 65% 43%)";
    }
    if (layer === 5) {
      text = f.owner;
      color = hue[[...f.owner].reduce((n, c) => n + c.charCodeAt(0), 0) % 6];
    }
    if (layer === 6) {
      text = f.branch + T(" dal puanı", " branch score");
      color = f.branch > 15 ? hue[5] : hue[0];
    }
    if (layer === 7) {
      text = f.tests
        ? T("Test işareti", "Test signal")
        : T("Test belirsiz", "Unverified");
      color = hue[f.tests ? 0 : 3];
    }
    if (layer === 8 && deleted?.has(f.id)) {
      const d = deleted.get(f.id).length - 1;
      text = d
        ? d === 1
          ? T("Doğrudan", "Direct")
          : T("Dolaylı", "Indirect")
        : T("Kaldırılacak", "Removed");
      color = hue[d === 0 ? 5 : d === 1 ? 3 : 2];
      if (!d) b.style.textDecoration = "line-through";
    }
    if (layer === 9 && comparison) {
      text = comparison.added.includes(f.path)
        ? "+ NEW"
        : comparison.changed.includes(f.path)
          ? "~ EDIT"
          : "=";
      color = hue[text === "+ NEW" ? 0 : text === "=" ? 4 : 3];
    }
    if (layer === 10) {
      text = f.issue + T(" bulgu", " signals");
      color = hue[f.issue ? 5 : 0];
    }
    if (text) {
      b.querySelector(".nodeSub b").textContent = text;
      b.style.borderBottom = "4px solid " + color;
    }
    if (currentFrame && frameChanges?.added.includes(f.path))
      b.classList.add("arrived");
    if (currentFrame && frameChanges?.changed.includes(f.path))
      b.classList.add("edited");
  }
}
function setLayer(i) {
  modal.close();
  document.body.classList.remove("files", "info");
  mode = 0;
  layer = i;
  $("layer").value = i;
  graph();
  if (i === 3 || i === 2) callPanel();
}
function callPanel() {
  const hits = calls.filter((c) => c.from === cur || c.to === cur);
  popup(
    T("Çağrılar ve veri akışı", "Calls and data flow"),
    "<p>" +
      esc(files[cur].name) +
      " · " +
      T(
        "Benzersiz isim eşleşmelerinden tahmin edilir. Argüman ifadeleri statiktir.",
        "Inferred by unique name matches. Arguments are static expressions.",
      ) +
      "</p>" +
      (hits
        .slice(0, 120)
        .map(
          (c) =>
            '<div class="example">' +
            esc(c.owner) +
            " → " +
            esc(c.name) +
            "(" +
            esc(c.args) +
            ')<br><button data-loc="' +
            [c.from, c.line] +
            '">' +
            esc(files[c.from].name) +
            " L" +
            c.line +
            '</button> → <button data-loc="' +
            [c.to, c.l] +
            '">' +
            esc(files[c.to].name) +
            " L" +
            c.l +
            "</button></div>",
        )
        .join("") || T("Eşleşen çağrı yok.", "No matched calls.")),
  );
}
function metric(n, label) {
  return (
    '<div class="metric"><b>' +
    esc(n) +
    "</b><small>" +
    esc(label) +
    "</small></div>"
  );
}
function bars(rows) {
  const total = rows.reduce((n, [, v]) => n + v, 0) || 1;
  return rows
    .map(
      ([k, v], i) =>
        '<div class="bar"><span>' +
        esc(k) +
        '</span><div><b style="width:' +
        (100 * v) / total +
        "%;background:" +
        hue[i % 6] +
        '"></b></div>' +
        v +
        "</div>",
    )
    .join("");
}
function dna() {
  const tech = countBy(files.map((f) => f.name.split(".").pop()));
  const tokens = [
    "React",
    "Vue",
    "Angular",
    "Express",
    "Django",
    "FastAPI",
    "Flask",
    "Tokio",
    "Axum",
    "Serde",
    "Actix",
    "Next",
    "Svelte",
    "Tauri",
    "PyTorch",
    "NumPy",
    "Vitest",
    "Jest",
  ].filter((k) =>
    files.some((f) => new RegExp("\\b" + k + "\\b", "i").test(f.code)),
  );
  popup(
    "Code DNA",
    '<div class="metrics">' +
      metric(files.length, T("Dosya", "Files")) +
      metric(
        files.reduce((n, f) => n + f.lines.length, 0),
        T("Satır", "Lines"),
      ) +
      metric(
        files.reduce((n, f) => n + f.symbols.length, 0),
        T("Sembol", "Symbols"),
      ) +
      metric(
        files.reduce((n, f) => n + f.out.length, 0),
        T("Bağlantı", "Links"),
      ) +
      "</div>" +
      heading("code", T("Dosya dağılımı", "File mix")) +
      bars(tech) +
      heading(
        "box",
        T(
          "Teknoloji adları · metin eşleşmesi",
          "Technology names · text matches",
        ),
      ) +
      "<p>" +
      esc(tokens.join(" · ") || "—") +
      "</p>" +
      heading("impact", T("En çok referans alanlar", "Most referenced")) +
      [...files]
        .sort((a, b) => b.inc.length - a.inc.length)
        .slice(0, 5)
        .map((f) => item(f, String(f.inc.length)))
        .join("") +
      heading(
        "repo",
        T("Katkılar · dosya değişimi", "Contributions · file edits"),
      ) +
      bars(countBy([...stats.values()].flat()).slice(0, 8)),
  );
}
function arch() {
  const roles = roleNames(),
    groups = countBy(files.map((f) => roles[f.role]));
  const pairs = countBy(
    files.flatMap((f) =>
      f.out
        .filter((e) => files[e.to].role !== f.role)
        .map((e) => roles[f.role] + " → " + roles[files[e.to].role]),
    ),
  );
  const pattern =
    files.some((f) => /controllers?\//i.test(f.path)) &&
    files.some((f) => /models?\//i.test(f.path)) &&
    files.some((f) => /views?\//i.test(f.path))
      ? "MVC"
      : files.some((f) => f.role === 0) && files.some((f) => f.role === 3)
        ? T("Giriş ve veri katmanları", "Entry and data layers")
        : T("Modül kümeleri", "Module groups");
  popup(
    "Architecture X-Ray",
    "<p>" +
      T(
        "Dosya adlarından çıkarılan olası yapı",
        "Likely structure inferred from paths",
      ) +
      " · " +
      pattern +
      '</p><button class="dark" data-layer="1">' +
      T("Haritaya uygula", "Show on map") +
      "</button>" +
      heading("map", T("Katmanlar", "Layers")) +
      bars(groups) +
      heading(
        "route",
        T("Katmanlar arası bağımlılıklar", "Cross-layer dependencies"),
      ) +
      bars(pairs) +
      roles
        .map(
          (r, i) =>
            "<details><summary>" +
            r +
            "</summary>" +
            files
              .filter((f) => f.role === i)
              .map((f) => item(f, f.dir))
              .join("") +
            "</details>",
        )
        .join(""),
  );
}
function health() {
  const names = [
    T("Döngüdeki dosyalar", "Files in cycles"),
    T("Gelen bağlantısı yok", "No incoming links"),
    T("En az 6 bağlantı", "6+ connections"),
    T("Uzun tanım · 61+ satır", "Long declaration · 61+ lines"),
    T("Tekrarlı gövde adayı", "Possible duplicate body"),
    T("Test bağlantısı belirsiz", "No clear test link"),
  ];
  const tips = [
    T(
      "Ortak türleri bağımsız bir modüle taşı. A → B → A yerine A → types ← B.",
      "Extract shared types. Replace A → B → A with A → types ← B.",
    ),
    T(
      "Dış kullanıcıları ve dinamik yüklemeyi kontrol et.",
      "Check external consumers and dynamic loading.",
    ),
    T("Daha küçük arayüzler düşün.", "Consider smaller interfaces."),
    T("Girdi doğrulamayı ayrı bir işleve taşı.", "Try extracting validation."),
    T(
      "Aynı görevi yapıyorlarsa ortak bir yardımcı kullan.",
      "Extract a helper if responsibilities match.",
    ),
    T(
      "Bu kapsam ölçümü değildir. Bir sınır durumu testi eklemeyi düşün.",
      "This is not coverage. Consider a boundary test.",
    ),
  ];
  popup(
    "Code Health",
    "<p>" +
      T(
        "Statik inceleme önerileri. Bulguyu seçerek kaynağa git.",
        "Static review suggestions. Select a finding for source evidence.",
      ) +
      '</p><button class="dark" data-layer="10">' +
      T("Haritada vurgula", "Highlight on map") +
      "</button>" +
      names
        .map((n, i) => {
          const rows = issues.filter((x) => x[0] === i);
          return (
            "<details " +
            (i === 0 ? "open" : "") +
            "><summary>" +
            n +
            " · " +
            rows.length +
            "</summary><p>" +
            tips[i] +
            "</p>" +
            (i === 0
              ? cycles
                  .map(
                    (group) =>
                      "<p>" +
                      group.map((id) => esc(files[id].name)).join(" ↔ ") +
                      "</p>",
                  )
                  .join("")
              : "") +
            rows
              .map(([, id, l, other]) =>
                item(files[id], other == null ? "L" + l : files[other].name, l),
              )
              .join("") +
            "</details>"
          );
        })
        .join(""),
  );
}
function simulate() {
  deleted = walk(cur, true);
  const dependents = [...deleted.entries()].slice(1);
  popup(
    T("Silsem ne olur?", "What if I delete this?"),
    "<p>" +
      esc(files[cur].path) +
      " · " +
      T(
        "Dosya değiştirilmeyecek. Yalnızca çözümlenen bağlantılar incelenir.",
        "No files will change. Only resolved edges are considered.",
      ) +
      '</p><div class="metrics">' +
      metric(files[cur].inc.length, T("Doğrudan", "Direct")) +
      metric(
        dependents.length - files[cur].inc.length,
        T("Dolaylı", "Indirect"),
      ) +
      '</div><button class="dark" data-layer="8">' +
      T("Simülasyonu göster", "Preview removal") +
      "</button>" +
      dependents
        .map(([id, p]) =>
          item(
            files[id],
            p.length - 1 + T(" adım", " steps"),
            files[id].out.find((e) => e.to === p.at(-2))?.refs[0].line || 1,
          ),
        )
        .join("") +
      heading(
        "folder",
        T("Ayrıca modül bildirimleri", "Also check module declarations"),
      ) +
      files
        .flatMap((f) =>
          f.mods.filter((m) => m.id === cur).map((m) => item(f, "mod", m.line)),
        )
        .join(""),
  );
}
function onboarding(track = 0) {
  const done = new Set(prefs.done || []);
  const start = files.find((f) => f.role === 0) || files[0];
  const ids =
    track === 1
      ? [...walk(cur).keys()]
      : track === 2
        ? [...files].sort((a, b) => b.issue - a.issue).map((f) => f.id)
        : [...new Set([...walk(start.id).keys(), ...files.map((f) => f.id)])];
  const todo = ids.slice(0, 30),
    complete = todo.filter((i) => done.has(files[i].path)).length;
  popup(
    "Onboarding",
    "<p>" +
      T(
        "İlk 30 durağa kadar bir rota seç. Her adımda soruyu yanıtlayıp kaynağı kontrol et.",
        "Choose a route of up to 30 stops. Answer each question and verify it in source.",
      ) +
      '</p><select id="track">' +
      [
        T("Başlangıç", "Getting started"),
        T("Seçili modül", "Current module"),
        T("Bakım", "Maintenance"),
      ]
        .map(
          (s, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === track ? "selected" : "") +
            ">" +
            s +
            "</option>",
        )
        .join("") +
      '</select> <progress value="' +
      complete +
      '" max="' +
      todo.length +
      '"></progress> ' +
      complete +
      "/" +
      todo.length +
      todo
        .map((i) => {
          const f = files[i];
          return (
            "<details><summary>" +
            (done.has(f.path) ? "✓ " : "○ ") +
            esc(f.path) +
            "</summary><p>" +
            roleNames()[f.role] +
            " · " +
            T(
              "Bu dosya kaç yerel dosya kullanıyor?",
              "How many local files does this file use?",
            ) +
            '</p><div class="row">' +
            [0, 1, 2]
              .map(
                (k) =>
                  '<button data-answer="' +
                  i +
                  "," +
                  (k + Math.max(0, f.out.length - (i % 3))) +
                  '">' +
                  (k + Math.max(0, f.out.length - (i % 3))) +
                  "</button>",
              )
              .join("") +
            '<button data-file="' +
            i +
            '">' +
            T("İncele", "Inspect") +
            " ↗</button></div></details>"
          );
        })
        .join("") +
      '<button id="clearProgress">' +
      T("İlerlemeyi sıfırla", "Reset progress") +
      "</button>",
  );
  $("track").onchange = (e) => onboarding(+e.target.value);
  $("clearProgress").onclick = () => {
    prefs.done = [];
    persist();
    onboarding(track);
  };
  modal.querySelectorAll("[data-answer]").forEach(
    (b) =>
      (b.onclick = () => {
        const [i, n] = b.dataset.answer.split(",").map(Number);
        if (files[i].out.length !== n) {
          b.textContent = "×";
          return;
        }
        done.add(files[i].path);
        prefs.done = [...done];
        persist();
        onboarding(track);
      }),
  );
}
