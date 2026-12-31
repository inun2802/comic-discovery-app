// Serves cover images saved in comic-discovery-api/covers/<series id>/<issue number>.jpg
//
//   GET /api/covers                            every cover found, e.g. { "superman-birthright:1": "superman-birthright/1.jpg" }
//   GET /api/covers/superman-birthright/1.jpg  the image itself

import express from "express";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const coversDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "covers");
const IMAGE = /\.(jpe?g|png|webp)$/i;
const router = express.Router();

router.get("/", async (req, res) => {
  const covers = {};
  try {
    for (const entry of await fs.readdir(coversDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const file of await fs.readdir(path.join(coversDir, entry.name))) {
        if (IMAGE.test(file)) covers[`${entry.name}:${file.replace(IMAGE, "")}`] = `${entry.name}/${encodeURIComponent(file)}`;
      }
    }
  } catch (error) {
    // No covers folder yet is fine: the app uses its own designs.
    if (error.code !== "ENOENT") {
      console.error(error);
      return res.status(500).json({ error: error.message });
    }
  }
  res.json(covers);
});

router.use(express.static(coversDir));

export default router;
