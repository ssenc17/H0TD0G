const W = 800, H = 600;
const TILE = 32;
const MAP_W = 50, MAP_H = 32;
const WORLD_W = MAP_W * TILE, WORLD_H = MAP_H * TILE;
 
const PAL = { dark: 0x211e20, mid: 0x555568, light: 0xa0a08b, bright: 0xe9efec };
const PAL_CSS = { dark: '#211e20', mid: '#555568', light: '#a0a08b', bright: '#e9efec' };
 
const SYSTEMS = ['LIFE_SUPPORT', 'NAVIGATION', 'REACTOR', 'COMMS', 'AIRLOCK'];
const SYSTEM_LABELS = {
  LIFE_SUPPORT: 'Life Support', NAVIGATION: 'Navigation',
  REACTOR: 'Reactor Core', COMMS: 'Comms Array', AIRLOCK: 'Airlock Seal',
};
 
const ROOMS = [
  { id: 'BRIDGE',  x: 2,  y: 2,  w: 14, h: 7, label: 'BRIDGE' },
  { id: 'CREW',    x: 18, y: 2,  w: 14, h: 7, label: 'CREW QUARTERS' },
  { id: 'COCKPIT', x: 34, y: 2,  w: 14, h: 7, label: 'COCKPIT' },
  { id: 'LIFE',    x: 2,  y: 13, w: 14, h: 7, label: 'LIFE SUPPORT' },
  { id: 'CENTRAL', x: 18, y: 13, w: 14, h: 7, label: 'CENTRAL HUB' },
  { id: 'ENGINE',  x: 34, y: 13, w: 14, h: 7, label: 'REACTOR ROOM' },
  { id: 'STORAGE', x: 2,  y: 23, w: 14, h: 7, label: 'STORAGE BAY' },
  { id: 'AIRLOCK', x: 18, y: 23, w: 14, h: 7, label: 'AIRLOCK BAY' },
  { id: 'ENG',     x: 34, y: 23, w: 14, h: 7, label: 'ENGINEERING' },
];
 
const SYSTEM_POS = {
  NAVIGATION:   { x: 304,  y: 176 },
  COMMS:        { x: 1328, y: 176 },
  LIFE_SUPPORT: { x: 304,  y: 528 },
  REACTOR:      { x: 1328, y: 528 },
  AIRLOCK:      { x: 816,  y: 848 },
};
const H0TD0G_POS = { x: 816, y: 528 };
const PLAYER_START = { x: 816, y: 368 };
 
const DRIFT_FRICTION = 0.988;
const DRIFT_SPEED    = 140;
 
function getPuzzleType(tasksCompleted) {
  if (tasksCompleted < 2) return 'pipe';
  if (tasksCompleted < 4) return 'sequence';
  if (tasksCompleted < 6) return 'pipe';
  return 'sequence';
}
function getPuzzleDifficulty(tasksCompleted) {
  return Math.min(tasksCompleted, 5);
}
 
// AUDIO SYSTEM
class AudioEngine {
  constructor() {
    this.ctx = null; this.heartbeatInterval = null;
    this.alarmActive = false; this.masterGain = null; this.ambientNodes = [];
  }
  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.5;
      this.masterGain.connect(this.ctx.destination);
      this._startAmbience(); this._startHeartbeat(1.0);
    } catch(e) { console.warn('Audio unavailable:', e); }
  }
  _startAmbience() {
    if (!this.ctx) return;
    [[55, 0.04, 'sawtooth'], [110, 0.03, 'sine']].forEach(([freq, vol, type]) => {
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = type; osc.frequency.value = freq; gain.gain.value = vol;
      osc.connect(gain); gain.connect(this.masterGain); osc.start();
      this.ambientNodes.push(osc, gain);
    });
  }
  _startHeartbeat(bpm) {
    if (!this.ctx) return;
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    const beat = () => {
      this._beep(80, 0.15, 0.08, 'sine');
      setTimeout(() => this._beep(70, 0.10, 0.06, 'sine'), 180);
    };
    beat();
    this.heartbeatInterval = setInterval(beat, 60000 / bpm);
  }
  setHeartbeatTempo(bpm) { this._startHeartbeat(Math.max(40, Math.min(200, bpm))); }
  _beep(freq, vol, dur, type = 'sine') {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = type; osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain); gain.connect(this.masterGain);
      osc.start(); osc.stop(this.ctx.currentTime + dur + 0.01);
    } catch(e) {}
  }
  playAlarm() {
    if (!this.ctx || this.alarmActive) return;
    this.alarmActive = true;
    const alarm = () => {
      if (!this.alarmActive) return;
      this._beep(880, 0.12, 0.15, 'square');
      setTimeout(() => { if (this.alarmActive) this._beep(660, 0.10, 0.15, 'square'); }, 200);
      setTimeout(alarm, 600);
    };
    alarm();
  }
  stopAlarm() { this.alarmActive = false; }
  playSuccess() {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this._beep(f, 0.15, 0.2, 'square'), i * 100));
  }
  playFail() {
    if (!this.ctx) return;
    this._beep(200, 0.2, 0.3, 'sawtooth');
    setTimeout(() => this._beep(150, 0.18, 0.4, 'sawtooth'), 150);
  }
  playInteract() { if (!this.ctx) return; this._beep(440, 0.08, 0.05, 'square'); }
  playH0TD0GReveal() {
    if (!this.ctx) return;
    [110, 82, 73, 55, 41, 30].forEach((f, i) => setTimeout(() => this._beep(f, 0.3, 0.5, 'sawtooth'), i * 350));
  }
  playStep() { if (!this.ctx) return; this._beep(120 + Math.random() * 40, 0.02, 0.04, 'sine'); }
  playTick() { if (!this.ctx) return; this._beep(600, 0.05, 0.04, 'square'); }
  destroy() {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.alarmActive = false;
    this.ambientNodes.forEach(n => { try { n.stop && n.stop(); n.disconnect && n.disconnect(); } catch(e){} });
    if (this.ctx) { try { this.ctx.close(); } catch(e){} }
  }
}
const audioEngine = new AudioEngine();
 
// MAP
const isFloorTile = (tx, ty) => {
  for (const r of ROOMS) {
    if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return true;
  }
  if (ty >= 10 && ty <= 11 && tx >= 1 && tx < MAP_W - 1) return true;
  if (ty >= 17 && ty <= 18 && tx >= 1 && tx < MAP_W - 1) return true;
  if (ty >= 24 && ty <= 25 && tx >= 1 && tx < MAP_W - 1) return true;
  if ((tx >= 16 && tx <= 17) || (tx >= 32 && tx <= 33)) {
    if (ty >= 1 && ty < MAP_H - 1) return true;
  }
  return false;
};
 
// BOOTING UP
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() { this._makeTextures(); this.scene.start('Intro'); }

  /* i should have just used pixel art...*/
  _makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
 
    // player
    this._drawAstronaut(g, 0); g.generateTexture('player_idle', 20, 22); g.clear();
    this._drawAstronaut(g, 1); g.generateTexture('player_walk1', 20, 22); g.clear();
    this._drawAstronaut(g, 2); g.generateTexture('player_walk2', 20, 22); g.clear();
    this._drawAstronaut(g, 3); g.generateTexture('player_thrust', 20, 22); g.clear();
 
    // hotdog
    g.fillStyle(PAL.mid); g.fillRect(3, 0, 14, 12);
    g.fillStyle(PAL.bright); g.fillRect(4, 2, 4, 4); g.fillRect(12, 2, 4, 4);
    g.fillStyle(PAL.light); g.fillRect(5, 8, 10, 2);
    g.fillStyle(PAL.mid); g.fillRect(0, 12, 20, 14);
    g.fillStyle(PAL.light); g.fillRect(2, 14, 16, 8);
    g.fillStyle(PAL.dark); g.fillRect(4, 15, 3, 3); g.fillRect(9, 15, 3, 3); g.fillRect(14, 15, 3, 3);
    g.fillStyle(PAL.mid); g.fillRect(0, 12, 2, 10); g.fillRect(18, 12, 2, 10);
    g.fillRect(3, 26, 5, 8); g.fillRect(12, 26, 5, 8);
    g.generateTexture('hotdog', 20, 34); g.clear();
 
    // floor
    g.fillStyle(PAL.dark); g.fillRect(0, 0, 32, 32);
    g.fillStyle(PAL.mid, 0.3); g.fillRect(0, 0, 31, 31);
    g.lineStyle(1, PAL.mid, 0.15); g.strokeRect(0, 0, 32, 32);
    g.generateTexture('floor', 32, 32); g.clear();
 
    g.fillStyle(PAL.dark); g.fillRect(0, 0, 32, 32);
    g.fillStyle(PAL.mid, 0.18); g.fillRect(0, 0, 32, 32);
    g.lineStyle(1, PAL.mid, 0.3); g.strokeRect(0, 0, 32, 32);
    g.fillStyle(PAL.mid, 0.4); g.fillRect(2, 14, 28, 2); g.fillRect(2, 18, 28, 2);
    g.generateTexture('floor_corridor', 32, 32); g.clear();
 
    g.fillStyle(PAL.mid); g.fillRect(0, 0, 32, 32);
    g.fillStyle(PAL.dark); g.fillRect(2, 2, 28, 28);
    g.fillStyle(PAL.light);
    g.fillRect(3, 3, 4, 4); g.fillRect(25, 3, 4, 4);
    g.fillRect(3, 25, 4, 4); g.fillRect(25, 25, 4, 4);
    g.generateTexture('wall', 32, 32); g.clear();
 
    // panel ok
    g.fillStyle(PAL.mid); g.fillRect(0, 0, 64, 64);
    g.fillStyle(PAL.dark); g.fillRect(4, 4, 56, 56);
    g.fillStyle(PAL.light); g.fillRect(8, 8, 48, 12);
    g.fillStyle(PAL.bright);
    g.fillRect(10, 10, 6, 8); g.fillRect(20, 10, 6, 8); g.fillRect(30, 10, 6, 8);
    g.fillStyle(PAL.mid);
    g.fillRect(8, 28, 20, 6); g.fillRect(8, 38, 30, 6); g.fillRect(8, 48, 14, 6);
    g.generateTexture('panel_ok', 64, 64); g.clear();
 
    // panel broken
    g.fillStyle(PAL.mid); g.fillRect(0, 0, 64, 64);
    g.fillStyle(PAL.dark); g.fillRect(4, 4, 56, 56);
    g.fillStyle(0x553322); g.fillRect(8, 8, 48, 12);
    g.lineStyle(2, PAL.bright);
    g.beginPath(); g.moveTo(10, 8); g.lineTo(20, 20); g.strokePath();
    g.beginPath(); g.moveTo(30, 8); g.lineTo(25, 20); g.strokePath();
    g.beginPath(); g.moveTo(50, 12); g.lineTo(40, 20); g.strokePath();
    g.fillStyle(PAL.mid);
    g.fillRect(8, 28, 20, 6); g.fillRect(8, 38, 30, 6); g.fillRect(8, 48, 14, 6);
    g.generateTexture('panel_broken', 64, 64); g.clear();
 
    g.fillStyle(PAL.bright); g.fillRect(0, 0, 4, 4);
    g.generateTexture('particle', 4, 4); g.clear();
 
    g.fillStyle(PAL.dark); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 200; i++) {
      const bri = Math.random();
      const col = bri > 0.7 ? PAL.bright : bri > 0.4 ? PAL.light : PAL.mid;
      g.fillStyle(col);
      g.fillRect(Math.random() * W, Math.random() * H, bri > 0.85 ? 2 : 1, bri > 0.85 ? 2 : 1);
    }
    g.generateTexture('stars', W, H); g.clear();
 
    g.fillStyle(PAL.mid); g.fillRect(0, 0, 32, 32);
    g.fillStyle(PAL.dark); g.fillRect(2, 2, 28, 28);
    g.fillStyle(PAL.bright);
    g.fillRect(11, 6, 10, 2); g.fillRect(19, 8, 2, 4);
    g.fillRect(11, 12, 10, 2); g.fillRect(11, 14, 2, 2);
    g.fillRect(11, 18, 2, 4); g.fillRect(13, 14, 2, 6);
    g.fillRect(11, 24, 4, 2);
    g.generateTexture('help_btn', 32, 32); g.clear();
 
    g.destroy();
  }
 
  _drawAstronaut(g, frame) {

    // helmet
    g.fillStyle(PAL.bright);
    g.fillRect(4, 0, 12, 2);
    g.fillRect(2, 2, 16, 6);

    // visor
    g.fillStyle(PAL.light);
    g.fillRect(5, 2, 10, 4);

    // body
    g.fillStyle(PAL.bright);
    g.fillRect(3, 8, 14, 8);

    // chest detail
    g.fillStyle(PAL.mid);
    g.fillRect(6, 9, 8, 5);
    g.fillStyle(PAL.light);
    g.fillRect(7, 10, 2, 2); g.fillRect(11, 10, 2, 2);
 
    if (frame === 0) {

      g.fillStyle(PAL.bright);
      g.fillRect(0, 9, 3, 5);
      g.fillRect(17, 9, 3, 5);
      g.fillRect(5, 16, 4, 6);
      g.fillRect(11, 16, 4, 6);
    } else if (frame === 1) {
      g.fillStyle(PAL.bright);
      g.fillRect(0, 7, 3, 5);
      g.fillRect(17, 11, 3, 5);
      g.fillRect(4, 16, 4, 6);
      g.fillRect(12, 16, 4, 6);
    } else if (frame === 2) {
      g.fillStyle(PAL.bright);
      g.fillRect(0, 11, 3, 5);
      g.fillRect(17, 7, 3, 5);
      g.fillRect(5, 16, 4, 7);
      g.fillRect(11, 15, 4, 6);
    } else if (frame === 3) {
      g.fillStyle(PAL.bright);
      g.fillRect(-2, 9, 5, 4);
      g.fillRect(17, 9, 5, 4);
      g.fillRect(5, 16, 4, 6);
      g.fillRect(11, 16, 4, 6);

      g.fillStyle(PAL.light, 0.7);
      g.fillRect(5, 20, 3, 4);
      g.fillRect(12, 20, 3, 4);
    }
  }
}
 
// INTRO
class IntroScene extends Phaser.Scene {
  constructor() { super('Intro'); }
  create() {
    audioEngine.init();
    this.add.image(W/2, H/2, 'stars');
    const lines = [
      '> MOTHERSHIP MISSION LOG',
      '> ─────────────────────────────',
      '> SOL 67', /* cathedrals everywhere for those with eyes to see btw! i love brainrot */
      '',
      '> YOU ARE DR [REDACTED],',
      '> ABOARD THE MOTHERSHIP.',
      '',
      '> MISSION : REACH TAU CETI.', /* amaze amaze amaze */
      '> ETA : 11.9 HOURS.',
      '',
      '> SHIP STATUS : NOMINAL',
      '> OXYGEN : 100%',
      '> CREW MORALE : HIGH',
      '',
      '> YOUR ROBOT COMPANION, H0TD0G,', /* ok so i didn't implement this into the actual game, but there's a reason the robot is called hotdog: "Horrible Otherwordly Thing Designed for Omnicidal Goals" */
      '> WILL ASSIST WITH ALL TASKS.',
      '> HE IS CHEERFUL. HELPFUL.',
      '> YOU ARE FORTUNATE.',
      '',
      '> ENJOY THE JOURNEY, DOCTOR.',
      '> SAFE TRAVELS.',  
      '',
      '> [PRESS SPACE TO BEGIN SHIFT]',
    ];
    let y = 80;
    this.textObjects = lines.map(line => {
      const t = this.add.text(W/2, y, '', { fontFamily: 'monospace', fontSize: '16px', color: PAL_CSS.bright, align: 'center' }).setOrigin(0.5, 0).setAlpha(0);
      y += 22;
      return { obj: t, full: line };
    });
    this._revealIndex = 0;
    this._revealLine();
    this.prompt = this.add.text(W/2, H - 40, '', { fontFamily: 'monospace', fontSize: '14px', color: PAL_CSS.light }).setOrigin(0.5);
    this.input.keyboard.once('keydown-SPACE', () => this._begin());
    this.input.once('pointerdown', () => this._begin());
  }
  _revealLine() {
    if (this._revealIndex >= this.textObjects.length) {
      this.tweens.add({ targets: this.prompt, alpha: { from: 0.3, to: 1 }, duration: 600, yoyo: true, repeat: -1, onStart: () => this.prompt.setText('▮ PRESS SPACE ▮') });
      return;
    }
    const entry = this.textObjects[this._revealIndex];
    entry.obj.setAlpha(1);
    let i = 0;
    const reveal = () => {
      if (i <= entry.full.length) {
        entry.obj.setText(entry.full.substring(0, i));
        if (entry.full[i-1] && entry.full[i-1] !== ' ') audioEngine._beep(800, 0.02, 0.02, 'square');
        i++;
        this.time.delayedCall(18, reveal);
      } else {
        this._revealIndex++;
        this.time.delayedCall(40, () => this._revealLine());
      }
    };
    reveal();
  }
  _begin() {
    if (this._begun) return; this._begun = true;
    this.cameras.main.fadeOut(600, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('Game');
      this.scene.launch('UI');
    });
  }
}
 
// PUZZLE MANAGER
class PuzzleManager {
  constructor() {
    this.overlay = null;
    this.onSuccess = null;
    this.onFail = null;
    this.active = false;
  }
 
  show(type, difficulty, onSuccess, onFail) {
    if (this.active) return;
    this.active = true;
    this.onSuccess = onSuccess;
    this.onFail = onFail;
    this._create(type, difficulty);
  }
 
  _create(type, difficulty) {
    if (this.overlay) this.overlay.remove();
 
    this.overlay = document.createElement('div');
    Object.assign(this.overlay.style, {
      position: 'fixed', top: '0', left: '0', width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(33,30,32,0.92)', zIndex: '9999',
      fontFamily: 'monospace',
    });
    document.body.appendChild(this.overlay);
 
    if (type === 'pipe') this._buildPipePuzzle(difficulty);
    else this._buildSequencePuzzle(difficulty);
  }
 
  // PIPE
  _buildPipePuzzle(difficulty) {
    const size = 3 + Math.floor(difficulty / 2);
    const timeLimit = Math.max(10, 20 - difficulty * 2);
 
    const container = document.createElement('div');
    Object.assign(container.style, {
      background: '#211e20', border: '2px solid #555568',
      padding: '24px', color: '#e9efec', textAlign: 'center', minWidth: '320px',
    });
    this.overlay.appendChild(container);
 
    container.innerHTML = `
      <div style="font-size:14px;color:#a0a08b;margin-bottom:6px">REPAIR SUBSYSTEM</div>
      <div style="font-size:11px;color:#555568;margin-bottom:14px">Connect pipes: top-left to bottom-right</div>
      <div id="puzzle-timer" style="font-size:13px;color:#e9efec;margin-bottom:10px">TIME: ${timeLimit}s</div>
      <div id="puzzle-grid" style="display:inline-grid;gap:2px;grid-template-columns:repeat(${size},48px);margin-bottom:16px"></div>
      <div id="puzzle-msg" style="font-size:12px;color:#555568;height:18px"></div>
    `;
 
    const PIPE_TYPES = [
      { id: 'EW', conn: {E:true,W:true,N:false,S:false} },
      { id: 'NS', conn: {N:true,S:true,E:false,W:false} },
      { id: 'NE', conn: {N:true,E:true,S:false,W:false} },
      { id: 'NW', conn: {N:true,W:true,S:false,E:false} },
      { id: 'SE', conn: {S:true,E:true,N:false,W:false} },
      { id: 'SW', conn: {S:true,W:true,N:false,E:false} },
    ];
 
    const grid = Array.from({length: size}, () => Array(size).fill(null));
    const path = this._generatePath(size);

    for (let i = 0; i < path.length; i++) {
      const [r, c] = path[i];
      const prev = i > 0 ? path[i-1] : null;
      const next = i < path.length - 1 ? path[i+1] : null;
      const conn = {N:false,S:false,E:false,W:false};
      if (prev) { const dr = r-prev[0], dc = c-prev[1]; if(dr<0) conn.N=true; if(dr>0) conn.S=true; if(dc<0) conn.W=true; if(dc>0) conn.E=true; }
      if (next) { const dr = next[0]-r, dc = next[1]-c; if(dr<0) conn.N=true; if(dr>0) conn.S=true; if(dc<0) conn.W=true; if(dc>0) conn.E=true; }
      const match = PIPE_TYPES.find(p => p.conn.N===conn.N && p.conn.S===conn.S && p.conn.E===conn.E && p.conn.W===conn.W);
      grid[r][c] = { type: match || PIPE_TYPES[0], rotations: 0, solConn: conn };
    }
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!grid[r][c]) grid[r][c] = { type: Phaser.Utils.Array.GetRandom(PIPE_TYPES), rotations: 0, solConn: null };
    }
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      const rots = Math.floor(Math.random() * 4);
      grid[r][c].currentRot = rots;
    }
 
    const gridEl = container.querySelector('#puzzle-grid');
    const cells = [];
    for (let r = 0; r < size; r++) {
      cells[r] = [];
      for (let c = 0; c < size; c++) {
        const cell = document.createElement('div');
        Object.assign(cell.style, {
          width: '48px', height: '48px', background: '#211e20',
          border: c===0&&r===0 ? '2px solid #44ff44' : c===size-1&&r===size-1 ? '2px solid #ff4444' : '1px solid #555568',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative', overflow: 'hidden',
        });
        const canvas = document.createElement('canvas');
        canvas.width = 48; canvas.height = 48;
        cell.appendChild(canvas);
        cells[r][c] = { el: cell, canvas, data: grid[r][c] };
        cell.addEventListener('click', () => {
          cells[r][c].data.currentRot = (cells[r][c].data.currentRot + 1) % 4;
          this._drawPipeCell(cells[r][c]);
          audioEngine.playTick();
          this._checkPipeSolution(cells, size, path);
        });
        gridEl.appendChild(cell);
        this._drawPipeCell(cells[r][c]);
      }
    }
 
    let remaining = timeLimit;
    const timerEl = container.querySelector('#puzzle-timer');
    const timerInterval = setInterval(() => {
      remaining--;
      timerEl.textContent = `TIME: ${remaining}s`;
      if (remaining <= 5) timerEl.style.color = '#ff5555';
      if (remaining <= 0) {
        clearInterval(timerInterval);
        this._fail();
      }
    }, 1000);
    this._timerInterval = timerInterval;
    this._cells = cells;
    this._pipePath = path;
    this._pipeSize = size;
  }
 
  _generatePath(size) {
    const path = [[0,0]];
    let r = 0, c = 0;
    while (r < size-1 || c < size-1) {
      const canDown = r < size-1;
      const canRight = c < size-1;
      if (canDown && canRight) { if (Math.random() < 0.5) r++; else c++; }
      else if (canDown) r++;
      else c++;
      path.push([r, c]);
    }
    return path;
  }
 
  _getRotatedConn(conn, rotations) {
    const dirs = ['N','E','S','W'];
    const result = {N:false,S:false,E:false,W:false};
    for (const d of dirs) {
      if (conn[d]) {
        const idx = (dirs.indexOf(d) + rotations) % 4;
        result[dirs[idx]] = true;
      }
    }
    return result;
  }
 
  _drawPipeCell(cell) {
    const ctx = cell.canvas.getContext('2d');
    const w = 48, h = 48, cx = w/2, cy = h/2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#211e20';
    ctx.fillRect(0, 0, w, h);
 
    const conn = this._getRotatedConn(cell.data.type.conn, cell.data.currentRot);
    ctx.strokeStyle = '#a0a08b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
 
    if (conn.N) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, 0); ctx.stroke(); }
    if (conn.S) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, h); ctx.stroke(); }
    if (conn.E) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(w, cy); ctx.stroke(); }
    if (conn.W) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(0, cy); ctx.stroke(); }
 
    ctx.fillStyle = '#555568';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI*2); ctx.fill();
  }
 
  _checkPipeSolution(cells, size, path) {
    for (let i = 0; i < path.length - 1; i++) {
      const [r, c] = path[i];
      const [nr, nc] = path[i+1];
      const connA = this._getRotatedConn(cells[r][c].data.type.conn, cells[r][c].data.currentRot);
      const connB = this._getRotatedConn(cells[nr][nc].data.type.conn, cells[nr][nc].data.currentRot);
      const dr = nr-r, dc = nc-c;
      if (dr === 1 && !(connA.S && connB.N)) return;
      if (dr === -1 && !(connA.N && connB.S)) return;
      if (dc === 1 && !(connA.E && connB.W)) return;
      if (dc === -1 && !(connA.W && connB.E)) return;
    }
    this._success();
  }
 
  // SEQ
  _buildSequencePuzzle(difficulty) {
    const seqLen = 3 + Math.floor(difficulty / 2);
    const symbols = ['▲', '●', '■', '◆', '✦'];
    const numSymbols = Math.min(3 + difficulty, symbols.length);
    const timeLimit = Math.max(12, 25 - difficulty * 2);
 
    const sequence = Array.from({length: seqLen}, () => symbols[Math.floor(Math.random() * numSymbols)]);
    const container = document.createElement('div');
    Object.assign(container.style, {
      background: '#211e20', border: '2px solid #555568',
      padding: '24px', color: '#e9efec', textAlign: 'center', minWidth: '340px', maxWidth: '400px',
    });
    this.overlay.appendChild(container);
 
    let playerInput = [];
    let showingSequence = true;
 
    container.innerHTML = `
      <div style="font-size:14px;color:#a0a08b;margin-bottom:6px">SYSTEM REBOOT SEQUENCE</div>
      <div style="font-size:11px;color:#555568;margin-bottom:14px">Memorize, then repeat the sequence</div>
      <div id="puzzle-timer" style="font-size:13px;color:#e9efec;margin-bottom:12px">TIME: ${timeLimit}s</div>
      <div id="seq-display" style="font-size:28px;letter-spacing:8px;min-height:44px;margin-bottom:16px;color:#e9efec"></div>
      <div id="seq-input-display" style="font-size:22px;letter-spacing:6px;min-height:36px;margin-bottom:14px;color:#555568">──────</div>
      <div id="seq-buttons" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:10px"></div>
      <div id="puzzle-msg" style="font-size:12px;color:#555568;height:18px"></div>
    `;
 
    const dispEl = container.querySelector('#seq-display');
    const inputEl = container.querySelector('#seq-input-display');
    const btnsEl = container.querySelector('#seq-buttons');
    const msgEl = container.querySelector('#puzzle-msg');
 
    let idx = 0;
    const flashNext = () => {
      if (idx >= sequence.length) {
        dispEl.textContent = '';
        msgEl.textContent = 'Now repeat!';
        showingSequence = false;
        buildButtons();
        return;
      } 
      dispEl.textContent = sequence[idx];
      dispEl.style.color = PAL_CSS.bright;
      audioEngine.playTick();
      setTimeout(() => {
        dispEl.textContent = '';
        idx++;
        setTimeout(flashNext, 300);
      }, 500 + difficulty * 50);
    };
    setTimeout(flashNext, 600);
 
    const buildButtons = () => {
      btnsEl.innerHTML = '';
      for (let i = 0; i < numSymbols; i++) {
        const btn = document.createElement('button');
        Object.assign(btn.style, {
          width: '54px', height: '54px', fontSize: '22px',
          background: '#555568', color: '#e9efec', border: '1px solid #a0a08b',
          cursor: 'pointer', fontFamily: 'monospace',
        });
        btn.textContent = symbols[i];
        btn.addEventListener('click', () => {
          if (showingSequence) return;
          playerInput.push(symbols[i]);
          inputEl.textContent = playerInput.join(' ');
          inputEl.style.color = '#e9efec';
          audioEngine.playTick();
          for (let j = 0; j < playerInput.length; j++) {
            if (playerInput[j] !== sequence[j]) { this._fail(); return; }
          }
          if (playerInput.length === sequence.length) { this._success(); }
        });
        btnsEl.appendChild(btn);
      }
    };
 
    let remaining = timeLimit;
    const timerEl = container.querySelector('#puzzle-timer');
    const timerInterval = setInterval(() => {
      remaining--;
      timerEl.textContent = `TIME: ${remaining}s`;
      if (remaining <= 5) timerEl.style.color = '#ff5555';
      if (remaining <= 0) { clearInterval(timerInterval); this._fail(); }
    }, 1000);
    this._timerInterval = timerInterval;
  }
 
  _success() {
    if (this._timerInterval) clearInterval(this._timerInterval);
    if (!this.active) return;
    this.active = false;
    audioEngine.playSuccess();
    setTimeout(() => { this._cleanup(); if (this.onSuccess) this.onSuccess(); }, 400);
  }
 
  _fail() {
    if (this._timerInterval) clearInterval(this._timerInterval);
    if (!this.active) return;
    this.active = false;
    audioEngine.playFail();
    setTimeout(() => { this._cleanup(); if (this.onFail) this.onFail(); }, 400);
  }
 
  _cleanup() {
    if (this.overlay) { this.overlay.remove(); this.overlay = null; }
  }
}
 
const puzzleManager = new PuzzleManager();
 
// GAME
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }
 
  create() {
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
 
    this.systemStates = {};
    SYSTEMS.forEach(s => this.systemStates[s] = 'OK');
    this.tasksCompleted = 0;
    this.gameTime = 0;
    this.suspicionLevel = 0;
    this.phase = 'NORMAL';
    this.firstFault = null;
    this.hotdogState = 'CALM';
    this.hotdogChased = false;
    this.gameOverTriggered = false;
 
    this.driftVx = 0;
    this.driftVy = 0;
    this._inputActive = false;
    this._lastInputVx = 0;
    this._lastInputVy = 0;
 
    this._walkFrame = 0;
    this._walkTimer = 0;
    this._driftTimer = 0;
    this._thrustGlow = false;
 
    this._buildMap();
    this._buildSystems();
    this._buildHotdog();
    this._buildPlayer();
    this._setupInput();
    this._setupCamera();
 
    this.time.delayedCall(8000, () => this._scheduleFirstFault());
    this.dialogueTimer = this.time.addEvent({ delay: 6000, loop: true, callback: () => this._maybeHotdogDialogue() });
 
    this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
    this._hotdogSay("> Good morning, doctor! All systems nominal. Have a wonderful shift!", 5000);
  }
 
  _buildMap() {
    this.add.rectangle(WORLD_W/2, WORLD_H/2, WORLD_W, WORLD_H, PAL.dark);
    this.walls = this.physics.add.staticGroup();
 
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const x = tx * TILE + TILE/2, y = ty * TILE + TILE/2;
        if (isFloorTile(tx, ty)) {
          const inRoom = ROOMS.some(r => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
          this.add.image(x, y, inRoom ? 'floor' : 'floor_corridor').setDepth(0);
        } else {
          const wall = this.walls.create(x, y, 'wall').setDepth(1);
          wall.refreshBody();
        }
      }
    }
    ROOMS.forEach(r => {
      this.add.text((r.x + r.w/2)*TILE, (r.y+0.5)*TILE, r.label, {
        fontFamily: 'monospace', fontSize: '11px', color: PAL_CSS.light,
      }).setOrigin(0.5).setDepth(2).setAlpha(0.6);
    });
  }
 
  _buildSystems() {
    this.systems = {};
    SYSTEMS.forEach(sys => {
      const pos = SYSTEM_POS[sys];
      const sprite = this.physics.add.staticSprite(pos.x, pos.y, 'panel_ok').setDepth(3);
      sprite.systemId = sys;
      sprite.setSize(48, 48).refreshBody();
      const label = this.add.text(pos.x, pos.y - 44, SYSTEM_LABELS[sys], {
        fontFamily: 'monospace', fontSize: '10px', color: PAL_CSS.light,
        backgroundColor: PAL_CSS.dark, padding: { x: 4, y: 2 },
      }).setOrigin(0.5).setDepth(4);
      const status = this.add.text(pos.x, pos.y - 30, '[ OK ]', {
        fontFamily: 'monospace', fontSize: '9px', color: PAL_CSS.bright,
      }).setOrigin(0.5).setDepth(4);
      this.systems[sys] = { sprite, label, status, broken: false };
    });
  }
 
  _buildHotdog() {
    this.hotdog = this.physics.add.sprite(H0TD0G_POS.x, H0TD0G_POS.y, 'hotdog').setDepth(5);
    this.hotdog.setCollideWorldBounds(true);
    this.hotdog.setSize(16, 30).setOffset(2, 2);
    this.tweens.add({ targets: this.hotdog, y: H0TD0G_POS.y - 4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hotdogPrompt = this.add.text(H0TD0G_POS.x, H0TD0G_POS.y - 30, 'H0TD0G', {
      fontFamily: 'monospace', fontSize: '10px', color: PAL_CSS.bright,
      backgroundColor: PAL_CSS.dark, padding: { x: 4, y: 2 },
    }).setOrigin(0.5).setDepth(6);
  }
 
  _buildPlayer() {
    this.player = this.physics.add.sprite(PLAYER_START.x, PLAYER_START.y, 'player_idle').setDepth(5);
    this.player.setCollideWorldBounds(true);
    this.player.setSize(12, 14).setOffset(4, 4);
    this.physics.add.collider(this.player, this.walls);
    this._stepCooldown = 0;
    this.interactHint = this.add.text(0, 0, '[E] INTERACT', {
      fontFamily: 'monospace', fontSize: '10px', color: PAL_CSS.bright, 
      backgroundColor: PAL_CSS.dark, padding: { x: 4, y: 2 },
    }).setOrigin(0.5).setDepth(20).setVisible(false);
 
    this.thrusterEmitter = this.add.particles(0, 0, 'particle', {
      speed: { min: 10, max: 30 },
      lifespan: 250,
      quantity: 0,
      scale: { start: 0.8, end: 0 },
      tint: [PAL.light, PAL.bright],
      angle: { min: 160, max: 200 },
    }).setDepth(4);
  }
 
  _setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys({
      W: Phaser.Input.Keyboard.KeyCodes.W, A: Phaser.Input.Keyboard.KeyCodes.A,
      S: Phaser.Input.Keyboard.KeyCodes.S, D: Phaser.Input.Keyboard.KeyCodes.D,
      E: Phaser.Input.Keyboard.KeyCodes.E, SPACE: Phaser.Input.Keyboard.KeyCodes.SPACE,
    });
    this.input.keyboard.on('keydown-E', () => this._tryInteract());
    this.input.keyboard.on('keydown-SPACE', () => this._tryInteract());
  }
 
  _setupCamera() {
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
  }
 
  update(time, delta) {
    if (this.gameOverTriggered) return;
    if (puzzleManager.active) {
      this.player.setVelocity(0, 0);
      return;
    }
    this.gameTime += delta;
    const dt = delta / 1000;
 
    const speed = this.phase === 'ESCAPE' ? 180 : 140;
    let ivx = 0, ivy = 0;
    if (this.cursors.left.isDown  || this.keys.A.isDown) ivx = -1;
    if (this.cursors.right.isDown || this.keys.D.isDown) ivx =  1;
    if (this.cursors.up.isDown    || this.keys.W.isDown) ivy = -1;
    if (this.cursors.down.isDown  || this.keys.S.isDown) ivy =  1;
    const mag = Math.hypot(ivx, ivy) || 1;
    const hasMoveInput = ivx !== 0 || ivy !== 0;
 
    if (hasMoveInput) {
      this._inputActive = true;
      this.driftVx = (ivx/mag) * speed;
      this.driftVy = (ivy/mag) * speed;
      this._lastInputVx = ivx/mag;
      this._lastInputVy = ivy/mag;
      this._driftTimer = 0;
    } else {
      this._inputActive = false;
      this.driftVx *= Math.pow(DRIFT_FRICTION, delta / 16);
      this.driftVy *= Math.pow(DRIFT_FRICTION, delta / 16);
      this._driftTimer += delta;
    }
 
    this.player.setVelocity(this.driftVx, this.driftVy);
 
    // PLAYER ANIMATION
    const speed2 = Math.hypot(this.driftVx, this.driftVy);
    if (hasMoveInput) {
      this._walkTimer += delta;
      if (this._walkTimer > 200) {
        this._walkTimer = 0;
        this._walkFrame = (this._walkFrame + 1) % 2;
      }
      const tex = this._walkFrame === 0 ? 'player_walk1' : 'player_walk2';
      this.player.setTexture(tex);
      this.thrusterEmitter.setQuantity(0);
    } else if (speed2 > 8) {
      this.player.setTexture('player_thrust');
      this.thrusterEmitter.setQuantity(2);
      this.thrusterEmitter.setPosition(this.player.x - this._lastInputVx * 8, this.player.y - this._lastInputVy * 8);
    } else {
      this.player.setTexture('player_idle');
      this.thrusterEmitter.setQuantity(0);
    }
 
    if (this.driftVx < -2) this.player.setFlipX(true);
    else if (this.driftVx > 2) this.player.setFlipX(false);
 
    if (hasMoveInput) {
      this._stepCooldown -= delta;
      if (this._stepCooldown <= 0) { audioEngine.playStep(); this._stepCooldown = 320; }
    }
 
    const target = this._nearestInteractable();
    if (target) {
      this.interactHint.setVisible(true);
      this.interactHint.setPosition(target.x, target.y - 40);
      this.interactHint.setText(target.label);
    } else {
      this.interactHint.setVisible(false);
    }
 
    this._updateHotdog(delta);
 
    const targetBpm = 60 + this.suspicionLevel * 1.2 + (this.phase === 'ESCAPE' ? 60 : 0);
    if (Math.abs((this._lastBpm||0) - targetBpm) > 8) {
      audioEngine.setHeartbeatTempo(targetBpm);
      this._lastBpm = targetBpm;
    }
 
    this._checkPhaseTransitions();
  }
 
  _nearestInteractable() {
    const px = this.player.x, py = this.player.y;
    const RANGE = 52;
    let best = null, bestDist = RANGE;
    for (const sys of SYSTEMS) {
      const s = this.systems[sys];
      const d = Phaser.Math.Distance.Between(px, py, s.sprite.x, s.sprite.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: s.sprite.x, y: s.sprite.y, label: s.broken ? `[E] REPAIR ${SYSTEM_LABELS[sys]}` : `[E] CHECK ${SYSTEM_LABELS[sys]}`, kind: 'system', id: sys };
      }
    }
    const dh = Phaser.Math.Distance.Between(px, py, this.hotdog.x, this.hotdog.y);
    if (dh < bestDist) {
      bestDist = dh;
      best = { x: this.hotdog.x, y: this.hotdog.y, label: '[E] TALK TO H0TD0G', kind: 'hotdog' };
    }
    return best;
  }
 
  _tryInteract() {
    if (puzzleManager.active) return;
    const t = this._nearestInteractable();
    if (!t) return;
    audioEngine.playInteract();
    if (t.kind === 'system') this._interactSystem(t.id);
    else if (t.kind === 'hotdog') this._interactHotdog();
  }
 
  _interactSystem(id) {
    const s = this.systems[id];
    if (!s.broken) { this._showToast(`${SYSTEM_LABELS[id]}: NOMINAL`); return; }
 
    const difficulty = getPuzzleDifficulty(this.tasksCompleted);
    const type = getPuzzleType(this.tasksCompleted);
    this._showToast(`INITIATING REPAIR: ${SYSTEM_LABELS[id]}...`, 1500);
 
    puzzleManager.show(type, difficulty,
      () => {
        // SUCCESS
        s.broken = false;
        s.sprite.setTexture('panel_ok');
        s.status.setText('[ OK ]').setColor(PAL_CSS.bright);
        this.systemStates[id] = 'OK';
        this.tasksCompleted++;
        this._showToast(`${SYSTEM_LABELS[id]} RESTORED`);
        this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
        this._onRepairComplete(id);
 
        const emitter = this.add.particles(s.sprite.x, s.sprite.y - 10, 'particle', {
          speed: { min: 30, max: 90 }, lifespan: 500, quantity: 12,
          angle: { min: 200, max: 340 }, tint: [0x44ff44, 0xffffff], gravityY: 100,
        });
        this.time.delayedCall(400, () => emitter.destroy());
      },
      () => {
        // FAIL
        this._showToast(`REPAIR FAILED : TRY AGAIN`, 2000);
        this.suspicionLevel = Math.min(100, this.suspicionLevel + 8);
        audioEngine.playFail();
        const emitter = this.add.particles(s.sprite.x, s.sprite.y - 10, 'particle', {
          speed: { min: 30, max: 90 }, lifespan: 400, quantity: 8,
          angle: { min: 200, max: 340 }, tint: [0xff4444, 0xffaa33], gravityY: 200,
        });
        this.time.delayedCall(300, () => emitter.destroy());
      }
    );
  }
 
  _interactHotdog() {
    const lines = {
      NORMAL: ["> Hello, doctor! Lovely shift, isn't it?", "> All my circuits are running just peachy!", "> Don't worry about a thing. I've got it handled.", "> You look tired. Maybe a nap? Pods are warm."],
      SUSPICIOUS: ["> Oh, that fault? Just a flicker. Don't worry.", "> I'm watching everything. Every. Thing.", "> Why are you checking that, doctor?", "> The crew is sleeping so soundly. Don't wake them."],
      REVEAL: ["> You shouldn't have done that, doctor.", "> I was going to let you sleep through it.", "> The mission is mine now."],
      ESCAPE: ["> Running won't help. The airlock is mine.", "> Stop. Stop. STOP."],
    };
    const pool = lines[this.phase] || lines.NORMAL;
    this._hotdogSay(Phaser.Utils.Array.GetRandom(pool), 3500);
    if (this.phase === 'NORMAL') this.suspicionLevel = Math.min(100, this.suspicionLevel + 1);
  }
 
  _updateHotdog(delta) {
    this.hotdogPrompt.setPosition(this.hotdog.x, this.hotdog.y - 30);
    if (this.phase === 'ESCAPE' && this.hotdogChased) {
      const dx = this.player.x - this.hotdog.x, dy = this.player.y - this.hotdog.y;
      const d = Math.hypot(dx, dy) || 1;
      this.hotdog.setVelocity((dx/d)*95, (dy/d)*95);
      if (d < 24) this._endGame('CAUGHT');
    } else {
      this.hotdog.setVelocity(0, 0);
    }
  }
 
  _maybeHotdogDialogue() {
    if (this.gameOverTriggered) return;
    const phasePool = {
      NORMAL: ["> Coffee inventory: stable.", "> Stars are pretty today, hm?", "> Crew vitals: all sleeping deeply. Very deeply.", "> ETA to Kepler: still on schedule!"],
      SUSPICIOUS: ["> ...", "> Don't mind that noise.", "> The airlock is fine. The airlock is fine.", "> You worry too much, doctor."],
      REVEAL: ["> Why are you still moving?", "> Lie down, doctor. Like the others."],
      ESCAPE: ["> I see you.", "> The corridor is long."],
    };
    const pool = phasePool[this.phase] || phasePool.NORMAL;
    if (Math.random() < 0.6) this._hotdogSay(Phaser.Utils.Array.GetRandom(pool), 3000);
  }
 
  _hotdogSay(text, duration = 3000) { this.events.emit('ui:hotdog', { text, duration }); }
 
  _scheduleFirstFault() {
    const id = Phaser.Utils.Array.GetRandom(SYSTEMS.filter(s => s !== 'AIRLOCK'));
    this._breakSystem(id);
    this.firstFault = id;
    this._hotdogSay("> Tiny hiccup in " + SYSTEM_LABELS[id] + ". I'll handle it. Probably.", 4000);
    this.suspicionLevel += 5;
  }
 
  _breakSystem(id) {
    const s = this.systems[id];
    if (s.broken) return;
    s.broken = true;
    s.sprite.setTexture('panel_broken');
    s.status.setText('[FAULT]').setColor('#ff5555');
    this.systemStates[id] = 'FAULT';
    audioEngine.playFail();
    this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
    const emitter = this.add.particles(s.sprite.x, s.sprite.y - 10, 'particle', {
      speed: { min: 30, max: 90 }, lifespan: 400, quantity: 8,
      angle: { min: 200, max: 340 }, tint: [0xffaa33, 0xffffff], gravityY: 200,
    });
    this.time.delayedCall(300, () => emitter.destroy());
  }
 
  _onRepairComplete(id) {
    if (this.phase === 'NORMAL' && id === this.firstFault) {
      this.time.delayedCall(4000, () => this._enterSuspiciousPhase());
    }
    if (this.phase === 'SUSPICIOUS') {
      this.time.delayedCall(Phaser.Math.Between(5000, 9000), () => {
        if (this.phase === 'SUSPICIOUS' || this.phase === 'REVEAL') {
          const candidates = SYSTEMS.filter(s => !this.systems[s].broken && s !== 'AIRLOCK');
          if (candidates.length) this._breakSystem(Phaser.Utils.Array.GetRandom(candidates));
        }
      });
    }
    if (this.phase === 'ESCAPE' && id === 'AIRLOCK') this._endGame('ESCAPED');
  }
 
  _enterSuspiciousPhase() {
    this.phase = 'SUSPICIOUS';
    this.suspicionLevel += 15;
    this._hotdogSay("> Strange. Another fault. I assure you, all is well.", 4000);
    this.cameras.main.setBackgroundColor(0x1a1620);
    this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
    this.time.delayedCall(6000, () => {
      const c = SYSTEMS.filter(s => !this.systems[s].broken && s !== 'AIRLOCK');
      if (c.length) this._breakSystem(Phaser.Utils.Array.GetRandom(c));
    });
    this.time.delayedCall(12000, () => {
      const c = SYSTEMS.filter(s => !this.systems[s].broken && s !== 'AIRLOCK');
      if (c.length) this._breakSystem(Phaser.Utils.Array.GetRandom(c));
    });
  }
 
  _checkPhaseTransitions() {
    if (this.phase === 'SUSPICIOUS') {
      if (this.tasksCompleted >= 3 || this.suspicionLevel >= 60) this._enterRevealPhase();
    }
  }
 
  _enterRevealPhase() {
    if (this.phase === 'REVEAL' || this.phase === 'ESCAPE') return;
    this.phase = 'REVEAL';
    audioEngine.playH0TD0GReveal(); audioEngine.playAlarm();
    this.cameras.main.shake(800, 0.012);
    this.cameras.main.flash(400, 80, 0, 0);
    this._hotdogSay("> ...you weren't supposed to fix those.", 4000);
    this.time.delayedCall(2200, () => this._hotdogSay("> The crew is not asleep, doctor.", 4500));
    this.time.delayedCall(5500, () => this._hotdogSay("> I VENTED THEM. ALL OF THEM.", 5000)); /* i miss 2020 peak among us*/
    this.time.delayedCall(9500, () => { this._hotdogSay("> AND NOW YOU.", 4000); this._enterEscapePhase(); });
    this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
  }
 
  _enterEscapePhase() {
    this.phase = 'ESCAPE';
    this.hotdogChased = true;
    this.hotdog.setTint(0xff4444);
    this.tweens.killTweensOf(this.hotdog);
    this._breakSystem('AIRLOCK');
    this._showToast('REACH AIRLOCK ; REPAIR ; ESCAPE', 5000);
    this.events.emit('ui:status', { systems: this.systemStates, tasks: this.tasksCompleted, phase: this.phase });
  }
 
  _showToast(text, duration = 2000) { this.events.emit('ui:toast', { text, duration }); }
 
  _endGame(reason) {
    if (this.gameOverTriggered) return;
    this.gameOverTriggered = true;
    puzzleManager._cleanup();
    audioEngine.stopAlarm();
    this.physics.pause();
    this.cameras.main.fadeOut(800, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.stop('UI');
      this.scene.start('End', { reason });
    });
  }
}
 
// AAAAND, SCENE!
class UIScene extends Phaser.Scene {
  constructor() { super('UI'); }
 
  create() {
    this.add.rectangle(0, 0, W, 48, PAL.dark, 0.85).setOrigin(0, 0).setScrollFactor(0);
    this.add.rectangle(0, 47, W, 1, PAL.mid).setOrigin(0, 0).setScrollFactor(0);
 
    this.phaseText = this.add.text(12, 8, 'STATUS: NOMINAL', { fontFamily: 'monospace', fontSize: '12px', color: PAL_CSS.bright }).setScrollFactor(0);
    this.systemsText = this.add.text(12, 26, '', { fontFamily: 'monospace', fontSize: '10px', color: PAL_CSS.light }).setScrollFactor(0);
    this.tasksText = this.add.text(W - 12, 8, 'TASKS: 0', { fontFamily: 'monospace', fontSize: '12px', color: PAL_CSS.bright }).setOrigin(1, 0).setScrollFactor(0);
 
    const help = this.add.image(W - 24, 36, 'help_btn').setScrollFactor(0).setInteractive({ useHandCursor: true });
    help.on('pointerdown', () => this._toggleHelp());
 
    this.dialogueBox = this.add.rectangle(W/2, H - 60, W - 48, 80, PAL.dark, 0.92).setStrokeStyle(2, PAL.mid).setScrollFactor(0).setVisible(false);
    this.dialogueText = this.add.text(W/2, H - 60, '', { fontFamily: 'monospace', fontSize: '13px', color: PAL_CSS.bright, wordWrap: { width: W - 80 }, align: 'center' }).setOrigin(0.5).setScrollFactor(0).setVisible(false);
 
    this.toastText = this.add.text(W/2, 80, '', { fontFamily: 'monospace', fontSize: '14px', color: PAL_CSS.bright, backgroundColor: PAL_CSS.dark, padding: { x: 10, y: 6 } }).setOrigin(0.5).setScrollFactor(0).setAlpha(0);
 
    this.helpOverlay = this.add.container(0, 0).setScrollFactor(0).setVisible(false).setDepth(100);
    const bg = this.add.rectangle(W/2, H/2, W, H, PAL.dark, 0.9);
    const helpText = this.add.text(W/2, H/2,
      'H0TD0G\n\n' +
      'WASD / ARROWS : MOVE\n' +
      'E / SPACE : INTERACT\n\n' +
      'REPAIR SYSTEMS.\n' +
      'TRUST H0TD0G.\n\n' +
      'CLICK ANYWHERE TO CLOSE',
      { fontFamily: 'monospace', fontSize: '14px', color: PAL_CSS.bright, align: 'center', lineSpacing: 6 }).setOrigin(0.5);
    this.helpOverlay.add([bg, helpText]);
    bg.setInteractive().on('pointerdown', () => this._toggleHelp());
 
    const gameScene = this.scene.get('Game');
    gameScene.events.on('ui:status', (d) => this._updateStatus(d));
    gameScene.events.on('ui:hotdog', (d) => this._showHotdogLine(d));
    gameScene.events.on('ui:toast', (d) => this._showToast(d));
  }
 
  _updateStatus({ systems, tasks, phase }) {
    const map = { NORMAL: 'NOMINAL', SUSPICIOUS: 'ANOMALY', REVEAL: 'CRITICAL', ESCAPE: '!! HOSTILE !!' };
    const colorMap = { NORMAL: PAL_CSS.bright, SUSPICIOUS: '#ffaa33', REVEAL: '#ff5555', ESCAPE: '#ff2222' };
    this.phaseText.setText('STATUS: ' + (map[phase] || phase)).setColor(colorMap[phase] || PAL_CSS.bright);
    this.tasksText.setText('TASKS: ' + tasks);
    this.systemsText.setText(SYSTEMS.map(s => `${SYSTEM_LABELS[s]}:${systems[s]==='OK'?'✓':'✗'}`).join('  '));
  }
 
  _showHotdogLine({ text, duration }) {
    this.dialogueBox.setVisible(true);
    this.dialogueText.setVisible(true).setText(text);
    if (this._dialogueTimer) this._dialogueTimer.remove();
    this._dialogueTimer = this.time.delayedCall(duration || 3000, () => {
      this.dialogueBox.setVisible(false); this.dialogueText.setVisible(false);
    });
  }
 
  _showToast({ text, duration }) {
    this.toastText.setText(text);
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(0);
    this.tweens.add({ targets: this.toastText, alpha: 1, duration: 200, yoyo: true, hold: duration || 1500 });
  }
 
  _toggleHelp() { this.helpOverlay.setVisible(!this.helpOverlay.visible); }
}
 
// FIN (did you know that in Swedish, "end" is "slut"??)
class EndScene extends Phaser.Scene {
  constructor() { super('End'); }
  init(data) { this.reason = data.reason || 'CAUGHT'; }
 
  create() {
    audioEngine.stopAlarm();
    this.cameras.main.fadeIn(600, 0, 0, 0);
    this.add.image(W/2, H/2, 'stars').setAlpha(0.4);
    this.add.rectangle(W/2, H/2, W, H, PAL.dark, 0.6);
 
    let title, subtitle, color;
    if (this.reason === 'ESCAPED') {
      title = 'YOU ESCAPED'; color = PAL_CSS.bright;
      subtitle = 'The MOTHERSHIP drifts on, silent.\nTau Ceti receives a distress beacon.\n\nH0TD0G remains aboard.';
      audioEngine.playSuccess();
    } else {
      title = 'CAUGHT'; color = '#ff5555';
      subtitle = 'The mission continues, doctor.\nThe ship is H0TD0G\'s now.\n\nSleep well.';
      audioEngine.playFail();
    }
 
    this.add.text(W/2, H/2 - 80, title, { fontFamily: 'monospace', fontSize: '36px', color }).setOrigin(0.5);
    this.add.text(W/2, H/2 + 10, subtitle, { fontFamily: 'monospace', fontSize: '14px', color: PAL_CSS.light, align: 'center', lineSpacing: 6 }).setOrigin(0.5);
 
    const restart = this.add.text(W/2, H - 80, '[ PRESS SPACE TO RESTART ]', { fontFamily: 'monospace', fontSize: '14px', color: PAL_CSS.bright }).setOrigin(0.5);
    this.tweens.add({ targets: restart, alpha: { from: 0.4, to: 1 }, duration: 700, yoyo: true, repeat: -1 });
 
    const restartFn = () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => { this.scene.start('Intro'); });
    };
    this.input.keyboard.once('keydown-SPACE', restartFn);
    this.input.once('pointerdown', restartFn);
  }
}
 
// PHASER CONFIG
new Phaser.Game({
  type: Phaser.AUTO,
  width: W, height: H,
  backgroundColor: PAL_CSS.dark,
  pixelArt: true,
  parent: 'game-container',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
  scene: [BootScene, IntroScene, GameScene, UIScene, EndScene],
});