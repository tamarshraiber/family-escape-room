# 🐻 Family Escape Room

**A real-time, multiplayer escape room for families, built from scratch with Node.js and Socket.IO.**

### ▶️ [Play the live demo](https://family-escape-room-frontend.vercel.app)

*The server runs on a free tier and may take up to a minute to wake up on the first visit.*

A family solves puzzles together on four amusement-park rides against a 45-minute clock, with randomized turns for the kids, optional hints that cost points, and one itemized score for the whole family. Hebrew (RTL) first, English-ready.

## 🛠️ Stack

Node.js · Express · Socket.IO · Ajv (JSON schema validation) · vanilla JS (no framework, no build step) · `node --test`

Deployed on Render (backend) and Vercel (frontend), with media on Cloudinary.

## 🧠 Design decisions

- **Server-authoritative:** the server owns the game state and validates every answer, so correct answers never reach the browser.
- **Puzzles as plugins:** each type is a validator, a renderer and one registry entry, so the engine never changes.
- **Games as data packs:** a new game is JSON only, validated against schemas at load time. Each scene carries a walkthrough that is checked at load, so a puzzle can never be unsolvable.
- **Fair turn scheduling:** children's turns are randomized, weighted toward whoever has had the fewest, and never the same child twice in a row.
- **i18n and accessibility:** RTL-safe CSS, skippable cinematics, mute and reduced-motion support.

## 🚀 Run locally

```bash
npm install --prefix backend
node tools/dev.mjs        # backend on :3000, site on :5173
npm test --prefix backend
```

*Media is not included in the repo, so the game runs with a painted background.*
