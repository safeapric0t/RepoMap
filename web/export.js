// Render a dependency diagram without embedding source text or DOM markup.
function diagram(fs, positions, title, change) {
  const { pos, w, h } = positions;
  let paths = "",
    nodes = "";
  for (const [i, p] of pos) {
    const f = fs[i];
    for (const e of f.out) {
      const end = pos.get(e.to);
      if (!end) continue;
      const x = p.x + 89,
        y = p.y + 80,
        u = end.x + 89,
        v = end.y;
      paths +=
        '<path d="M' +
        x +
        " " +
        y +
        " C" +
        x +
        " " +
        (y + 35) +
        " " +
        u +
        " " +
        (v - 35) +
        " " +
        u +
        " " +
        v +
        '" fill="none" stroke="#7c928a" stroke-width="2" marker-end="url(#arrow)"/>';
    }
    const color = change?.added.includes(f.path)
      ? "#18895d"
      : change?.changed.includes(f.path)
        ? "#e67a43"
        : "#99aca6";
    nodes +=
      '<g transform="translate(' +
      p.x +
      " " +
      p.y +
      ')"><rect width="178" height="80" rx="10" fill="white" stroke="' +
      color +
      '" stroke-width="2"/><text x="12" y="33" font-size="14" font-weight="bold">' +
      esc(f.name.slice(0, 19)) +
      '</text><text x="12" y="57" font-size="12">' +
      f.lines.length +
      " LOC · " +
      f.out.length +
      " deps</text></g>";
  }
  const minX = Math.min(0, ...[...pos.values()].map((p) => p.x)),
    minY = Math.min(0, ...[...pos.values()].map((p) => p.y));
  const width =
      Math.max(480, w, ...[...pos.values()].map((p) => p.x + 178)) - minX + 56,
    height =
      Math.max(h, ...[...pos.values()].map((p) => p.y + 80)) - minY + 118;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" width="' +
    width +
    '" height="' +
    height +
    '" font-family="monospace" fill="#20312b"><defs><marker id="arrow" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#7c928a"/></marker></defs><rect width="100%" height="100%" fill="#f4f8f6"/><text x="26" y="38" font-size="15">RepoMap / ' +
    esc(title.slice(0, Math.floor(width / 10) - 16)) +
    '</text><g transform="translate(' +
    (28 - minX) +
    " " +
    (75 - minY) +
    ')">' +
    paths +
    nodes +
    "</g></svg>"
  );
}
async function paint(svg, c) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    const ctx = c.getContext("2d"),
      s = Math.min(c.width / img.width, c.height / img.height);
    ctx.fillStyle = "#f4f8f6";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(
      img,
      (c.width - img.width * s) / 2,
      (c.height - img.height * s) / 2,
      img.width * s,
      img.height * s,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
function extraExports() {
  modal.insertAdjacentHTML(
    "beforeend",
    '<button class="full" id="svg">SVG · README</button><button class="full" id="png">PNG</button><button class="full" id="embed">HTML iframe / Markdown</button>',
  );
  const svg = diagram(files, scene, data.name);
  $("svg").onclick = () => download("svg", svg, "image/svg+xml");
  $("png").onclick = async () => {
    const c = document.createElement("canvas");
    c.width = 1920;
    c.height = 1080;
    await paint(svg, c);
    c.toBlob((b) => download("png", b, "image/png"));
  };
  $("embed").onclick = () =>
    popup(
      "Embed",
      "<p>" +
        T(
          "SVG ve HTML dosyalarını kendi sitende barındır. HTML kaynak ve geçmiş içerir.",
          "Host the SVG and HTML yourself. HTML contains source and history.",
        ) +
        '</p><div class="example">![RepoMap](./repomap.svg)\n\n&lt;iframe src="./repomap.html" sandbox="allow-scripts allow-downloads" width="100%" height="720"&gt;&lt;/iframe&gt;</div>',
    );
}
// Indexed 3-3-2 GIF palette. Clear LZW dictionary before each code-width boundary.
function gifWriter(w, h) {
  const bytes = [],
    put = (...v) => bytes.push(...v),
    word = (n) => put(n & 255, n >> 8);
  put(...new TextEncoder().encode("GIF89a"));
  word(w);
  word(h);
  put(247, 0, 0);
  for (let i = 0; i < 256; i++)
    put(((i >> 5) * 255) / 7, (((i >> 2) & 7) * 255) / 7, (i & 3) * 85);
  put(33, 255, 11, ...new TextEncoder().encode("NETSCAPE2.0"), 3, 1, 0, 0, 0);
  const parts = [new Uint8Array(bytes)];
  return {
    add(c) {
      const pixels = c.getContext("2d").getImageData(0, 0, w, h).data;
      bytes.length = 0;
      put(33, 249, 4, 0, 90, 0, 0, 0, 44, 0, 0, 0, 0);
      word(w);
      word(h);
      put(0, 8);
      let bits = 0,
        n = 0;
      const block = [];
      function byte(x) {
        block.push(x & 255);
        if (block.length === 255) {
          put(255, ...block);
          block.length = 0;
        }
      }
      function code(x) {
        bits |= x << n;
        n += 9;
        while (n >= 8) {
          byte(bits);
          bits >>= 8;
          n -= 8;
        }
      }
      for (let i = 0; i < pixels.length; i += 4) {
        if (i % 960 === 0) code(256);
        code(
          (pixels[i] & 224) |
            ((pixels[i + 1] >> 3) & 28) |
            (pixels[i + 2] >> 6),
        );
      }
      code(257);
      if (n) byte(bits);
      if (block.length) put(block.length, ...block);
      put(0);
      parts.push(new Uint8Array(bytes));
    },
    finish() {
      return new Blob([...parts, new Uint8Array([59])], { type: "image/gif" });
    },
  };
}
async function movie(video) {
  const state = $("renderState"),
    c = document.createElement("canvas"),
    all = historyFrames();
  const frames =
    all.length > 48
      ? Array.from(
          { length: 48 },
          (_, i) => all[Math.round((i * (all.length - 1)) / 47)],
        )
      : all;
  c.width = video ? 1280 : 640;
  c.height = video ? 720 : 360;
  const gif = gifWriter(c.width, c.height),
    chunks = [];
  let rec;
  try {
    if (video) {
      rec = new VideoEncoder({
        output: (chunk) => {
          const buf = new Uint8Array(chunk.byteLength);
          chunk.copyTo(buf);
          chunks.push(buf);
        },
        error: (e) => (state.textContent = e.message),
      });
      rec.configure({
        codec: "vp8",
        width: c.width,
        height: c.height,
        bitrate: 2500000,
        framerate: 1,
      });
    }
    let prev;
    for (let i = 0; i < frames.length; i++) {
      if (!modal.open || !state.isConnected) {
        rec?.close();
        return;
      }
      const f = frames[i],
        p = unpack(f),
        subset = indexFiles(p).slice(0, 30);
      if (!subset.length) continue;
      const positions = layout(
        subset,
        subset.flatMap((x) => x.out.filter((e) => e.to < subset.length)),
      );
      state.textContent = i + 1 + " / " + frames.length;
      await paint(
        diagram(
          subset,
          positions,
          f.sha.slice(0, 7) + " " + f.message,
          prev && delta(prev, p),
        ),
        c,
      );
      prev = p;
      if (video) {
        const frame = new VideoFrame(c, {
          timestamp: i * 1000000,
          duration: 1000000,
        });
        rec.encode(frame, { keyFrame: true });
        frame.close();
        await rec.flush();
      } else gif.add(c);
    }
    if (video) {
      rec.close();
      if (!chunks.length) throw Error("No video frames");
      download("webm", webm(chunks, c.width, c.height), "video/webm");
    } else download("gif", gif.finish(), "image/gif");
    state.textContent = "✓";
  } catch (e) {
    if (rec && rec.state !== "closed") rec.close();
    state.textContent = e.message;
  }
}
// One VP8 keyframe per second. Each cluster has an absolute millisecond timestamp.
function webm(chunks, w, h) {
  const uint = (n) => {
    const v = [];
    do {
      v.unshift(n & 255);
      n = Math.floor(n / 256);
    } while (n);
    return new Uint8Array(v);
  };
  const str = (s) => new TextEncoder().encode(s);
  const el = (id, ...parts) => {
    const content = new Blob(
      parts.map((p) =>
        typeof p === "number" ? uint(p) : typeof p === "string" ? str(p) : p,
      ),
    );
    if (content.size >= 0xfffffffe / 16) throw Error("WebM size limit");
    return new Blob([uint(id), uint(0x10000000 + content.size), content]);
  };
  const header = el(
    0x1a45dfa3,
    el(0x4286, 1),
    el(0x42f7, 1),
    el(0x42f2, 4),
    el(0x42f3, 8),
    el(0x4282, "webm"),
    el(0x4287, 2),
    el(0x4285, 2),
  );
  const duration = new DataView(new ArrayBuffer(8));
  duration.setFloat64(0, chunks.length * 1000);
  const info = el(
    0x1549a966,
    el(0x2ad7b1, 1000000),
    el(0x4d80, "RepoMap"),
    el(0x5741, "RepoMap"),
    el(0x4489, duration),
  );
  const tracks = el(
    0x1654ae6b,
    el(
      0xae,
      el(0xd7, 1),
      el(0x73c5, 1),
      el(0x83, 1),
      el(0x86, "V_VP8"),
      el(0x23e383, 1000000000),
      el(0xe0, el(0xb0, w), el(0xba, h)),
    ),
  );
  const clusters = chunks.map((chunk, i) =>
    el(
      0x1f43b675,
      el(0xe7, i * 1000),
      el(0xa3, new Uint8Array([129, 0, 0, 128]), chunk),
    ),
  );
  return new Blob([header, el(0x18538067, info, tracks, ...clusters)], {
    type: "video/webm",
  });
}
