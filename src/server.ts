import http from "http";
import app from "./app";
import { env } from "./config/env";
import { connectDatabase } from "./config/db";
import { ensureDemoMatch } from "./services/match.service";
import { startSimulator, stopSimulator } from "./services/simulator.service";
import { attachWebSocketServer } from "./services/websocket.service";
import { User } from "./models/User";
import bcrypt from "bcryptjs";

async function seedAdmin() {
  if (!env.adminEmail || !env.adminPassword) {
    console.log("Admin seed skipped: ADMIN_EMAIL / ADMIN_PASSWORD not configured");
    return;
  }

  const email = env.adminEmail.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`Admin account already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(env.adminPassword, 12);
  await User.create({
    name: env.adminName,
    email,
    passwordHash,
    role: "admin"
  });
  console.log(`Admin account created: ${email}`);
}

async function main() {
  await connectDatabase();
  await ensureDemoMatch();
  await seedAdmin();

  const server = http.createServer(app);
  attachWebSocketServer(server);
  server.listen(env.port, () => {
    console.log(`Krikbuzz API listening on http://localhost:${env.port}`);
    console.log(`WebSocket endpoint: ws://localhost:${env.port}/ws?matchId=demo&since=0`);
  });

  // Start after DB and HTTP server are ready. Guard prevents duplicate timers.
  startSimulator();

  const shutdown = () => {
    console.log("Shutting down...");
    stopSimulator();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch(error => {
  console.error("Startup failed:", error);
  process.exit(1);
});
