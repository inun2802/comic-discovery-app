import { prisma } from "../prisma.js";
import * as characters from "../services/characters.service.js";

export async function getAllCharacters(req, res) {
  try {
    const result = await characters.listCharacters();
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterById(req, res) {
  try {
    const result = await characters.getCharacter(req.params.id);
    if (!result) return res.status(404).json({ error: "Character not found" });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterJumpingPoints(req, res) {
  try {
    const result = await characters.getJumpingPoints(req.params.id);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterIssues(req, res) {
  try {
    const result = await characters.getIssueLinks([req.params.id]);
    res.json(result);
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
    const result = await characters.getSeries(req.params.id);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterKeyIssues(req, res) {
  try {
    const links = await characters.getIssueLinks([req.params.id]);
    res.json(links.map((link) => link.issue).filter((issue) => issue.isKeyIssue));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterFirstAppearances(req, res) {
  try {
    const result = await characters.getFirstAppearances(req.params.id);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterMajorCrossovers(req, res) {
  try {
    const links = await characters.getIssueLinks([req.params.id]);
    res.json(links.map((link) => link.issue).filter((issue) => issue.isMajorCrossover));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterSupportingCast(req, res) {
  try {
    const result = await characters.getSupportingCast(req.params.id);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getCharacterStoryArcs(req, res) {
  try {
    const result = await characters.getStoryArcs(req.params.id);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

// Every persona of a civilian identity, plus their combined issue list.
export async function getCharacterRoadmap(req, res) {
  try {
    const result = await characters.getRoadmap(req.params.id);
    if (!result) return res.status(404).json({ error: "Character not found" });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

// The dots for the timeline. Clicking one loads GET /story-arcs/:id.
export async function getCharacterTimeline(req, res) {
  try {
    const result = await characters.getTimeline(req.params.id);
    if (!result) return res.status(404).json({ error: "Character not found" });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}
