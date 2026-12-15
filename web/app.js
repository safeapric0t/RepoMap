const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const icons = {
  menu: "M3 5h18M3 12h18M3 19h18",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.1",
  folder: "M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2zM2 10h20",
  download: "M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4",
  repo: "M5 20V5q0-2 2-2h12v14H8q-3 0-3 2t3 2h11v-4M9 3v8l2-2 2 2V3",
  map: "M8 3H16V9H8ZM2 15h8v6H2zm12 0h8v6h-8zM12 9v3M6 15v-3h12v3",
  impact:
    "M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M7 7a7 7 0 0 0 0 10m10 0a7 7 0 0 0 0-10M4 4a11 11 0 0 0 0 16m16 0a11 11 0 0 0 0-16",
  route:
    "M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 6h10a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h10",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6M4 4l6 6m4 4 6 6",
  fit: "M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M9 9h6v6H9z",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  close: "M5 5l14 14M19 5 5 19",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h6",
  star: "M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z",
  play: "M6 3v18l15-9z",
  next: "M4 12h16m-6-6 6 6-6 6",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  bulb: "M9 18h6m-5 3h4M9 15C0 6 10 0 15 4q7 4 0 11",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  db: "M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0",
  terminal: "M4 6l6 6-6 6m8 0h8",
  sort: "M3 6h17M3 12h12M3 18h7",
  box: "M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10",
};
function icon(name, size = 17) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((n) => (n.innerHTML = icon(n.dataset.icon, 18)));
const colors = [
  ["#187965", "#dcf5ed"],
  ["#4862b4", "#e7edff"],
  ["#a96109", "#fff0d7"],
  ["#8055b3", "#f0e8ff"],
  ["#bb4b22", "#ffe8da"],
];
function badge(f, small = false) {
  const s = f.stem,
    entry = /^(main|app|lib|__main__)$/.test(s);
  const [i, c] = entry
    ? ["play", 0]
    : /search|find/.test(s)
      ? ["search", 4]
      : /index|db|store/.test(s)
        ? ["db", 1]
        : /rank|sort/.test(s)
          ? ["sort", 3]
          : /output|cli/.test(s)
            ? ["terminal", 0]
            : /args|query/.test(s)
              ? ["code", 3]
              : /token|parse/.test(s)
                ? ["box", 2]
                : ["file", f.id % 4];
  return small
    ? '<i style="color:' + colors[c][0] + '">' + icon(i, 15) + "</i>"
    : '<i class="badge" style="--c:' +
        colors[c][0] +
        ";--bg:" +
        colors[c][1] +
        '">' +
        icon(i, 17) +
        "</i>";
}
let data,
  files,
  cur,
  mode,
  target,
  tab,
  marks,
  selectedLine,
  scene,
  scale,
  tx,
  ty,
  timer,
  demo;
const modal = $("modal"),
  canvas = $("canvas"),
  world = $("world");
function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3000);
}
function load(project, frame = false) {
  if (!frame) startProject(project);
  const keep = frame ? files[cur]?.path : null;
  data = project;
  files = indexFiles(data);
  demo =
    data.name === "needle" &&
    [
      "main",
      "args",
      "search",
      "query",
      "index",
      "output",
      "rank",
      "token",
    ].every((s) => files.some((f) => f.stem === s)) &&
    files.some((f) => f.code.includes("fn repeated_word_wins()"));
  cur = (
    files.find((f) =>
      demo
        ? f.stem === "search"
        : /^(main|app|lib|index|__main__)$/.test(f.stem),
    ) || files[0]
  ).id;
  if (keep) cur = files.find((f) => f.path === keep)?.id ?? cur;
  mode = tab = 0;
  selectedLine = 0;
  marks = new Set(
    files.filter((f) => prefs.stars?.includes(f.path)).map((f) => f.id),
  );
  analyzeFiles();
  target = [...walk(cur).keys()].at(-1);
  document.title = data.name + " · RepoMap";
  $("project").innerHTML =
    '<div class="row">' +
    icon("repo", 20) +
    '<strong class="grow">' +
    esc(data.name) +
    '</strong></div><small style="display:block;margin:7px 0 0 29px">' +
    (demo
      ? T("Rust · Arama motoru", "Rust · Search engine")
      : [
          ...new Set(files.map((f) => f.path.split(".").pop().toUpperCase())),
        ].join(" · ")) +
    "</small>";
  $("count").textContent = files.length;
  $("bottom").innerHTML =
    '<button class="full" id="bookmarks">' +
    icon("star") +
    T(
      'Yer işaretleri</button><button class="full" id="tour">',
      'Bookmarks</button><button class="full" id="tour">',
    ) +
    icon("book") +
    T("Adım adım keşfet</button>", "Guided tour</button>");
  if (demo)
    $("bottom").insertAdjacentHTML(
      "afterbegin",
      '<button id="try" class="full">' +
        icon("play") +
        T("Aramayı dene</button>", "Try search</button>"),
    );
  $("tour").onclick = () => tour(0);
  $("bookmarks").onclick = () =>
    list(
      T("Yer işaretleri", "Bookmarks"),
      files.filter((f) => marks.has(f.id)),
      T(
        "Dosya adının yanındaki yıldızla bu oturum için kaydet.",
        "Click the star next to a filename to bookmark it.",
      ),
    );
  document.querySelector("footer").innerHTML =
    T(
      "<span><i></i> Yerel analiz</span><span>",
      "<span><i></i> Local analysis</span><span>",
    ) +
    files.length +
    T(" dosya</span><span>", " files</span><span>") +
    files.reduce((n, f) => n + f.out.length, 0) +
    T(
      ' bağlantı</span><span class="optional">',
      ' links</span><span class="optional">',
    ) +
    files.reduce((n, f) => n + f.symbols.length, 0) +
    T(
      ' sembol</span><span class="grow"></span>',
      ' symbols</span><span class="grow"></span>',
    ) +
    (data.skipped
      ? '<button id="skips">' +
        data.skipped +
        T(" atlandı</button>", " skipped</button>")
      : "") +
    "<span>" +
    files.filter((f) => f.ast).length +
    " AST · " +
    files.filter((f) => !f.ast).length +
    T(
      ' sezgisel</span><span class="optional">v1.0.0</span>',
      ' heuristic</span><span class="optional">v1.0.0</span>',
    );
  if ($("skips")) $("skips").onclick = help;
  studio();
  tree();
  graph();
  inspect();
}
function tree() {
  const root = new Map();
  for (const f of files) {
    let t = root;
    for (const name of f.path.split("/").slice(0, -1)) {
      if (!t.has(name)) t.set(name, new Map());
      t = t.get(name);
    }
    t.set(f.name, f);
  }
  function branch(t) {
    return [...t.entries()]
      .map(([name, f]) =>
        f instanceof Map
          ? "<details open><summary>" +
            icon("folder", 16) +
            esc(name) +
            "</summary>" +
            branch(f) +
            "</details>"
          : '<button data-file="' +
            f.id +
            '" title="' +
            esc(f.path) +
            '">' +
            badge(f, true) +
            '<span class="grow">' +
            esc(name) +
            "</span>" +
            (marks.has(f.id) ? '<b class="mark">★</b>' : "") +
            "</button>",
      )
      .join("");
  }
  $("tree").innerHTML = branch(root);
  highlight();
}
function highlight() {
  for (const b of $("tree").querySelectorAll("button"))
    b.classList.toggle("selected", +b.dataset.file === cur);
  let b = $("tree").querySelector(".selected");
  for (let p = b.parentElement; p !== $("tree"); p = p.parentElement)
    p.open = true;
  b.scrollIntoView({ block: "nearest" });
}
function choose(id, line = 0) {
  if (layer === 8 && !deleted?.has(+id)) {
    layer = 0;
    $("layer").value = 0;
    graph();
  }
  if (+id !== cur) navigate(+id);
  const refit = mode !== 0 || files.length > 42 || layer === 8 || layer === 9;
  cur = +id;
  tab = line ? 1 : 0;
  selectedLine = +line;
  document.body.classList.remove("files", "focus");
  document.body.classList.add("info");
  highlight();
  graph(refit);
  inspect();
}
function graph(reset = true) {
  let { visible, edges, hint } = view();
  if (mode === 0) ({ visible, edges, hint } = layerView(visible, edges, hint));
  $("modes").innerHTML = [
    T("Harita", "Map"),
    T("Etki", "Impact"),
    T("Rota", "Route"),
  ]
    .map(
      (name, i) =>
        '<button data-mode="' +
        i +
        '" class="' +
        (i === mode ? "active" : "") +
        '">' +
        icon(["map", "impact", "route"][i], 16) +
        name +
        "</button>",
    )
    .join("");
  $("hint").innerHTML = hint;
  if ($("target"))
    $("target").onchange = (e) => {
      target = +e.target.value;
      graph();
    };
  $("legend").innerHTML =
    '<svg width="31" height="12"><path d="M1 6H29M23 1l6 5-6 5" stroke="#e36738" stroke-width="1.8" fill="none"/></svg> ' +
    (mode === 0
      ? T("Seçili bağlantı", "Selected link")
      : mode === 1
        ? T("Bağımlılık", "Dependency")
        : T("İzlenen yol", "Traced path"));
  if (reset || !scene) scene = layout(visible, edges);
  const { pos } = scene;
  let lines = '<svg width="1" height="1">';
  for (const e of edges) {
    const a = pos.get(e.from),
      b = pos.get(e.to),
      hot = mode !== 0 || [e.from, e.to].includes(cur);
    const x = a.x + 89,
      y = a.y + 80,
      u = b.x + 89,
      v = b.y;
    let path =
      "M" +
      x +
      " " +
      y +
      " C" +
      x +
      " " +
      (y + 34) +
      " " +
      u +
      " " +
      (v - 34) +
      " " +
      u +
      " " +
      v;
    if (v <= y)
      path =
        "M" +
        (a.x + 178) +
        " " +
        (a.y + 40) +
        " C" +
        (Math.max(a.x, b.x) + 216) +
        " " +
        (a.y + 40) +
        " " +
        (Math.max(a.x, b.x) + 216) +
        " " +
        (b.y - 29) +
        " " +
        u +
        " " +
        (v - 23) +
        " Q" +
        u +
        " " +
        (v - 20) +
        " " +
        u +
        " " +
        v;
    const c = hot ? "#ea6939" : "#acbbb7";
    lines +=
      '<path class="hit" data-edge="' +
      e.from +
      "," +
      e.to +
      '" d="' +
      path +
      '"><title>' +
      esc(files[e.from].name + " → " + files[e.to].name) +
      '</title></path><path class="edge ' +
      (hot ? "hot" : "") +
      '" d="' +
      path +
      '"/><path fill="' +
      c +
      '" d="M' +
      u +
      " " +
      v +
      'l-5 -8h10z"/><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="3.5" fill="' +
      c +
      '"/>';
  }
  world.innerHTML =
    lines +
    "</svg>" +
    visible
      .map((f) => {
        const { x, y } = pos.get(f.id),
          s = f.symbols[0];
        return (
          '<button class="node ' +
          (f.id === cur ? "sel" : "") +
          '" data-file="' +
          f.id +
          '" style="left:' +
          x +
          "px;top:" +
          y +
          'px" title="' +
          esc(f.path) +
          '"><span class="nodeTop">' +
          badge(f) +
          '<span class="grow">' +
          esc(f.name) +
          '</span></span><span class="nodeSub"><b class="grow">' +
          (s
            ? esc(s.name) +
              (["fn", "def", "function"].includes(s.kind) ? "()" : "")
            : "—") +
          "</b>" +
          f.lines.length +
          T(" satır</span></button>", " lines</span></button>")
        );
      })
      .join("");
  decorate(visible);
  if (reset) fit();
  else mini();
}
function transform() {
  world.style.transform =
    "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
  $("percent").textContent = Math.round(scale * 100) + "%";
  mini();
}
function fit() {
  if (!scene) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    top = $("hint").innerHTML ? 150 : 99;
  scale = Math.max(
    0.07,
    Math.min(1.14, (w - 46) / scene.w, (h - top - 73) / scene.h),
  );
  tx = (w - scene.w * scale) / 2;
  ty = top + (h - top - 73 - scene.h * scale) / 2;
  transform();
}
function zoom(z, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  z = Math.max(0.07, Math.min(3, z));
  tx = x - ((x - tx) * z) / scale;
  ty = y - ((y - ty) * z) / scale;
  scale = z;
  transform();
}
let drag;
canvas.onpointerdown = (e) => {
  if (e.target.closest("button,.hit")) return;
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX - tx, e.clientY - ty];
};
canvas.onpointermove = (e) => {
  if (drag) {
    tx = e.clientX - drag[0];
    ty = e.clientY - drag[1];
    transform();
  }
};
canvas.onlostpointercapture = () => (drag = null);
canvas.onwheel = (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  zoom(
    scale * Math.exp(-e.deltaY * 0.0015),
    e.clientX - r.left,
    e.clientY - r.top,
  );
};
$("plus").onclick = () => zoom(scale * 1.2);
$("minus").onclick = () => zoom(scale / 1.2);
$("fit").onclick = fit;
$("percent").onclick = () => zoom(1);
$("expand").onclick = () => {
  document.body.classList.toggle("focus");
  document.body.classList.remove("files");
  fit();
};
$("menu").onclick = () => {
  document.body.classList.remove("focus");
  document.body.classList.toggle("files");
};
new ResizeObserver(fit).observe(canvas);
