import { prisma } from "../prisma.js";

export async function getAllCharacters(req, res) {
  try {
    const characters = await prisma.character.findMany({
      include: {
        publisher: true,
      },
    });
    res.json(characters);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterById(req, res) {
  try {
    const character = await prisma.character.findUnique({
      where: { id: req.params.id },
      include: {
        publisher: true,
        jumpingOff: {
          orderBy: { order: "asc" },
        },
        issueLinks: {
          include: {
            issue: {
              include: {
                series: true,
              },
            },
          },
        },
      },
    });

    if (!character) {
      return res.status(404).json({ error: "Character not found" });
    }

    // If this character is a civilian/base identity, other personas point
    // back at it via alterEgoOf. Surface those so the frontend can render
    // the persona dropdown (Robin -> Nightwing -> Batman -> Agent 37, etc.)
    const personas = await prisma.character.findMany({
      where: { alterEgoOf: character.id },
      orderBy: { name: "asc" },
    });

    res.json({ ...character, personas });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterJumpingPoints(req, res) {
  try {
    const points = await prisma.jumpingOffPoint.findMany({
      where: {
        characterId: req.params.id,
      },
      orderBy: {
        order: "asc",
      },
    });

    res.json(points);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterIssues(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
      },
      include: {
        issue: {
          include: {
            series: true,
            characterLinks: {
              where: { isFirstAppearance: true },
              include: { character: true },
            },
            creatorLinks: {
              include: { creator: true },
            },
          },
        },
      },
      orderBy: {
        issue: {
          releaseDate: "asc",
        },
      },
    });

    res.json(links);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function createCharacter(req, res) {
  try {
    const { id, name, description, publisherId } = req.body;

    if (!id || !name || !publisherId) {
      return res.status(400).json({
        error: "id, name, and publisherId are required",
      });
    }

    const character = await prisma.character.create({
      data: {
        id,
        name,
        description: description || null,
        publisherId,
        updatedAt: new Date(),
      },
    });

    res.status(201).json(character);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterSeries(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
      },
      include: {
        issue: {
          include: {
            series: true,
          },
        },
      },
    });

    const uniqueSeriesMap = new Map();

    for (const link of links) {
      const series = link.issue?.series;
      if (series && !uniqueSeriesMap.has(series.id)) {
        uniqueSeriesMap.set(series.id, series);
      }
    }

    res.json(Array.from(uniqueSeriesMap.values()));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterKeyIssues(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
        issue: {
          isKeyIssue: true,
        },
      },
      include: {
        issue: {
          include: {
            series: true,
          },
        },
      },
    });

    const issues = links.map((link) => link.issue);

    res.json(issues);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterFirstAppearances(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
        isFirstAppearance: true,
      },
      include: {
        issue: {
          include: {
            series: true,
          },
        },
      },
    });

    const issues = links.map((link) => link.issue);

    res.json(issues);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterMajorCrossovers(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
        issue: {
          isMajorCrossover: true,
        },
      },
      include: {
        issue: {
          include: {
            series: true,
          },
        },
      },
      orderBy: {
        issue: {
          releaseDate: "asc",
        },
      },
    });

    const issues = links.map((link) => link.issue);

    res.json(issues);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterSupportingCast(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: {
        characterId: req.params.id,
      },
      include: {
        issue: {
          include: {
            characterLinks: {
              include: {
                character: true,
              },
            },
          },
        },
      },
    });

    const supportingMap = new Map();

    for (const link of links) {
      const characterLinks = link.issue?.characterLinks || [];

      for (const relatedLink of characterLinks) {
        const relatedCharacter = relatedLink.character;

        if (!relatedCharacter) continue;
        if (relatedCharacter.id === req.params.id) continue;
        if (relatedLink.role !== "supporting") continue;

        if (!supportingMap.has(relatedCharacter.id)) {
          supportingMap.set(relatedCharacter.id, relatedCharacter);
        }
      }
    }

    res.json(Array.from(supportingMap.values()));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterStoryArcs(req, res) {
  try {
    const links = await prisma.issueCharacter.findMany({
      where: { characterId: req.params.id },
      include: {
        issue: {
          include: {
            storyArcLinks: {
              include: {
                storyArc: {
                  include: {
                    issues: {
                      orderBy: { order: "asc" },
                      take: 1,
                      include: {
                        issue: { select: { releaseDate: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const arcMap = new Map();
    for (const link of links) {
      const arcLinks = link.issue?.storyArcLinks || [];
      for (const arcLink of arcLinks) {
        if (!arcMap.has(arcLink.storyArc.id)) {
          arcMap.set(arcLink.storyArc.id, arcLink.storyArc);
        }
      }
    }

    const arcs = Array.from(arcMap.values()).sort((a, b) => {
      const dateA = a.issues?.[0]?.issue?.releaseDate ?? '9999';
      const dateB = b.issues?.[0]?.issue?.releaseDate ?? '9999';
      return new Date(dateA) - new Date(dateB);
    });

    res.json(arcs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

// Given a civilian/base identity (e.g. "dick-grayson"), returns:
//  - roadmap: every persona tied to this character (Robin, Nightwing,
//    Batman, Agent 37, ...) ordered by when each one first appeared,
//    plus which persona is "current" (most recent issue appearance)
//  - issues: every issue featuring ANY of those personas, combined and
//    sorted chronologically, so the civilian page shows one continuous
//    timeline regardless of which identity was worn at the time
//
// A persona's own page should keep using GET /characters/:id/issues
// instead, since that already scopes to a single characterId.
export async function getCharacterRoadmap(req, res) {
  try {
    const civilianId = req.params.id;

    const civilian = await prisma.character.findUnique({
      where: { id: civilianId },
    });

    if (!civilian) {
      return res.status(404).json({ error: "Character not found" });
    }

    const personas = await prisma.character.findMany({
      where: { alterEgoOf: civilianId },
    });

    const allIds = [civilianId, ...personas.map((p) => p.id)];

    const links = await prisma.issueCharacter.findMany({
      where: { characterId: { in: allIds } },
      include: {
        character: true,
        issue: {
          include: {
            series: true,
            creatorLinks: { include: { creator: true } },
          },
        },
      },
      orderBy: {
        issue: { releaseDate: "asc" },
      },
    });

    // Track each persona's earliest and latest issue date so we can both
    // order the roadmap (earliest = when they became that identity) and
    // determine the current persona (latest = most recent appearance).
    const firstSeen = new Map();
    const lastSeen = new Map();

    for (const link of links) {
      const id = link.characterId;
      const date = link.issue?.releaseDate;
      if (!date) continue;

      if (!firstSeen.has(id) || date < firstSeen.get(id)) {
        firstSeen.set(id, date);
      }
      if (!lastSeen.has(id) || date > lastSeen.get(id)) {
        lastSeen.set(id, date);
      }
    }

    const roadmapEntries = [civilian, ...personas].map((character) => ({
      ...character,
      firstAppearanceDate: firstSeen.get(character.id) || null,
      lastAppearanceDate: lastSeen.get(character.id) || null,
    }));

    roadmapEntries.sort((a, b) => {
      if (!a.firstAppearanceDate) return 1;
      if (!b.firstAppearanceDate) return -1;
      return new Date(a.firstAppearanceDate) - new Date(b.firstAppearanceDate);
    });

    const currentPersona = roadmapEntries.reduce((latest, entry) => {
      if (!entry.lastAppearanceDate) return latest;
      if (!latest || entry.lastAppearanceDate > latest.lastAppearanceDate) {
        return entry;
      }
      return latest;
    }, null);

    res.json({
      civilian,
      roadmap: roadmapEntries,
      currentPersonaId: currentPersona?.id ?? null,
      issues: links,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

// Builds the data for the timeline feature: given a character (civilian
// or persona), resolves the full alterEgo group, then finds every
// StoryArc that touches ANY issue any of those personas appeared in.
// Each arc becomes one "event" dot on the timeline, positioned by its
// earliest issue's releaseDate.
//
// Clicking a dot on the frontend should hit GET /story-arcs/:id, which
// already returns the ordered issue list for that arc -- that's the
// "comic bin" panel that opens on click. This endpoint only supplies
// the dots themselves.
export async function getCharacterTimeline(req, res) {
  try {
    const requestedId = req.params.id;

    const requested = await prisma.character.findUnique({
      where: { id: requestedId },
    });

    if (!requested) {
      return res.status(404).json({ error: "Character not found" });
    }

    // Resolve the group: if this character is itself a persona
    // (has alterEgoOf set), the civilian anchor is whatever it points
    // to; otherwise this character IS the civilian anchor.
    const civilianId = requested.alterEgoOf ?? requested.id;

    const personas = await prisma.character.findMany({
      where: { alterEgoOf: civilianId },
    });

    const allIds = [civilianId, ...personas.map((p) => p.id)];

    const characterLinks = await prisma.issueCharacter.findMany({
      where: { characterId: { in: allIds } },
      select: { issueId: true },
    });
    const issueIds = [...new Set(characterLinks.map((l) => l.issueId))];

    if (issueIds.length === 0) {
      return res.json({ civilianId, events: [] });
    }

    const arcLinks = await prisma.storyArcIssue.findMany({
      where: { issueId: { in: issueIds } },
      include: {
        storyArc: true,
        issue: { select: { releaseDate: true } },
      },
    });

    // Group by storyArc, tracking the earliest touching issue's date
    // and how many of this character's issues fall inside the arc.
    const arcMap = new Map();
    for (const link of arcLinks) {
      const arc = link.storyArc;
      const date = link.issue?.releaseDate;
      if (!arcMap.has(arc.id)) {
        arcMap.set(arc.id, { ...arc, earliestDate: date, issueCount: 0 });
      }
      const entry = arcMap.get(arc.id);
      entry.issueCount += 1;
      if (date && (!entry.earliestDate || date < entry.earliestDate)) {
        entry.earliestDate = date;
      }
    }

    const events = [...arcMap.values()].sort(
      (a, b) => new Date(a.earliestDate) - new Date(b.earliestDate)
    );

    res.json({ civilianId, events });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}