---
inclusion: fileMatch
fileMatchPattern: "src/{ui,components,pages}/**"
---
# Retro UI rules
- Look: a 1990s handheld LCD toy in a modern browser. Original designs only — never copy any existing toy's shape, logo or sprites.
- Palette (normal): device #211B38, background #101321, LCD #B7C98B, LCD ink #26352B, accent #B9A5F5, text #F1E8D7.
- Palette (ghost mode): LCD #2A2140, ink #B9A5F5, glow #7557B7, subtle glitch/scanlines.
- Fonts: "Press Start 2P" only for LCD text and labels; "Inter" for everything else. Never pixel fonts for paragraphs.
- Pixel art: draw sprites with CSS grid or SVG rects, `image-rendering: pixelated`. No external images.
- Device has 3 physical buttons (left/confirm/right) that work, plus keyboard (←/Enter/→) and touch.
- Motion: subtle; respect `prefers-reduced-motion`. Sounds: Web Audio API synth beeps, muted by default until user interacts.
- Accessibility: all actions keyboard-reachable, visible focus rings, contrast ≥ 4.5:1 outside the LCD.