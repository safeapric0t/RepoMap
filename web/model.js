// Resolve project-local paths conservatively. Edges carry their source lines.
function fallback(file) {
  const symbols = [],
    refs = [];
  file.lines.forEach((s, i) => {
    const line = i + 1,
      rust = file.path.endsWith(".rs");
    if (/^\s*(?:\/\/|#|\*)/.test(s)) return;
    let m = s.match(
      /^\s*(?:(?:pub(?:\(.*?\))?|export|default|async|unsafe|abstract)\s+)*(fn|def|function|class|struct|enum|trait|interface|type|const)\s+([\w$]+)/,
    );
    if (m) symbols.push({ name: m[2], kind: m[1], line, end: line });
    if (rust) {
      if ((m = s.match(/^\s*(?:pub\s+)?mod\s+(\w+)\s*;/)))
        refs.push({ parts: [m[1]], kind: "mod", line });
      if ((m = s.match(/^\s*(?:pub\s+)?use\s+([\w:]+)(?:\{([^}]+)\})?/))) {
        for (const tail of (m[2] || "").split(","))
          refs.push({
            line,
            kind: "use",
            parts: (m[1] + tail.trim()).split("::"),
          });
      } else
        for (const a of s
          .replace(/".*?"|\/\/.*/g, "")
          .matchAll(/(\w+(?:::\w+)+)\s*\(/g))
          refs.push({ parts: a[1].split("::"), line, kind: "call" });
    } else if (file.path.endsWith(".py")) {
      if (
        (m = s.match(
          /^\s*(?:from\s+([\w.]+)\s+import\s+(\w+)|import\s+([\w.]+))/,
        ))
      ) {
        const name = m[1] || m[3],
          dots = name.match(/^\.+/)?.[0].length || 0;
        const path =
          (dots ? "./" + "../".repeat(dots - 1) : "/") +
          name.slice(dots).replaceAll(".", "/");
        if (m[2])
          refs.push({
            path: path.replace(/\/?$/, "/") + m[2],
            line,
            kind: "import",
          });
        refs.push({ path, line, kind: "import" });
      }
    } else
      for (const a of s.matchAll(
        /(?:\bfrom\s*|\b(?:import|require)\s*\(?\s*)["'](\.[^"']+)["']/g,
      ))
        refs.push({ path: a[1], line, kind: "import" });
  });
  return { symbols, refs };
}
function normalize(path) {
  const out = [];
  for (const name of path.split("/")) {
    if (name === "..") {
      if (!out.length) return null;
      out.pop();
    } else if (name && name !== ".") out.push(name);
  }
  return out.join("/");
}
function indexFiles(project) {
  const paths = new Map(),
    stems = new Map();
  const files = project.files.map((file, id) => {
    const path = file.path,
      name = path.split("/").pop(),
      stem = name.replace(/\.\w+$/, "");
    const f = {
      ...file,
      id,
      path,
      name,
      stem,
      dir: path.slice(0, -name.length),
      lines: file.code.replace(/\r/g, "").replace(/\n$/, "").split("\n"),
      out: [],
      inc: [],
      mods: [],
    };
    Object.assign(f, file.ast || fallback(f));
    if (file.ast?.python) f.refs = fallback(f).refs;
    paths.set(path, id);
    const key = stem === "mod" ? path.split("/").at(-2) : stem;
    stems.set(key, stems.has(key) ? null : id);
    return f;
  });
  function resolve(f, r) {
    if (r.path) {
      const base = normalize(r.path.startsWith("/") ? r.path : f.dir + r.path);
      if (!base) return;
      for (const p of [
        base,
        base.replace(/\.js$/, ".ts"),
        ...[
          ".ts",
          ".tsx",
          ".js",
          ".jsx",
          ".mjs",
          ".py",
          "/index.ts",
          "/index.tsx",
          "/index.js",
          "/index.jsx",
          "/__init__.py",
        ].map((x) => base + x),
      ])
        if (paths.has(p)) return paths.get(p);
      return;
    }
    const parts = [...r.parts];
    let dir = f.dir;
    if (parts[0] === "crate") {
      parts.shift();
      dir = f.dir.match(/^(?:.*\/)?src\//)?.[0] || dir;
    }
    if (parts[0] === "self") parts.shift();
    while (parts[0] === "super") {
      parts.shift();
      if (/^(mod|main|lib)$/.test(f.stem)) dir = normalize(dir + "..") + "/";
    }
    if (r.kind === "mod" && !/^(mod|main|lib)$/.test(f.stem))
      dir += f.stem + "/";
    if (r.kind === "call") parts.pop();
    while (parts.length) {
      const base = dir + parts.join("/");
      for (const p of [base + ".rs", base + "/mod.rs"])
        if (paths.has(p)) return paths.get(p);
      parts.pop();
    }
    if (r.parts[0] === "crate") return stems.get(r.parts[1]);
  }
  for (const f of files)
    for (const ref of f.refs) {
      const id = resolve(f, ref);
      if (id == null || id === f.id) continue;
      if (ref.kind === "mod") {
        f.mods.push({ ...ref, id });
        continue;
      }
      let edge = f.out.find((x) => x.to === id);
      if (!edge) {
        edge = { from: f.id, to: id, refs: [] };
        f.out.push(edge);
        files[id].inc.push(edge);
      }
      edge.refs.push(ref);
      edge.refs.sort(
        (a, b) => Number(b.kind === "call") - Number(a.kind === "call"),
      );
    }
  return files;
}
function walk(id, reverse = false) {
  const seen = new Map([[id, [id]]]);
  for (const [v, path] of seen)
    for (const e of files[v][reverse ? "inc" : "out"]) {
      const n = reverse ? e.from : e.to;
      if (!seen.has(n)) seen.set(n, [...path, n]);
    }
  return seen;
}
function view() {
  const up = walk(cur, true),
    down = walk(cur);
  let ids,
    route = [],
    hint = "";
  if (mode === 1) {
    ids = [...up.keys()];
    hint =
      ids.length -
      1 +
      T(
        " dosya doğrudan veya dolaylı olarak bu dosyaya bağlı.",
        " files directly or indirectly depend on this file.",
      );
  } else if (mode === 2) {
    route = down.get(target) || [];
    ids = route.length ? route : [cur, target];
    hint =
      T('Hedef <select id="target">', 'Target <select id="target">') +
      files
        .map(
          (f) =>
            '<option value="' +
            f.id +
            '" ' +
            (target === f.id ? "selected" : "") +
            ">" +
            esc(f.path) +
            "</option>",
        )
        .join("") +
      "</select> " +
      (route.length
        ? route.length - 1 + T(" adım", " steps")
        : T("Bu yönde yol yok", "No directed path"));
  } else {
    ids = [
      ...new Set([
        cur,
        ...down.keys(),
        ...up.keys(),
        ...files.map((f) => f.id),
      ]),
    ];
    if (ids.length > 42)
      hint = T(
        "Seçime yakın 42 dosya gösteriliyor. Diğerleri için aramayı kullan.",
        "Showing 42 files near the selection. Search for other files.",
      );
  }
  if (ids.length > 42 && mode === 1)
    hint += T(" İlk 42 dosya görünür.", " Showing the first 42 files.");
  if (ids.length > 42 && mode === 2)
    hint += T(" İlk 42 adım görünür.", " Showing the first 42 steps.");
  const keep = new Set(ids.slice(0, 42));
  const visible = files.filter((f) => keep.has(f.id));
  const edges = visible.flatMap((f) =>
    f.out.filter(
      (e) =>
        keep.has(e.to) &&
        (mode !== 2 ||
          (route.indexOf(e.to) === route.indexOf(f.id) + 1 && route.length)),
    ),
  );
  return { visible, edges, hint };
}
// Layered layout. Break cycles for placement only, retain every visible edge.
function layout(visible, edges) {
  const levels = new Map(),
    pending = new Set(visible.map((f) => f.id));
  while (pending.size) {
    let roots = [...pending].filter(
      (v) => !edges.some((e) => e.to === v && pending.has(e.from)),
    );
    if (!roots.length) roots = [[...pending][0]];
    for (const v of roots) {
      levels.set(
        v,
        Math.max(
          0,
          ...edges
            .filter((e) => e.to === v && levels.has(e.from))
            .map((e) => levels.get(e.from) + 1),
        ),
      );
      pending.delete(v);
    }
  }
  const rows = [];
  for (const f of visible) (rows[levels.get(f.id)] ??= []).push(f);
  const grid = rows.flatMap((row) => {
    const list = [];
    const n = rows.length === 1 ? Math.ceil(Math.sqrt(row.length * 0.7)) : 5;
    for (let i = 0; i < row.length; i += n) list.push(row.slice(i, i + n));
    return list;
  });
  const widest = Math.max(...grid.map((row) => row.length));
  const pos = new Map();
  grid.forEach((row, i) => {
    row.sort(
      (a, b) => b.out.length - a.out.length || a.name.localeCompare(b.name),
    );
    if (row.length === 3) row.unshift(row.splice(1, 1)[0]);
    row.forEach((f, j) =>
      pos.set(f.id, { x: ((widest - row.length) / 2 + j) * 211, y: i * 141 }),
    );
  });
  return { pos, w: (widest - 1) * 211 + 178, h: (grid.length - 1) * 141 + 80 };
}
