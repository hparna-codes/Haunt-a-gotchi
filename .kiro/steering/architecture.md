---
inclusion: always
---
# Architecture
- Stack: React + Vite + TypeScript (strict) + plain CSS (src/styles.css, no Tailwind).
- UI lives in src/App.tsx and src/ui/ (Device, sprites, sound, store); template dialogue in src/ai/dialogue.ts. Tests: Vitest + fast-check. Run tests with `npm.cmd test` (Windows).
- src/engine/: pure deterministic pet engine. Public API is ONLY `computePetState(log, queryTime, tzOffsetMinutes)` and constants from src/engine/index.ts. Never import engine internals from UI.
- UI never mutates pet state. UI appends PetEvents to the log, saves the log, and recomputes state.
- Persistence: localStorage (key `hag:log:v1`), no backend database, no accounts.
- AI dialogue: one Netlify Function calling Gemini; API key only in Netlify env vars. Always fall back to template dialogue. AI never changes game state.
- Time: pass `Date.now()` and `-new Date().getTimezoneOffset()` into the engine from the UI layer only. A dev "time travel" offset may be added to queryTime for demos.
- Keep changes small. No sub-agents. Don't write log files or poll the terminal.