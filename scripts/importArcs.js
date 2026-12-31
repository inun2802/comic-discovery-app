// Turns arcs.json and firstAppearances.json into database rows.
//
// An issue reference is one of:
//   "action-comics-vol1:866-870"  a range (seriesId:from-to)
//   "action-comics-vol1:775"      one issue (seriesId:number)
//   "bat1-366"                    an id that already exists in issues.json
//
// Existing issues are reused. Missing ones are created as `${seriesId}-${number}`.

const ROLES = {
  heroes: "hero",
  supporting: "supporting",
  villains: "villain",
  minorVillains: "minorVillain",
};
const CREATOR_ROLES = { writers: "writer", artists: "artist" };
const TIERS = ["start-here", "essential", "deeper-cut"];

export function planArcs({ arcs, firstAppearances, characters, series, issues, teams, creators, storyArcs }) {
  const errors = [];
  const characterIds = new Set(characters.map(c => c.id));
  const teamIds = new Set(teams.map(t => t.id));
  const creatorIds = new Set(creators.map(c => c.id));
  const seriesById = new Map(series.map(s => [s.id, s]));
  const issueIds = new Set(issues.map(i => i.id));
  const issueByNumber = new Map(issues.map(i => [`${i.seriesId}:${i.issueNumber}`, i.id]));
  const newIssues = [];

  // The same name under two ids is a duplicate.
  for (const [label, rows, key] of [["character", characters, "name"], ["team", teams, "name"], ["creator", creators, "name"]]) {
    const names = new Map();
    for (const row of rows) {
      const name = `${row.publisherId}|${row[key]}`;
      const first = names.get(name);
      if (first && first !== row.id) {
        errors.push(`${label} "${row[key]}" exists as both "${first}" and "${row.id}": keep one id`);
      }
      names.set(name, first ?? row.id);
    }
  }

  function resolve(ref, where) {
    const split = ref.lastIndexOf(":");
    if (split === -1) {
      if (issueIds.has(ref)) return [ref];
      errors.push(`${where}: no issue with id "${ref}"`);
      return [];
    }

    const seriesId = ref.slice(0, split);
    const number = ref.slice(split + 1);
    if (!seriesById.has(seriesId)) {
      errors.push(`${where}: series "${seriesId}" is not in series.json`);
      return [];
    }

    const range = number.match(/^(\d+)-(\d+)$/);
    const numbers = [];
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (from > to) errors.push(`${where}: range "${ref}" runs backwards`);
      for (let n = from; n <= to; n++) numbers.push(String(n));
    } else {
      if (!number) errors.push(`${where}: "${ref}" has no issue number`);
      numbers.push(number);
    }

    return numbers.map(n => {
      const key = `${seriesId}:${n}`;
      if (!issueByNumber.has(key)) {
        const id = `${seriesId}-${n}`;
        if (issueIds.has(id)) errors.push(`${where}: issue id "${id}" is already used by a different issue`);
        newIssues.push({
          id,
          seriesId,
          issueNumber: n,
          universe: seriesById.get(seriesId).universe ?? "main",
          isKeyIssue: true,
        });
        issueByNumber.set(key, id);
        issueIds.add(id);
      }
      return issueByNumber.get(key);
    });
  }

  const arcIds = new Set();
  const titles = new Map(storyArcs.map(a => [`${a.publisherId}|${a.title}`, a.id]));
  const planned = arcs.map(arc => {
    const where = `arc "${arc.id}"`;
    if (arcIds.has(arc.id)) errors.push(`${where} is listed twice`);
    arcIds.add(arc.id);
    if (!arc.publisherId) errors.push(`${where} has no publisherId`);
    if (!arc.heroes?.length) errors.push(`${where} has no heroes`);
    if (!TIERS.includes(arc.tier)) errors.push(`${where}: tier must be one of ${TIERS.join(", ")}`);

    const title = `${arc.publisherId}|${arc.name}`;
    if (titles.has(title) && titles.get(title) !== arc.id) {
      errors.push(`${where}: "${arc.name}" already exists as arc "${titles.get(title)}"`);
    }
    titles.set(title, arc.id);

    const cast = [];
    for (const [field, role] of Object.entries(ROLES)) {
      for (const characterId of arc[field] ?? []) {
        if (!characterIds.has(characterId)) errors.push(`${where}: character "${characterId}" is not in characters.json`);
        if (cast.some(c => c.characterId === characterId)) errors.push(`${where}: "${characterId}" is listed twice`);
        cast.push({ storyArcId: arc.id, characterId, role, order: cast.length + 1 });
      }
    }

    const teamLinks = (arc.teams ?? []).map(teamId => {
      if (!teamIds.has(teamId)) errors.push(`${where}: team "${teamId}" is not in teams.json`);
      return { storyArcId: arc.id, teamId };
    });

    const credits = [];
    for (const [field, role] of Object.entries(CREATOR_ROLES)) {
      const list = arc.creators?.[field] ?? [];
      if (new Set(list).size !== list.length) errors.push(`${where} lists the same creator twice in ${field}`);
      for (const creatorId of list) {
        if (!creatorIds.has(creatorId)) errors.push(`${where}: creator "${creatorId}" is not in creators.json`);
        credits.push({ storyArcId: arc.id, creatorId, role, order: credits.length + 1 });
      }
    }
    for (const field of Object.keys(arc.creators ?? {})) {
      if (!CREATOR_ROLES[field]) errors.push(`${where}: creators can only have writers and artists, not "${field}"`);
    }

    const ids = (arc.issues ?? []).flatMap(ref => resolve(ref, where));
    if (!ids.length) errors.push(`${where} has no issues`);
    if (new Set(ids).size !== ids.length) errors.push(`${where} lists the same issue twice`);

    return {
      id: arc.id,
      data: {
        title: arc.name,
        publisherId: arc.publisherId,
        why: arc.why ?? null,
        tier: arc.tier,
        order: arc.order ?? null,
      },
      cast,
      teamLinks,
      credits,
      issueLinks: ids.map((issueId, i) => ({ storyArcId: arc.id, issueId, order: i + 1 })),
    };
  });

  const firstByCharacter = new Map();
  for (const { characterId, issue } of firstAppearances) {
    const where = `first appearance of "${characterId}"`;
    if (!characterIds.has(characterId)) errors.push(`${where}: character is not in characters.json`);
    const ids = resolve(issue, where);
    if (ids.length > 1) errors.push(`${where} must be a single issue`);
    if (!ids.length) continue;
    const existing = firstByCharacter.get(characterId);
    if (existing && existing !== ids[0]) {
      errors.push(`${where} is set to both "${existing}" and "${ids[0]}"`);
    }
    firstByCharacter.set(characterId, ids[0]);
  }

  const inArcs = new Set(planned.flatMap(a => a.cast.map(c => c.characterId)));
  return {
    errors: [...new Set(errors)],
    arcs: planned,
    newIssues,
    firstAppearances: [...firstByCharacter].map(([characterId, issueId]) => ({ characterId, issueId })),
    missingFirst: [...inArcs].filter(id => !firstByCharacter.has(id)),
  };
}

export async function importArcs(prisma, plan) {
  await prisma.issue.createMany({ data: plan.newIssues, skipDuplicates: true });

  for (const arc of plan.arcs) {
    const storyArcId = arc.id;
    // Links are rebuilt each time, so removing something from the JSON removes it here too.
    await prisma.$transaction([
      prisma.storyArc.upsert({
        where: { id: storyArcId },
        update: arc.data,
        create: { id: storyArcId, ...arc.data },
      }),
      prisma.storyArcIssue.deleteMany({ where: { storyArcId } }),
      prisma.storyArcCharacter.deleteMany({ where: { storyArcId } }),
      prisma.storyArcTeam.deleteMany({ where: { storyArcId } }),
      prisma.storyArcCreator.deleteMany({ where: { storyArcId } }),
      prisma.storyArcIssue.createMany({ data: arc.issueLinks }),
      prisma.storyArcCharacter.createMany({ data: arc.cast }),
      prisma.storyArcTeam.createMany({ data: arc.teamLinks }),
      prisma.storyArcCreator.createMany({ data: arc.credits }),
    ]);
  }

  await prisma.$transaction([
    prisma.firstAppearance.deleteMany(),
    prisma.firstAppearance.createMany({ data: plan.firstAppearances }),
  ]);
}
