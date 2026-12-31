import { prisma } from "../prisma.js";

const CAST_GROUPS = {
  hero: "heroes",
  supporting: "supporting",
  villain: "villains",
  minorVillain: "minorVillains",
};
const CREATOR_GROUPS = { writer: "writers", artist: "artists" };

const issueInclude = {
  series: true,
  creatorLinks: { include: { creator: true } },
  firstAppearances: { include: { character: true } },
};

const arcInclude = {
  publisher: true,
  issues: { orderBy: { order: "asc" }, include: { issue: { include: issueInclude } } },
  characters: { orderBy: { order: "asc" }, include: { character: true } },
  teams: { include: { team: true } },
  creators: { orderBy: { order: "asc" }, include: { creator: true } },
};

// Sorts by issue number, so #10 comes after #9.
export function compareIssueNumbers(a, b) {
  return String(a.issueNumber ?? "").localeCompare(String(b.issueNumber ?? ""), undefined, { numeric: true });
}

// The frontend reads first appearances from issue.characterLinks,
// so firstAppearances.json rows are returned in that shape.
export function formatIssue({ firstAppearances, ...issue }) {
  return {
    ...issue,
    characterLinks: firstAppearances.map(({ character }) => ({
      issueId: issue.id,
      characterId: character.id,
      role: null,
      isFirstAppearance: true,
      character,
    })),
  };
}

// ["866", "867", "868", "870"] -> "#866-868, #870"
function formatNumbers(numbers) {
  const runs = [];
  for (const number of numbers) {
    const last = runs.at(-1);
    const follows = last && /^\d+$/.test(number) && Number(number) === Number(last.to) + 1;
    if (follows) last.to = number;
    else runs.push({ from: number, to: number });
  }
  return runs.map(r => (r.from === r.to ? `#${r.from}` : `#${r.from}-${r.to}`)).join(", ");
}

// One line per series, e.g. "Action Comics #844-846, #851"
function summarizeIssues(issueLinks) {
  const bySeries = new Map();
  for (const { issue } of issueLinks) {
    if (!bySeries.has(issue.seriesId)) bySeries.set(issue.seriesId, { title: issue.series.title, issues: [] });
    bySeries.get(issue.seriesId).issues.push(issue);
  }
  return [...bySeries.values()].map(({ title, issues }) => {
    const numbers = issues.sort(compareIssueNumbers).map(i => i.issueNumber).filter(n => n != null);
    return numbers.length ? `${title} ${formatNumbers(numbers)}` : title;
  });
}

function group(links, groups, key) {
  const result = Object.fromEntries(Object.values(groups).map(name => [name, []]));
  for (const link of links) result[groups[link.role]]?.push(link[key]);
  return result;
}

function formatArc({ characters, teams, creators, issues, ...arc }) {
  return {
    ...arc,
    issueSummary: summarizeIssues(issues),
    issueCount: issues.length,
    issues: issues.map(link => ({ ...link, issue: formatIssue(link.issue) })),
    cast: group(characters, CAST_GROUPS, "character"),
    teams: teams.map(link => link.team),
    creators: group(creators, CREATOR_GROUPS, "creator"),
  };
}

const byReadingOrder = [{ order: { sort: "asc", nulls: "last" } }, { title: "asc" }];

export async function findArcs(where = {}) {
  const arcs = await prisma.storyArc.findMany({ where, include: arcInclude, orderBy: byReadingOrder });
  return arcs.map(formatArc);
}

export async function findArcById(id) {
  const arc = await prisma.storyArc.findUnique({ where: { id }, include: arcInclude });
  return arc && formatArc(arc);
}

// Arcs these characters are cast in, plus arcs containing an issue
// they are logged in through issueCharacters.json.
export function findArcsForCharacters(ids) {
  return findArcs({
    OR: [
      { characters: { some: { characterId: { in: ids } } } },
      { issues: { some: { issue: { characterLinks: { some: { characterId: { in: ids } } } } } } },
    ],
  });
}

export { issueInclude };
