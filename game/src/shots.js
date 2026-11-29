// Deterministic screenshot scenes. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by scripted
// builds (the same placePart calls a player makes), so the frame is what a
// real game looks like and the same seed always gives the same frame.
// ?shot=build | collapse | flight | win
import { CHALLENGES, makeGround, makeChallengeRun } from './challenges.js';
import { makeConstraint, makeWorld, stepWorld } from './physics.js';
import { makeRng } from './rng.js';
import { placeBeam, placePlank, placeBall, placeWheel, placeRope, placeAnchor } from './parts.js';

const STEP = 1 / 60;

function freshGame(game, challengeId) {
  const challenge = CHALLENGES[challengeId];
  game.challenge = challenge;
  game.ground = makeGround(challenge);
  game.world = makeWorld(20261129);
  game.world.placed = [];
  game.run = makeChallengeRun(challenge);
  game.rng = makeRng(20261129);
  game.input.drag = null;
  game.testBall = null;
  game.testBallPrev = null;
  game.ringPassed = false;
  game.flash = null;
  return game;
}

function place(game, part) {
  game.world.placed.push(part);
  game.run.spent += part.kind === 'beam' ? 10 : part.kind === 'plank' ? 16 : part.kind === 'ball' ? 8 : part.kind === 'wheel' ? 14 : part.kind === 'rope' ? 6 : 0;
  return part;
}

function stepN(game, n) {
  for (let i = 0; i < n; i += 1) {
    stepWorld(game.world, STEP, game.rng, game.ground);
  }
}

// (1) Build in progress: half a bridge over the chasm, toolbar visible,
// a beam being dragged into place, test ball waiting on the left bank.
// Build mode freezes the world, so the half-built bridge hangs in the air
// exactly as the player left it — no steps are run here.
export function stageBuild(game) {
  freshGame(game, 'bridge');
  const w = game.world;
  place(game, placeAnchor(w, 480, 300));
  place(game, placeBeam(w, 480, 420, 560, 420));
  place(game, placeBeam(w, 480, 420, 540, 360));
  place(game, placeBeam(w, 540, 360, 600, 380));
  place(game, placePlank(w, 560, 400, 640, 400));
  place(game, placeRope(w, 480, 300, 540, 360, game.rng));
  place(game, placeBall(w, 180, 380));
  game.input.tool = 'beam';
  game.input.drag = { x0: 600, y0: 380 };
  game.input.mouse = { x: 700, y: 380, down: true };
  game.run.message = 'Span the chasm and roll the test ball to the far side.';
  return 'build';
}

// (2) Mid-collapse: a braced tower on the quake platform, quake part-way
// through — leaning, beams snapping, debris flying, not yet flattened.
export function stageCollapse(game) {
  freshGame(game, 'quake');
  const w = game.world;
  const base = 640;
  for (let level = 0; level < 3; level += 1) {
    const y = 420 - level * 52;
    place(game, placeBeam(w, base - 50, y, base + 50, y));
    place(game, placeBeam(w, base - 50, y, base - 50, y - 52));
    place(game, placeBeam(w, base + 50, y, base + 50, y - 52));
    place(game, placeBeam(w, base - 50, y, base + 50, y - 52));
    if (level < 2) place(game, placePlank(w, base - 58, y - 52, base + 58, y - 52));
  }
  place(game, placeBall(w, base, 420 - 3 * 52 - 28));
  place(game, placeWheel(w, base - 110, 400));
  game.run.phase = 'testing';
  game.run.message = 'Testing… watch it hold!';
  w.quake = 3.5;
  w.quakePhase = 0;
  stepN(game, 75); // ~1.25 s into the quake: leaning hard, starting to give way
  game.world.quake = 2.0; // still shaking in the frame
  return 'play';
}

// (3) Vehicle mid-flight: a plank cart with two wheels and a ball, launched
// off a supported ramp toward the golden ring.
export function stageFlight(game) {
  freshGame(game, 'launch');
  const w = game.world;
  // A supported ramp: plank climbing from the ground, posts down to it.
  place(game, placePlank(w, 380, 420, 560, 300));
  place(game, placeBeam(w, 470, 360, 470, 420));
  place(game, placeBeam(w, 560, 300, 560, 420));
  place(game, placePlank(w, 560, 300, 700, 300));
  place(game, placeBeam(w, 640, 300, 640, 420));
  // The cart, already airborne past the ramp lip: a deck plank on two
  // wheels with a ball riding on top, axle constraints holding it together,
  // arcing down toward the golden ring.
  const deck = place(game, placePlank(w, 660, 290, 760, 290));
  const w1 = place(game, placeWheel(w, 685, 312));
  const w2 = place(game, placeWheel(w, 735, 312));
  const ball = place(game, placeBall(w, 710, 262));
  // Axles from the deck's bottom corners to the wheel hubs.
  for (const [deckPt, wheel] of [[deck.particles[3], w1], [deck.particles[2], w2]]) {
    const axle = makeConstraint(deckPt, wheel.particles[0], { stiff: 1, breakStrain: 0.5, kind: 'beam', width: 4, color: '#2e4057' });
    w.constraints.push(axle);
  }
  // A fast rightward shove with a little lift, as if it just left the ramp.
  for (const p of [...deck.particles, ...w1.particles, ...w2.particles, ...ball.particles]) {
    p.ox = p.x - 9;
    p.oy = p.y - 1;
  }
  game.run.phase = 'testing';
  game.run.message = 'Build a ramp, launch the ball through the golden ring.';
  stepN(game, 12); // a fifth of a second of flight: cart arcing toward the ring
  return 'play';
}

// (4) Challenge complete: an anchored truss bridge stands over the chasm,
// the ball has crossed to the far bank, the banner celebrates, confetti
// flecks in the air.
export function stageWin(game) {
  freshGame(game, 'bridge');
  const w = game.world;
  place(game, placeAnchor(w, 560, 420));
  place(game, placeAnchor(w, 720, 420));
  place(game, placeBeam(w, 560, 420, 640, 380));
  place(game, placeBeam(w, 640, 380, 720, 420));
  place(game, placeBeam(w, 560, 420, 720, 420));
  place(game, placePlank(w, 560, 408, 720, 408));
  place(game, placeBall(w, 1100, 400));
  game.run.phase = 'won';
  game.run.score = 850;
  game.run.message = 'BRIDGE COMPLETE! +850 — ball crossed on an intact bridge';
  // Confetti: bright debris flecks above the far bank.
  for (let i = 0; i < 42; i += 1) {
    const colors = ['#f2c14e', '#e4572e', '#7ec8e3', '#6b9e4f', '#ff8a5c'];
    w.debris.push({
      x: 900 + game.rng() * 320, y: 120 + game.rng() * 160,
      vx: (game.rng() - 0.5) * 40, vy: 20 + game.rng() * 30,
      life: 1.2, maxLife: 1.3, size: 3 + game.rng() * 4,
      color: colors[Math.floor(game.rng() * colors.length)],
    });
  }
  stepN(game, 12);
  return 'play';
}

export function stageShot(name, game) {
  if (name === 'collapse') return stageCollapse(game);
  if (name === 'flight') return stageFlight(game);
  if (name === 'win') return stageWin(game);
  return stageBuild(game);
}
