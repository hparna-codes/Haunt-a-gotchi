# Haunt-a-Gotchi 👻 — Retro Arcade Edition

> **Your habits are alive. Your ghost remembers.**

A resurrection of the 1990s virtual-pet toy, rebuilt as a daily companion game. You hatch an egg, pick 1–3 real habits, and your pixel pet lives on what you actually do. Clear your missions and it thrives, levels up and evolves. Neglect it and it becomes a ghost — three full days of missions bring it back.

Built for **Kiroween 2026** · Category: **Resurrection**

*Inspired by 90s virtual pets. All art, sounds and characters are original.*

---

## Features

- **Monochrome LCD world** inside a handheld console: garden, bedroom, pumpkin patch, library, beach and an arcade room, with day/night, seasons (December snow), weather, fireflies and butterflies.
- **Missions:** your habits as daily arcade missions with coins, XP, a celebrating pet and A/B/C hardware buttons.
- **Deterministic pet engine:** stats (food, joy, health, energy) decay gently over time and are computed from an event log. Vacation mode pauses everything.
- **The Haunting:** at 0 health your pet becomes a ghost (never deleted). Light 3 lanterns with 3 full days to resurrect it.
- **Progression:** XP and levels, **evolution** into 5 species × 3 stages based on which habits you do, and a rare shiny variant.
- **Daily loop:** a free daily discovery hidden in the world, a rotating daily challenge, a weekly challenge, Feed/Play/Pet/Talk, and a warm welcome-back screen. Never punishes you for missing a day.
- **Ghost Arcade:** 5 LCD mini-games played with the A/B/C buttons (Ghost Dodge, Snack Catch, Lane Rush, Bat Bounce, Lantern Lighter) with high scores and a daily coin cap.
- **Collection & crates:** 33 items in 5 rarity tiers (worlds, hats, costumes, toys, decorations, effects) from discoveries, levels, achievements, a rotating shop and crates with a spinning-reel reveal. Crates cost in-game coins only (never real money), show their odds, and refund duplicates.
- **A companion with memory:** the pet talks about your real history (favorite habit, perfect days, how long you've been together) and never invents achievements.
- **Extras:** achievements, a progress calendar, a graveyard of retired pets, synthesized retro sound and music, optional reminders, a shareable pet card, a demo time machine, and reduced-motion support.

## Run it

Requirements: Node.js 18+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 46 tests, including fast-check property tests
npm run build    # type-check + production build into dist/
```

On Windows PowerShell, use `npm.cmd` if script execution is disabled.

No accounts and no backend: progress is saved in your browser (localStorage).

**Demo tip:** Settings → *Demo time machine* moves the engine's clock forward so you can see decay, the haunting, resurrection and evolution without waiting days.

## Architecture

```
src/engine/   Pure, deterministic pet engine (built spec-first with Kiro)
              computePetState(eventLog, queryTime, tzOffset) -> PetState
src/ui/       React UI: handheld/LCD world, pages, progression, collection
src/ai/       Pet dialogue from real memories (deterministic templates)
.kiro/        Specs (requirements, design, tasks) + steering docs
```

- The engine is event-sourced: game state is only changed by appending events the engine validates (check-ins, undo, pause, habits).
- Fixed-point decay math, so splitting time into segments gives bit-identical results.
- Rewards are derived from history (undoing a check-in also takes back its coins and XP), and daily content is seeded by date (no re-rolls).

## How Kiro was used

- **Spec-driven development:** `.kiro/specs/pet-engine/` has requirements → design → tasks. I reviewed each phase and corrected it before approving (for example, a wrong timezone property, contradictions between pause and ghost rules, and task ordering).
- **Steering:** `.kiro/steering/` covers product, architecture, retro-UI and pet-voice rules.
- **Property-based testing:** the fast-check suite **found a real bug**: undoing a check-in kept its stat bonus (Property 5, reversal round-trip). It also exposed a NaN issue in a generator.
- **Credit strategy:** on the free 50-credit plan, Kiro was used for the core engine, specs and property tests. The UI shell and game layer were built with Claude Code to save credits.

## License

[MIT](LICENSE)
