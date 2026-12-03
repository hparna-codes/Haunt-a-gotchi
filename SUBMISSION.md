# Haunt-a-Gotchi: Devpost submission draft

> Draft. Edit it into your own words before submitting. Judges value genuine voice.

## Tagline
Your habits are alive. Your ghost remembers.

## Category
Resurrection

## What it is (description)
Haunt-a-Gotchi resurrects the 1990s pocket virtual pet as a daily habit companion. You hatch an egg, choose 1–3 real habits, and your pixel pet lives on what you actually do. Every habit is a daily mission: clear it and your pet eats, levels up and eventually evolves into one of five species shaped by your habits (study makes a Scholar Spirit, code a Circuit Phantom, walks a Forest Guardian). Neglect it long enough and it becomes a ghost, never deleted. Light three lanterns with three full days in a row and it comes back.

The whole world is rendered as a monochrome green LCD inside a handheld console with working A/B/C buttons. Day and night, December snow, fireflies and a daily hidden discovery make it worth opening every day, while vacation mode and gentle decay mean it never guilt-trips you.

**Features:** event-sourced pet engine · missions with coins and XP · evolution (5 species × 3 stages, rare shiny) · daily discovery, daily and weekly challenges · Feed/Play/Pet/Talk · a companion that remembers your real history · 6 worlds, 33 collectibles in 5 rarity tiers · crates (in-game coins only, odds shown) · Ghost Arcade with 5 LCD mini-games · achievements, progress calendar and graveyard · welcome-back screen · reminders · shareable pet card · demo time machine.

**Who it's for:** students and anyone who quits habit apps after a week. Checklists are easy to ignore; a little creature that needs you is not.

## How I used Kiro
**Spec-driven development (Kiro IDE).** I built the heart of the game, a deterministic pet engine, from a Kiro spec (`.kiro/specs/pet-engine/`). Kiro generated requirements, design and tasks, and I reviewed every phase before approving it. That review mattered: I caught a property claiming a ±1440-minute timezone shift leaves the day unchanged (it shifts it by exactly one day), a contradiction between "ghosts freeze stats" and "check-ins add stats", a pause rule that contradicted itself, and task ordering where tests depended on code from later tasks. Fixing those in the spec cost almost nothing; fixing them in code would have cost far more.

**Property-based testing.** The design defines 19 correctness properties, and I had Kiro write fast-check tests for the most important ones. They paid off:
- **Property 5 (reversal round-trip) found a real bug:** undoing a check-in left its stat bonus in place. fast-check shrank it to a minimal counterexample (one habit, one check-in, undo 1 ms later), and the fix was a two-line change.
- A generator produced `NaN` stats under a new seed, which exposed a missing `noNaN` constraint.
- A test reused a check-in ID, and the validator correctly rejected it, which proved the duplicate-ID rule works.

**Steering.** Product, architecture, retro-UI and pet-voice steering docs kept Kiro's output consistent: the pure engine never reads the clock, and the pet must never invent achievements.

**Hooks.** `.kiro/hooks/` runs the engine tests whenever an engine file changes, and checks UI files against the retro-UI rules.

**Working on 50 free credits.** I missed the credit request deadline, so I treated credits as a budget. Parallel sub-agents cost 6.3 credits for three small files, so I switched to sequential, single-agent tasks and told Kiro to stop and report environment errors rather than burn credits fixing them. I spent Kiro on what benefits most from specs and proofs (the engine, validator, fold and property tests) and built the UI and game layer with Claude Code. The engine stayed untouched through every later redesign, and its tests kept passing.

**Spec vs vibe coding:** for the engine, the spec was worth it because the rules (decay, ghost, resurrection streaks, timezones) are subtle. Having them written down and tested meant three complete UI redesigns never broke the game logic.

## Built with
Kiro IDE, TypeScript, React, Vite, Vitest, fast-check, Web Audio API, Netlify, Claude Code

## Video script (under 3:00)
- **0:00–0:15 Hook.** Show the handheld LCD. "Remember the pocket pet you had to keep alive? I brought it back, but now it lives on your real habits."
- **0:15–0:40 Hatch.** Pick habits, the egg cracks, name the pet.
- **0:40–1:10 Daily loop.** Clear a mission with the B button (coins fly, the pet jumps), tap the discovery sparkle (the reveal), claim the daily challenge, open the Collection and equip a hat.
- **1:10–1:35 Fun.** One round of Ghost Dodge, then open a crate and show the spinning reel.
- **1:35–2:10 The Haunting.** Use the demo time machine to skip ahead, the screen goes dark and the ghost appears; clear missions to light the lanterns; resurrection celebration; evolution reveal.
- **2:10–2:50 Kiro.** Show the spec files, the failing Property 5 output with its counterexample, the fix, all tests green, steering docs and hooks.
- **2:50–3:00 Close.** "Haunt-a-Gotchi. Your habits are alive. Your ghost remembers."

## Social post (Social Blitz, must start with the hashtag)
#KiroweenHackathon26 My favorite thing about Kiro: specs plus property-based tests. I wrote the rules of my virtual pet as a spec, and a fast-check property caught a bug I'd never have tested for: undoing a habit check-in kept its reward. It changed how I build: write the rules down first, then let tests try to break them. 👻 [link]

## Links to fill in
- GitHub: https://github.com/hparna-codes/Haunt-a-gotchi
- Live app: (your Netlify URL)
- Video: (YouTube, public)
