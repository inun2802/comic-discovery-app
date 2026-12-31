import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { prisma } from "../src/prisma.js";
import { planArcs, importArcs } from "./importArcs.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, "..", "data");

async function readJson(filename) {
  const filePath = path.join(dataDir, filename);
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw);
}

async function readJsonOptional(filename) {
  try {
    const filePath = path.join(dataDir, filename);
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function readJsonFromDirs(filename) {
  const entries = await fs.readdir(dataDir, { withFileTypes: true });
  const dirs = entries.filter(e => e.isDirectory()).map(e => e.name);
  
  let results = [];
  
  // read from root data dir first
  try {
    const root = await readJson(filename);
    results = results.concat(root);
  } catch (err) {
    if (err.code !== "ENOENT") throw new Error(`${filename}: ${err.message}`);
  }

  // then read from each character/series subdirectory
  for (const dir of dirs) {
    try {
      const filePath = path.join(dataDir, dir, filename);
      const raw = await fs.readFile(filePath, "utf-8");
      const data = JSON.parse(raw);
      results = results.concat(data);
    } catch (err) {
      // A missing file is fine. A broken one should stop the import.
      if (err.code !== "ENOENT") throw new Error(`${dir}/${filename}: ${err.message}`);
    }
  }

  return results;
}

// Root files win: a subfolder can add new ids but never override existing ones.
function uniqueById(rows) {
  const byId = new Map();
  for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
  return [...byId.values()];
}

async function expandCreatorRuns(runs) {
  const links = [];

  for (const run of runs) {
    const allIssues = await prisma.issue.findMany({
      where: { seriesId: run.seriesId },
      select: { id: true, issueNumber: true },
    });

    const filtered = allIssues.filter(issue => {
      const num = parseInt(issue.issueNumber);
      const from = parseInt(run.fromIssue);
      const to = parseInt(run.toIssue);
      return !isNaN(num) && num >= from && num <= to;
    });

    for (const issue of filtered) {
      links.push({
        issueId: issue.id,
        creatorId: run.creatorId,
        role: run.role,
      });
    }
  }

  return links;
}

async function main() {
  const now = new Date();

  const publishers      = await readJson("publishers.json");
  const characters      = uniqueById(await readJsonFromDirs("characters.json"));
  const series          = uniqueById(await readJsonFromDirs("series.json"));
  const issues           = await readJsonFromDirs("issues.json");
  const creators        = uniqueById(await readJsonFromDirs("creators.json"));
  const creatorRuns = await readJsonFromDirs("creatorRuns.json");
  const jumpingOffPoints = await readJsonFromDirs("jumpingOffPoints.json");
  const issueCharacters  = await readJsonFromDirs("issueCharacters.json");
  const teams            = await readJsonFromDirs("teams.json");
  const teamMembers      = await readJsonFromDirs("teamMembers.json");
  const issueTeams       = await readJsonFromDirs("issueTeams.json");
  const storyArcs        = await readJsonFromDirs("storyArcs.json");
  const storyArcIssues   = await readJsonFromDirs("storyArcIssues.json");
  const arcs             = await readJsonFromDirs("arcs.json");
  const firstAppearances = await readJsonFromDirs("firstAppearances.json");

  // Check the arc files before touching the database.
  const plan = planArcs({ arcs, firstAppearances, characters, series, issues, teams, creators, storyArcs });
  console.log(`Arcs: ${plan.arcs.length}, new issues: ${plan.newIssues.length}, first appearances: ${plan.firstAppearances.length}`);
  if (plan.missingFirst.length) {
    console.log(`No first appearance yet (${plan.missingFirst.length}): ${plan.missingFirst.join(", ")}`);
  }
  if (plan.errors.length) {
    throw new Error(`Fix these first:\n- ${plan.errors.join("\n- ")}`);
  }
  if (process.argv.includes("--check")) {
    console.log("Check passed. Nothing was imported.");
    return;
  }

  for (const publisher of publishers) {
    await prisma.publisher.upsert({
      where: { name: publisher.name },
      update: { name: publisher.name, updatedAt: now },
      create: { id: publisher.id, name: publisher.name, updatedAt: now },
    });
  }

  for (const character of characters) {
    await prisma.character.upsert({
      where: { id: character.id },
      update: {
        name: character.name,
        description: character.description ?? null,
        alterEgoOf: character.alterEgoOf ?? null,
        publisherId: character.publisherId,
        updatedAt: now
      },
      create: {
        id: character.id,
        name: character.name,
        description: character.description ?? null,
        publisherId: character.publisherId,
        alterEgoOf: character.alterEgoOf ?? null,
        updatedAt: now,
      },
    });
  }

  for (const item of series) {
    try {
      await prisma.series.upsert({
        where: { id: item.id },
        update: {
          title: item.title,
          publisherId: item.publisherId,
          startYear: item.startYear ?? null,
          endYear: item.endYear ?? null,
          issueCount: item.issueCount ?? null,
          universe: item.universe ?? null,
          description: item.description ?? null,
          updatedAt: now,
        },
        create: {
          id: item.id,
          title: item.title,
          publisherId: item.publisherId,
          startYear: item.startYear ?? null,
          endYear: item.endYear ?? null,
          issueCount: item.issueCount ?? null,
          universe: item.universe ?? null,
          description: item.description ?? null,
          updatedAt: now,
        },
      });
    } catch (err) {
      console.error(`Failed on series id="${item.id}" title="${item.title}":`, err.message);
      throw err;
    }
  }

  for (const issue of issues) {
    try {
      await prisma.issue.upsert({
        where: { id: issue.id },
        update: {
          seriesId: issue.seriesId,
          issueNumber: issue.issueNumber ?? null,
          releaseDate: issue.releaseDate ? new Date(issue.releaseDate) : null,
          universe: issue.universe ?? "main",
          isFirstAppearance: issue.isFirstAppearance ?? false,
          isMajorCrossover: issue.isMajorCrossover ?? false,
          isKeyIssue: issue.isKeyIssue ?? false,
          updatedAt: now,
        },
        create: {
          id: issue.id,
          seriesId: issue.seriesId,
          issueNumber: issue.issueNumber ?? null,
          releaseDate: issue.releaseDate ? new Date(issue.releaseDate) : null,
          universe: issue.universe ?? "main",
          isFirstAppearance: issue.isFirstAppearance ?? false,
          isMajorCrossover: issue.isMajorCrossover ?? false,
          isKeyIssue: issue.isKeyIssue ?? false,
          updatedAt: now,
        },
      });
    } catch (err) {
      console.error(`Failed on issue id="${issue.id}" seriesId="${issue.seriesId}":`, err.message);
      throw err;
    }
  }

  for (const point of jumpingOffPoints) {
    await prisma.jumpingOffPoint.upsert({
      where: { id: point.id },
      update: { title: point.title, blurb: point.blurb ?? null, tier: point.tier ?? null, order: point.order ?? 0, updatedAt: now },
      create: {
        id: point.id,
        characterId: point.characterId,
        title: point.title,
        blurb: point.blurb ?? null,
        tier: point.tier ?? null,
        order: point.order ?? 0,
        updatedAt: now,
      },
    });
  }

  for (const link of issueCharacters) {
    try {
      await prisma.issueCharacter.upsert({
        where: { issueId_characterId: { issueId: link.issueId, characterId: link.characterId } },
        update: { role: link.role ?? null, isFirstAppearance: link.isFirstAppearance ?? false },
        create: {
          issueId: link.issueId,
          characterId: link.characterId,
          role: link.role ?? null,
          isFirstAppearance: link.isFirstAppearance ?? false,
        },
      });
  } catch (e) {
      console.error(`Failed on issueId: ${link.issueId}, characterId: ${link.characterId}`);
      throw e;
    }  
  }

  // ── TEAMS ──
  for (const team of teams) {
    await prisma.team.upsert({
      where: { publisherId_name: { publisherId: team.publisherId, name: team.name } },
      update: { description: team.description ?? null, updatedAt: now },
      create: {
        id: team.id,
        name: team.name,
        description: team.description ?? null,
        publisherId: team.publisherId,
        updatedAt: now,
      },
    });
  }

  for (const member of teamMembers) {
    await prisma.teamMember.upsert({
      where: { teamId_characterId: { teamId: member.teamId, characterId: member.characterId } },
      update: {},
      create: { teamId: member.teamId, characterId: member.characterId },
    });
  }

  for (const link of issueTeams) {
    await prisma.issueTeam.upsert({
      where: { issueId_teamId: { issueId: link.issueId, teamId: link.teamId } },
      update: { role: link.role ?? null },
      create: { issueId: link.issueId, teamId: link.teamId, role: link.role ?? null },
    });
  }

  // ── STORY ARCS ──
  for (const arc of storyArcs) {
    await prisma.storyArc.upsert({
      where: { publisherId_title: { publisherId: arc.publisherId, title: arc.title } },
      update: { description: arc.description ?? null, updatedAt: now },
      create: {
        id: arc.id,
        title: arc.title,
        description: arc.description ?? null,
        publisherId: arc.publisherId,
        updatedAt: now,
      },
    });
  }

  for (const link of storyArcIssues) {
    try {
      await prisma.storyArcIssue.upsert({
        where: { storyArcId_issueId: { storyArcId: link.storyArcId, issueId: link.issueId } },
        update: { order: link.order },
        create: {
          storyArcId: link.storyArcId,
          issueId: link.issueId,
          order: link.order,
        },
      });
    } catch (e) {
      console.error(`Failed on storyArcId: ${link.storyArcId}, issueId: ${link.issueId}`);
      throw e;
    }
  }

  // ── CREATORS ──
  for (const creator of creators) {
    await prisma.creator.upsert({
      where: { id: creator.id },
      update: {
        name: creator.name,
        nationality: creator.nationality ?? null,
        birthYear: creator.birthYear ?? null,
        updatedAt: now,
      },
      create: {
        id: creator.id,
        name: creator.name,
        nationality: creator.nationality ?? null,
        birthYear: creator.birthYear ?? null,
        updatedAt: now,
      },
    });
  }

  // ── ARCS + FIRST APPEARANCES ──
  await importArcs(prisma, plan);

  // ── CREATOR RUNS ──
const expandedRuns = await expandCreatorRuns(creatorRuns);
for (const link of expandedRuns) {
  await prisma.issueCreator.upsert({
    where: {
      issueId_creatorId_role: {
        issueId: link.issueId,
        creatorId: link.creatorId,
        role: link.role,
      },
    },
    update: {},
    create: {
      issueId: link.issueId,
      creatorId: link.creatorId,
      role: link.role,
    },
  });
}

  console.log("Import complete.");
}

main()
  .catch((error) => {
    console.error("Import failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });