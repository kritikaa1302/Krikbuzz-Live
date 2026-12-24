# Day 2 integration instructions

Back up / commit Day 1 first. Copy these files into your existing server project, preserving folders.

## 1. Add files
Add Prediction.ts and Chat.ts to src/models.
Add prediction.service.ts and ai.service.ts to src/services.
Add prediction.routes.ts, chat.routes.ts and ai.routes.ts to src/routes.

## 2. Replace websocket.service.ts
Keep your Day 1 websocket.service.ts and add this exported function. It broadcasts non-ball events to clients subscribed to the match:
```ts
export function broadcastEvent(matchId: string, message: unknown) {
  for (const client of clients) {
    if (client.matchId === matchId && !client.catchingUp && client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(JSON.stringify(message));
    }
  }
}
```
Place it after the `send` helper, which already exists in Day 1.

## 3. Modify src/models/Ball.ts
Add this property inside the Ball schema:
```ts
commentary: { type: String, default: null }
```

## 4. Modify src/app.ts
Add:
```ts
import predictionRoutes from "./routes/prediction.routes";
import chatRoutes from "./routes/chat.routes";
import aiRoutes from "./routes/ai.routes";
```
After the existing match route registration add:
```ts
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", aiRoutes);
```

## 5. Modify simulator.service.ts
Add imports:
```ts
import { generateCommentary } from "./ai.service";
import { scoreCompletedOver } from "./prediction.service";
import { broadcastEvent } from "./websocket.service";
```
Immediately after the existing `broadcastBall(payload);` add:
```ts
// Never await AI before broadcasting the delivery.
void generateCommentary({
  runs: payload.runs, batterRuns: payload.batterRuns, extras: payload.extras,
  extraType: payload.extraType, wicket: payload.wicket,
  over: payload.over, ball: payload.ball
}).then(async commentary => {
  await Ball.updateOne({ matchId: MATCH_ID, seq: payload.seq }, { $set: { commentary } });
  broadcastEvent(MATCH_ID, { type: "commentary", seq: payload.seq, commentary });
}).catch(error => console.error("AI commentary failed:", error));

if (payload.legalDelivery && payload.legalBalls > 0 && payload.legalBalls % 6 === 0) {
  void scoreCompletedOver(MATCH_ID, payload.innings, payload.over)
    .catch(error => console.error("Prediction scoring failed:", error));
}
```

## 6. Configure Groq
Add to `.env`:
```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
```
Create a key at https://console.groq.com/keys. Never commit `.env`.

## 7. Install/check/run
No extra npm package is needed; this uses Node's built-in fetch.
```bash
npm run typecheck
npm run dev
```

## 8. Endpoints
- POST `/api/matches/:id/predictions` (Bearer token)
  Body: `{"innings":1,"over":1,"bucket":"6-10"}`
- GET `/api/matches/:id/leaderboard`
- POST `/api/matches/:id/chat` (Bearer token)
  Body: `{"text":"What a shot!"}`
- GET `/api/matches/:id/chat`
- POST `/api/matches/:id/ask`
  Body: `{"question":"Who is the top scorer?"}`

WebSocket event types added: `commentary`, `chat`, `prediction_scored`. Ball events remain unchanged.

## Important implementation notes
- Predictions are accepted for the next over after the latest ball in the current innings. Over is zero-based in the API. Since the simulator begins immediately, the first over may already have started before a fan can predict.
- Scoring runs when the sixth legal delivery of an over is recorded. Predictions are marked scored, so normal retries won't award them twice.
- Chat rate limiting is in-memory and per process. Use Redis for multi-instance deployments.
- Moderation fails closed: provider failure returns 503, rejected abuse returns 422.
- Ask the Match supports known data-backed question patterns and refuses unsupported questions. It calculates facts from stored ball records before asking the LLM to phrase them.
- This is an integration patch, not a replacement for your Day 1 project. Run typecheck and test each endpoint before committing.
