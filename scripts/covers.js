// Makes a covers folder for every series in your arcs, then lists what's missing.
// Usage: node scripts/covers.js

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
const coversDir = path.join(root, "covers");
const IMAGE = /\.(jpe?g|png|webp)$/i;

const wanted = new Map(); // series id -> Set of issue numbers
for (const entry of await fs.readdir(dataDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  let arcs;
  try {
    arcs = JSON.parse(await fs.readFile(path.join(dataDir, entry.name, "arcs.json"), "utf-8"));
  } catch (err) {
    if (err.code === "ENOENT") continue;
    throw new Error(`${entry.name}/arcs.json: ${err.message}`);
  }
  for (const ref of arcs.flatMap(arc => arc.issues)) {
    const split = ref.lastIndexOf(":");
    if (split === -1) continue; // a plain issue id has no series in it
    const series = ref.slice(0, split);
    const number = ref.slice(split + 1);
    const range = number.match(/^(\d+)-(\d+)$/);
    if (!wanted.has(series)) wanted.set(series, new Set());
    if (range) for (let n = +range[1]; n <= +range[2]; n++) wanted.get(series).add(String(n));
    else wanted.get(series).add(number);
  }
}

let total = 0, have = 0;
for (const [series, numbers] of [...wanted].sort(([a], [b]) => a.localeCompare(b))) {
  const dir = path.join(coversDir, series);
  await fs.mkdir(dir, { recursive: true });
  const files = (await fs.readdir(dir)).filter(f => IMAGE.test(f)).map(f => f.replace(IMAGE, ""));
  const missing = [...numbers].filter(n => !files.includes(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const unknown = files.filter(f => !numbers.has(f));
  total += numbers.size;
  have += numbers.size - missing.length;
  console.log(missing.length ? `${series}: missing ${missing.join(", ")}` : `${series}: done`);
  if (unknown.length) console.log(`  Not used by any arc, check the names: ${unknown.join(", ")}`);
}
console.log(`\n${have} of ${total} covers found.`);
