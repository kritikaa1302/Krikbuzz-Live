# Day 1 API Contract

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | No | Health check |
| POST | `/api/auth/signup` | No | Create fan account |
| POST | `/api/auth/login` | No | Login |
| GET | `/api/matches` | No | List matches |
| GET | `/api/matches/:id` | No | Match snapshot |
| GET | `/api/matches/:id/balls?since=0` | No | Ball replay/history |
| POST | `/api/matches/:id/simulate` | Admin | Trigger one demo ball |
| WS | `/ws?matchId=demo&since=0` | No | Live feed + replay |

## Health
`GET /api/health`
```json
{ "status": "ok" }
```

## Signup
`POST /api/auth/signup`
```json
{ "email": "fan@example.com", "password": "password123", "name": "Demo Fan" }
```
Public signup always assigns the `fan` role.

## Login
`POST /api/auth/login`
```json
{ "email": "fan@example.com", "password": "password123" }
```
Returns `{ "token": "...", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }`.

## Balls
`GET /api/matches/demo/balls?since=10` returns up to 500 balls with `seq > 10`, sorted ascending.

## WebSocket
Every ball event has `type: "ball"` and an increasing integer `seq`. Reconnect with the last sequence received.
