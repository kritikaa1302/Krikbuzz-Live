import { Match } from "../models/Match";
import { Ball } from "../models/Ball";

export async function ensureDemoMatch() {
  let match = await Match.findOne({ matchId: "demo" });
  if (!match) {
    match = await Match.create({
      matchId: "demo",
      teamA: "IND",
      teamB: "AUS",
      status: "live",
      innings: 1,
      totalRuns: 0,
      totalWickets: 0,
      legalBalls: 0,
      currentSeq: 0,
      currentBatsman: "R. Sharma",
      nonStriker: "S. Gill",
      currentBowler: "P. Cummins"
    });
  }

  // Recover sequence and scoreboard from persisted balls if the process restarted
  // after a ball insert but before the match snapshot update.
  const latest = await Ball.findOne({ matchId: "demo" }).sort({ seq: -1 }).lean();
  if (latest && latest.seq > match.currentSeq) {
    match.currentSeq = latest.seq;
    match.innings = latest.innings;
    match.totalRuns = latest.totalRuns;
    match.totalWickets = latest.totalWickets;
    match.legalBalls = latest.legalBalls;
    await match.save();
  }
  return match;
}

export async function getMatchSnapshot(matchId: string) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;
  const overs = `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`;
  const completedOvers = match.legalBalls / 6;
  const runRate = completedOvers > 0 ? Number((match.totalRuns / completedOvers).toFixed(2)) : 0;
  return { ...match, overs, runRate };
}
