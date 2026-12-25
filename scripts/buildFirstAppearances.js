// Builds firstAppearances.json for a hero from the isFirstAppearance flags
// already in issueCharacters.json.
//
// Usage: node scripts/buildFirstAppearances.js batman

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const hero = process.argv[2];
if (!hero) {
  console.error("Usage: node scripts/buildFirstAppearances.js <data folder>");
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", hero);
const links = JSON.parse(await fs.readFile(path.join(dir, "issueCharacters.json"), "utf-8"));

const found = new Map();
for (const link of links) {
  // Some entries use the misspelled key "isfirstAppearance".
  if (!(link.isFirstAppearance ?? link.isfirstAppearance)) continue;
  found.set(link.characterId, [...(found.get(link.characterId) ?? []), link.issueId]);
}

const rows = [];
for (const [characterId, issueIds] of found) {
  const unique = [...new Set(issueIds)];
  if (unique.length > 1) {
    console.log(`Skipped ${characterId}, flagged in several issues: ${unique.join(", ")}`);
    continue;
  }
  rows.push({ characterId, issue: unique[0] });
}

const out = path.join(dir, "firstAppearances.json");
try {
  // "wx" refuses to overwrite a file you may have edited by hand.
  await fs.writeFile(out, `[\n${rows.map(r => "  " + JSON.stringify(r)).join(",\n")}\n]\n`, { flag: "wx" });
  console.log(`Wrote ${rows.length} first appearances to data/${hero}/firstAppearances.json`);
} catch (err) {
  if (err.code !== "EEXIST") throw err;
  console.error(`data/${hero}/firstAppearances.json already exists. Rename or delete it first.`);
  process.exit(1);
}
