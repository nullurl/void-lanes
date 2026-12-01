# void-lanes

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/nullurl/void-lanes/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/nullurl/void-lanes/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Void Lanes — ride the neon void with Pip, the comet pup. Switch between three glowing lanes, jump the void-spikes, dash straight through danger for a brave bonus, and catch star shards to build a combo multiplier. Walls must be dodged, drifting mines punish jumpers, and every 15 seconds a new wave scrolls faster with a survival bonus. Score at the top, lives in the corner, wave in the middle, and a game over that shows your final score.

- **Play:** `↑`/`↓` or `W`/`S` switch lanes, `Space` jump, `Shift`/`X` dash, `P` pause, `M` mute. Mouse: click a lane to move there, click Pip to jump, click the far right to dash.
- **Score:** shards +10 × combo multiplier (up to ×5), dodged hazards +1, a jumped spike at close range +5, a dash through a hazard +25, each survived wave +50.
- **Power-ups:** shield (one free hit) and magnet (shards fly to you for 6 seconds).
- **Tech:** plain static files under `game/`, no build step, no network. `game/index.html` opens in desktop Chrome and plays offline. Sounds are synthesized with WebAudio.

Built for the [best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000) on make.fun.

## Run it

```sh
cd game && python3 -m http.server 8080
```

Then open http://localhost:8080 in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=9xrvxpg6&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
