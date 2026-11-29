// Tinkerworks — build & break physics sandbox. Bootstrap, game loop and
// all player interaction. The simulation itself lives in physics.js, the
// parts in parts.js, the challenges in challenges.js.
import { CHALLENGES, makeChallengeRun, makeGround, scoreBridge, scoreLaunch, scoreQuake, startTest } from './challenges.js';
import { makeWorld, stepWorld } from './physics.js';
import { makeRng } from './rng.js';
import { PARTS, GRID, placeAnchor, placeBall, placeBeam, placePlank, placeRope, placeWheel, partAt, removePart, snap } from './parts.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { makeAudio, playClick, playPlace, playQuakeRumble, playSnap, playThud, playWin } from './audio.js';
import { BUILD_TOP, TOOLBAR_H, buttonAt, canvasPos, makeInput, toolbarButtons } from './input.js';

const STEP = 1 / 60;
const SEED = 20261129;

function newGame(challengeId) {
  const challenge = CHALLENGES[challengeId];
  const world = makeWorld(SEED);
  world.placed = [];
  return {
    challenge,
    ground: makeGround(challenge),
    world,
    run: makeChallengeRun(challenge),
    input: makeInput(),
    audio: makeAudio(),
    rng: makeRng(SEED),
    testBall: null,
    testBallPrev: null,
    ringPassed: false,
    flash: null,
    rotateSnap: false,
  };
}

function flash(game, text) {
  game.flash = { text, until: performance.now() + 2600 };
}

function resetChallenge(game, challengeId) {
  const fresh = newGame(challengeId ?? game.challenge.id);
  Object.assign(game, fresh);
}

function costOf(kind) {
  return PARTS[kind]?.cost ?? 0;
}

function tryPlace(game, part, kind) {
  const cost = costOf(kind);
  if (game.run.spent + cost > game.challenge.budget) {
    flash(game, `Not enough budget — that ${PARTS[kind].name} costs ${cost} pts.`);
    removePart(game.world, part);
    return false;
  }
  game.world.placed.push(part);
  game.run.spent += cost;
  playPlace(game.audio);
  return true;
}

function spawnTestBall(game) {
  const ball = placeBall(game.world, 240, 396);
  const p = ball.particles[0];
  p.ox = p.x - 14; // fast rolling start to the right, so it can climb a ramp
  game.testBall = ball;
  game.testBallPrev = { x: p.x, y: p.y };
  game.ringPassed = false;
  return ball;
}

function removeTestBall(game) {
  if (!game.testBall) return;
  removePart(game.world, game.testBall);
  game.testBall = null;
}

function startTesting(game) {
  if (game.run.phase !== 'build') return;
  startTest(game.run);
  if (game.challenge.id === 'bridge' || game.challenge.id === 'launch') spawnTestBall(game);
  if (game.challenge.id === 'quake') {
    game.world.quake = 3.5;
    game.world.quakePhase = 0;
    playQuakeRumble(game.audio);
  }
  playClick(game.audio);
}

function backToBuild(game) {
  removeTestBall(game);
  game.run.phase = 'build';
  game.run.message = game.challenge.tagline;
  game.world.quake = 0;
  playClick(game.audio);
}

function finishDrag(game) {
  const input = game.input;
  const drag = input.drag;
  if (!drag) return;
  input.drag = null;
  if (game.run.phase !== 'build') return;
  let x1 = snap(input.mouse.x);
  let y1 = snap(Math.max(BUILD_TOP, input.mouse.y));
  if (input.rotateSnap) {
    const dx = x1 - drag.x0;
    const dy = y1 - drag.y0;
    const len = Math.hypot(dx, dy);
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    x1 = drag.x0 + Math.round((Math.cos(ang) * len) / GRID) * GRID;
    y1 = drag.y0 + Math.round((Math.sin(ang) * len) / GRID) * GRID;
  }
  const len = Math.hypot(x1 - drag.x0, y1 - drag.y0);
  if (len < GRID) return; // a tap, not a part
  let part = null;
  if (input.tool === 'beam') part = placeBeam(game.world, drag.x0, drag.y0, x1, y1);
  else if (input.tool === 'plank') part = placePlank(game.world, drag.x0, drag.y0, x1, y1);
  else if (input.tool === 'rope') part = placeRope(game.world, drag.x0, drag.y0, x1, y1, game.rng);
  if (part) tryPlace(game, part, input.tool);
}

function placeAtClick(game, x, y) {
  if (game.run.phase !== 'build') return;
  const sx = snap(x);
  const sy = snap(Math.max(BUILD_TOP, y));
  if (game.input.tool === 'ball') {
    const part = placeBall(game.world, sx, sy);
    tryPlace(game, part, 'ball');
  } else if (game.input.tool === 'wheel') {
    const part = placeWheel(game.world, sx, sy);
    tryPlace(game, part, 'wheel');
  } else if (game.input.tool === 'anchor') {
    const part = placeAnchor(game.world, sx, sy);
    tryPlace(game, part, 'anchor');
  } else if (game.input.tool === 'eraser') {
    const part = partAt(game.world, x, y, 20);
    if (part && part !== game.testBall) {
      removePart(game.world, part);
      const i = game.world.placed.indexOf(part);
      if (i >= 0) game.world.placed.splice(i, 1);
      game.run.spent = Math.max(0, game.run.spent - Math.floor(costOf(part.kind) / 2));
      playClick(game.audio);
    }
  }
}

function challengeTabAt(ctx, x, y) {
  if (y < 66 || y > 88) return null;
  const tabs = ['free', 'bridge', 'launch', 'quake'];
  ctx.font = 'bold 12px sans-serif';
  let tx = 12;
  for (const id of tabs) {
    const label = id === 'free' ? 'FREE PLAY' : id.toUpperCase();
    const w = ctx.measureText(label).width + 22;
    if (x >= tx && x <= tx + w) return id;
    tx += w + 6;
  }
  return null;
}

function handleAction(game, id) {
  if (id === 'test') {
    if (game.run.phase === 'build') startTesting(game);
    else backToBuild(game);
  } else if (id === 'gust') {
    game.world.windTarget = (game.rng() < 0.5 ? -1 : 1) * 320;
    playClick(game.audio);
  } else if (id === 'quake') {
    if (game.run.phase === 'build') startTesting(game);
    game.world.quake = 3.5;
    game.world.quakePhase = 0;
    playQuakeRumble(game.audio);
  } else if (id === 'clear') {
    resetChallenge(game, game.challenge.id);
    playClick(game.audio);
  }
}

function scoreFrame(game) {
  const run = game.run;
  if (run.phase !== 'testing') return;
  if (game.challenge.id === 'bridge' && game.testBall) {
    const b = game.testBall.particles[0];
    const stats = game.world.constraints.filter((c) => c.broken).length;
    scoreBridge(run, b.x, b.y, stats > 0);
  } else if (game.challenge.id === 'launch' && game.testBall && game.challenge.ring) {
    const b = game.testBall.particles[0];
    const ring = game.challenge.ring;
    if (!game.ringPassed && game.testBallPrev) {
      const wasOut = Math.hypot(game.testBallPrev.x - ring.x, game.testBallPrev.y - ring.y) > ring.r;
      const isIn = Math.hypot(b.x - ring.x, b.y - ring.y) <= ring.r;
      if (wasOut && isIn) game.ringPassed = true;
    }
    game.testBallPrev = { x: b.x, y: b.y };
    scoreLaunch(run, b.x, b.y, ring, game.ringPassed);
  } else if (game.challenge.id === 'quake') {
    let top = 420;
    for (const part of game.world.placed) {
      for (const p of part.particles) {
        if (!p.dead && p.kind !== 'ball') top = Math.min(top, p.y);
      }
    }
    const intact = game.world.constraints.filter((c) => !c.broken).length;
    const broken = game.world.constraints.filter((c) => c.broken).length;
    const done = game.world.quake <= 0 && run.testTime > 3.6;
    scoreQuake(run, top, intact, broken, done);
  }
  if (run.phase === 'won') playWin(game.audio);
}

function bindInput(game, canvas, ctx) {
  // NOTE: always read game.input live — resetChallenge replaces the object.
  const input = game.input;
  canvas.addEventListener('mousedown', (e) => {
    const inp = game.input;
    const p = canvasPos(canvas, e.clientX, e.clientY);
    inp.mouse = { x: p.x, y: p.y, down: true };
    const btn = buttonAt(toolbarButtons(canvas.width), p.x, p.y);
    if (btn) {
      if (btn.kind === 'tool') {
        inp.tool = btn.id;
        playClick(game.audio);
      } else handleAction(game, btn.id);
      return;
    }
    const tab = challengeTabAt(ctx, p.x, p.y);
    if (tab && tab !== game.challenge.id) {
      resetChallenge(game, tab);
      playClick(game.audio);
      return;
    }
    if (p.y < TOOLBAR_H) return;
    if (inp.tool === 'beam' || inp.tool === 'plank' || inp.tool === 'rope') {
      inp.drag = { x0: snap(p.x), y0: snap(Math.max(BUILD_TOP, p.y)) };
    } else {
      placeAtClick(game, p.x, p.y);
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(canvas, e.clientX, e.clientY);
    game.input.mouse = { x: p.x, y: p.y, down: game.input.mouse.down };
  });
  window.addEventListener('mouseup', () => {
    game.input.mouse.down = false;
    finishDrag(game);
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '7') {
      game.input.tool = ['beam', 'plank', 'ball', 'wheel', 'rope', 'anchor', 'eraser'][Number(k) - 1];
      playClick(game.audio);
    } else if (k === ' ') {
      e.preventDefault();
      handleAction(game, 'test');
    } else if (k === 'g') handleAction(game, 'gust');
    else if (k === 'q') handleAction(game, 'quake');
    else if (k === 'c') handleAction(game, 'clear');
    else if (k === 'r') game.input.rotateSnap = !game.input.rotateSnap;
    else if (k === 'm') game.audio.muted = !game.audio.muted;
    else if (k === 'escape') game.input.drag = null;
  });
  void input;
}

function main() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const game = newGame('bridge');
  window.__game = game;

  if (shot) {
    // Screenshot mode: stage a deterministic scene, draw it once, stop.
    stageShot(shot, game);
    drawWorld(ctx, game);
    document.title = `Tinkerworks — ${shot}`;
    window.__ready = true;
    return;
  }

  bindInput(game, canvas, ctx);
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (game.flash && now > game.flash.until) game.flash = null;
    if (game.run.phase === 'testing') {
      acc += dt;
      while (acc >= STEP) {
        const events = stepWorld(game.world, STEP, game.rng, game.ground);
        for (const ev of events) {
          if (ev.type === 'snap') playSnap(game.audio, Math.min(1, ev.hard));
          else if (ev.type === 'thud') playThud(game.audio, ev.hard);
        }
        scoreFrame(game);
        acc -= STEP;
      }
    }
    drawWorld(ctx, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main();
