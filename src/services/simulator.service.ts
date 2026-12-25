
import { Match } from "../models/Match";
import { Ball } from "../models/Ball";
import {
  broadcastBall,
  broadcastEvent
} from "./websocket.service";
import { generateCommentary } from "./ai.service";
import { scoreCompletedOver } from "./prediction.service";
import type { BallPayload } from "../types";

const MATCH_ID = "demo";
const INTERVAL_MS = 3000;

let timer: NodeJS.Timeout | null = null;
let tickInProgress = false;

const batters = [
  "R. Sharma",
  "S. Gill",
  "V. Kohli",
  "S. Iyer",
  "K. Rahul",
  "H. Pandya"
];

const bowlers = [
  "P. Cummins",
  "M. Starc",
  "J. Hazlewood",
  "A. Zampa"
];

function choose<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function outcome() {
  const roll = Math.random();

  if (roll < 0.035) {
    return {
      batterRuns: 0,
      extras: 1,
      extraType: "wide" as const,
      legalDelivery: false,
      wicket: false
    };
  }

  if (roll < 0.055) {
    return {
      batterRuns: 0,
      extras: 1,
      extraType: "no-ball" as const,
      legalDelivery: false,
      wicket: false
    };
  }

  if (roll < 0.12) {
    return {
      batterRuns: 0,
      extras: 0,
      extraType: null,
      legalDelivery: true,
      wicket: true
    };
  }

  const values = [0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6];

  return {
    batterRuns: choose(values),
    extras: 0,
    extraType: null,
    legalDelivery: true,
    wicket: false
  };
}

export async function simulateOneBall(): Promise<BallPayload> {
  const match = await Match.findOne({ matchId: MATCH_ID });

  if (!match) {
    throw new Error("Demo match does not exist");
  }

  // Handle innings completion.
  if (match.totalWickets >= 10 || match.legalBalls >= 120) {
    if (match.innings < 2) {
      match.innings += 1;
      match.totalRuns = 0;
      match.totalWickets = 0;
      match.legalBalls = 0;
      match.currentBatsman = choose(batters);
      match.nonStriker = choose(batters);
      match.currentBowler = choose(bowlers);

      await match.save();
    } else {
      match.innings = 1;
      match.totalRuns = 0;
      match.totalWickets = 0;
      match.legalBalls = 0;
      match.currentBatsman = "R. Sharma";
      match.nonStriker = "S. Gill";
      match.currentBowler = "P. Cummins";

      await match.save();
    }
  }

  const result = outcome();

  const previousLegalBalls = match.legalBalls;
  const over = Math.floor(previousLegalBalls / 6);
  const ballNumber = (previousLegalBalls % 6) + 1;

  const totalRuns =
    match.totalRuns + result.batterRuns + result.extras;

  const totalWickets =
    match.totalWickets + (result.wicket ? 1 : 0);

  const legalBalls =
    match.legalBalls + (result.legalDelivery ? 1 : 0);

  const seq = match.currentSeq + 1;

  const runRate =
    legalBalls > 0
      ? Number((totalRuns / (legalBalls / 6)).toFixed(2))
      : 0;

  // Persist delivery in MongoDB.
  const record = await Ball.create({
    matchId: MATCH_ID,
    seq,
    innings: match.innings,
    over,
    ball: ballNumber,
    runs: result.batterRuns + result.extras,
    batterRuns: result.batterRuns,
    extras: result.extras,
    extraType: result.extraType,
    legalDelivery: result.legalDelivery,
    wicket: result.wicket,
    batsman: match.currentBatsman,
    bowler: match.currentBowler,
    totalRuns,
    totalWickets,
    legalBalls,
    runRate
  });

  // Update match state.
  match.totalRuns = totalRuns;
  match.totalWickets = totalWickets;
  match.legalBalls = legalBalls;
  match.currentSeq = seq;

  if (result.wicket) {
    match.currentBatsman = choose(
      batters.filter(p => p !== match.nonStriker)
    );
  } else if (
    result.legalDelivery &&
    result.batterRuns % 2 === 1
  ) {
    const old = match.currentBatsman;
    match.currentBatsman = match.nonStriker;
    match.nonStriker = old;
  }

  if (
    result.legalDelivery &&
    legalBalls > 0 &&
    legalBalls % 6 === 0
  ) {
    const old = match.currentBatsman;
    match.currentBatsman = match.nonStriker;
    match.nonStriker = old;
    match.currentBowler = choose(bowlers);
  }

  await match.save();

  // Prepare live ball payload.
  const payload: BallPayload = {
    type: "ball",
    matchId: MATCH_ID,
    seq,
    innings: record.innings,
    over: record.over,
    ball: record.ball,
    runs: record.runs,
    batterRuns: record.batterRuns,
    extras: record.extras,
    extraType: record.extraType ?? null,
    legalDelivery: record.legalDelivery,
    wicket: record.wicket,
    batsman: record.batsman,
    bowler: record.bowler,
    totalRuns: record.totalRuns,
    totalWickets: record.totalWickets,
    legalBalls: record.legalBalls,
    overs: `${Math.floor(record.legalBalls / 6)}.${record.legalBalls % 6}`,
    runRate: record.runRate,
    createdAt: new Date(record.createdAt).toISOString()
  };

  // Broadcast ball immediately without waiting for AI.
  broadcastBall(payload);

  // Generate commentary on every fourth delivery to respect provider RPM limits.
  if (payload.seq % 4 === 0) {
    void generateCommentary({
      runs: payload.runs,
      batterRuns: payload.batterRuns,
      extras: payload.extras,
      extraType: payload.extraType,
      wicket: payload.wicket,
      over: payload.over,
      ball: payload.ball,
      batsman: payload.batsman,
      bowler: payload.bowler
    })
      .then(async commentary => {
        await Ball.updateOne(
          { matchId: MATCH_ID, seq: payload.seq },
          { $set: { commentary } }
        );

        console.log("AI commentary generated:", commentary);
        broadcastEvent(MATCH_ID, {
          type: "commentary",
          seq: payload.seq,
          commentary
        });
      })
      .catch(error => console.error("AI commentary failed:", error));
  }

  // Score prediction after the sixth legal delivery.
  if (
    payload.legalDelivery &&
    payload.legalBalls > 0 &&
    payload.legalBalls % 6 === 0
  ) {
    void scoreCompletedOver(
      MATCH_ID,
      payload.innings,
      payload.over
    ).catch(error => {
      console.error("Prediction scoring failed:", error);
    });
  }

  return payload;
}

export function startSimulator() {
  if (timer) return;

  console.log(
    `Demo simulator started (one delivery every ${INTERVAL_MS}ms)`
  );

  timer = setInterval(async () => {
    if (tickInProgress) return;

    tickInProgress = true;

    try {
      await simulateOneBall();
    } catch (error) {
      console.error("Simulator tick failed:", error);
    } finally {
      tickInProgress = false;
    }
  }, INTERVAL_MS);
}

export function stopSimulator() {
  if (timer) {
    clearInterval(timer);
  }

  timer = null;
}