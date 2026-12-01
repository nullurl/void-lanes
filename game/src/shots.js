// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (look ahead in each lane, keep clear of hazards, chase the nearest shard when that is
// safe, jump a spike that is about to arrive), so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { FIELD, LANES, PLAYER, STEP } from './config.js';
import { EVENT_OVER, KIND_MINE, KIND_SHARD, KIND_SPIKE, KIND_WALL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;
/** How far ahead, in seconds, the autopilot checks each lane: the play scene's pilot looks
 * well ahead and keeps all its lives; the end scene's looks only a moment ahead, so it is
 * caught out once the scroll speeds up, as a hurried player is. */
const HORIZON_PLAY = 0.9;
const HORIZON_END = 0.3;
/** A spike is jumped when it is this close: the jump clears it only while Pip is high
 * enough, so jumping earlier lands Pip on the spike. */
const JUMP_GAP = 140;
/** How far ahead the pilot checks for a mine or wall above a jump: a jump into either
 * is a hit, so a blocked jump means switching lanes instead. */
const OVERHEAD_CHECK = 300;

/**
 * Whether standing grounded in `lane` is hit within `horizon` seconds. `hardOnly` counts
 * only walls and mines: spikes are jumpable, so they do not decide a lane change.
 * The pilot checks the world as it is, then steps the hazard positions forward in its head.
 */
export function dangerInLane(state, lane, horizon, speed, hardOnly) {
  const playerX = state.player.x;
  const targetY = LANES[lane];
  const startY = state.player.laneY;
  // How long the slide toward the lane takes: while Pip is still sliding, a spike in
  // a lane it crosses is as deadly as a wall (Pip cannot jump mid-slide), so spikes
  // count until the slide ends; once Pip stands in the lane, spikes are jumpable again.
  const slideTime = Math.abs(targetY - startY) / PLAYER.laneSpeed;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    // Where Pip is while sliding from where it is toward the lane: a mine or wall in
    // the destination lane can catch Pip mid-slide, not only once it arrives there.
    const slide = PLAYER.laneSpeed * t;
    const laneY = targetY > startY ? Math.min(targetY, startY + slide) : Math.max(targetY, startY - slide);
    const playerTop = laneY - PLAYER.height;
    const playerBottom = laneY;
    for (let index = 0; index < state.entities.length; index += 1) {
      const entity = state.entities[index];
      if (!entity.active) continue;
      if (entity.kind === KIND_SHARD) continue;
      if (hardOnly && t >= slideTime && entity.kind === KIND_SPIKE) continue;
      // No lane filter: the hazard's own y decides whether it meets Pip, so a hazard
      // in a lane Pip slides through counts too. A grounded Pip only ever meets its
      // own lane's hazards; a sliding Pip meets whatever its box sweeps across.
      const x = entity.x - speed * t;
      if (x + entity.width < playerX - PLAYER.width / 2 || x > playerX + PLAYER.width / 2) continue;
      const top = entity.y;
      const bottom = entity.y + entity.height;
      if (bottom > playerTop && top < playerBottom) return t;
    }
  }
  return Infinity;
}

/** Whether a jump in the current lane is safe: no mine or wall overhead in the jump's arc. */
function jumpIsClear(state) {
  const lane = state.player.lane;
  for (let index = 0; index < state.entities.length; index += 1) {
    const entity = state.entities[index];
    if (!entity.active || entity.lane !== lane) continue;
    if (entity.kind !== KIND_MINE && entity.kind !== KIND_WALL) continue;
    const gap = entity.x - state.player.x;
    if (gap > -40 && gap < OVERHEAD_CHECK) return false;
  }
  return true;
}

function nearestShardLane(state) {
  let bestLane = -1;
  let bestX = Infinity;
  for (let index = 0; index < state.entities.length; index += 1) {
    const entity = state.entities[index];
    if (!entity.active || entity.kind !== KIND_SHARD) continue;
    if (entity.x < state.player.x) continue;
    if (entity.x < bestX) {
      bestX = entity.x;
      bestLane = entity.lane;
    }
  }
  return bestLane;
}

/** One step of the autopilot: a lane move (-1/0/1), whether to jump, never a dash. */
export function autopilot(state, horizon) {
  const lane = state.player.lane;
  const speed = state.speed;
  const hardDanger = dangerInLane(state, lane, horizon, speed, true);
  let wanted = lane;
  if (hardDanger === Infinity) {
    const shardLane = nearestShardLane(state);
    if (shardLane >= 0 && shardLane !== lane) {
      // Chase the shard only when that lane is not about to be hit hard either.
      if (dangerInLane(state, shardLane, horizon, speed, true) === Infinity) wanted = shardLane;
    }
  } else {
    // A wall or mine is coming in this lane: move to the lane that stays safe longest.
    let bestLane = lane;
    let bestTime = hardDanger;
    for (let candidate = 0; candidate < 3; candidate += 1) {
      if (candidate === lane) continue;
      const time = dangerInLane(state, candidate, horizon, speed, true);
      if (time > bestTime) {
        bestTime = time;
        bestLane = candidate;
      }
    }
    wanted = bestLane;
  }
  // A spike arriving in this lane right now: jump it, but only when the arc is clear
  // and Pip is not busy switching lanes or fleeing a wall or mine: a jump cannot
  // clear a wall, and jumping while sliding lands Pip in the next lane's danger.
  const sliding = Math.abs(state.player.laneY - LANES[lane]) > 1;
  const spikeNear = state.entities.some((entity) => {
    if (!entity.active || entity.kind !== KIND_SPIKE || entity.lane !== lane) return false;
    const gap = entity.x - state.player.x;
    return gap > 0 && gap < JUMP_GAP;
  });
  const move = wanted > lane ? 1 : wanted < lane ? -1 : 0;
  return { laneMove: move, targetLane: -1, jump: spikeNear && jumpIsClear(state) && state.player.jumpH === 0 && !sliding && hardDanger === Infinity, dash: false };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { laneMove: 0, targetLane: -1, jump: false, dash: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, horizon), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
