// A small verlet physics core written for this game: point masses joined by
// distance constraints. Beams and planks snap when stretched past their
// breaking strain; ropes only pull, never push; balls and wheels are free
// particles with a radius that bounce and roll on the ground.
export const GRAVITY = 980;

export function makeParticle(x, y, opts = {}) {
  return {
    x, y, ox: x, oy: y,
    invMass: opts.fixed ? 0 : 1 / (opts.mass ?? 1),
    r: opts.r ?? 4,
    fixed: !!opts.fixed,
    kind: opts.kind ?? 'point',
    color: opts.color ?? '#8a6d4b',
    angle: 0, // wheels spin as they roll
    dead: false,
  };
}

export function makeConstraint(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: Math.hypot(dx, dy),
    stiff: opts.stiff ?? 0.9,
    breakStrain: opts.breakStrain ?? Infinity,
    kind: opts.kind ?? 'beam',
    broken: false,
    solid: opts.solid ?? true, // balls/wheels collide with solid segments only
    strain: 0, // 0 = slack, 1 = at breaking point; shown as heat colour
    width: opts.width ?? 6,
    color: opts.color ?? '#b98a4e',
  };
}

export function makeWorld(seed) {
  return {
    particles: [],
    constraints: [],
    debris: [], // loose flecks thrown off when something snaps
    time: 0,
    wind: 0,
    windTarget: 0,
    quake: 0, // seconds of shaking left
    quakePhase: 0,
    rngSeed: seed,
  };
}

export function addParticle(world, p) {
  world.particles.push(p);
  return p;
}

export function addConstraint(world, c) {
  world.constraints.push(c);
  return c;
}

// One fixed step. Returns a list of events the game turns into sound and
// score: { type: 'snap'|'thud'|'land', x, y, hard }.
export function stepWorld(world, dt, rng, ground) {
  const events = [];
  world.time += dt;

  // Gusts wander slowly; quake shakes the ground sideways. Both are
  // accelerations in px/s^2, so the verlet step multiplies by dt^2.
  world.wind += (world.windTarget - world.wind) * dt * 0.5;
  if (rng() < dt * 0.25) world.windTarget = (rng() - 0.5) * 260;
  const shake = world.quake > 0 ? Math.sin(world.quakePhase * 47) * 4000 * Math.min(1, world.quake / 3) : 0;
  if (world.quake > 0) {
    world.quake -= dt;
    world.quakePhase += dt;
  }

  for (const p of world.particles) {
    if (p.fixed || p.dead) continue;
    const vx = (p.x - p.ox) * 0.995;
    const vy = (p.y - p.oy) * 0.995;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx + (world.wind * 1.5 + shake) * dt * dt;
    p.y += vy + GRAVITY * dt * dt;
    // Wheels roll: spin by how far they travelled.
    if (p.kind === 'wheel') p.angle += vx / Math.max(p.r, 1);
  }

  // Constraints, several relaxed passes so structures hold their shape.
  for (let iter = 0; iter < 4; iter += 1) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const len = Math.hypot(dx, dy) || 0.0001;
      const strain = (len - c.rest) / c.rest;
      c.strain = Math.max(0, Math.min(1.2, strain / Math.max(c.breakStrain, 0.0001)));
      if (strain > c.breakStrain) {
        if (c.kind !== 'rope') {
          c.broken = true;
          events.push({ type: 'snap', x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2, hard: strain });
          spawnDebris(world, c, rng);
          continue;
        }
      }
      if (c.kind === 'rope' && strain <= 0) continue; // ropes go slack
      const diff = (len - c.rest) / len;
      const w1 = c.a.invMass;
      const w2 = c.b.invMass;
      const sum = w1 + w2;
      if (sum === 0) continue;
      const k = c.stiff * (c.kind === 'rope' ? 1 : 0.9);
      const ox = dx * diff * k;
      const oy = dy * diff * k;
      c.a.x += ox * (w1 / sum);
      c.a.y += oy * (w1 / sum);
      c.b.x -= ox * (w2 / sum);
      c.b.y -= oy * (w2 / sum);
    }
  }

  // Balls and wheels rest on beams and planks: collide each round body
  // against every solid segment, pushing the ball out and loading the
  // segment's endpoints in return — that load is what can snap a bridge.
  // The push runs along the segment's normal (not radially from its end),
  // so a ball rolls up onto a ramp lip instead of rebounding off its corner.
  // A segment's ends are trimmed back a little where they meet another
  // part, so a ball rolls over a post's top joint instead of smacking
  // into it like a wall.
  const sharedJoints = new Set();
  {
    const counts = new Map();
    for (const c of world.constraints) {
      if (c.broken) continue;
      counts.set(c.a, (counts.get(c.a) ?? 0) + 1);
      counts.set(c.b, (counts.get(c.b) ?? 0) + 1);
    }
    for (const [p, n] of counts) if (n > 1) sharedJoints.add(p);
  }
  const TRIM = 8;
  for (const p of world.particles) {
    if (p.fixed || p.dead || (p.kind !== 'ball' && p.kind !== 'wheel')) continue;
    for (const c of world.constraints) {
      if (c.broken || c.kind === 'rope' || !c.solid) continue;
      const fullDx = c.b.x - c.a.x;
      const fullDy = c.b.y - c.a.y;
      const fullLen = Math.hypot(fullDx, fullDy) || 0.0001;
      const fux = fullDx / fullLen;
      const fuy = fullDy / fullLen;
      const ax = c.a.x + (sharedJoints.has(c.a) ? fux * TRIM : 0);
      const ay = c.a.y + (sharedJoints.has(c.a) ? fuy * TRIM : 0);
      const bx = c.b.x - (sharedJoints.has(c.b) ? fux * TRIM : 0);
      const by = c.b.y - (sharedJoints.has(c.b) ? fuy * TRIM : 0);
      const abx = bx - ax;
      const aby = by - ay;
      const segLen = Math.hypot(abx, aby);
      if (segLen < 4) continue;
      const ux = abx / segLen;
      const uy = aby / segLen;
      const relX = p.x - ax;
      const relY = p.y - ay;
      // Unit normal pointing from the segment toward the ball.
      let nx = -uy;
      let ny = ux;
      if (nx * relX + ny * relY < 0) { nx = -nx; ny = -ny; }
      const along = relX * ux + relY * uy;
      const perp = relX * nx + relY * ny;
      const minD = p.r + c.width / 2;
      if (perp >= minD) continue;
      let push = 0;
      let t = 0;
      if (along >= -minD && along <= segLen + minD) {
        // Inside the segment's slab (a ball-radius past each end): push
        // along the segment normal, so a ball rolls up onto a ramp lip
        // instead of rebounding off its corner.
        push = minD - perp;
        t = Math.max(0, Math.min(1, along / segLen));
      } else {
        // Well past an end: push radially away from the nearest (trimmed) endpoint.
        const ex = along < 0 ? ax : bx;
        const ey = along < 0 ? ay : by;
        const dx = p.x - ex;
        const dy = p.y - ey;
        const d = Math.hypot(dx, dy) || 0.0001;
        if (d >= minD) continue;
        push = minD - d;
        nx = dx / d;
        ny = dy / d;
        t = along < 0 ? 0 : 1;
      }
      // The ball does almost all of the moving (a beam is part of a
      // structure and should not give way under a ball); the endpoints
      // still take a small share of the push, so a ball's weight loads
      // the structure and a weak bridge can sag and snap.
      const BALL_SHARE = 0.85;
      const wBall = p.invMass * BALL_SHARE;
      const wA = c.a.invMass * (1 - t) * (1 - BALL_SHARE);
      const wB = c.b.invMass * t * (1 - BALL_SHARE);
      const sum = wBall + wA + wB;
      if (sum === 0) continue;
      p.x += nx * push * (wBall / sum);
      p.y += ny * push * (wBall / sum);
      c.a.x -= nx * push * (wA / sum);
      c.a.y -= ny * push * (wA / sum);
      c.b.x -= nx * push * (wB / sum);
      c.b.y -= ny * push * (wB / sum);
      // The correction must not become velocity: move the ball's previous
      // position by the same push, so the slide keeps its tangential speed
      // and the ball rolls up a ramp instead of rebounding off its lip.
      p.ox += nx * push * (wBall / sum);
      p.oy += ny * push * (wBall / sum);
      // Stick to the surface: take the whole normal part of the ball's
      // velocity out, so it rolls along a beam or up a ramp instead of
      // launching off the lip — it only leaves the surface at the end,
      // with its tangential speed, which is what a launch ramp needs.
      const vnx = p.x - p.ox;
      const vny = p.y - p.oy;
      const vn = vnx * nx + vny * ny;
      p.ox += vn * nx;
      p.oy += vn * ny;
    }
  }

  // Collisions with the ground segments, the walls and the ceiling.
  for (const p of world.particles) {
    if (p.fixed || p.dead) continue;
    const gy = ground.heightAt(p.x);
    if (gy !== null && p.y + p.r > gy) {
      const impact = p.y - p.oy;
      p.y = gy - p.r;
      // Ground friction: wheels roll nearly free, balls roll with a little
      // drag, loose joints grind to a halt.
      const keep = p.kind === 'wheel' ? 0.998 : p.kind === 'ball' ? 0.995 : 0.55;
      const vx = p.x - p.ox;
      p.ox = p.x - vx * keep;
      if (impact > 7) {
        p.oy = p.y + impact * -0.32;
        events.push({ type: 'thud', x: p.x, y: p.y, hard: Math.min(1, impact / 22) });
      } else {
        p.oy = p.y;
      }
    }
    if (p.x - p.r < 0) { p.x = p.r; p.ox = p.x + (p.x - p.ox) * -0.3; }
    if (p.x + p.r > 1280) { p.x = 1280 - p.r; p.ox = p.x + (p.x - p.ox) * -0.3; }
    if (p.y - p.r < 0) { p.y = p.r; p.oy = p.y; }
    if (p.y > 480 + 80) p.dead = true; // fell out of the world
  }

  // Debris flecks: cheap particles that fade out.
  for (const d of world.debris) {
    d.vy += GRAVITY * 0.4 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.995;
    d.life -= dt;
  }
  world.debris = world.debris.filter((d) => d.life > 0);
  return events;
}

function spawnDebris(world, c, rng) {
  const mx = (c.a.x + c.b.x) / 2;
  const my = (c.a.y + c.b.y) / 2;
  const n = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i += 1) {
    world.debris.push({
      x: mx, y: my,
      vx: (rng() - 0.5) * 260,
      vy: -rng() * 220 - 40,
      life: 0.7 + rng() * 0.6,
      maxLife: 1.3,
      size: 2 + rng() * 4,
      color: c.color,
    });
  }
}

export function worldStats(world) {
  let intact = 0;
  let broken = 0;
  for (const c of world.constraints) {
    if (c.broken) broken += 1;
    else intact += 1;
  }
  return { parts: world.particles.length, intact, broken };
}
