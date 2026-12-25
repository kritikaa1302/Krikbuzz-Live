import mongoose, { Schema } from "mongoose";

const ballSchema = new Schema({
  matchId: { type: String, required: true, index: true },
  seq: { type: Number, required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  ball: { type: Number, required: true },
  runs: { type: Number, required: true },
  batterRuns: { type: Number, required: true },
  extras: { type: Number, default: 0 },
  extraType: { type: String, enum: ["wide", "no-ball", null], default: null },
  legalDelivery: { type: Boolean, required: true },
  wicket: { type: Boolean, default: false },
  batsman: { type: String, required: true },
  bowler: { type: String, required: true },
  totalRuns: { type: Number, required: true },
  totalWickets: { type: Number, required: true },
  legalBalls: { type: Number, required: true },
  runRate: { type: Number, required: true },
  commentary: { type: String, default: null }
}, { timestamps: true });

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, createdAt: -1 });

export type BallDocument = mongoose.InferSchemaType<typeof ballSchema> & mongoose.Document;
export const Ball = mongoose.model("Ball", ballSchema);
