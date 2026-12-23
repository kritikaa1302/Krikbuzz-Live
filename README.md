# Krikbuzz Live – Day 1 Backend

Day 1 implementation: Express + TypeScript + MongoDB + JWT + native WebSockets.

## 1. Requirements
- Node.js 20+
- MongoDB local instance or MongoDB Atlas database
- npm

## 2. Install
```bash
npm install
```

## 3. Configure environment
Copy `.env.example` to `.env` and edit the values.

Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

macOS/Linux:
```bash
cp .env.example .env
```

Set `MONGODB_URI` and replace `JWT_SECRET` with a long random secret.
Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to seed an admin user at startup.

## 4. Run
```bash
npm run dev
```

The API runs on `http://localhost:5000`.
The simulator creates one delivery every 3 seconds.

## 5. API checks

Health:
```bash
curl http://localhost:5000/api/health
```

Matches:
```bash
curl http://localhost:5000/api/matches
```

Latest balls after sequence 0:
```bash
curl "http://localhost:5000/api/matches/demo/balls?since=0"
```

Signup:
```bash
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"Demo Fan\",\"email\":\"fan@example.com\",\"password\":\"password123\"}"
```

Login:
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"fan@example.com\",\"password\":\"password123\"}"
```

Manual admin simulation:
```bash
curl -X POST http://localhost:5000/api/matches/demo/simulate \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

## 6. WebSocket
Connect using a WebSocket client:
```text
ws://localhost:5000/ws?matchId=demo&since=0
```

Each ball arrives as a JSON message with `type: "ball"` and a monotonically increasing `seq`.

To test replay, note the latest `seq`, disconnect, wait for several deliveries, then reconnect with the old sequence:
```text
ws://localhost:5000/ws?matchId=demo&since=YOUR_LAST_SEQ
```

## 7. Day 1 scope and known limitations
- This is the Day 1 backend foundation. Predictions, chat, AI commentary, Ask the Match, frontend, Redis scaling and production-grade observability are Day 2/3 work.
- The demo simulator uses generated outcomes and illustrative player names; it is not a real match feed.
- WebSocket replay is persisted in MongoDB. For production multi-instance fan-out, add Redis Pub/Sub.
- For production deployment, use HTTPS/WSS, strong secrets, restricted CORS origins, request logging, monitoring and load testing.
