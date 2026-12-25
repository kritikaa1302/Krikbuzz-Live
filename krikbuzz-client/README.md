# Krikbuzz Live — Frontend

A React + TypeScript + Vite frontend for the existing Krikbuzz Live Express backend.

## 1. Setup

Open a terminal in this `client` folder:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## 2. Backend

Keep your existing backend running separately on port 5000. The frontend defaults to:

- API: `http://localhost:5000`
- Match ID: `demo`
- WebSocket: `ws://localhost:5000/ws?matchId=demo&since=0`

Edit `client/.env` if needed:

```env
VITE_API_URL=http://localhost:5000
VITE_MATCH_ID=demo
```

Restart Vite after changing `.env`.

## 3. Features included

- Dark, responsive cricket match-centre dashboard
- Live ball feed loaded from `GET /api/matches/:id/balls?since=0`
- WebSocket updates for `ball`, `commentary`, and `chat` events
- AI commentary display when commentary events arrive
- Ask the Match using `POST /api/matches/:id/ask`
- Login/signup using `/api/auth/login` and `/api/auth/signup`
- Fan chat using `GET/POST /api/matches/:id/chat`
- Prediction form and leaderboard using the Day 2 routes

## 4. Important integration notes

This frontend is written against the API paths and event names used in the supplied Krikbuzz backend work. The exact auth response and prediction request schema can vary depending on your backend files. The login code accepts `token`, `accessToken`, or `data.token`. The prediction form currently sends:

```json
{"innings": 1, "over": 0, "runsBucket": "0-5"}
```

If your prediction route expects a different property name, adjust the object in `submitPrediction()` in `src/App.tsx` to match `src/routes/prediction.routes.ts`.

The frontend expects the balls endpoint to return either an array or `{ "balls": [...] }` / `{ "data": [...] }`.

## 5. Build check

```powershell
npm run build
```

## Security

Never put backend secrets, MongoDB credentials, JWT secrets, admin passwords, or Groq keys in `client/.env`. Only `VITE_` public configuration belongs there. Do not commit `.env` files.
