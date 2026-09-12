// Run this from your comic-discovery-api root: node validate-data.js
// Checks every cross-file reference in your data/ directory against the
// records it's supposed to point at, and reports every broken link in
// one pass -- instead of discovering them one Prisma crash at a time.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');

function readJson(filename) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, filename), 'utf8'));
  } catch {
    return [];
  }
}

function readJsonFromDirs(filename) {
  let results = [];
  try {
    results = results.concat(readJson(filename));
  } catch {}
  const entries = fs.readdirSync(dataDir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const p = path.join(dataDir, e.name, filename);
    if (fs.existsSync(p)) {
      try {
        results = results.concat(JSON.parse(fs.readFileSync(p, 'utf8')));
      } catch (err) {
        console.log(`  [PARSE ERROR] ${path.join(e.name, filename)}: ${err.message}`);
      }
    }
  }
  return results;
}

const publishers = readJson('publishers.json');
const characters = readJson('characters.json');
const series = readJson('series.json');
const issues = readJsonFromDirs('issues.json');
const issueCharacters = readJsonFromDirs('issueCharacters.json');
const storyArcs = readJsonFromDirs('storyArcs.json');
const storyArcIssues = readJsonFromDirs('storyArcIssues.json');
const teams = readJsonFromDirs('teams.json');
const teamMembers = readJsonFromDirs('teamMembers.json');
const issueTeams = readJsonFromDirs('issueTeams.json');

const publisherIds = new Set(publishers.map(p => p.id));
const characterIds = new Set(characters.map(c => c.id));
const seriesIds = new Set(series.map(s => s.id));
const issueIds = new Set(issues.map(i => i.id));
const storyArcIds = new Set(storyArcs.map(a => a.id));
const teamIds = new Set(teams.map(t => t.id));

let problems = 0;

function report(label, count, sampleFn) {
  if (count === 0) return;
  problems += count;
  console.log(`\n[${label}] ${count} problem(s):`);
  sampleFn();
}

// --- duplicate id checks ---
function findDupeIds(list, label) {
  const seen = new Map();
  const dupes = [];
  for (const item of list) {
    if (seen.has(item.id)) dupes.push({ id: item.id, name: item.name || item.title });
    else seen.set(item.id, true);
  }
  report(`Duplicate ${label} ids`, dupes.length, () => {
    dupes.slice(0, 20).forEach(d => console.log(`  id="${d.id}" name/title="${d.name}"`));
    if (dupes.length > 20) console.log(`  ...and ${dupes.length - 20} more`);
  });
}
findDupeIds(characters, 'character');
findDupeIds(series, 'series');
findDupeIds(issues, 'issue');
findDupeIds(storyArcs, 'storyArc');

// --- duplicate (publisherId, name/title) checks -- still a real constraint on Character ---
function findDupeNamePairs(list, label) {
  const seen = new Map();
  const dupes = [];
  for (const item of list) {
    const key = `${item.publisherId}::${item.name}`;
    if (seen.has(key)) dupes.push({ key, id1: seen.get(key), id2: item.id });
    else seen.set(key, item.id);
  }
  report(`Duplicate ${label} (publisherId, name) pairs`, dupes.length, () => {
    dupes.slice(0, 20).forEach(d => console.log(`  ${d.key} -> ids "${d.id1}" and "${d.id2}"`));
  });
}
findDupeNamePairs(characters, 'character');

// --- foreign key checks ---
function checkRefs(list, field, targetSet, targetLabel, contextFields) {
  const bad = list.filter(item => item[field] && !targetSet.has(item[field]));
  report(`Missing ${targetLabel} referenced via "${field}"`, bad.length, () => {
    bad.slice(0, 30).forEach(item => {
      const ctx = contextFields.map(f => `${f}="${item[f]}"`).join(', ');
      console.log(`  ${ctx}, ${field}="${item[field]}"`);
    });
    if (bad.length > 30) console.log(`  ...and ${bad.length - 30} more`);
  });
}

checkRefs(characters, 'publisherId', publisherIds, 'publisher', ['id']);
checkRefs(series, 'publisherId', publisherIds, 'publisher', ['id']);
checkRefs(issues, 'seriesId', seriesIds, 'series', ['id']);
checkRefs(issueCharacters, 'issueId', issueIds, 'issue', ['characterId']);
checkRefs(issueCharacters, 'characterId', characterIds, 'character', ['issueId']);
checkRefs(storyArcs, 'publisherId', publisherIds, 'publisher', ['id']);
checkRefs(storyArcIssues, 'storyArcId', storyArcIds, 'storyArc', ['issueId']);
checkRefs(storyArcIssues, 'issueId', issueIds, 'issue', ['storyArcId']);
checkRefs(issueTeams, 'issueId', issueIds, 'issue', ['teamId']);
checkRefs(issueTeams, 'teamId', teamIds, 'team', ['issueId']);
checkRefs(teamMembers, 'teamId', teamIds, 'team', ['characterId']);
checkRefs(teamMembers, 'characterId', characterIds, 'character', ['teamId']);

// --- alterEgoOf self-references ---
const badAlterEgo = characters.filter(c => c.alterEgoOf && !characterIds.has(c.alterEgoOf));
report('Character.alterEgoOf pointing at a nonexistent character', badAlterEgo.length, () => {
  badAlterEgo.forEach(c => console.log(`  id="${c.id}" alterEgoOf="${c.alterEgoOf}"`));
});

console.log(`\n${'='.repeat(50)}`);
if (problems === 0) {
  console.log('No broken references found. Safe to run import:data.');
} else {
  console.log(`${problems} total problem(s) found above. Fix these before importing.`);
}