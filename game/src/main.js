// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the falling pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LANES, PLAYER_X, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DASH, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_POWERUP, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const EMPTY_CONTROL = { laneMove: 0, targetLane: -1, jump: false, dash: false };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/**
 * Where a pointer press lands, in field coordinates: -2 on Pip (jump), -3 on the far
 * right (dash), a lane number on a lane, -1 anywhere else (confirm: start or restart).
 */
function laneAt(x, y) {
  const point = renderer.toLogical(x, y);
  const player = world.state.player;
  const feetY = player.laneY - player.jumpH;
  if (Math.abs(point.x - player.x) < 70 && Math.abs(point.y - (feetY - 26)) < 60) return -2;
  if (point.x > 1100) return -3;
  for (let lane = 0; lane < LANES.length; lane += 1) {
    if (Math.abs(point.y - LANES[lane]) < 70) return lane;
  }
  return -1;
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, laneAt);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.click();
    // Space both starts the game and jumps: swallow this frame's jump so Pip does
    // not hop the instant the game begins.
    input.takeJump();
    input.takeDash();
    announce('Playing. Three lives. Switch lanes, jump the spikes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(control) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, EMPTY_CONTROL, true);
      return;
    }
    if (control.jump && world.state.player.jumpH === 0) audio.jump();
    const events = world.step(STEP, control, false);
    if (events & EVENT_PICKUP) audio.pickup(world.state.multiplier);
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_WAVE) audio.wave();
    if (events & EVENT_POWERUP) audio.powerup();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    audio.setMuted(input.isMuted());
    // On the title and game-over screens any play input starts the game: a click on
    // a lane picks that lane but does not confirm, and Space is confirm as well as jump.
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (input.takeTargetLane() >= 0 || input.takeJump() || input.takeDash()) startGame();
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      const control = {
        laneMove: input.takeLaneMove(),
        targetLane: input.takeTargetLane(),
        jump: input.takeJump(),
        dash: input.takeDash(),
      };
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? control : EMPTY_CONTROL);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      input.takeLaneMove();
      input.takeTargetLane();
      input.takeJump();
      input.takeDash();
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting hazards scroll unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Void Lanes. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
