# KeyRush

Live competitive typing arena inspired by Monkeytype, powered by Next.js (App Router), Neon Lakebase Postgres (Drizzle ORM), and Sakuga VFX.

## Features
- **Two Roles**: Admin Command Center (`/admin`) and Participant Arena (`/`), plus Stage / Projector Mode (`/display`).
- **Dual Timers & Hard Cutoff**: Independent Event Timer (e.g. 10 minutes) and Attempt Timer (15s / 30s / 60s / 120s / custom) with server-enforced Hard Cutoff at `00:00`.
- **Server-Enforced Hide & Freeze Leaderboard**: Admin can toggle `VISIBLE`, `FROZEN` (ICPC-style freeze), or `HIDDEN` manually or via automatic trigger during the final minutes, preventing DevTools peeking while Admin always sees true live standings.
- **Anti-Cheat Scoring**: Server-issued wordlists, copy/paste blocking, server-recomputed Net WPM / Raw WPM / Accuracy / Consistency, wall-clock duration sanity check, minimum accuracy threshold, and suspicious run flagging.
- **Dual Theme & Smart Intensity Sakuga VFX**: Midnight Ink (dark default) and Neo-Paper (light manga) with Sakuga VFX custom elements and a participant VFX toggle.

## Quick Start
```bash
npm install
npx neon@latest deploy
npm run db:push
npm run dev
```
