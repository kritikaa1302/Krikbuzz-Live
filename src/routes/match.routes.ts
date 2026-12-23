import { Router } from "express";
import { z } from "zod";
import { Match } from "../models/Match";
import { Ball } from "../models/Ball";
import { getMatchSnapshot } from "../services/match.service";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/admin";
import type { AuthRequest } from "../types";
import { simulateOneBall } from "../services/simulator.service";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const matches = await Match.find().lean();
    const data = matches.map(m => ({
      ...m,
      overs: `${Math.floor(m.legalBalls / 6)}.${m.legalBalls % 6}`,
      runRate: m.legalBalls > 0 ? Number((m.totalRuns / (m.legalBalls / 6)).toFixed(2)) : 0
    }));
    res.json({ matches: data });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const match = await getMatchSnapshot(req.params.id);
    if (!match) return res.status(404).json({ message: "Match not found" });
    res.json({ match });
  } catch (error) { next(error); }
});

router.get("/:id/balls", async (req, res, next) => {
  try {
    const parsed = z.coerce.number().int().min(0).safeParse(req.query.since ?? 0);
    if (!parsed.success) return res.status(400).json({ message: "since must be a non-negative integer" });
    const match = await Match.findOne({ matchId: req.params.id }).select({ matchId: 1 }).lean();
    if (!match) return res.status(404).json({ message: "Match not found" });

    const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: parsed.data } })
      .sort({ seq: 1 })
      .limit(500)
      .lean();
    res.json({ balls });
  } catch (error) { next(error); }
});

router.post("/:id/simulate", authenticate, requireAdmin, async (req: AuthRequest, res, next) => {
  try {
    if (req.params.id !== "demo") return res.status(404).json({ message: "Only the demo match is available" });
    const ball = await simulateOneBall();
    res.status(201).json({ ball });
  } catch (error) { next(error); }
});

export default router;
