# Build Log – Day 1

## Implemented
- Express + TypeScript backend
- MongoDB connection
- User model and secure password hashing
- Signup/login with JWT
- Server-enforced fan/admin roles
- Admin bootstrap from environment variables
- Match and ball persistence
- Demo simulator
- Score snapshot and legal-ball over calculation
- WebSocket live delivery
- MongoDB-backed reconnect replay

## Verify before moving to Day 2
- [ ] `npm run typecheck` passes
- [ ] `GET /api/health` returns exact contract
- [ ] Signup and login work
- [ ] Fan receives 403 from simulate endpoint
- [ ] Admin receives 201 from simulate endpoint
- [ ] New balls appear every 3 seconds
- [ ] Sequence numbers increase
- [ ] Overs count legal deliveries only
- [ ] WebSocket receives new balls
- [ ] Reconnect replays all missed balls in order
