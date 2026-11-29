// The three challenges plus free play. Each challenge owns its ground
// shape (the bridge gap, the launch ramp, the quake platform), its goal
// test and its scoring, so the game can show a result the player built.
// Ground is a list of solid spans; heightAt returns the ground line at x,
// or null over a gap.
export const CHALLENGES = {
  free: {
    id: 'free', name: 'Free Play', short: 'FREE PLAY',
    tagline: 'No goal — just build, break and watch it tumble.',
    spans: [{ x0: 0, x1: 1280, y: 420 }],
    budget: 9999,
  },
  bridge: {
    id: 'bridge', name: 'Bridge the Gap', short: 'BRIDGE',
    tagline: 'Span the chasm and roll the test ball to the far side.',
    spans: [{ x0: 0, x1: 560, y: 420 }, { x0: 720, x1: 1280, y: 420 }],
    budget: 120,
    target: { x: 1180, y: 420 },
  },
  launch: {
    id: 'launch', name: 'Ring Shot', short: 'LAUNCH',
    tagline: 'Build a ramp, launch the ball through the golden ring.',
    spans: [{ x0: 0, x1: 1280, y: 420 }],
    budget: 130,
    ring: { x: 820, y: 370, r: 55 },
  },
  quake: {
    id: 'quake', name: 'Quake Tower', short: 'QUAKE',
    tagline: 'Build a tower on the platform — then survive the quake.',
    spans: [{ x0: 0, x1: 1280, y: 420 }],
    budget: 180,
    platform: { x0: 520, x1: 760, y: 420 },
  },
};

export function makeGround(challenge) {
  return {
    spans: challenge.spans,
    heightAt(x) {
      for (const s of this.spans) {
        if (x >= s.x0 && x <= s.x1) return s.y;
      }
      return null;
    },
  };
}

// Challenge state machine: idle -> testing -> won | failed, with a score.
export function makeChallengeRun(challenge) {
  return {
    id: challenge.id,
    phase: 'build', // build | testing | won | failed
    score: 0,
    spent: 0,
    message: challenge.tagline,
    testTime: 0,
    bestHeight: 0,
    ballHome: false,
  };
}

export function startTest(run) {
  run.phase = 'testing';
  run.testTime = 0;
  run.message = 'Testing… watch it hold!';
}

export function scoreBridge(run, ballX, ballY, broke) {
  if (run.phase !== 'testing') return;
  run.testTime += 1 / 60;
  if (ballX > 720 && ballY < 430) {
    run.phase = 'won';
    const left = Math.max(0, 120 - run.spent);
    run.score = 500 + left * 5 + (broke ? 0 : 150);
    run.message = `BRIDGE COMPLETE! +${run.score} — ball crossed on ${broke ? 'a broken' : 'an intact'} bridge`;
  } else if (run.testTime > 12) {
    run.phase = 'failed';
    run.message = 'The ball never made it across. Strengthen the span and try again.';
  }
}

export function scoreLaunch(run, ballX, ballY, ring, passedThrough) {
  if (run.phase !== 'testing') return;
  run.testTime += 1 / 60;
  if (passedThrough) {
    run.phase = 'won';
    const left = Math.max(0, 100 - run.spent);
    run.score = 600 + left * 5;
    run.message = `RING SHOT! +${run.score} — straight through the golden ring`;
  } else if (run.testTime > 10) {
    const d = Math.hypot(ballX - ring.x, ballY - ring.y);
    const near = Math.max(0, 300 - Math.round(d));
    run.phase = 'failed';
    run.score = near;
    run.message = `So close — ${Math.round(d)}px from the ring. +${near} for distance. Adjust the ramp!`;
  }
}

export function scoreQuake(run, towerTopY, intact, broken, quakeDone) {
  if (run.phase !== 'testing') return;
  run.testTime += 1 / 60;
  const height = Math.max(0, 420 - towerTopY);
  run.bestHeight = Math.max(run.bestHeight, height);
  if (quakeDone) {
    run.phase = intact > 0 && broken <= intact ? 'won' : 'failed';
    const heightPts = Math.round(run.bestHeight * 2);
    const survivePts = run.phase === 'won' ? 400 : 0;
    run.score = heightPts + survivePts + Math.max(0, 110 - run.spent) * 2;
    run.message = run.phase === 'won'
      ? `QUAKE SURVIVED! Tower stood ${Math.round(run.bestHeight)}px tall. +${run.score}`
      : `The tower came down in the quake. Best height ${Math.round(run.bestHeight)}px. +${run.score}`;
  }
}
