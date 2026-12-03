---
inclusion: fileMatch
fileMatchPattern: "src/{ui,components,pages}/**"
---
# Retro UI rules
- Look: a 1990s handheld LCD toy in a modern browser. Original designs only — never copy any existing toy's shape, logo or sprites.
- Palette (Retro Arcade Edition): charcoal background #0F110F, panels #1B1F1B, arcade green #5CF28E (primary actions, selection, stat bars), amber #FFB84D (rewards, coins, achievements, completed missions), LCD #B7C98B, LCD ink #26352B, cream text #F1E8D7. No purple.
- Ghost mode: the LCD turns dark (#0B120D) with glowing green ink; amber LED blinks. Scanlines only on screens, never the whole page.
- Fonts: "Press Start 2P" only for LCD text and labels; "Inter" for everything else. Never pixel fonts for paragraphs.
- Pixel art: draw sprites with CSS grid or SVG rects, `image-rendering: pixelated`. No external images.
- Device has 3 physical buttons (left/confirm/right) that work, plus keyboard (←/Enter/→) and touch.
- Motion: subtle; respect `prefers-reduced-motion`. Sounds: Web Audio API synth beeps, muted by default until user interacts.
- Accessibility: all actions keyboard-reachable, visible focus rings, contrast ≥ 4.5:1 outside the LCD.