// Every tuning number and colour in one place. VOID LANES is a three-lane side-view
// runner: the playfield is a fixed 1280x720 logical area, the renderer scales it to
// the window, and no rule below depends on the screen size. Hazards scroll in from
// the right; the player (Pip, a comet pup) runs on the left, switches lanes with
// up/down, jumps spikes with Space, and dashes through danger with Shift.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The three lanes, top to bottom: the y of each lane's running line (the player's feet). */
export const LANES = [300, 470, 640];
export const PLAYER_X = 250;

export const PLAYER = {
  width: 58,
  height: 52,
  /** Pixels per second the player slides between lanes. */
  laneSpeed: 980,
  /** Jump take-off speed; gravity pulls back down. */
  jumpSpeed: 820,
  gravity: 2600,
  /** Invulnerable seconds after a hit. */
  invulnerable: 1.5,
  /** Dash: how far forward the burst carries, its invulnerability and its cooldown. */
  dashDistance: 170,
  dashInvulnerable: 0.4,
  dashCooldown: 1.2,
};

export const LIVES = 3;

export const WORLD = {
  /** Scroll speed, pixels per second, at wave 1; grows per wave. */
  speed: 260,
  speedPerWave: 20,
  maxSpeed: 520,
  /** Seconds between spawn ticks at wave 1; shrinks per wave. */
  spawnInterval: 0.95,
  spawnScale: 0.93,
  minSpawnInterval: 0.42,
  /** Seconds of play per wave, and the last wave: speeds and rates stop growing there. */
  waveSeconds: 15,
  maxWave: 12,
  /** A hazard that scrolls past the player without a hit is worth this. */
  dodgePoints: 1,
  /** Dashing through a hazard that would have hit is worth this. */
  bravePoints: 25,
  /** A spike jumped clean over at close range is worth this. */
  closePoints: 5,
  /** Bonus for surviving a whole wave. */
  waveBonus: 50,
};

export const SHARD = {
  size: 30,
  points: 10,
  /** Consecutive pickups raise the multiplier: +1 step every 4 pickups, capped. */
  comboStep: 4,
  maxMultiplier: 5,
  /** Seconds without a pickup before the combo decays away. */
  comboWindow: 3,
};

export const HAZARD = {
  spike: { width: 54, height: 46 },
  wall: { width: 46, height: 150 },
  mine: { size: 44 },
};

export const POWERUP = {
  size: 40,
  /** Seconds a magnet pulls shards in. */
  magnetSeconds: 6,
  magnetRadius: 240,
};

export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#0b0716',
  skyTop: '#150b2e',
  skyBottom: '#0b0716',
  lane: '#1c1440',
  laneLine: '#3b2d7a',
  player: '#ffd166',
  playerDark: '#f4842b',
  spike: '#ff4d6d',
  wall: '#7b2fbe',
  mine: '#ff5da2',
  shard: '#ffe66d',
  shield: '#4fc3f7',
  magnet: '#7CFC98',
  panel: '#1a1233',
  text: '#f4f1ff',
  muted: '#a89fd0',
  gold: '#ffe66d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'void-lanes.best';
