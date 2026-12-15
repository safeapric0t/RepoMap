let currentFrame = null,
  frameChanges = null,
  clockId,
  projectRoot,
  comparePending = false,
  compareArgs,
  watchId,
  activeWatch = false;
let speed = 1;
const historyFrames = () => projectRoot?.git?.frames || [];
function unpack(frame, root = projectRoot) {
  return {
    name: root.name,
    files: frame.tree.map(([path, key]) => ({
      path,
      code: root.git.pool[key],
    })),
    slug: root.slug,
  };
}
function delta(a, b) {
  const left = new Map(a.files.map((f) => [f.path, f.code])),
    right = new Map(b.files.map((f) => [f.path, f.code]));
  const added = [],
    removed = [],
    changed = [];
  for (const [p, c] of right)
    if (!left.has(p)) added.push(p);
    else if (left.get(p) !== c) changed.push(p);
  for (const p of left.keys()) if (!right.has(p)) removed.push(p);
  return { added, removed, changed };
}
function diffLabel(d) {
  return (
    "+" + d.added.length + " / −" + d.removed.length + " / ~" + d.changed.length
  );
}
function compareProjects(a, b, title = "Diff") {
  compareArgs = [a, b, title];
  comparison = delta(a, b);
  // Both sides must use the same parser, even when only HEAD has CLI syntax data.
  const uniform = (p) =>
    indexFiles({ files: p.files.map(({ path, code }) => ({ path, code })) });
  const before = uniform(a),
    after = uniform(b);
  const edgeSet = (fs) =>
    new Set(
      fs.flatMap((f) => f.out.map((e) => f.path + " → " + fs[e.to].path)),
    );
  const left = edgeSet(before),
    right = edgeSet(after);
  const edges = [
    ...[...right].filter((e) => !left.has(e)).map((e) => "+ " + e),
    ...[...left].filter((e) => !right.has(e)).map((e) => "− " + e),
  ];
  const paths = [
    ...comparison.added,
    ...comparison.removed,
    ...comparison.changed,
  ];
  const affected = new Set(paths);
  for (const p of affected)
    for (const set of [before, after])
      for (const e of set.find((f) => f.path === p)?.inc || [])
        affected.add(set[e.from].path);
  const indirect = [...affected].filter((p) => !paths.includes(p));
  popup(
    title,
    "<p>" +
      esc(a.name) +
      " → " +
      esc(b.name) +
      '</p><div class="metrics">' +
      metric(comparison.added.length, T("Yeni", "Added")) +
      metric(comparison.removed.length, T("Silinen", "Removed")) +
      metric(comparison.changed.length, T("Değişen", "Modified")) +
      metric(indirect.length, T("Etkilenen", "Affected")) +
      '</div><button class="dark" data-layer="9">' +
      T("Fark haritası", "Map changes") +
      "</button>" +
      heading("map", T("Bağlantı farkları", "Dependency changes")) +
      '<div class="example">' +
      esc(edges.slice(0, 150).join("\n") || "—") +
      "</div><details><summary>" +
      T("Etkilenebilecek diğer dosyalar", "Other potentially affected files") +
      "</summary><p>" +
      esc(indirect.join(" · ") || "—") +
      "</p></details>" +
      heading(
        "code",
        T("Dosyalar · karşılaştırmak için seç", "Files · select to compare"),
      ) +
      paths
        .map(
          (p, i) =>
            '<button class="full item" data-change="' +
            i +
            '">' +
            (comparison.added.includes(p)
              ? "+"
              : comparison.removed.includes(p)
                ? "−"
                : "~") +
            ' <span class="grow">' +
            esc(p) +
            "</span>↗</button>",
        )
        .join(""),
    true,
  );
  modal.querySelectorAll("[data-change]").forEach(
    (b) =>
      (b.onclick = () => {
        const p = paths[+b.dataset.change],
          old = before.find((f) => f.path === p),
          now = after.find((f) => f.path === p);
        function side(f, other, sign) {
          const seen = new Map(countBy(other?.lines || []));
          return (
            "<pre>" +
            ((f?.lines || [])
              .map((s, i) => {
                const n = seen.get(s) || 0;
                seen.set(s, n - 1);
                return (
                  '<span class="line ' +
                  (n > 0 ? "" : sign) +
                  '">' +
                  (i + 1) +
                  "  " +
                  esc(s) +
                  "</span>"
                );
              })
              .join("") || "—") +
            "</pre>"
          );
        }
        popup(
          p,
          '<button data-tool="diff">← ' +
            T("Özet", "Summary") +
            "</button><p>" +
            T(
              "Önce ve sonra · renkler eşleşmeyen satırları gösterir.",
              "Before and after · highlights mark unmatched lines.",
            ) +
            '</p><div class="sides code">' +
            side(old, now, "del") +
            side(now, old, "ins") +
            "</div>",
          true,
        );
      }),
  );
}
function showDiff() {
  if (compareArgs) return compareProjects(...compareArgs);
  const g = projectRoot.git,
    frames = historyFrames();
  if (g?.base)
    return compareProjects(
      unpack(g.base),
      projectRoot,
      "PR · " + g.base.label + " → " + g.head,
    );
  if (frames.length > 1)
    return compareProjects(
      unpack(frames.at(-2)),
      unpack(frames.at(-1)),
      "Git · " + frames.at(-1).sha.slice(0, 8),
    );
  diffMenu();
}
function diffMenu() {
  const g = projectRoot.git,
    versions = [...historyFrames(), ...(g?.branches || [])];
  const options = versions
    .map(
      (v, i) =>
        '<option value="' +
        i +
        '">' +
        esc((v.label || v.sha.slice(0, 8)) + " · " + v.message) +
        "</option>",
    )
    .join("");
  popup(
    "PR Visualizer · Compare",
    "<p>" +
      T(
        "PR adresini gir veya başka bir klasörü önceki sürüm olarak seç.",
        "Paste a PR URL or select another folder as the previous version.",
      ) +
      '</p><input id="prurl" placeholder="https://github.com/owner/repo/pull/123"><button class="dark" id="fetchPR">' +
      T("PR aç", "Open PR") +
      '</button><button id="folderDiff">' +
      T("Klasör karşılaştır", "Compare folder") +
      '</button><p id="status"></p>' +
      (g?.base
        ? '<button id="baseDiff" class="full item">' +
          esc(g.base.label + " → " + g.head) +
          " ↗</button>"
        : "") +
      (versions.length
        ? '<h3>Git</h3><select id="oldRef">' +
          options +
          '</select> → <select id="newRef">' +
          options +
          '<option selected value="-1">' +
          T("Güncel", "Current") +
          '</option></select><button id="compareRefs">' +
          T("Karşılaştır", "Compare") +
          "</button>"
        : ""),
  );
  $("fetchPR").onclick = () => importURL($("prurl").value);
  $("folderDiff").onclick = () => {
    comparePending = true;
    $("picker").click();
  };
  if ($("baseDiff"))
    $("baseDiff").onclick = () => {
      compareArgs = null;
      showDiff();
    };
  if (versions.length)
    $("compareRefs").onclick = () => {
      const right = versions[+$("newRef").value];
      const left = versions[+$("oldRef").value];
      showFrame(right || null);
      compareProjects(
        unpack(left),
        data,
        left.sha.slice(0, 8) + " → " + (right?.sha.slice(0, 8) || "HEAD"),
      );
    };
}
function showFrame(frame) {
  const p = frame ? unpack(frame) : projectRoot;
  if (!p.files.length) {
    toast(T("Bu kayıtta kaynak yok", "No source in this frame"));
    return;
  }
  const idx = historyFrames().indexOf(frame);
  frameChanges = idx > 0 ? delta(unpack(historyFrames()[idx - 1]), p) : null;
  currentFrame = frame;
  layer = 0;
  trail = [];
  tabs = [];
  cursor = -1;
  comparison = null;
  compareArgs = null;
  deleted = null;
  load(p, true);
  strip();
}
function stop() {
  clearInterval(clockId);
  clockId = null;
}
function strip() {
  const frames = historyFrames(),
    i = frames.indexOf(currentFrame),
    f = currentFrame;
  document.body.classList.add("time");
  $("timeline").innerHTML =
    '<div class="row"><button id="play">' +
    (clockId ? "Ⅱ" : "▶") +
    '</button><button id="earlier">‹</button><input aria-label="Commit" type="range" id="seek" min="0" max="' +
    (frames.length - 1) +
    '" value="' +
    (i < 0 ? frames.length - 1 : i) +
    '"><button id="later">›</button><button id="log">Git ↗</button><button id="endTime">×</button></div><div class="row"><small class="grow">' +
    esc(
      f
        ? [f.label || f.sha.slice(0, 7), f.date, f.author, f.message].join(
            " · ",
          )
        : T("Güncel", "Current"),
    ) +
    "</small><small>" +
    (frameChanges ? diffLabel(frameChanges) : "") +
    "</small></div>";
  $("seek").onchange = (e) => {
    const val = +e.target.value;
    stop();
    showFrame(frames[val]);
    $("seek").focus();
  };
  $("log").insertAdjacentHTML(
    "beforebegin",
    '<button id="speed">' + speed + "×</button>",
  );
  $("speed").onclick = () => {
    const playing = !!clockId;
    stop();
    speed = speed === 2 ? 0.5 : speed * 2;
    strip();
    if (playing) $("play").click();
  };
  if (frameChanges) {
    const d = $("timeline").querySelector("small:last-child");
    d.style.cursor = "pointer";
    d.title = [
      ...frameChanges.added,
      ...frameChanges.removed,
      ...frameChanges.changed,
    ].join("\n");
    d.onclick = () => {
      stop();
      strip();
      compareProjects(unpack(frames[i - 1]), data, f.message);
    };
  }
  $("play").onclick = () => {
    if (clockId) {
      stop();
      strip();
      return;
    }
    let j = i < 0 || i === frames.length - 1 ? 0 : i;
    clockId = setInterval(() => {
      if (++j >= frames.length) {
        stop();
        strip();
      } else showFrame(frames[j]);
    }, 1050 / speed);
    showFrame(frames[j]);
  };
  $("earlier").onclick = () => {
    stop();
    showFrame(frames[Math.max(0, (i < 0 ? frames.length : i) - 1)]);
  };
  $("later").onclick = () => {
    stop();
    showFrame(frames[Math.min(frames.length - 1, i + 1)]);
  };
  $("endTime").onclick = () => {
    stop();
    showFrame(null);
    hideTime();
    fit();
  };
  $("log").onclick = timeMachine;
  fit();
}
function hideTime() {
  stop();
  document.body.classList.remove("time");
  $("timeline").innerHTML = "";
}
function timeMachine() {
  stop();
  const g = projectRoot.git,
    frames = historyFrames(),
    all = [...(g?.branches || []), ...frames.slice().reverse()];
  popup(
    "Time Machine",
    !frames.length
      ? "<p>" +
          T(
            "Git geçmişi için GitHub adresini aç veya proje kökünde aşağıdaki komutu kullan.",
            "Open a GitHub URL or run this command at a Git root to include history.",
          ) +
          '</p><div class="example">repomap . map.html --history 60</div><button data-tool="open">GitHub ↗</button>'
      : "<p>" +
          frames.length +
          T(
            " kayıt · birini seç veya oynat.",
            " snapshots · choose one or play.",
          ) +
          (g.limited
            ? T(" Boyut sınırı nedeniyle kısmi.", " Partial due to limits.")
            : "") +
          '</p><button id="start" class="dark">▶ ' +
          T("Oynat", "Play") +
          '</button><button data-tool="compare">Diff</button><button id="gif">GIF</button><button id="video">WebM</button><p id="renderState"></p>' +
          all
            .map(
              (f, i) =>
                '<button class="full item" data-rev="' +
                i +
                '"><span class="grow">' +
                esc((f.label || f.sha.slice(0, 7)) + " · " + f.message) +
                "</span><small>" +
                esc(f.author) +
                " · " +
                esc(f.date) +
                "</small></button>",
            )
            .join(""),
  );
  if (!frames.length) return;
  $("start").onclick = () => {
    modal.close();
    showFrame(frames[0]);
    $("play").click();
  };
  $("gif").onclick = () => movie(false);
  $("video").onclick = () => movie(true);
  modal.querySelectorAll("[data-rev]").forEach(
    (b) =>
      (b.onclick = () => {
        modal.close();
        showFrame(all[+b.dataset.rev]);
      }),
  );
}
function importOptions() {
  comparePending = false;
  modal.insertAdjacentHTML(
    "beforeend",
    '<h3>GitHub</h3><input id="repoURL" placeholder="https://github.com/owner/repo"><div class="row"><input id="branch" placeholder="Branch / tag"><button class="dark" id="fetchRepo">Import ↗</button></div><p id="status"></p><p>' +
      T(
        "Yalnızca herkese açık depolar. GitHub API sınırlarına tabidir. Tam geçmiş seçenekleri için CLI kullan.",
        "Public repositories only. Subject to GitHub API limits. Use CLI for longer history.",
      ) +
      "</p>" +
      (window.showDirectoryPicker
        ? '<button id="watch">' +
          (watchId
            ? T("İzlemeyi durdur", "Stop watching")
            : T("Canlı klasör izle", "Watch folder")) +
          "</button>"
        : ""),
  );
  $("fetchRepo").onclick = () =>
    importURL($("repoURL").value, $("branch").value);
  if ($("watch")) $("watch").onclick = watchFolder;
}
async function importURL(raw, ref = "") {
  const status = $("status"),
    m = raw
      .trim()
      .replace(/\.git$/, "")
      .match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)(?:\/pull\/(\d+))?\/?$/);
  if (!m || m[1].includes("..")) {
    status.textContent = "https://github.com/owner/repo";
    return;
  }
  const slug = m[1],
    pool = Object.create(null),
    frames = [],
    branches = [],
    repo = {
      name: slug,
      slug,
      files: [],
      skipped: 0,
      git: { pool, frames, branches, head: ref || "HEAD" },
    };
  const api = async (path) => {
    const r = await fetch("https://api.github.com/repos/" + slug + path, {
      credentials: "omit",
    });
    if (!r.ok) throw Error("GitHub " + r.status + " · " + path);
    return r.json();
  };
  let bytes = 0;
  async function read(commit, label = "") {
    const sha = commit.sha,
      meta = commit.commit || {};
    const response = await api("/git/trees/" + sha + "?recursive=1");
    if (response.truncated) repo.git.limited = true;
    let size = 0;
    const tree = [],
      queue = [];
    for (const x of response.tree) {
      if (
        x.type !== "blob" ||
        x.mode === "120000" ||
        !/\.(rs|[jt]sx?|mjs|py)$/.test(x.path) ||
        /(^|\/)(\.|(?:target|node_modules|dist|build|vendor|venv|coverage)\/)/.test(
          x.path,
        )
      )
        continue;
      if (
        x.size > 262144 ||
        size + x.size > 12582912 ||
        tree.length >= 1500 ||
        (!(x.sha in pool) && bytes + x.size > 33554432)
      ) {
        repo.git.limited = true;
        repo.skipped++;
        continue;
      }
      size += x.size;
      tree.push([x.path, x.sha]);
      if (!(x.sha in pool)) {
        pool[x.sha] = null;
        queue.push(x);
        bytes += x.size;
      }
    }
    const worker = async () => {
      while (queue.length) {
        if (!status.isConnected || !modal.open) throw Error("Cancelled");
        const x = queue.pop();
        status.textContent = sha.slice(0, 7) + " · " + queue.length + " …";
        const r = await fetch(
          "https://raw.githubusercontent.com/" +
            slug +
            "/" +
            sha +
            "/" +
            x.path.split("/").map(encodeURIComponent).join("/"),
          { credentials: "omit" },
        );
        if (!r.ok) throw Error("GitHub raw " + r.status + " " + x.path);
        pool[x.sha] = await r.text();
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    return {
      sha,
      tree,
      label,
      date: meta.author?.date?.slice(0, 10) || "",
      author: meta.author?.name || "",
      message: meta.message?.split("\n")[0] || "",
    };
  }
  try {
    status.textContent = "GitHub …";
    if (m[2]) {
      const pr = await api("/pulls/" + m[2]),
        diff = await api("/compare/" + pr.base.sha + "..." + pr.head.sha);
      let ancestor = diff.merge_base_commit.sha;
      if (pr.merged && ancestor === pr.head.sha) {
        const commits = await api("/pulls/" + m[2] + "/commits");
        ancestor = commits[0].parents[0].sha;
      }
      const head = await read(
        await api("/commits/" + pr.head.sha),
        pr.head.ref,
      );
      repo.git.base = await read(
        await api("/commits/" + ancestor),
        pr.base.ref,
      );
      repo.git.head = pr.head.ref;
      frames.push(repo.git.base, head);
    } else {
      const commits = await api(
        "/commits?per_page=6" + (ref ? "&sha=" + encodeURIComponent(ref) : ""),
      );
      for (const c of commits) frames.unshift(await read(c));
    }
    repo.files = unpack(frames.at(-1), repo).files;
    if (!repo.files.length)
      throw Error(T("Desteklenen kaynak yok", "No supported sources"));
    if (!status.isConnected || !modal.open) return;
    modal.close();
    load(repo);
    if (m[2]) showDiff();
    else if (repo.git.limited) toast(T("Kısmi harita", "Partial map"));
  } catch (e) {
    status.textContent = e.message + " · CLI: repomap " + raw;
  }
}
async function watchFolder() {
  if (watchId) {
    clearInterval(watchId);
    watchId = null;
    modal.close();
    return;
  }
  try {
    const dir = await window.showDirectoryPicker({ mode: "read" });
    modal.close();
    let last = "",
      busy = false;
    async function tick() {
      if (busy) return;
      busy = true;
      try {
        const list = [];
        async function collect(d, p = "") {
          for await (const [n, h] of d.entries()) {
            if (
              n.startsWith(".") ||
              /^(target|build|node_modules|dist|vendor|venv|coverage)$/.test(n)
            )
              continue;
            if (h.kind === "directory") await collect(h, p + n + "/");
            else if (/\.(rs|[jt]sx?|mjs|py)$/.test(n)) {
              const f = await h.getFile();
              list.push([p + n, f]);
            }
          }
        }
        await collect(dir);
        const key = JSON.stringify(
          list.map(([p, f]) => [p, f.size, f.lastModified]),
        );
        if (key !== last) {
          last = key;
          let size = 0;
          const project = { name: dir.name, files: [], skipped: 0 };
          for (const [path, f] of list) {
            if (
              f.size > 262144 ||
              size + f.size > 12582912 ||
              project.files.length >= 1500
            ) {
              project.skipped++;
              continue;
            }
            size += f.size;
            project.files.push({ path, code: await f.text() });
          }
          if (project.files.length && watchId) {
            activeWatch = true;
            load(project);
            activeWatch = false;
          }
        }
      } catch (e) {
        clearInterval(watchId);
        watchId = null;
        toast(e.message);
      } finally {
        busy = false;
      }
    }
    watchId = setInterval(tick, 3000);
    await tick();
  } catch (e) {
    if (e.name !== "AbortError") toast(e.message);
  }
}
