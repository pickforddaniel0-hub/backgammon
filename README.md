# 🎲 Backgammon

A complete, polished backgammon game built with plain **HTML + CSS + JavaScript** — no libraries, no frameworks, no build step.

**▶️ Play it online:** https://pickforddaniel0-hub.github.io/backgammon/ · **🎬 Watch it being built:** https://youtu.be/4qX8JrKv_88

![Backgammon screenshot](docs/screenshot.png)

## ✨ Features

- 🤖 Play against the computer (an AI that evaluates every possible move) or 👥 two players on one screen
- 📏 Full rules: hitting, the bar, doubles (four moves), bearing off, and the "use as many dice as possible" and "higher die" rules
- 🏆 Detects single wins, **gammons** (2 points) and **backgammons** (3 points), with a saved score
- 🎲 Animated dice rolls, smooth checker movement and confetti when you win
- 🔊 Sounds synthesized with the Web Audio API (no audio files)
- 💡 Hints, ↶ undo, 📜 move history and pip counts
- 🎨 Two themes: classic wood and midnight
- ⌨️ Shortcuts: `Space` roll/confirm · `Z` undo · `H` hint

## 🚀 Run it

Open `index.html` in your browser, or serve the folder:

```bash
python -m http.server 5500
```

## 🗂 Project structure

```
index.html        page structure
css/style.css     looks, themes and animations
js/engine.js      rules engine and legal move generation
js/ai.js          computer opponent
js/sound.js       Web Audio sound effects
js/main.js        UI, board rendering and game flow
```
