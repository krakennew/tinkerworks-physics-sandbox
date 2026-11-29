// The parts a player can build with: beams, planks, balls, wheels and
// ropes. Every part is made of verlet particles and constraints from
// physics.js, so the whole structure lives in one simulation and can bend,
// sag and snap. Costs are in build points; challenges score what's left.
import { makeConstraint, makeParticle } from './physics.js';

export const PARTS = {
  beam: { name: 'Beam', cost: 10, key: '1', blurb: 'Drag between two points. Snaps under stress.' },
  plank: { name: 'Plank', cost: 16, key: '2', blurb: 'A stiff board. Drag to lay it down.' },
  ball: { name: 'Ball', cost: 8, key: '3', blurb: 'Click to drop a bouncy steel ball.' },
  wheel: { name: 'Wheel', cost: 14, key: '4', blurb: 'Click to drop a rolling wheel.' },
  rope: { name: 'Rope', cost: 6, key: '5', blurb: 'Drag between two points. Pulls, never pushes.' },
  anchor: { name: 'Bolt', cost: 4, key: '7', blurb: 'Click to set a fixed bolt. Hang ropes and beams from it.' },
  eraser: { name: 'Erase', cost: 0, key: '6', blurb: 'Click a part to remove it (refunds half).' },
};

export const GRID = 20;
export function snap(v) {
  return Math.round(v / GRID) * GRID;
}

// Joints are shared: placing a part's end within 12 px of an existing joint
// (or anchor) reuses that particle, so beams, planks and ropes actually
// connect into one structure instead of lying side by side.
function jointAt(world, x, y, radius = 12) {
  for (const p of world.particles) {
    if ((p.kind === 'joint' || p.kind === 'anchor') && Math.hypot(p.x - x, p.y - y) <= radius) return p;
  }
  return null;
}

// A part's end can also land on the middle of a beam or a plank edge: split
// that segment there and put a joint on it, so supports can be posted
// under a span instead of only at its corners.
function splitSegmentAt(world, x, y, radius = 12) {
  for (const c of world.constraints) {
    if (c.broken || !c.solid || c.kind === 'rope') continue;
    const abx = c.b.x - c.a.x;
    const aby = c.b.y - c.a.y;
    const len2 = abx * abx + aby * aby || 0.0001;
    let t = ((x - c.a.x) * abx + (y - c.a.y) * aby) / len2;
    if (t < 0.08 || t > 0.92) continue; // too close to a corner: jointAt owns that
    const cx = c.a.x + abx * t;
    const cy = c.a.y + aby * t;
    if (Math.hypot(x - cx, y - cy) > radius) continue;
    const joint = makeParticle(cx, cy, { r: 5, kind: 'joint', color: '#c98f3d' });
    world.particles.push(joint);
    const left = makeConstraint(c.a, joint, { stiff: c.stiff, breakStrain: c.breakStrain, kind: c.kind, width: c.width, color: c.color, solid: c.solid });
    const right = makeConstraint(joint, c.b, { stiff: c.stiff, breakStrain: c.breakStrain, kind: c.kind, width: c.width, color: c.color, solid: c.solid });
    const i = world.constraints.indexOf(c);
    if (i >= 0) world.constraints.splice(i, 1, left, right);
    // The two halves stay the split part's own constraints, so erasing
    // that part removes them and erasing the new part does not.
    for (const part of world.placed ?? []) {
      const j = part.constraints.indexOf(c);
      if (j >= 0) {
        part.constraints.splice(j, 1, left, right);
        break;
      }
    }
    return { p: joint, fresh: true, split: [left, right] };
  }
  return null;
}

function jointFor(world, x, y) {
  const found = jointAt(world, x, y);
  if (found) return { p: found, fresh: false };
  const split = splitSegmentAt(world, x, y);
  if (split) return split;
  const p = makeParticle(x, y, { r: 5, kind: 'joint', color: '#c98f3d' });
  world.particles.push(p);
  return { p, fresh: true };
}

function collect(part, entry) {
  if (entry.fresh) part.particles.push(entry.p);
  else if (!part.particles.includes(entry.p)) part.particles.push(entry.p);
  return entry.p;
}

// A beam is two pinned points joined by one breakable constraint.
export function placeBeam(world, x1, y1, x2, y2) {
  const part = { particles: [], constraints: [], kind: 'beam' };
  const a = collect(part, jointFor(world, x1, y1));
  const b = collect(part, jointFor(world, x2, y2));
  const c = makeConstraint(a, b, { stiff: 0.95, breakStrain: 0.16, kind: 'beam', width: 7, color: '#b98a4e' });
  world.constraints.push(c);
  part.constraints.push(c);
  return part;
}

// A plank is a stiff little rectangle: four corner points, edges plus both
// diagonals, so it keeps its shape until it is really overloaded.
export function placePlank(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const w = 14;
  const ux = (x2 - x1) / (len || 1);
  const uy = (y2 - y1) / (len || 1);
  const px = -uy * w / 2;
  const py = ux * w / 2;
  const pts = [
    makeParticle(x1 + px, y1 + py, { r: 4, kind: 'joint', color: '#7d5a33' }),
    makeParticle(x2 + px, y2 + py, { r: 4, kind: 'joint', color: '#7d5a33' }),
    makeParticle(x2 - px, y2 - py, { r: 4, kind: 'joint', color: '#7d5a33' }),
    makeParticle(x1 - px, y1 - py, { r: 4, kind: 'joint', color: '#7d5a33' }),
  ];
  world.particles.push(...pts);
  const cs = [];
  // Only the two long edges are solid surfaces a ball can roll on; the
  // short end caps and the diagonals are interior bracing, not surfaces.
  const link = (i, j, breakStrain, solid) => {
    const c = makeConstraint(pts[i], pts[j], { stiff: 0.98, breakStrain, kind: 'plank', width: 5, color: '#a4713a', solid });
    world.constraints.push(c);
    cs.push(c);
  };
  link(0, 1, 0.22, true); link(1, 2, 0.22, false); link(2, 3, 0.22, true); link(3, 0, 0.22, false);
  link(0, 2, 0.3, false); link(1, 3, 0.3, false);
  return { particles: pts, constraints: cs, kind: 'plank' };
}

export function placeBall(world, x, y) {
  const p = makeParticle(x, y, { r: 13, mass: 1.6, kind: 'ball', color: '#e4572e' });
  world.particles.push(p);
  return { particles: [p], constraints: [], kind: 'ball' };
}

export function placeWheel(world, x, y) {
  const p = makeParticle(x, y, { r: 17, mass: 2.2, kind: 'wheel', color: '#2e4057' });
  world.particles.push(p);
  return { particles: [p], constraints: [], kind: 'wheel' };
}

// A rope is a chain of small links: it can hold a load in tension and goes
// slack when pushed, so it is the part for swings and suspensions.
export function placeRope(world, x1, y1, x2, y2, rng) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const links = Math.max(2, Math.min(10, Math.round(len / 26)));
  const part = { particles: [], constraints: [], kind: 'rope' };
  const pts = [];
  for (let i = 0; i <= links; i += 1) {
    const t = i / links;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (i === 0 || i === links) {
      const entry = jointFor(world, x, y);
      collect(part, entry);
      pts.push(entry.p);
    } else {
      const p = makeParticle(x, y, { r: 2.5, mass: 0.25, kind: 'rope', color: '#d9c27a' });
      world.particles.push(p);
      part.particles.push(p);
      pts.push(p);
    }
  }
  const cs = [];
  for (let i = 0; i < links; i += 1) {
    const c = makeConstraint(pts[i], pts[i + 1], { stiff: 1, breakStrain: 0.9, kind: 'rope', width: 2, color: '#d9c27a' });
    world.constraints.push(c);
    cs.push(c);
  }
  part.constraints = cs;
  void rng;
  return part;
}

// A fixed anchor point the player can hang ropes and beams from.
export function placeAnchor(world, x, y) {
  const p = makeParticle(x, y, { fixed: true, r: 6, kind: 'anchor', color: '#f2c14e' });
  world.particles.push(p);
  return { particles: [p], constraints: [], kind: 'anchor' };
}

export function removePart(world, part) {
  for (const c of part.constraints) {
    const i = world.constraints.indexOf(c);
    if (i >= 0) world.constraints.splice(i, 1);
  }
  for (const p of part.particles) {
    // A joint shared with another part's constraint stays: only a particle
    // nothing else holds on to is really gone.
    const stillUsed = world.constraints.some((c) => c.a === p || c.b === p);
    if (stillUsed) continue;
    const i = world.particles.indexOf(p);
    if (i >= 0) world.particles.splice(i, 1);
  }
}

// The nearest part whose particle is within `radius` of (x, y).
export function partAt(world, x, y, radius = 16) {
  let best = null;
  let bestD = radius;
  for (const part of world.placed) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}
