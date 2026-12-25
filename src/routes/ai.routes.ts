import { Router } from "express";
import { z } from "zod";
import { Match } from "../models/Match";
import { answerMatchQuestion } from "../services/ai.service";

const router = Router();
const requests = new Map<string, number[]>();

function allowAsk(key: string): boolean {
  const now = Date.now();
  const recent = (requests.get(key) ?? []).filter(time => now - time < 60_000);
  if (recent.length >= 2) {
    requests.set(key, recent);
    return false;
  }
  recent.push(now);
  requests.set(key, recent);
  return true;
}

router.post("/:id/ask", async (req, res, next) => {
  try {
    const parsed = z.object({
      question: z.string().trim().min(3).max(500)
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ message: "Question must contain 3-500 characters" });
    }

    const matchId = String(req.params.id);
    if (!await Match.exists({ matchId })) {
      return res.status(404).json({ message: "Match not found" });
    }

    const key = req.ip || req.socket.remoteAddress || "unknown";
    if (!allowAsk(key)) {
      return res.status(429).json({ message: "Ask the Match limit reached. Try again in a minute." });
    }

    const answer = await answerMatchQuestion(matchId, parsed.data.question);
    return res.json({ answer });
  } catch (error) {
    next(error);
  }
});

export default router;
