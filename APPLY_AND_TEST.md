# Krikbuzz integration fix pack

This ZIP contains complete replacement files for the repository snapshot reviewed on 2026-12-25.
It does not contain `.env`, `node_modules`, or lockfiles.

## Apply

1. Stop backend and frontend dev servers (`Ctrl+C`).
2. Extract this ZIP into the root of your existing `Krikbuzz-Live` folder.
3. When Windows asks, choose **Replace files** for the listed files.
4. Do not replace your `.env` file. Keep secrets out of Git.

## What changed

- `Ball.ts`: persist AI commentary in MongoDB.
- `types/index.ts` and `websocket.service.ts`: replay saved commentary and buffer chat/commentary events while a client catches up.
- `prediction.routes.ts`: enforce the currently open next-over target and return a clear 409 when stale.
- `ai.routes.ts`: add a small in-memory per-IP Ask-the-Match limit (2 requests/minute) to protect the Groq quota. Ask remains usable without login, matching the current UI.
- `simulator.service.ts`: request AI commentary once per four deliveries to reduce Groq RPM usage.
- `krikbuzz-client/src/App.tsx`: handle WebSocket event types in the correct order, deduplicate chat messages, and send the backend's `bucket` property with the correct target over.

## Verify backend

From repository root:

```powershell
npm run typecheck
npm run dev
```

## Verify frontend

In a second terminal:

```powershell
cd krikbuzz-client
npm run build
npm run dev
```

Open the Vite URL shown in the terminal (normally http://localhost:5173).

## Manual API checks

- Health: `GET http://localhost:5000/api/health`
- Ask: `POST /api/matches/demo/ask` with `{"question":"Who is the top scorer?"}`
- Chat: `POST /api/matches/demo/chat` with Bearer token and `{"text":"Great shot!"}`
- Prediction: `POST /api/matches/demo/predictions` with Bearer token and `{"innings":1,"over":<next open zero-based over>,"bucket":"0-5"}`
- Leaderboard: `GET /api/matches/demo/leaderboard`

The simulator advances continuously, so the next-open-over value can change between reading the latest ball and submitting a prediction. A 409 response means refresh and retry.

## Important limitations still to address before production

- Rate limits are in-memory and apply per backend process; use Redis for multi-instance deployment.
- Chat moderation and commentary share the Groq account quota. The commentary throttle reduces, but does not eliminate, 429s.
- Prediction scoring currently occurs at the sixth legal delivery. The demo simulator advances the over immediately after that delivery, so subsequent wides/no-balls belong to the next over in this implementation.
- WebSocket connections are not authenticated; only public match events are broadcast. Do not send private user data over this socket.
- Rotate any credentials exposed in screenshots or committed accidentally. Never put backend secrets in the Vite frontend `.env`.
