const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const source = readFileSync(require.resolve("../web/model.js"), "utf8");
function graph(entries) {
  const env = {
    project: { files: entries.map(([path, code]) => ({ path, code })) },
  };
  return JSON.parse(
    vm.runInNewContext(
      source +
        "\nconst files=indexFiles(project); JSON.stringify({files,paths:[...walk(0)],impact:[...walk(files.length-1,true)]})",
      env,
    ),
  );
}
test("TypeScript paths, cycles and reverse impact", () => {
  const g = graph([
    ["src/a.ts", "import {b} from './b'"],
    ["src/b.ts", "import './a'\nimport './lib'"],
    ["src/lib/index.ts", "export const x=1"],
  ]);
  assert.deepEqual(g.paths[2], [2, [0, 1, 2]]);
  assert.equal(g.impact.length, 3);
});
test("Python relative import", () => {
  const g = graph([
    ["app/main.py", "from .util import read"],
    ["app/util.py", "def read(): pass"],
  ]);
  assert.equal(g.files[0].out[0].to, 1);
});
test("Rust declarations and imports stay separate", () => {
  const g = graph([
    ["main.rs", "mod part;\nuse crate::part;\nfn main(){part::run()}"],
    ["part.rs", "pub fn run(){}"],
  ]);
  assert.equal(g.files[0].mods.length, 1);
  assert.equal(g.files[0].out.length, 1);
  assert.equal(g.files[0].out[0].refs[0].line, 3);
});
