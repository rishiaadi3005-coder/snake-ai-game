/* ============================================================
   Snake AI Game — Main Game Logic
   Features: Player snake, AI opponent (A* pathfinding),
   Web Audio sound effects, difficulty levels, pause, scoring
   ============================================================ */

(function () {
  'use strict';

  // ── Constants ──────────────────────────────────────────────
  const GRID_SIZE = 20;       // Number of cells per row/column
  const CELL_PAD  = 1;        // Padding inside each cell (px)

  const DIFFICULTY = {
    easy:   { interval: 140, aiSkill: 0.6 },
    medium: { interval: 100, aiSkill: 0.85 },
    hard:   { interval: 65,  aiSkill: 1.0 },
  };

  const DIRECTIONS = {
    UP:    { x:  0, y: -1 },
    DOWN:  { x:  0, y:  1 },
    LEFT:  { x: -1, y:  0 },
    RIGHT: { x:  1, y:  0 },
  };

  const COLORS = {
    grid:       'rgba(255, 255, 255, 0.025)',
    player:     '#00ff88',
    playerHead: '#00ff88',
    playerGlow: 'rgba(0, 255, 136, 0.25)',
    ai:         '#00e5ff',
    aiHead:     '#00e5ff',
    aiGlow:     'rgba(0, 229, 255, 0.25)',
    food:       '#ff3366',
    foodGlow:   'rgba(255, 51, 102, 0.5)',
  };

  // ── DOM References ─────────────────────────────────────────
  const canvas         = document.getElementById('game-canvas');
  const ctx            = canvas.getContext('2d');
  const startScreen    = document.getElementById('start-screen');
  const pauseScreen    = document.getElementById('pause-screen');
  const gameoverScreen = document.getElementById('gameover-screen');
  const startBtn       = document.getElementById('start-btn');
  const restartBtn     = document.getElementById('restart-btn');
  const muteBtn        = document.getElementById('mute-btn');
  const soundOnIcon    = document.getElementById('sound-on-icon');
  const soundOffIcon   = document.getElementById('sound-off-icon');
  const difficultyBtns = document.querySelectorAll('#difficulty-select .btn-option');
  const modeBtns       = document.querySelectorAll('#mode-select .btn-option');

  const elPlayerScore     = document.getElementById('player-score');
  const elAiScore         = document.getElementById('ai-score');
  const elHighScore       = document.getElementById('high-score');
  const elFinalPlayer     = document.getElementById('final-player-score');
  const elFinalAi         = document.getElementById('final-ai-score');
  const elGameoverTitle   = document.getElementById('gameover-title');
  const elGameoverReason  = document.getElementById('gameover-reason');

  // ── Game State ─────────────────────────────────────────────
  let cellSize     = 0;
  let difficulty   = 'medium';
  let mode         = 'ai';
  let gameRunning  = false;
  let gamePaused   = false;
  let gameLoopId   = null;
  let lastTick     = 0;
  let tickInterval = DIFFICULTY.medium.interval;
  let muted        = false;
  let highScore    = 0;

  let player = null;
  let ai     = null;
  let food   = null;

  // Track pending direction to prevent 180° turns between ticks
  let pendingDir = null;

  // ── Audio Engine (Web Audio API) ───────────────────────────
  let audioCtx = null;

  /** Lazily create the AudioContext on first user gesture. */
  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  /**
   * Play a simple synthesized tone.
   * @param {number} freq     - Frequency in Hz
   * @param {string} type     - Oscillator waveform
   * @param {number} duration - Length in seconds
   * @param {number} volume   - Gain (0–1)
   */
  function playTone(freq, type = 'square', duration = 0.1, volume = 0.15) {
    if (muted || !audioCtx) return;
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  /** Eat food sound — ascending blip */
  function sfxEat() {
    playTone(520, 'square', 0.08, 0.12);
    setTimeout(() => playTone(780, 'square', 0.1, 0.1), 60);
  }

  /** AI eats food sound — slightly different */
  function sfxAiEat() {
    playTone(440, 'triangle', 0.08, 0.1);
    setTimeout(() => playTone(660, 'triangle', 0.1, 0.08), 60);
  }

  /** Game over sound — descending notes */
  function sfxGameOver() {
    playTone(440, 'sawtooth', 0.15, 0.12);
    setTimeout(() => playTone(330, 'sawtooth', 0.15, 0.1), 120);
    setTimeout(() => playTone(220, 'sawtooth', 0.3, 0.08), 240);
  }

  /** Turn click — subtle */
  function sfxTurn() {
    playTone(200, 'sine', 0.03, 0.05);
  }

  // ── Canvas Sizing ──────────────────────────────────────────
  function resizeCanvas() {
    const container = canvas.parentElement;
    const maxW = container.clientWidth;
    const maxH = container.clientHeight - 4; // small padding
    const size = Math.min(maxW, maxH, 720);
    cellSize = Math.floor(size / GRID_SIZE);
    const px = cellSize * GRID_SIZE;
    canvas.width  = px;
    canvas.height = px;
    canvas.style.width  = px + 'px';
    canvas.style.height = px + 'px';
  }

  // ── Snake Factory ──────────────────────────────────────────
  function createSnake(startX, startY, direction, length = 3) {
    const segments = [];
    for (let i = 0; i < length; i++) {
      segments.push({
        x: startX - direction.x * i,
        y: startY - direction.y * i,
      });
    }
    return {
      segments,
      direction: { ...direction },
      nextDirection: { ...direction },
      score: 0,
      alive: true,
    };
  }

  // ── Food ───────────────────────────────────────────────────
  function spawnFood() {
    const occupied = new Set();
    const addSegments = (snake) => {
      if (!snake) return;
      for (const s of snake.segments) {
        occupied.add(`${s.x},${s.y}`);
      }
    };
    addSegments(player);
    addSegments(ai);

    let x, y;
    let attempts = 0;
    do {
      x = Math.floor(Math.random() * GRID_SIZE);
      y = Math.floor(Math.random() * GRID_SIZE);
      attempts++;
    } while (occupied.has(`${x},${y}`) && attempts < 500);

    food = { x, y, spawnTime: performance.now() };
  }

  // ── Collision Helpers ──────────────────────────────────────
  function isOutOfBounds(pos) {
    return pos.x < 0 || pos.x >= GRID_SIZE || pos.y < 0 || pos.y >= GRID_SIZE;
  }

  function hitsSnake(pos, snake, skipHead = false) {
    const start = skipHead ? 1 : 0;
    for (let i = start; i < snake.segments.length; i++) {
      if (snake.segments[i].x === pos.x && snake.segments[i].y === pos.y) {
        return true;
      }
    }
    return false;
  }

  function isOpposite(d1, d2) {
    return d1.x + d2.x === 0 && d1.y + d2.y === 0;
  }

  // ── A* Pathfinding for AI ──────────────────────────────────

  /**
   * A* pathfinding on the grid.
   * Returns the first direction to take, or null if no path exists.
   */
  function astarDirection(start, goal, selfSnake, otherSnake) {
    const key = (x, y) => `${x},${y}`;

    // Build wall set (snake bodies, excluding heads that will move)
    const walls = new Set();
    for (let i = 1; i < selfSnake.segments.length - 1; i++) {
      walls.add(key(selfSnake.segments[i].x, selfSnake.segments[i].y));
    }
    if (otherSnake && otherSnake.alive) {
      // Treat other snake's full body as obstacle
      for (let i = 0; i < otherSnake.segments.length; i++) {
        walls.add(key(otherSnake.segments[i].x, otherSnake.segments[i].y));
      }
    }

    // Manhattan distance heuristic
    const h = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);

    const open = [{ x: start.x, y: start.y, g: 0, f: h(start.x, start.y), parent: null }];
    const closed = new Set();

    while (open.length > 0) {
      // Pick node with lowest f score
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const current = open.splice(bestIdx, 1)[0];
      const ck = key(current.x, current.y);

      if (current.x === goal.x && current.y === goal.y) {
        // Trace back to the first step
        let node = current;
        while (node.parent && node.parent.parent) {
          node = node.parent;
        }
        return { x: node.x - start.x, y: node.y - start.y };
      }

      closed.add(ck);

      // Explore neighbors
      for (const dir of Object.values(DIRECTIONS)) {
        const nx = current.x + dir.x;
        const ny = current.y + dir.y;
        const nk = key(nx, ny);

        if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
        if (walls.has(nk) || closed.has(nk)) continue;

        const g = current.g + 1;
        const existing = open.find(n => n.x === nx && n.y === ny);
        if (existing) {
          if (g < existing.g) {
            existing.g = g;
            existing.f = g + h(nx, ny);
            existing.parent = current;
          }
        } else {
          open.push({ x: nx, y: ny, g, f: g + h(nx, ny), parent: current });
        }
      }
    }

    return null; // No path found
  }

  /**
   * Decide AI's next direction.
   * Uses A* towards food, with a fallback to any safe move.
   * aiSkill controls the probability of making the optimal move.
   */
  function decideAiDirection() {
    if (!ai || !ai.alive) return;

    const head = ai.segments[0];
    const skill = DIFFICULTY[difficulty].aiSkill;

    // A* towards food
    let bestDir = astarDirection(head, food, ai, player);

    // Sometimes make a random safe move to seem more human
    if (bestDir && Math.random() > skill) {
      bestDir = null; // Force fallback to random safe
    }

    if (!bestDir) {
      // Fallback: pick a random safe direction
      const safeDirs = Object.values(DIRECTIONS).filter(dir => {
        if (isOpposite(dir, ai.direction)) return false;
        const next = { x: head.x + dir.x, y: head.y + dir.y };
        if (isOutOfBounds(next)) return false;
        if (hitsSnake(next, ai, true)) return false;
        if (player && player.alive && hitsSnake(next, player)) return false;
        return true;
      });

      if (safeDirs.length > 0) {
        bestDir = safeDirs[Math.floor(Math.random() * safeDirs.length)];
      } else {
        // No safe move — just go straight
        bestDir = ai.direction;
      }
    }

    // Prevent 180° reversal
    if (!isOpposite(bestDir, ai.direction)) {
      ai.nextDirection = { ...bestDir };
    }
  }

  // ── Game Tick ──────────────────────────────────────────────
  function moveSnake(snake, isPlayer) {
    if (!snake || !snake.alive) return;

    snake.direction = { ...snake.nextDirection };

    const head = snake.segments[0];
    const newHead = {
      x: head.x + snake.direction.x,
      y: head.y + snake.direction.y,
    };

    // Wall collision
    if (isOutOfBounds(newHead)) {
      snake.alive = false;
      return;
    }

    // Self collision
    if (hitsSnake(newHead, snake, true)) {
      snake.alive = false;
      return;
    }

    // Collision with other snake
    const other = isPlayer ? ai : player;
    if (other && other.alive && hitsSnake(newHead, other)) {
      snake.alive = false;
      return;
    }

    snake.segments.unshift(newHead);

    // Check food
    if (newHead.x === food.x && newHead.y === food.y) {
      snake.score++;
      if (isPlayer) {
        sfxEat();
        updateScoreDisplay();
      } else {
        sfxAiEat();
        updateScoreDisplay();
      }
      spawnFood();
    } else {
      snake.segments.pop();
    }
  }

  function tick() {
    // AI decision
    if (mode === 'ai' && ai && ai.alive) {
      decideAiDirection();
    }

    // Apply pending player direction
    if (pendingDir && !isOpposite(pendingDir, player.direction)) {
      player.nextDirection = { ...pendingDir };
    }
    pendingDir = null;

    // Move snakes
    moveSnake(player, true);
    if (mode === 'ai') {
      moveSnake(ai, false);
    }

    // Head-on collision (both heads at same position)
    if (mode === 'ai' && player.alive && ai && ai.alive) {
      const ph = player.segments[0];
      const ah = ai.segments[0];
      if (ph.x === ah.x && ph.y === ah.y) {
        player.alive = false;
        ai.alive = false;
      }
    }

    // Check game over
    if (!player.alive) {
      endGame();
      return;
    }

    if (mode === 'ai' && ai && !ai.alive) {
      endGame();
      return;
    }
  }

  // ── Rendering ──────────────────────────────────────────────
  function render() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    drawGrid();
    drawFood();
    if (mode === 'ai' && ai && ai.alive) drawSnake(ai, false);
    if (player.alive) drawSnake(player, true);
  }

  function drawGrid() {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
      const pos = i * cellSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(canvas.width, pos);
      ctx.stroke();
    }
  }

  function drawFood() {
    if (!food) return;

    const cx = food.x * cellSize + cellSize / 2;
    const cy = food.y * cellSize + cellSize / 2;
    const r  = (cellSize - CELL_PAD * 2) / 2;

    // Pulsing glow
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);

    ctx.save();
    ctx.shadowColor = COLORS.foodGlow;
    ctx.shadowBlur = 14 * pulse;

    ctx.fillStyle = COLORS.food;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSnake(snake, isPlayer) {
    const colors = isPlayer
      ? { body: COLORS.player, head: COLORS.playerHead, glow: COLORS.playerGlow }
      : { body: COLORS.ai, head: COLORS.aiHead, glow: COLORS.aiGlow };

    const len = snake.segments.length;

    for (let i = len - 1; i >= 0; i--) {
      const seg = snake.segments[i];
      const x = seg.x * cellSize + CELL_PAD;
      const y = seg.y * cellSize + CELL_PAD;
      const size = cellSize - CELL_PAD * 2;

      // Fade body towards tail
      const alpha = 0.4 + 0.6 * ((len - i) / len);

      ctx.save();

      if (i === 0) {
        // Head — brighter with glow
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = 12;
        ctx.fillStyle = colors.head;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 4);
        ctx.fill();

        // Eyes
        drawEyes(seg, snake.direction, isPlayer);
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colors.body;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 3);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawEyes(headSeg, dir, isPlayer) {
    const cx = headSeg.x * cellSize + cellSize / 2;
    const cy = headSeg.y * cellSize + cellSize / 2;
    const eyeR = cellSize * 0.1;
    const offset = cellSize * 0.2;

    // Determine eye positions based on direction
    let e1, e2;
    if (dir.x === 1) {       // RIGHT
      e1 = { x: cx + offset, y: cy - offset };
      e2 = { x: cx + offset, y: cy + offset };
    } else if (dir.x === -1) { // LEFT
      e1 = { x: cx - offset, y: cy - offset };
      e2 = { x: cx - offset, y: cy + offset };
    } else if (dir.y === -1) { // UP
      e1 = { x: cx - offset, y: cy - offset };
      e2 = { x: cx + offset, y: cy - offset };
    } else {                    // DOWN
      e1 = { x: cx - offset, y: cy + offset };
      e2 = { x: cx + offset, y: cy + offset };
    }

    ctx.fillStyle = isPlayer ? '#0a0a12' : '#0a0a12';
    ctx.beginPath();
    ctx.arc(e1.x, e1.y, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e2.x, e2.y, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Score Display ──────────────────────────────────────────
  function updateScoreDisplay() {
    elPlayerScore.textContent = player ? player.score : 0;
    elAiScore.textContent     = ai ? ai.score : 0;
    elHighScore.textContent   = highScore;
  }

  // ── Game Loop ──────────────────────────────────────────────
  function gameLoop(timestamp) {
    if (!gameRunning || gamePaused) {
      gameLoopId = requestAnimationFrame(gameLoop);
      return;
    }

    if (timestamp - lastTick >= tickInterval) {
      tick();
      lastTick = timestamp;
    }

    render();
    gameLoopId = requestAnimationFrame(gameLoop);
  }

  // ── Start / End / Restart ──────────────────────────────────
  function startGame() {
    ensureAudio();
    resizeCanvas();

    tickInterval = DIFFICULTY[difficulty].interval;

    // Create player (bottom-left area)
    player = createSnake(4, GRID_SIZE - 4, DIRECTIONS.RIGHT);

    // Create AI (top-right area)
    if (mode === 'ai') {
      ai = createSnake(GRID_SIZE - 5, 3, DIRECTIONS.LEFT);
    } else {
      ai = null;
    }

    pendingDir = null;
    spawnFood();
    updateScoreDisplay();

    startScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');

    gameRunning = true;
    gamePaused  = false;
    lastTick    = performance.now();

    if (gameLoopId) cancelAnimationFrame(gameLoopId);
    gameLoopId = requestAnimationFrame(gameLoop);
  }

  function endGame() {
    gameRunning = false;

    sfxGameOver();

    // Update high score
    if (player.score > highScore) {
      highScore = player.score;
    }

    // Determine outcome
    let title, reason;
    if (mode === 'ai') {
      if (!player.alive && ai && !ai.alive) {
        title = 'Draw!';
        reason = 'Both snakes collided simultaneously.';
      } else if (!player.alive) {
        title = 'Game Over';
        reason = 'Your snake crashed! The AI wins this round.';
      } else {
        title = 'You Win!';
        reason = 'The AI snake crashed! Great job!';
      }
    } else {
      title = 'Game Over';
      reason = `Your snake crashed with a score of ${player.score}.`;
    }

    elGameoverTitle.textContent = title;
    elGameoverReason.textContent = reason;
    elFinalPlayer.textContent = player.score;
    elFinalAi.textContent = ai ? ai.score : '-';

    // Hide AI score in solo mode
    const aiFinalEl = document.querySelector('.ai-final');
    if (aiFinalEl) {
      aiFinalEl.style.display = mode === 'ai' ? 'flex' : 'none';
    }

    updateScoreDisplay();
    gameoverScreen.classList.remove('hidden');
  }

  function togglePause() {
    if (!gameRunning) return;
    gamePaused = !gamePaused;
    if (gamePaused) {
      pauseScreen.classList.remove('hidden');
    } else {
      pauseScreen.classList.add('hidden');
      lastTick = performance.now();
    }
  }

  // ── Input Handling ─────────────────────────────────────────
  function handleKeyDown(e) {
    const key = e.key;

    // Start / restart with Enter
    if (key === 'Enter') {
      if (!startScreen.classList.contains('hidden')) {
        e.preventDefault();
        startGame();
        return;
      }
      if (!gameoverScreen.classList.contains('hidden')) {
        e.preventDefault();
        startGame();
        return;
      }
    }

    // Pause
    if (key === ' ' || key === 'Spacebar') {
      e.preventDefault();
      if (!startScreen.classList.contains('hidden') || !gameoverScreen.classList.contains('hidden')) return;
      togglePause();
      return;
    }

    // Mute
    if (key === 'm' || key === 'M') {
      toggleMute();
      return;
    }

    // Movement — queue the direction for next tick
    if (!gameRunning || gamePaused) return;

    let newDir = null;
    switch (key) {
      case 'ArrowUp':    case 'w': case 'W': newDir = DIRECTIONS.UP;    break;
      case 'ArrowDown':  case 's': case 'S': newDir = DIRECTIONS.DOWN;  break;
      case 'ArrowLeft':  case 'a': case 'A': newDir = DIRECTIONS.LEFT;  break;
      case 'ArrowRight': case 'd': case 'D': newDir = DIRECTIONS.RIGHT; break;
    }

    if (newDir) {
      e.preventDefault();
      // Don't allow 180° reversal
      if (!isOpposite(newDir, player.direction)) {
        pendingDir = newDir;
        sfxTurn();
      }
    }
  }

  // ── Mute Toggle ────────────────────────────────────────────
  function toggleMute() {
    muted = !muted;
    soundOnIcon.classList.toggle('hidden', muted);
    soundOffIcon.classList.toggle('hidden', !muted);
  }

  // ── UI Setup ───────────────────────────────────────────────
  function setupUI() {
    // Difficulty buttons
    difficultyBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        difficultyBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        difficulty = btn.dataset.value;
      });
    });

    // Mode buttons
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        modeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        mode = btn.dataset.value;
      });
    });

    startBtn.addEventListener('click', startGame);
    restartBtn.addEventListener('click', startGame);
    muteBtn.addEventListener('click', toggleMute);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', () => {
      resizeCanvas();
      if (gameRunning) render();
    });
  }

  // ── Initialize ─────────────────────────────────────────────
  function init() {
    resizeCanvas();
    setupUI();
    updateScoreDisplay();
  }

  // Polyfill roundRect if not available
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (typeof r === 'number') r = [r, r, r, r];
      const [tl, tr, br, bl] = r;
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      this.quadraticCurveTo(x + w, y, x + w, y + tr);
      this.lineTo(x + w, y + h - br);
      this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
      this.lineTo(x + bl, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - bl);
      this.lineTo(x, y + tl);
      this.quadraticCurveTo(x, y, x + tl, y);
      this.closePath();
      return this;
    };
  }

  init();
})();
