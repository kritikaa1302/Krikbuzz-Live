
import express from "express";
import cors from "cors";
import { env } from "./config/env";

import authRoutes from "./routes/auth.routes";
import matchRoutes from "./routes/match.routes";
import predictionRoutes from "./routes/prediction.routes";
import chatRoutes from "./routes/chat.routes";
import aiRoutes from "./routes/ai.routes";

const app = express();

app.use(cors({
  origin: env.clientOrigin.split(",").map(v => v.trim()),
  credentials: true
}));

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", aiRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((
  error: any,
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction
) => {
  console.error(error);

  if (error?.code === 11000) {
    return res.status(409).json({ message: "Duplicate record" });
  }

  res.status(500).json({
    message: "Internal server error"
  });
});

export default app;
