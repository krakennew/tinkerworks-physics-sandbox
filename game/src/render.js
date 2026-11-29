// Everything on screen: sky, ground, parts, toolbar and HUD, drawn on one
// 1280x480 canvas. Materials are coloured by what they are and beams heat
// up from amber to red as their strain approaches the snap point, so force
// is visible before anything breaks.
import { PARTS, snap } from './parts.js';
import { BUILD_TOP, toolbarButtons } from './input.js';

const W = 1280;
const H = 480;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function beamColor(strain) {
  if (strain < 0.35) return '#b98a4e';
  if (strain < 0.7) return '#d99a2b';
  return '#e4572e';
}

export function drawWorld(ctx, game) {
  const { world, ground, challenge, run, input, rng } = game;
  void rng;

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec8e3');
  sky.addColorStop(0.7, '#cdeef7');
  sky.addColorStop(1, '#f7e8c8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun and drifting clouds.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1150, 70, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const cloudX = (world.time * 6) % 1400 - 60;
  for (const [cx, cy, s] of [[cloudX, 60, 1], [(cloudX + 500) % 1400 - 60, 100, 0.7], [(cloudX + 950) % 1400 - 60, 45, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30 * s, cy + 4, 30 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wind streaks when gusting.
  if (Math.abs(world.wind) > 40) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    const dir = Math.sign(world.wind);
    for (let i = 0; i < 8; i += 1) {
      const y = 90 + ((i * 53 + Math.floor(world.time * 90)) % 300);
      const x = ((i * 173 + world.time * world.wind) % 1400 + 1400) % 1400 - 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dir * 46, y);
      ctx.stroke();
    }
  }

  // Ground spans (the bridge challenge leaves a chasm in the middle).
  for (const s of ground.spans) {
    ctx.fillStyle = '#6b9e4f';
    ctx.fillRect(s.x0, s.y, s.x1 - s.x0, 8);
    ctx.fillStyle = '#8a6d4b';
    ctx.fillRect(s.x0, s.y + 8, s.x1 - s.x0, H - s.y - 8);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = s.x0 + 14; x < s.x1; x += 34) {
      ctx.fillRect(x, s.y + 18, 5, 5);
      ctx.fillRect(x + 12, s.y + 34, 4, 4);
    }
    // Grass tufts.
    ctx.strokeStyle = '#4e7d38';
    ctx.lineWidth = 2;
    for (let x = s.x0 + 8; x < s.x1; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, s.y);
      ctx.lineTo(x + 3, s.y - 7);
      ctx.moveTo(x + 6, s.y);
      ctx.lineTo(x + 8, s.y - 6);
      ctx.stroke();
    }
  }
  // The chasm: dark pit with warning chevrons.
  if (challenge.id === 'bridge') {
    ctx.fillStyle = '#2b1d16';
    ctx.fillRect(560, 420, 160, 60);
    ctx.fillStyle = '#e4572e';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ CHASM ⚠', 640, 448);
  }
  // Quake platform marker.
  if (challenge.id === 'quake') {
    ctx.fillStyle = 'rgba(242,193,78,0.25)';
    ctx.fillRect(520, 412, 240, 8);
    ctx.fillStyle = '#8a6d1f';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD ZONE', 640, 408);
  }
  // Launch target ring.
  if (challenge.id === 'launch' && challenge.ring) {
    const ring = challenge.ring;
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#c98f3d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8a6d1f';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TARGET', ring.x, ring.y - ring.r - 8);
  }

  // Constraints first (under the joints), then particles.
  for (const c of world.constraints) {
    if (c.broken) continue;
    ctx.strokeStyle = c.kind === 'rope' ? '#c9a94e' : beamColor(c.strain);
    ctx.lineWidth = c.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
    ctx.stroke();
    if (c.kind === 'beam' || c.kind === 'plank') {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y - 2);
      ctx.lineTo(c.b.x, c.b.y - 2);
      ctx.stroke();
    }
  }
  for (const p of world.particles) {
    if (p.dead) continue;
    if (p.kind === 'joint') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(p.x - 1.5, p.y - 1.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ball') {
      const g = ctx.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, p.r);
      g.addColorStop(0, '#ff8a5c');
      g.addColorStop(1, '#c73e1d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (p.kind === 'wheel') {
      ctx.fillStyle = '#2e4057';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r - 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = p.angle + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * (p.r - 3), p.y + Math.sin(a) * (p.r - 3));
        ctx.stroke();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'anchor') {
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6d1f';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (p.kind === 'rope') {
      ctx.fillStyle = '#d9c27a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Debris flecks.
  for (const d of world.debris) {
    ctx.globalAlpha = Math.max(0, d.life / d.maxLife);
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
  }
  ctx.globalAlpha = 1;

  // Ghost preview while dragging a part.
  if (input.drag && (input.tool === 'beam' || input.tool === 'plank' || input.tool === 'rope')) {
    const x0 = input.drag.x0;
    const y0 = input.drag.y0;
    const x1 = snap(input.mouse.x);
    const y1 = snap(Math.max(BUILD_TOP, input.mouse.y));
    ctx.strokeStyle = 'rgba(46,64,87,0.7)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = input.tool === 'plank' ? 14 : 6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2e4057';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(Math.hypot(x1 - x0, y1 - y0))} px`, (x0 + x1) / 2 + 8, (y0 + y1) / 2 - 8);
  }
  // Grid dots in build mode.
  if (run.phase === 'build') {
    ctx.fillStyle = 'rgba(46,64,87,0.18)';
    for (let x = 20; x < W; x += 20) {
      for (let y = 80; y < 420; y += 20) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }

  drawToolbar(ctx, game);
  drawHud(ctx, game);
}

const TOOL_ICONS = {
  beam: '▬', plank: '▭', ball: '●', wheel: '◉', rope: '〰', anchor: '✦', eraser: '⌫',
};
const TOOL_COLORS = {
  beam: '#b98a4e', plank: '#a4713a', ball: '#e4572e', wheel: '#2e4057', rope: '#c9a94e', anchor: '#f2c14e', eraser: '#8a8f98',
};

export function drawToolbar(ctx, game) {
  const { input, run, challenge } = game;
  ctx.fillStyle = 'rgba(30,42,58,0.94)';
  ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TINKERWORKS', 14, 26);
  ctx.fillStyle = '#cdeef7';
  ctx.font = '12px sans-serif';
  ctx.fillText('build & break sandbox', 14, 44);

  const buttons = toolbarButtons(W);
  for (const b of buttons) {
    const selected = b.kind === 'tool' && input.tool === b.id;
    const isTest = b.id === 'test';
    ctx.fillStyle = selected ? '#f2c14e' : isTest && run.phase === 'testing' ? '#e4572e' : 'rgba(255,255,255,0.12)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#8a6d1f' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (b.kind === 'tool') {
      ctx.fillStyle = selected ? '#1e2a3a' : '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(TOOL_ICONS[b.id] ?? '?', b.x + b.w / 2, b.y + 19);
      ctx.font = '11px sans-serif';
      ctx.fillText(`${PARTS[b.id].name} ·${PARTS[b.id].cost}`, b.x + b.w / 2, b.y + 36);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + 27);
    }
  }

  // Challenge tabs under the toolbar.
  const tabs = ['free', 'bridge', 'launch', 'quake'];
  let tx = 12;
  ctx.font = 'bold 12px sans-serif';
  for (const id of tabs) {
    const label = id === 'free' ? 'FREE PLAY' : id.toUpperCase();
    const w = ctx.measureText(label).width + 22;
    const active = challenge.id === id;
    ctx.fillStyle = active ? '#7ec8e3' : 'rgba(255,255,255,0.75)';
    roundRect(ctx, tx, 66, w, 22, 6);
    ctx.fill();
    ctx.fillStyle = active ? '#12303f' : '#1e2a3a';
    ctx.textAlign = 'center';
    ctx.fillText(label, tx + w / 2, 81);
    tx += w + 6;
  }
  void tx;
}

export function drawHud(ctx, game) {
  const { run, challenge, world } = game;
  // Score / budget strip, bottom left.
  ctx.fillStyle = 'rgba(30,42,58,0.85)';
  roundRect(ctx, 12, H - 44, 300, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${run.score}`, 24, H - 23);
  ctx.fillStyle = run.spent > challenge.budget ? '#ff8a5c' : '#cdeef7';
  ctx.font = '13px sans-serif';
  ctx.fillText(`spent ${run.spent} / ${challenge.budget === 9999 ? '∞' : challenge.budget} pts`, 130, H - 23);

  // Parts + wind, bottom right.
  ctx.fillStyle = 'rgba(30,42,58,0.85)';
  roundRect(ctx, W - 312, H - 44, 300, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  const stats = worldStatsOf(world);
  const windArrow = world.wind > 20 ? '→' : world.wind < -20 ? '←' : '·';
  ctx.fillText(`parts ${stats.parts} · broken ${stats.broken} · wind ${windArrow} ${Math.abs(Math.round(world.wind))}`, W - 300, H - 23);

  // Message banner (challenge goal / result / flash notice).
  const banner = game.flash && performance.now() < game.flash.until
    ? game.flash.text
    : run.phase === 'won' || run.phase === 'failed' ? run.message : challenge.tagline;
  ctx.font = 'bold 15px sans-serif';
  const bw = ctx.measureText(banner).width + 32;
  const bx = (W - bw) / 2;
  ctx.fillStyle = run.phase === 'won' ? 'rgba(46,125,56,0.92)' : run.phase === 'failed' ? 'rgba(150,40,20,0.92)' : 'rgba(30,42,58,0.8)';
  roundRect(ctx, bx, 96, bw, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(banner, W / 2, 116);

  // Phase badge, left under the challenge tabs.
  const phaseText = run.phase === 'build' ? '● BUILD MODE — drag parts, then press TEST'
    : run.phase === 'testing' ? '▶ TESTING…'
    : run.phase.toUpperCase();
  ctx.font = 'bold 12px sans-serif';
  const pw = ctx.measureText(phaseText).width + 24;
  ctx.fillStyle = run.phase === 'build' ? 'rgba(30,42,58,0.8)' : run.phase === 'testing' ? 'rgba(242,193,78,0.92)' : 'rgba(30,42,58,0.8)';
  roundRect(ctx, 12, 96, pw, 24, 7);
  ctx.fill();
  ctx.fillStyle = run.phase === 'testing' ? '#1e2a3a' : '#cdeef7';
  ctx.textAlign = 'left';
  ctx.fillText(phaseText, 24, 112);

  // Hint line, on a dark pill so it reads over dirt and sky alike.
  const hint = '1-7 tools · drag to place · Space test · G gust · Q quake · C clear · R rotate 45° · M mute';
  ctx.font = '11px sans-serif';
  const hw = ctx.measureText(hint).width + 24;
  ctx.fillStyle = 'rgba(30,42,58,0.75)';
  roundRect(ctx, (W - hw) / 2, H - 62, hw, 20, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.fillText(hint, W / 2, H - 48);
}

function worldStatsOf(world) {
  let intact = 0;
  let broken = 0;
  for (const c of world.constraints) {
    if (c.broken) broken += 1;
    else intact += 1;
  }
  return { parts: world.particles.length, intact, broken };
}
