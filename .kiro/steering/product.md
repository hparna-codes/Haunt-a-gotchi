---
inclusion: always
---
# Product: Haunt-a-Gotchi
An AI-powered resurrection of 1990s virtual pets (original design; never use the Tamagotchi name or look).
Users hatch an egg, pick 1–3 real habits, and their pet's stats come from real check-ins.
Neglect turns the pet into a ghost; 3 consecutive full-habit days resurrect it.

## Principles
- Motivate, never shame: ghost mode is playful, not cruel. Pause mode always available.
- Game state comes ONLY from the deterministic engine in src/engine/. AI/UI never change state.
- AI dialogue must only reference real events from the log; never invent completed habits.
- Budget: $0, free tiers only. Kiro Free (50 credits): keep changes small and focused.