import mongoose from "mongoose";
import { env } from "./env";
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);
export async function connectDatabase(): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.mongoUri);
  console.log("MongoDB connected");
}
