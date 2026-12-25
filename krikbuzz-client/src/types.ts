export interface Ball {
  _id?: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  batterRuns?: number;
  extras?: number;
  extraType?: string | null;
  wicket: boolean;
  batsman?: string;
  bowler?: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  runRate?: number;
  commentary?: string | null;
  createdAt?: string;
}
export interface ChatMessage {
  id?: string;
  _id?: string;
  userId?: string;
  userName?: string;
  text: string;
  createdAt?: string;
}
