import type { Request } from "express";

export type UserRole = "fan" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export interface BallPayload {
  type: "ball";
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  batterRuns: number;
  extras: number;
  extraType: "wide" | "no-ball" | null;
  legalDelivery: boolean;
  wicket: boolean;
  batsman: string;
  bowler: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  commentary?: string | null;
  createdAt: string;
}
