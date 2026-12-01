// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A neon void: a starfield, three glowing lanes, Pip the comet pup with a tail,
// and canvas text for the HUD and the panels. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.
import { FIELD, FONT, LANES, LIVES, PALETTE, PLAYER } from './config.js';
import { KIND_MAGNET, KIND_MINE, KIND_SHARD, KIND_SHIELD, KIND_SPIKE, KIND_WALL } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const LIFE_SIZE = 22;
const LIFE_GAP = 8;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const comboLabel = cachedLabel('COMBO x');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const waveReachedLabel = cachedLabel('REACHED WAVE ');
  const bestLabel = cachedLabel('BEST ');

  // A fixed starfield: seeded once, so every run paints the same sky.
  const starRandom = createRandom(20261201);
  const stars = [];
  for (let index = 0; index < 110; index += 1) {
    stars.push({ x: starRandom() * FIELD.width, y: starRandom() * FIELD.height, size: 0.6 + starRandom() * 1.8, speed: 12 + starRandom() * 40 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawSky(elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let index = 0; index < stars.length; index += 1) {
      const star = stars[index];
      const x = (star.x - elapsed * star.speed) % FIELD.width;
      const wrapped = x < 0 ? x + FIELD.width : x;
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(elapsed * 2 + index));
      context.globalAlpha = twinkle;
      context.fillStyle = '#cfc6ff';
      context.fillRect(wrapped, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawLanes() {
    for (let index = 0; index < LANES.length; index += 1) {
      const y = LANES[index];
      context.fillStyle = PALETTE.lane;
      context.fillRect(0, y - 58, FIELD.width, 116);
      context.fillStyle = PALETTE.laneLine;
      context.fillRect(0, y - 58, FIELD.width, 3);
      context.fillRect(0, y + 55, FIELD.width, 3);
    }
  }

  function drawShard(entity) {
    const cx = entity.x + entity.width / 2;
    const cy = entity.y + entity.height / 2;
    const radius = entity.width / 2;
    const spin = entity.bob;
    context.save();
    context.translate(cx, cy);
    context.rotate(spin);
    context.fillStyle = PALETTE.shard;
    context.beginPath();
    context.moveTo(0, -radius);
    context.quadraticCurveTo(0, 0, radius, 0);
    context.quadraticCurveTo(0, 0, 0, radius);
    context.quadraticCurveTo(0, 0, -radius, 0);
    context.quadraticCurveTo(0, 0, 0, -radius);
    context.fill();
    context.fillStyle = '#fff6c8';
    context.beginPath();
    context.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawSpike(entity) {
    const x = entity.x;
    const y = entity.y;
    const width = entity.width;
    const height = entity.height;
    context.fillStyle = PALETTE.spike;
    context.beginPath();
    context.moveTo(x, y + height);
    context.lineTo(x + width * 0.25, y + height * 0.25);
    context.lineTo(x + width * 0.5, y + height);
    context.lineTo(x + width * 0.75, y + height * 0.25);
    context.lineTo(x + width, y + height);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffd7de';
    context.beginPath();
    context.moveTo(x + width * 0.25, y + height * 0.25);
    context.lineTo(x + width * 0.5, y + height * 0.55);
    context.lineTo(x + width * 0.75, y + height * 0.25);
    context.closePath();
    context.fill();
  }

  function drawWall(entity) {
    const x = entity.x;
    const y = entity.y;
    const width = entity.width;
    const height = entity.height;
    context.fillStyle = PALETTE.wall;
    context.fillRect(x, y, width, height);
    context.fillStyle = '#a86ee0';
    context.fillRect(x + 6, y + 8, width - 12, 10);
    context.fillRect(x + 6, y + height - 18, width - 12, 10);
    context.strokeStyle = '#ffd166';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 4, y + 40);
    context.lineTo(x + width - 4, y + 70);
    context.moveTo(x + 4, y + 90);
    context.lineTo(x + width - 4, y + 120);
    context.stroke();
  }

  function drawMine(entity) {
    const cx = entity.x + entity.width / 2;
    const cy = entity.y + entity.height / 2;
    const radius = entity.width / 2;
    context.fillStyle = PALETTE.mine;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a0a24';
    context.beginPath();
    context.arc(cx - radius * 0.28, cy - radius * 0.28, radius * 0.16, 0, Math.PI * 2);
    context.arc(cx + radius * 0.28, cy - radius * 0.28, radius * 0.16, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#ffd7de';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, cy + radius * 0.1, radius * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
    context.stroke();
    // Spikes around the mine.
    context.fillStyle = PALETTE.mine;
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2 + entity.bob * 0.2;
      const tipX = cx + Math.cos(angle) * (radius + 9);
      const tipY = cy + Math.sin(angle) * (radius + 9);
      const baseX = cx + Math.cos(angle) * radius * 0.7;
      const baseY = cy + Math.sin(angle) * radius * 0.7;
      context.beginPath();
      context.moveTo(baseX - 4, baseY - 4);
      context.lineTo(tipX, tipY);
      context.lineTo(baseX + 4, baseY + 4);
      context.closePath();
      context.fill();
    }
  }

  function drawPowerup(entity) {
    const cx = entity.x + entity.width / 2;
    const cy = entity.y + entity.height / 2;
    const radius = entity.width / 2;
    const color = entity.kind === KIND_SHIELD ? PALETTE.shield : PALETTE.magnet;
    context.strokeStyle = color;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = color;
    context.beginPath();
    context.arc(cx, cy, radius * 0.45, 0, Math.PI * 2);
    context.fill();
    text(entity.kind === KIND_SHIELD ? 'S' : 'M', cx, cy + 7, 22, '#0b0716', 'center');
  }

  function drawEntities(state) {
    const entities = state.entities;
    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      if (!entity.active) continue;
      if (entity.kind === KIND_SHARD) drawShard(entity);
      else if (entity.kind === KIND_SPIKE) drawSpike(entity);
      else if (entity.kind === KIND_WALL) drawWall(entity);
      else if (entity.kind === KIND_MINE) drawMine(entity);
      else drawPowerup(entity);
    }
  }

  function drawParticles(state) {
    for (let index = 0; index < state.particles.length; index += 1) {
      const particle = state.particles[index];
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.max);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  function drawFloaters(state) {
    context.textBaseline = 'alphabetic';
    for (let index = 0; index < state.floaters.length; index += 1) {
      const floater = state.floaters[index];
      if (!floater.active) continue;
      context.globalAlpha = Math.max(0, floater.life / floater.max);
      text(floater.text, floater.x, floater.y, 22, floater.color, 'left');
    }
    context.globalAlpha = 1;
  }

  function drawPlayer(state) {
    const player = state.player;
    if (player.invulnerable > 0 && player.dashTimer <= 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const cx = player.x;
    const feetY = player.laneY - player.jumpH;
    // Comet tail: three fading flames behind Pip.
    for (let index = 0; index < 3; index += 1) {
      const tailX = cx - 34 - index * 16;
      const tailSize = 20 - index * 5;
      context.globalAlpha = 0.55 - index * 0.16;
      context.fillStyle = index === 0 ? '#ff9f1c' : '#f4842b';
      context.beginPath();
      context.arc(tailX, feetY - 26, tailSize / 2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Shield ring.
    if (player.shield) {
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(cx, feetY - 26, 40, 0, Math.PI * 2);
      context.stroke();
    }
    // Magnet aura.
    if (player.magnetTimer > 0) {
      context.strokeStyle = PALETTE.magnet;
      context.globalAlpha = 0.4;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(cx, feetY - 26, 52, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Body: a round comet pup, gold with a dark belly, two ears and bright eyes.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(cx, feetY - 26, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerDark;
    context.beginPath();
    context.moveTo(cx - 20, feetY - 44);
    context.lineTo(cx - 26, feetY - 62);
    context.lineTo(cx - 8, feetY - 48);
    context.closePath();
    context.moveTo(cx + 20, feetY - 44);
    context.lineTo(cx + 26, feetY - 62);
    context.lineTo(cx + 8, feetY - 48);
    context.closePath();
    context.fill();
    context.fillStyle = '#3a2410';
    context.beginPath();
    context.arc(cx + 8, feetY - 30, 4, 0, Math.PI * 2);
    context.arc(cx + 18, feetY - 30, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#3a2410';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx + 13, feetY - 20, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    context.stroke();
    // Dash cooldown: a small arc under Pip while it recharges.
    if (player.dashCooldown > 0) {
      context.strokeStyle = '#4fc3f7';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(cx, feetY + 6, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - player.dashCooldown / PLAYER.dashCooldown));
      context.stroke();
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 18, 30, PALETTE.text, 'left');
    text(waveLabel(state.wave), FIELD.width / 2, 18, 30, PALETTE.text, 'center');
    if (state.multiplier > 1) text(comboLabel(state.multiplier), FIELD.width / 2, 56, 22, PALETTE.gold, 'center');
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 12, 18, 30, PALETTE.text, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      const y = 24;
      context.fillStyle = life < state.lives ? '#ff4d6d' : '#3a2b52';
      context.beginPath();
      context.moveTo(x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.9);
      context.bezierCurveTo(x - 4, y + LIFE_SIZE * 0.45, x + 2, y - 2, x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.28);
      context.bezierCurveTo(x + LIFE_SIZE - 2, y - 2, x + LIFE_SIZE + 4, y + LIFE_SIZE * 0.45, x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.9);
      context.fill();
    }
    if (state.player.shield) text('SHIELD', FIELD.width - 24, 56, 20, PALETTE.shield, 'right');
    else if (state.player.magnetTimer > 0) text(`MAGNET ${Math.ceil(state.player.magnetTimer)}`, FIELD.width - 24, 56, 20, PALETTE.magnet, 'right');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.laneLine;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 52, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Ride the neon void with Pip, the comet pup.',
    'Switch lanes with ↑ ↓ or W S. Jump spikes with Space.',
    'Dash through danger with Shift — a brave dash pays +25.',
    'Catch star shards to build your combo.',
    'Walls must be dodged. Mines punish jumpers.',
    '',
  ];
  const PAUSED_LINES = ['The void will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the sky, the lanes, the entities, Pip, the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state.elapsed);
    drawLanes();
    drawEntities(state);
    drawParticles(state);
    drawPlayer(state);
    drawFloaters(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('VOID LANES', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = waveReachedLabel(state.wave);
      OVER_LINES[2] = bestLabel(best);
      drawPanel('Game over', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Canvas device pixels back to field coordinates, for pointer input. */
    toLogical(px, py) {
      return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
    },
  };
}
