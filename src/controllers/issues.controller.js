import { prisma } from "../prisma.js";
import { compareIssueNumbers, findArcs } from "../services/storyArcs.service.js";

export async function createIssue(req, res) {
  try {
    const { id, seriesId, issueNumber, releaseDate, universe, isFirstAppearance, isMajorCrossover, isKeyIssue } = req.body;

    if (!id || !seriesId) {
      return res.status(400).json({
        error: "id and seriesId are required",
      });
    }

    const issue = await prisma.issue.create({
      data: {
        id,
        seriesId,
        issueNumber: issueNumber || null,
        releaseDate: releaseDate ? new Date(releaseDate) : null,
        updatedAt: new Date(),
        universe: universe || "main",
        isFirstAppearance: isFirstAppearance || false,
        isMajorCrossover: isMajorCrossover || false,
        isKeyIssue: isKeyIssue || false,
      },
    });

    res.status(201).json(issue);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getAllIssues(req, res) {
  try {
    const { universe, isFirstAppearance, isMajorCrossover, isKeyIssue } = req.query;

    const where = {};

    if (universe) {
      where.universe = universe;
    }
    if (isFirstAppearance === "true") {
      where.OR = [{ isFirstAppearance: true }, { firstAppearances: { some: {} } }];
    } else if (isFirstAppearance !== undefined) {
      where.isFirstAppearance = false;
      where.firstAppearances = { none: {} };
    }
    if (isMajorCrossover !== undefined) {
      where.isMajorCrossover = isMajorCrossover === "true";
    }
    if (isKeyIssue !== undefined) {
      where.isKeyIssue = isKeyIssue === "true";
    }

    const issues = await prisma.issue.findMany({
      where,
      include: {
        series: true,
      },
    });

    // Dated issues first, then everything else by series and number.
    issues.sort((a, b) =>
      (a.releaseDate ?? Infinity) - (b.releaseDate ?? Infinity) ||
      a.series.title.localeCompare(b.series.title) ||
      compareIssueNumbers(a, b)
    );

    res.json(issues);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getIssueById(req, res) {
  try {
    const issue = await prisma.issue.findUnique({
      where: { id: req.params.id },
      include: {
        series: true,
        characterLinks: {
          include: { character: true },
        },
        creatorLinks: {
          include: { creator: true },
        },
        firstAppearances: {
          include: { character: true },
        },
      },
    });

    if (!issue) return res.status(404).json({ error: "Issue not found" });

    const { firstAppearances, ...rest } = issue;
    const arcs = await findArcs({ issues: { some: { issueId: issue.id } } });

    res.json({
      ...rest,
      firstAppearances: firstAppearances.map((first) => first.character),
      // The cast and creators here belong to the whole arc, not just this issue.
      storyArcs: arcs.map(({ issues, ...arc }) => arc),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getIssueCreators(req, res) {
  try {
    const links = await prisma.issueCreator.findMany({
      where: { issueId: req.params.id },
      include: { creator: true },
      orderBy: { role: "asc" },
    });
    res.json(links);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}
