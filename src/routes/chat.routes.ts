
import { Router } from "express";
import { z } from "zod";

import { authenticate } from "../middleware/auth";
import type { AuthRequest } from "../types";
import { Chat } from "../models/Chat";
import { Match } from "../models/Match";
import { moderateChatMessage } from "../services/ai.service";
import { broadcastEvent } from "../services/websocket.service";

const router = Router();

const sent = new Map<string, number[]>();

function allowedRate(id: string): boolean {
  const now = Date.now();

  const recent = (sent.get(id) || []).filter(
    timestamp => now - timestamp < 10000
  );

  if (recent.length >= 5) {
    sent.set(id, recent);
    return false;
  }

  recent.push(now);
  sent.set(id, recent);

  return true;
}

// POST: Send a chat message
router.post(
  "/:id/chat",
  authenticate,
  async (req: AuthRequest, res, next) => {
    try {
      const matchId = String(req.params.id);

      const parsed = z.object({
        text: z.string().trim().min(1).max(500)
      }).safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          message: "Message must contain 1-500 characters"
        });
      }

      if (!await Match.exists({ matchId })) {
        return res.status(404).json({
          message: "Match not found"
        });
      }

      if (!allowedRate(req.user!.id)) {
        return res.status(429).json({
          message: "Maximum 5 messages per 10 seconds"
        });
      }

      // AI moderation
      let moderation;

      try {
        moderation = await moderateChatMessage(parsed.data.text);
      } catch (error) {
        console.error("Chat moderation failed:", error);

        return res.status(503).json({
          message: "Chat moderation temporarily unavailable"
        });
      }

      if (!moderation.allowed) {
        return res.status(422).json({
          message: "Message blocked by chat moderation"
        });
      }

      // Save message
      const doc = await Chat.create({
        matchId,
        userId: req.user!.id,
        userName: req.user!.name,
        text: parsed.data.text
      });

      const message = {
        id: doc.id,
        matchId: doc.matchId,
        userId: req.user!.id,
        userName: doc.userName,
        text: doc.text,
        createdAt: doc.createdAt
      };

      // Broadcast to connected WebSocket clients
      broadcastEvent(matchId, {
        type: "chat",
        message
      });

      // IMPORTANT: Return HTTP response
      return res.status(201).json({
        message: "Message sent successfully",
        data: message
      });

    } catch (error) {
      next(error);
    }
  }
);

// GET: Retrieve latest 50 messages
router.get("/:id/chat", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);

    if (!await Match.exists({ matchId })) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const messages = await Chat.find({ matchId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      messages: messages.reverse()
    });

  } catch (error) {
    next(error);
  }
});

export default router;
