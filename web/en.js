const ui = {
  "Dosyaları aç veya kapat": "Toggle files",
  "Dosya, sembol veya kod ara": "Search files, symbols or code",
  "Kılavuz ve kısayollar": "Guide and shortcuts",
  "Dışa aktar": "Export",
  "Proje aç": "Open project",
  DOSYALAR: "FILES",
  "Haritayı genişlet": "Expand map",
  Uzaklaştır: "Zoom out",
  "Gerçek boyut": "Actual size",
  Yakınlaştır: "Zoom in",
  "Sığdır (F)": "Fit (F)",
  Tema: "Theme",
  Geri: "Back",
  İleri: "Forward",
};
const staticText = [];
for (const el of document.querySelectorAll(
  "header *,#expand,.zoom *,aside .cap",
)) {
  if (el.title && ui[el.title]) staticText.push([el, "title", el.title]);
  for (const node of el.childNodes)
    if (node.nodeType === 3 && ui[node.nodeValue.trim()])
      staticText.push([node, "nodeValue", node.nodeValue.trim()]);
}
function locale() {
  for (const [el, k, s] of staticText) el[k] = english ? ui[s] : s;
}
locale();
$("language").onclick = () => {
  english = !english;
  writePref("english", english);
  locale();
  const path = files[cur].path;
  const m = mode,
    l = layer;
  trail = [];
  tabs = [];
  cursor = -1;
  load(data, true);
  cur = files.find((f) => f.path === path)?.id ?? cur;
  mode = m;
  layer = l;
  graph();
  inspect();
};
const englishDemo = {
  main: [
    "Runs a query against the sample documents.",
    "Keeping input, search and output separate lets the engine work without a terminal.",
  ],
  args: [
    "Skips the program name and joins arguments into a query.",
    "You can search several words without quoting them.",
  ],
  output: [
    "Prints each matching document and its score.",
    "Formatting can change independently of ranking.",
  ],
  query: [
    "Normalizes the query and removes duplicate terms.",
    "Typing the same word twice should not double its weight.",
  ],
  search: [
    "Converts a query into terms, builds an index and ranks matching documents.",
    "One entry point connects indexing and ranking. Scoring can change without changing callers.",
  ],
  index: [
    "Maps every word to the document IDs where it occurs.",
    "Repeating each document ID preserves word frequency.",
  ],
  rank: [
    "Counts occurrences and sorts documents by descending score.",
    "Dropping zero scores removes unrelated documents.",
  ],
  token: [
    "Splits on non-alphanumeric characters and converts terms to lowercase.",
    "Identical processing lets the query rust match Rust! in a document.",
  ],
};
