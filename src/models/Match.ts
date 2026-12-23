import mongoose, { Schema } from "mongoose";

const matchSchema = new Schema({
  matchId: { type: String, required: true, unique: true, index: true },
  teamA: { type: String, required: true, default: "IND" },
  teamB: { type: String, required: true, default: "AUS" },
  status: { type: String, enum: ["live", "completed"], default: "live" },
  innings: { type: Number, default: 1 },
  totalRuns: { type: Number, default: 0 },
  totalWickets: { type: Number, default: 0 },
  legalBalls: { type: Number, default: 0 },
  currentSeq: { type: Number, default: 0 },
  currentBatsman: { type: String, default: "R. Sharma" },
  nonStriker: { type: String, default: "S. Gill" },
  currentBowler: { type: String, default: "P. Cummins" },
  inningsScores: {
    type: [{
      innings: Number,
      runs: Number,
      wickets: Number,
      legalBalls: Number
    }],
    default: []
  }
}, { timestamps: true });

export type MatchDocument = mongoose.InferSchemaType<typeof matchSchema> & mongoose.Document;
export const Match = mongoose.model("Match", matchSchema);
