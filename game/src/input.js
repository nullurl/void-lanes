// Keyboard and pointer input. Lane changes, jumps and dashes are one-shot presses,
// queued as flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. A pointer click on a lane picks that lane; a click on
// the player jumps; a click on the far right dashes.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LANE_UP = new Set(['ArrowUp', 'KeyW']);
const LANE_DOWN = new Set(['ArrowDown', 'KeyS']);
const JUMP = new Set(['Space']);
const DASH = new Set(['ShiftLeft', 'ShiftRight', 'KeyX']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, laneAt) {
  let actions = 0;
  let laneMove = 0;
  let jump = false;
  let dash = false;
  let targetLane = -1;
  let muted = false;

  window.addEventListener('keydown', (event) => {
    let handled = false;
    if (LANE_UP.has(event.code)) {
      if (!event.repeat) laneMove -= 1;
      handled = true;
    } else if (LANE_DOWN.has(event.code)) {
      if (!event.repeat) laneMove += 1;
      handled = true;
    }
    // Space is both jump and confirm: on the title and game-over screens it starts
    // the game, in play it jumps. The loop swallows the jump on the starting frame.
    if (JUMP.has(event.code)) {
      if (!event.repeat) jump = true;
      handled = true;
    }
    if (DASH.has(event.code)) {
      if (!event.repeat) dash = true;
      handled = true;
    }
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      handled = true;
    }
    if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      handled = true;
    }
    if (MUTE.has(event.code)) {
      if (!event.repeat) muted = !muted;
      handled = true;
    }
    if (handled) event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing held is tracked here.
  window.addEventListener('blur', () => {
    laneMove = 0;
    jump = false;
    dash = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    const lane = laneAt(x, y);
    if (lane === -2) {
      // On the player: jump.
      jump = true;
    } else if (lane === -3) {
      // Far right of the field: dash.
      dash = true;
    } else if (lane >= 0) {
      targetLane = lane;
    } else {
      actions |= ACTION_CONFIRM;
    }
  });

  return {
    /** One-shot lane steps queued since the last call (-1 up, +1 down, 0 none). */
    takeLaneMove() {
      const taken = laneMove;
      laneMove = 0;
      return taken;
    },
    /** A lane the pointer picked since the last call, or -1. */
    takeTargetLane() {
      const taken = targetLane;
      targetLane = -1;
      return taken;
    },
    /** Whether a jump was pressed since the last call. */
    takeJump() {
      const taken = jump;
      jump = false;
      return taken;
    },
    /** Whether a dash was pressed since the last call. */
    takeDash() {
      const taken = dash;
      dash = false;
      return taken;
    },
    /** Whether sound is muted (toggled with M). */
    isMuted() {
      return muted;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
