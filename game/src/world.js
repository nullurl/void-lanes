// The game's rules and state, with no drawing and no browser in it: Pip the comet pup,
// the scrolling hazards and shards, spawning, collisions, score, lives, waves, combo
// and power-ups. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. Nothing
// here allocates after createWorld returns.

import { FIELD, HAZARD, LANES, LIVES, PLAYER, PLAYER_X, POOL_SIZE, POWERUP, SHARD, WORLD } from './config.js';

export const KIND_SHARD = 0;
export const KIND_SPIKE = 1;
export const KIND_WALL = 2;
export const KIND_MINE = 3;
export const KIND_SHIELD = 4;
export const KIND_MAGNET = 5;

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_DASH = 16;
export const EVENT_POWERUP = 32;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    lane: 1,
    laneY: LANES[1],
    jumpH: 0,
    vy: 0,
    x: PLAYER_X,
    dashTimer: 0,
    dashCooldown: 0,
    invulnerable: 0,
    shield: false,
    magnetTimer: 0,
  };
  const entities = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    entities.push({ active: false, kind: KIND_SHARD, lane: 0, x: 0, y: 0, width: 0, height: 0, bob: 0, scored: false, counted: false });
  }
  const particles = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#ffffff', size: 3 });
  }
  const floaters = [];
  for (let index = 0; index < 12; index += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, max: 1, color: '#ffffff' });
  }
  const state = {
    player,
    entities,
    particles,
    floaters,
    score: 0,
    lives: LIVES,
    wave: 1,
    elapsed: 0,
    spawnTimer: 0.8,
    combo: 0,
    multiplier: 1,
    comboTimer: 0,
    speed: WORLD.speed,
  };

  function reset() {
    player.lane = 1;
    player.laneY = LANES[1];
    player.jumpH = 0;
    player.vy = 0;
    player.x = PLAYER_X;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invulnerable = 0;
    player.shield = false;
    player.magnetTimer = 0;
    for (const entity of entities) entity.active = false;
    for (const particle of particles) particle.active = false;
    for (const floater of floaters) floater.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.spawnTimer = 0.8;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.speed = WORLD.speed;
  }

  function freeEntity() {
    for (let index = 0; index < entities.length; index += 1) if (!entities[index].active) return entities[index];
    return null;
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) if (!particles[index].active) return particles[index];
    return null;
  }

  function freeFloater() {
    for (let index = 0; index < floaters.length; index += 1) if (!floaters[index].active) return floaters[index];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const particle = freeParticle();
      if (particle === null) return;
      const angle = random() * Math.PI * 2;
      const magnitude = speed * (0.4 + random() * 0.8);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * magnitude;
      particle.vy = Math.sin(angle) * magnitude - 60;
      particle.life = 0.5 + random() * 0.4;
      particle.max = particle.life;
      particle.color = color;
      particle.size = 2 + random() * 4;
    }
  }

  function floatText(x, y, text, color) {
    const floater = freeFloater();
    if (floater === null) return;
    floater.active = true;
    floater.x = x;
    floater.y = y;
    floater.text = text;
    floater.life = 1.1;
    floater.max = 1.1;
    floater.color = color;
  }

  function laneYOf(lane) {
    return LANES[lane];
  }

  function spawn(kind, lane, x) {
    const entity = freeEntity();
    if (entity === null) return;
    entity.active = true;
    entity.kind = kind;
    entity.lane = lane;
    entity.x = x;
    entity.bob = random() * Math.PI * 2;
    entity.scored = false;
    entity.counted = false;
    if (kind === KIND_SHARD) {
      entity.width = SHARD.size;
      entity.height = SHARD.size;
      entity.y = laneYOf(lane) - 26;
    } else if (kind === KIND_SPIKE) {
      entity.width = HAZARD.spike.width;
      entity.height = HAZARD.spike.height;
      entity.y = laneYOf(lane) - HAZARD.spike.height;
    } else if (kind === KIND_WALL) {
      entity.width = HAZARD.wall.width;
      entity.height = HAZARD.wall.height;
      entity.y = laneYOf(lane) - 150;
    } else if (kind === KIND_MINE) {
      entity.width = HAZARD.mine.size;
      entity.height = HAZARD.mine.size;
      entity.y = laneYOf(lane) - 112;
    } else {
      entity.width = POWERUP.size;
      entity.height = POWERUP.size;
      entity.y = laneYOf(lane) - 30;
    }
  }

  /** One spawn tick: a readable pattern that always leaves a way through. */
  function spawnTick() {
    const roll = random();
    const lanes = [0, 1, 2];
    // Shuffle the lanes so patterns do not favour one row.
    for (let index = lanes.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      const held = lanes[index];
      lanes[index] = lanes[swap];
      lanes[swap] = held;
    }
    const startX = FIELD.width + 40;
    if (roll < 0.10) {
      // A line of shards across all three lanes: a breather that pays for switching.
      spawn(KIND_SHARD, 0, startX);
      spawn(KIND_SHARD, 1, startX + 90);
      spawn(KIND_SHARD, 2, startX + 180);
    } else if (roll < 0.20) {
      // A power-up alone in a lane: shield and magnet alternate by the wave's parity.
      spawn(state.wave % 2 === 0 ? KIND_MAGNET : KIND_SHIELD, lanes[0], startX);
    } else if (roll < 0.45) {
      // A wall in one lane, a spike in another, a shard in the free lane.
      spawn(KIND_WALL, lanes[0], startX);
      spawn(KIND_SPIKE, lanes[1], startX + 60);
      spawn(KIND_SHARD, lanes[2], startX + 30);
    } else if (roll < 0.65) {
      // A drifting mine in one lane and a spike in another.
      spawn(KIND_MINE, lanes[0], startX);
      spawn(KIND_SPIKE, lanes[1], startX + 40);
      spawn(KIND_SHARD, lanes[2], startX + 120);
    } else {
      // A single hazard plus a shard elsewhere.
      const hazard = random() < 0.5 ? KIND_SPIKE : KIND_MINE;
      spawn(hazard, lanes[0], startX);
      spawn(KIND_SHARD, lanes[1], startX + 50);
      if (random() < 0.5) spawn(KIND_SHARD, lanes[2], startX + 110);
    }
  }

  function spawnInterval() {
    return Math.max(WORLD.minSpawnInterval, WORLD.spawnInterval * WORLD.spawnScale ** (state.wave - 1));
  }

  function playerBox() {
    return {
      x: player.x - PLAYER.width / 2,
      y: player.laneY - player.jumpH - PLAYER.height,
      width: PLAYER.width,
      height: PLAYER.height,
    };
  }

  /**
   * One fixed step. `control` carries this frame's one-shot presses: laneMove (-1/0/1),
   * targetLane (-1 or a lane), jump and dash. With `harmless` set (the title screen's
   * backdrop) things scroll but nothing touches the player and nothing scores.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wave = Math.min(WORLD.maxWave, 1 + Math.floor(state.elapsed / WORLD.waveSeconds));
    if (wave !== state.wave) {
      state.wave = wave;
      if (!harmless) {
        state.score += WORLD.waveBonus;
        events |= EVENT_WAVE;
        floatText(player.x + 60, player.laneY - 110, `WAVE ${wave}  +${WORLD.waveBonus}`, '#ffe66d');
      }
    }
    state.speed = Math.min(WORLD.maxSpeed, WORLD.speed + WORLD.speedPerWave * (state.wave - 1));

    // Lane sliding, jumping and dashing.
    if (control.targetLane >= 0) player.lane = control.targetLane;
    else if (control.laneMove !== 0) player.lane = Math.min(2, Math.max(0, player.lane + control.laneMove));
    const targetY = LANES[player.lane];
    const dy = targetY - player.laneY;
    const slide = PLAYER.laneSpeed * dt;
    player.laneY += dy > slide ? slide : dy < -slide ? -slide : dy;
    if (control.jump && player.jumpH === 0 && player.vy === 0) {
      player.vy = PLAYER.jumpSpeed;
    }
    if (player.vy !== 0 || player.jumpH > 0) {
      player.jumpH += player.vy * dt;
      player.vy -= PLAYER.gravity * dt;
      if (player.jumpH <= 0) {
        player.jumpH = 0;
        player.vy = 0;
      }
    }
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (control.dash && player.dashCooldown <= 0) {
      player.dashTimer = PLAYER.dashInvulnerable;
      player.dashCooldown = PLAYER.dashCooldown;
      events |= EVENT_DASH;
      burst(player.x, player.laneY - 26, '#4fc3f7', 10, 260);
    }
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.x = PLAYER_X + PLAYER.dashDistance * Math.max(0, player.dashTimer / PLAYER.dashInvulnerable);
    } else {
      player.x += (PLAYER_X - player.x) * Math.min(1, dt * 10);
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // Spawning.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnTick();
      state.spawnTimer += spawnInterval();
    }

    // Entities scroll, bob, drift and collide.
    const box = playerBox();
    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      if (!entity.active) continue;
      entity.x -= state.speed * dt;
      entity.bob += dt * 4;
      if (entity.kind === KIND_MINE) entity.y += Math.sin(entity.bob) * 30 * dt;
      if (entity.kind === KIND_SHARD && player.magnetTimer > 0 && !harmless) {
        const cx = entity.x + entity.width / 2;
        const cy = entity.y + entity.height / 2;
        const dx = box.x + box.width / 2 - cx;
        const dy = box.y + box.height / 2 - cy;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < POWERUP.magnetRadius && distance > 1) {
          entity.x += (dx / distance) * 420 * dt;
          entity.y += (dy / distance) * 420 * dt;
        }
      }
      if (entity.x + entity.width < -60) {
        entity.active = false;
        if (!harmless && entity.kind === KIND_SHARD) {
          state.combo = 0;
          state.multiplier = 1;
          state.comboTimer = 0;
        }
        continue;
      }
      // A hazard that slipped past the player without a hit is a dodge.
      if (!harmless && !entity.scored && entity.kind !== KIND_SHARD && entity.kind !== KIND_SHIELD && entity.kind !== KIND_MAGNET) {
        if (entity.x + entity.width < box.x) {
          entity.scored = true;
          state.score += WORLD.dodgePoints;
          if (entity.kind === KIND_SPIKE && player.jumpH > HAZARD.spike.height && !entity.counted) {
            entity.counted = true;
            state.score += WORLD.closePoints;
            floatText(box.x + 40, box.y - 20, `CLOSE +${WORLD.closePoints}`, '#4fc3f7');
          }
        }
      }
      if (harmless || !overlaps(entity, box)) continue;
      if (entity.kind === KIND_SHARD) {
        entity.active = false;
        state.combo += 1;
        state.comboTimer = SHARD.comboWindow;
        state.multiplier = Math.min(SHARD.maxMultiplier, 1 + Math.floor(state.combo / SHARD.comboStep));
        state.score += SHARD.points * state.multiplier;
        events |= EVENT_PICKUP;
        burst(entity.x + entity.width / 2, entity.y + entity.height / 2, '#ffe66d', 8, 220);
        if (state.multiplier > 1) floatText(entity.x, entity.y - 14, `x${state.multiplier}`, '#ffe66d');
      } else if (entity.kind === KIND_SHIELD) {
        entity.active = false;
        player.shield = true;
        events |= EVENT_POWERUP;
        floatText(entity.x, entity.y - 14, 'SHIELD!', '#4fc3f7');
      } else if (entity.kind === KIND_MAGNET) {
        entity.active = false;
        player.magnetTimer = POWERUP.magnetSeconds;
        events |= EVENT_POWERUP;
        floatText(entity.x, entity.y - 14, 'MAGNET!', '#7CFC98');
      } else if (player.dashTimer > 0 || player.invulnerable > 0) {
        // Dashing through a hazard (or flashing after a hit) destroys it: a dash
        // that would have hit pays the brave bonus.
        entity.active = false;
        if (player.dashTimer > 0) {
          state.score += WORLD.bravePoints;
          floatText(entity.x, entity.y - 14, `BRAVE +${WORLD.bravePoints}`, '#ff9f1c');
          burst(entity.x + entity.width / 2, entity.y + entity.height / 2, '#ff9f1c', 12, 300);
        }
      } else if (player.shield) {
        entity.active = false;
        player.shield = false;
        player.invulnerable = 1.0;
        events |= EVENT_HIT;
        burst(box.x + box.width / 2, box.y + box.height / 2, '#4fc3f7', 14, 300);
      } else {
        entity.active = false;
        state.lives -= 1;
        state.combo = 0;
        state.multiplier = 1;
        state.comboTimer = 0;
        player.invulnerable = PLAYER.invulnerable;
        events |= EVENT_HIT;
        burst(box.x + box.width / 2, box.y + box.height / 2, '#ff4d6d', 16, 340);
        if (state.lives === 0) {
          events |= EVENT_OVER;
          break;
        }
      }
    }

    // Particles and floaters age.
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 500 * dt;
    }
    for (let index = 0; index < floaters.length; index += 1) {
      const floater = floaters[index];
      if (!floater.active) continue;
      floater.life -= dt;
      if (floater.life <= 0) floater.active = false;
      else floater.y -= 34 * dt;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
