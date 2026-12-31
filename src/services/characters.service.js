import { prisma } from "../prisma.js";
import {
  compareIssueNumbers,
  findArcs,
  findArcsForCharacters,
  formatIssue,
  issueInclude,
} from "./storyArcs.service.js";

// Issues for one or more characters, in reading order.
//
// Issues come from two places:
//   1. Arcs where the character is a hero. Other roles don't count here,
//      because being in an arc doesn't mean being in every issue of it.
//   2. Per-issue casts in issueCharacters.json, when they exist.
export async function getIssueLinks(ids) {
  const [characters, arcs, castLinks, firsts] = await Promise.all([
    prisma.character.findMany({ where: { id: { in: ids } } }),
    findArcs({ characters: { some: { characterId: { in: ids }, role: "hero" } } }),
    prisma.issueCharacter.findMany({
      where: { characterId: { in: ids } },
      include: { character: true, issue: { include: issueInclude } },
    }),
    prisma.firstAppearance.findMany({ where: { characterId: { in: ids } } }),
  ]);

  const firstIssue = new Map(firsts.map(f => [f.characterId, f.issueId]));
  const links = new Map();
  const add = link => {
    const key = `${link.issueId}|${link.characterId}`;
    const isFirst = firstIssue.has(link.characterId)
      ? firstIssue.get(link.characterId) === link.issueId
      : link.isFirstAppearance;
    links.set(key, { ...link, isFirstAppearance: isFirst });
  };

  for (const arc of arcs) {
    for (const character of characters) {
      if (!arc.cast.heroes.some(h => h.id === character.id)) continue;
      for (const { issueId, issue } of arc.issues) {
        if (links.has(`${issueId}|${character.id}`)) continue;
        add({ issueId, characterId: character.id, role: "main", isFirstAppearance: false, character, issue });
      }
    }
  }

  castLinks.sort((a, b) => {
    const dates = (a.issue.releaseDate ?? Infinity) - (b.issue.releaseDate ?? Infinity);
    return dates || a.issue.seriesId.localeCompare(b.issue.seriesId) || compareIssueNumbers(a.issue, b.issue);
  });
  // Map.set keeps the reading-order position of issues that are already in the list.
  for (const link of castLinks) add({ ...link, issue: formatIssue(link.issue) });

  return [...links.values()];
}

export async function listCharacters() {
  const characters = await prisma.character.findMany({
    include: { publisher: true, arcLinks: { select: { role: true } } },
    orderBy: { name: "asc" },
  });
  return characters.map(({ arcLinks, ...character }) => ({
    ...character,
    isHero: arcLinks.some(link => link.role === "hero"),
    arcCount: arcLinks.length,
  }));
}

export async function getFirstAppearances(id) {
  const first = await prisma.firstAppearance.findUnique({
    where: { characterId: id },
    include: { issue: { include: { series: true } } },
  });
  if (first) return [first.issue];

  // Not in firstAppearances.json, so fall back to the per-issue flags.
  const links = await prisma.issueCharacter.findMany({
    where: { characterId: id, isFirstAppearance: true },
    include: { issue: { include: { series: true } } },
  });
  return links.map(link => link.issue);
}

export async function getCharacter(id) {
  const character = await prisma.character.findUnique({
    where: { id },
    include: { publisher: true, jumpingOff: { orderBy: { order: "asc" } } },
  });
  if (!character) return null;

  // Personas point back at their civilian identity through alterEgoOf.
  const [personas, issueLinks, [firstAppearance = null]] = await Promise.all([
    prisma.character.findMany({ where: { alterEgoOf: id }, orderBy: { name: "asc" } }),
    getIssueLinks([id]),
    getFirstAppearances(id),
  ]);
  const jumpingOff = character.jumpingOff.length ? character.jumpingOff : await startHereArcs(id);

  return { ...character, jumpingOff, issueLinks, personas, firstAppearance };
}

// "start-here" arcs in the same shape as a JumpingOffPoint
async function startHereArcs(id) {
  const arcs = await prisma.storyArc.findMany({
    where: { tier: "start-here", characters: { some: { characterId: id, role: "hero" } } },
    orderBy: { order: "asc" },
  });
  return arcs.map(arc => ({
    id: arc.id,
    storyArcId: arc.id,
    characterId: id,
    title: arc.title,
    blurb: arc.why,
    tier: arc.tier,
    order: arc.order ?? 0,
  }));
}

export async function getJumpingPoints(id) {
  const points = await prisma.jumpingOffPoint.findMany({
    where: { characterId: id },
    orderBy: { order: "asc" },
  });
  return points.length ? points : startHereArcs(id);
}

export async function getSeries(id) {
  const links = await getIssueLinks([id]);
  return [...new Map(links.map(({ issue }) => [issue.series.id, issue.series])).values()];
}

export async function getSupportingCast(id) {
  const [arcs, issueLinks] = await Promise.all([
    findArcs({ characters: { some: { characterId: id, role: "hero" } } }),
    prisma.issueCharacter.findMany({
      where: { role: "supporting", issue: { characterLinks: { some: { characterId: id } } } },
      include: { character: true },
    }),
  ]);
  const cast = [...arcs.flatMap(arc => arc.cast.supporting), ...issueLinks.map(link => link.character)];
  return [...new Map(cast.filter(c => c.id !== id).map(c => [c.id, c])).values()];
}

// Every arc for a character, with the role they play in it.
export async function getStoryArcs(id) {
  const arcs = await findArcsForCharacters([id]);
  return arcs.map(arc => {
    const [group] = Object.entries(arc.cast).find(([, list]) => list.some(c => c.id === id)) ?? [null];
    return { ...arc, castGroup: group };
  });
}

// All identities of one person, in the order they took them on.
// Position comes from the reading order, because release dates are optional.
export async function getRoadmap(id) {
  const civilian = await prisma.character.findUnique({ where: { id } });
  if (!civilian) return null;

  const personas = await prisma.character.findMany({ where: { alterEgoOf: id } });
  const links = await getIssueLinks([id, ...personas.map(p => p.id)]);

  const seen = new Map();
  links.forEach(({ characterId, issue }, index) => {
    const entry = seen.get(characterId) ?? { first: index, last: index, dates: [] };
    entry.last = index;
    if (issue.releaseDate) entry.dates.push(issue.releaseDate);
    seen.set(characterId, entry);
  });

  const position = (character, key, fallback) => seen.get(character.id)?.[key] ?? fallback;
  const roadmap = [civilian, ...personas]
    .sort((a, b) => position(a, "first", Infinity) - position(b, "first", Infinity) || 0)
    .map(character => {
      const dates = (seen.get(character.id)?.dates ?? []).sort((a, b) => a - b);
      return { ...character, firstAppearanceDate: dates[0] ?? null, lastAppearanceDate: dates.at(-1) ?? null };
    });

  const current = roadmap
    .filter(character => seen.has(character.id))
    .sort((a, b) => position(b, "last", -1) - position(a, "last", -1))[0];

  return { civilian, roadmap, currentPersonaId: current?.id ?? null, issues: links };
}

// One event per arc. `position` (1, 2, 3...) is always set.
// `earliestDate` is null when none of the arc's issues have a release date.
export async function getTimeline(id) {
  const requested = await prisma.character.findUnique({ where: { id } });
  if (!requested) return null;

  const civilianId = requested.alterEgoOf ?? requested.id;
  const personas = await prisma.character.findMany({ where: { alterEgoOf: civilianId } });
  const arcs = await findArcsForCharacters([...new Set([id, civilianId, ...personas.map(p => p.id)])]);

  const events = arcs.map(({ issues, cast, teams, creators, ...arc }, index) => {
    const dates = issues.map(link => link.issue.releaseDate).filter(Boolean).sort((a, b) => a - b);
    return { ...arc, position: index + 1, earliestDate: dates[0] ?? null };
  });
  return { civilianId, events };
}
