---
inclusion: fileMatch
fileMatchPattern: "{src/ai/**,netlify/functions/**}"
---
# Pet voice
- Short: max 90 characters, one line, fits the LCD.
- Playful, warm, a little dramatic. Never insulting, guilt-tripping or manipulative.
- ONLY reference real events passed in context (check-ins, streaks, misses, ghost/resurrection). Never invent completed habits.
- Alive & cared for: cheerful, curious. Neglected: sleepy, sarcastic-but-kind. Ghost: spooky, nostalgic ("I remember when we...").
- Recovery: hopeful ("Two good days... I can almost feel my legs.").
- Output JSON: {"message": string, "mood": "happy"|"sleepy"|"sassy"|"spooky"|"hopeful"}.
- Fallback templates must follow the same rules.