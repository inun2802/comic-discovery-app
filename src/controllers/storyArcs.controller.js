import { findArcById, findArcs } from "../services/storyArcs.service.js";

export async function getAllStoryArcs(req, res) {
  try {
    const arcs = await findArcs();
    // The full issue list is only sent for a single arc.
    res.json(arcs.map(({ issues, ...arc }) => arc));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}

export async function getStoryArcById(req, res) {
  try {
    const result = await findArcById(req.params.id);
    if (!result) return res.status(404).json({ error: "Story arc not found" });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}
