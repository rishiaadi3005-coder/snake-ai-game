# 🐍 Snake AI

A modern take on the classic Snake game — with an AI opponent powered by A* pathfinding. Built with vanilla HTML, CSS, and JavaScript.

![Snake AI Screenshot](https://via.placeholder.com/800x500/0a0a12/00ff88?text=Snake+AI+Game)

> **Dark-themed gaming UI** — neon green player snake, cyan AI snake, pulsing food orbs, and smooth canvas rendering on a 20×20 grid.

## Features

- **Classic Snake Gameplay** — Smooth grid-based movement with arrow keys or WASD
- **AI Opponent** — Computer-controlled snake uses A* pathfinding to chase food
- **Three Difficulty Levels** — Easy, Medium, and Hard (affects game speed and AI accuracy)
- **Solo & VS AI Modes** — Play alone or compete head-to-head against the machine
- **Sound Effects** — Synthesized audio via Web Audio API (eat, turn, game over)
- **Pause / Resume** — Spacebar to pause mid-game
- **High Score Tracking** — Best score remembered during the session
- **Responsive Canvas** — Scales to fit the viewport
- **Neon Dark Theme** — Modern gaming aesthetic with glow effects

## How to Play

| Control | Action |
|---------|--------|
| `↑ ↓ ← →` or `W A S D` | Move your snake |
| `Space` | Pause / Resume |
| `M` | Mute / Unmute sound |
| `Enter` | Start / Restart game |

**Objective:** Eat the red food orbs to grow your snake and score points. Avoid crashing into walls, yourself, or the AI snake. In VS AI mode, outlast and outscore the computer!

## AI Algorithm

The AI snake uses **A\* (A-star) pathfinding** to navigate toward food:

1. **Goal:** The food's current position on the grid
2. **Obstacles:** Walls (grid boundaries), player snake body, AI's own body
3. **Heuristic:** Manhattan distance to the food
4. **Fallback:** If no path exists, the AI picks a random safe direction

The AI's "skill level" is controlled by difficulty — on Easy, the AI occasionally ignores the optimal path and moves randomly, making it beatable. On Hard, it follows A* almost perfectly.

## Tech Stack

- **HTML5 Canvas** — Game rendering with 2D context
- **CSS3** — Custom properties, Flexbox layout, backdrop-filter effects
- **Vanilla JavaScript (ES6+)** — Game loop, state management, A* implementation
- **Web Audio API** — Synthesized sound effects (no audio files needed)
- **Google Fonts** — Orbitron (headings) + Inter (body)

## Run Locally

No build tools, no dependencies — just open the file:

```bash
git clone https://github.com/YOUR_USERNAME/snake-ai-game.git
cd snake-ai-game
open index.html
```

Or use any local server:

```bash
# Python
python3 -m http.server 8000

# Node.js
npx serve .
```

Then open `http://localhost:8000` in your browser.

## Project Structure

```
snake-ai-game/
├── index.html    # Page structure and overlays
├── style.css     # Dark theme, layout, animations
├── game.js       # Game engine, rendering, AI logic
├── README.md
└── .gitignore
```

## License

MIT License — free to use, modify, and distribute.
