// All drawing of the world itself: sea, islands, reefs, ships, cannon arcs, balls,
// smoke and splashes. Pure canvas paths, no images. The camera is a world-space
// top-left corner; everything here converts world to screen and culls off-view work.
import { GUN, PALETTE, SHIP, VIEW, WORLD } from './settings.js';

const TAU = Math.PI * 2;

/** Deterministic 0..1 hash of two integers, for wave speckle that never flickers. */
function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function inView(cam, x, y, pad) {
  return x > cam.x - pad && x < cam.x + VIEW.width + pad && y > cam.y - pad && y < cam.y + VIEW.height + pad;
}

export function createArt(ctx) {
  function drawSea(state, cam, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, PALETTE.seaLight);
    grad.addColorStop(0.5, PALETTE.seaMid);
    grad.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Wave speckle on a fixed world grid so the sea has texture as you sail.
    const tile = 110;
    const x0 = Math.floor(cam.x / tile) - 1;
    const y0 = Math.floor(cam.y / tile) - 1;
    const x1 = x0 + Math.ceil(VIEW.width / tile) + 2;
    const y1 = y0 + Math.ceil(VIEW.height / tile) + 2;
    ctx.strokeStyle = 'rgba(207, 238, 242, 0.20)';
    ctx.lineWidth = 2;
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const h = hash2(tx, ty);
        if (h < 0.35) continue;
        const wx = tx * tile + h * 60;
        const wy = ty * tile + hash2(ty, tx) * 60 + Math.sin(time * 0.7 + h * TAU) * 3;
        const sx = wx - cam.x;
        const sy = wy - cam.y;
        const w = 12 + h * 16;
        ctx.beginPath();
        ctx.arc(sx, sy, w, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    }
    // Wind streaks blow across the water toward where the wind is going.
    const windTo = state.wind.from + Math.PI;
    ctx.strokeStyle = `rgba(255,255,255,${0.03 + state.wind.strength * 0.05})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 13; i += 1) {
      const h = hash2(i * 7, Math.floor(time * 0.5));
      const h2 = hash2(Math.floor(time * 0.5), i * 13);
      const sx = ((h * (VIEW.width + 200) + time * 60 * Math.cos(windTo)) % (VIEW.width + 200) + VIEW.width + 200) % (VIEW.width + 200) - 100;
      const sy = ((h2 * (VIEW.height + 200) + time * 60 * Math.sin(windTo)) % (VIEW.height + 200) + VIEW.height + 200) % (VIEW.height + 200) - 100;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(windTo) * 26, sy + Math.sin(windTo) * 26);
      ctx.stroke();
    }
  }

  function drawIsland(isle, cam, time) {
    if (!inView(cam, isle.x, isle.y, isle.r + 80)) return;
    const sx = isle.x - cam.x;
    const sy = isle.y - cam.y;
    // Foam ring.
    ctx.strokeStyle = 'rgba(207,238,242,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(sx, sy, isle.r + 6 + Math.sin(time * 1.2 + isle.x) * 2, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // Sand then grass, with a wobbly shore from overlapping circles.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.arc(sx, sy, isle.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.grass;
    for (let i = 0; i < 7; i += 1) {
      const h = hash2(Math.floor(isle.x) + i * 31, Math.floor(isle.y));
      const a = h * TAU;
      const d = isle.r * 0.3 * hash2(i, Math.floor(isle.x));
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, isle.r * (0.42 + h * 0.2), 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.grassDark;
    ctx.beginPath();
    ctx.arc(sx, sy, isle.r * 0.34, 0, TAU);
    ctx.fill();
    // Palms: a bent trunk and five fronds.
    for (const palm of isle.palms) {
      const px = palm.x - cam.x;
      const py = palm.y - cam.y;
      const s = palm.s;
      ctx.strokeStyle = '#6e5133';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 4 * s, py - 8 * s, px + 9 * s, py - 13 * s);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.palm;
      ctx.lineWidth = 2.4 * s;
      for (let f = 0; f < 5; f += 1) {
        const a = (f / 5) * TAU + palm.x;
        ctx.beginPath();
        ctx.moveTo(px + 9 * s, py - 13 * s);
        ctx.quadraticCurveTo(px + 9 * s + Math.cos(a) * 9 * s, py - 13 * s + Math.sin(a) * 5 * s - 4 * s,
          px + 9 * s + Math.cos(a) * 15 * s, py - 13 * s + Math.sin(a) * 9 * s + 3 * s);
        ctx.stroke();
      }
    }
    if (isle.port) {
      // A little harbour town: houses with roofs, a dock, and a flag.
      const houses = [[-0.3, -0.1], [0.05, -0.28], [0.3, 0.05], [-0.08, 0.22]];
      for (const [hx, hy] of houses) {
        const px = sx + hx * isle.r;
        const py = sy + hy * isle.r;
        ctx.fillStyle = '#e8dcc0';
        ctx.fillRect(px - 10, py - 7, 20, 14);
        ctx.fillStyle = '#a83232';
        ctx.beginPath();
        ctx.moveTo(px - 12, py - 7);
        ctx.lineTo(px, py - 16);
        ctx.lineTo(px + 12, py - 7);
        ctx.closePath();
        ctx.fill();
      }
      // A short wooden pier reaching south into the water.
      ctx.fillStyle = '#6e5133';
      ctx.fillRect(sx - 6, sy + isle.r * 0.78, 12, isle.r * 0.22 + 30);
      ctx.strokeStyle = '#543d24';
      ctx.lineWidth = 2;
      for (let d = 0; d < 4; d += 1) {
        const py = sy + isle.r * 0.85 + d * 14;
        ctx.beginPath();
        ctx.moveTo(sx - 6, py);
        ctx.lineTo(sx + 6, py);
        ctx.stroke();
      }
      ctx.strokeStyle = '#3a2c1c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - isle.r * 0.4);
      ctx.lineTo(sx, sy - isle.r * 0.4 - 26);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(sx, sy - isle.r * 0.4 - 26);
      ctx.lineTo(sx + 16, sy - isle.r * 0.4 - 21);
      ctx.lineTo(sx, sy - isle.r * 0.4 - 16);
      ctx.closePath();
      ctx.fill();
    }
    // Name on the chart.
    ctx.font = `600 15px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,234,210,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 4;
    ctx.fillText(isle.port ? `${isle.name} ⚓` : isle.name, sx, sy - isle.r - 14);
    ctx.shadowBlur = 0;
  }

  function drawReef(reef, cam, time) {
    if (!inView(cam, reef.x, reef.y, reef.r + 60)) return;
    const sx = reef.x - cam.x;
    const sy = reef.y - cam.y;
    // Jagged dark rocks breaking the surface, foam worrying at their edges.
    for (let i = 0; i < 6; i += 1) {
      const h = hash2(Math.floor(reef.x) + i * 17, Math.floor(reef.y));
      const a = reef.seed + i * 1.05;
      const cx = sx + Math.cos(a) * reef.r * 0.38;
      const cy = sy + Math.sin(a) * reef.r * 0.3;
      const r = reef.r * (0.16 + h * 0.14);
      ctx.fillStyle = i % 2 ? '#5d6468' : '#4c5457';
      ctx.beginPath();
      for (let v = 0; v < 6; v += 1) {
        const va = (v / 6) * TAU + h * 3;
        const vr = r * (0.7 + hash2(i * 7 + v, Math.floor(reef.y)) * 0.5);
        const vx = cx + Math.cos(va) * vr;
        const vy = cy + Math.sin(va) * vr * 0.75;
        if (v === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(207,238,242,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.arc(sx, sy, reef.r * 0.8 + Math.sin(time * 1.5 + reef.seed) * 2, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The broadside wedge drawn on the water: where this side's guns can reach. */
  function drawArc(ship, side, cam, style) {
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    const mid = ship.heading + side * (Math.PI / 2);
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, GUN.range, mid - GUN.arc, mid + GUN.arc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = style.replace(/[\d.]+\)$/, '0.6)');
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.arc(sx, sy, GUN.range, mid - GUN.arc, mid + GUN.arc);
    ctx.stroke();
    ctx.setLineDash([3, 9]);
    ctx.beginPath();
    ctx.arc(sx, sy, GUN.range * 0.55, mid - GUN.arc, mid + GUN.arc);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawShip(ship, cam, state) {
    if (!inView(cam, ship.x, ship.y, 120)) return;
    const spec = SHIP[ship.kind];
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y + Math.sin(ship.bobPhase) * 1.6;
    const len = spec.radius * 2.1;
    const wid = spec.radius * 0.95;
    const sinking = ship.sinking > 0;
    const sinkT = sinking ? Math.max(0, ship.sinking / 3.2) : 1;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.heading + (sinking ? (1 - sinkT) * 0.7 : 0));
    ctx.globalAlpha = sinking ? 0.35 + 0.65 * sinkT : 1;
    const scale = sinking ? 0.7 + 0.3 * sinkT : 1;
    ctx.scale(scale, scale);
    // Hull: pointed bow to +x, rounded stern.
    const hullColor = ship.kind === 'player' ? PALETTE.hullPlayer
      : ship.kind === 'navy' ? PALETTE.hullNavy
        : ship.kind === 'pirate' ? PALETTE.hullPirate : PALETTE.hullMerchant;
    ctx.fillStyle = hullColor;
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.quadraticCurveTo(len * 0.28, -wid / 2, -len * 0.32, -wid / 2);
    ctx.quadraticCurveTo(-len / 2, -wid * 0.32, -len / 2, 0);
    ctx.quadraticCurveTo(-len / 2, wid * 0.32, -len * 0.32, wid / 2);
    ctx.quadraticCurveTo(len * 0.28, wid / 2, len / 2, 0);
    ctx.fill();
    // Deck.
    ctx.fillStyle = PALETTE.deck;
    ctx.beginPath();
    ctx.moveTo(len * 0.38, 0);
    ctx.quadraticCurveTo(len * 0.2, -wid * 0.34, -len * 0.3, -wid * 0.34);
    ctx.quadraticCurveTo(-len * 0.42, 0, -len * 0.3, wid * 0.34);
    ctx.quadraticCurveTo(len * 0.2, wid * 0.34, len * 0.38, 0);
    ctx.fill();
    // Gun ports along both sides.
    ctx.fillStyle = '#241a10';
    const ports = Math.min(6, ship.cannons + 1);
    for (let i = 0; i < ports; i += 1) {
      const px = -len * 0.3 + (i / Math.max(1, ports - 1)) * len * 0.6;
      ctx.fillRect(px - 2, -wid / 2 + 1, 4, 4);
      ctx.fillRect(px - 2, wid / 2 - 5, 4, 4);
    }
    // Masts and sails. Sails billow to leeward and grow with the sail setting.
    const sailColor = ship.kind === 'player' ? PALETTE.sailPlayer
      : ship.kind === 'navy' ? PALETTE.sailNavy
        : ship.kind === 'pirate' ? PALETTE.sailPirate : PALETTE.sailMerchant;
    const sailScale = [0.18, 0.62, 1][ship.sail] ?? 1;
    const windRel = Math.sin(ship.heading - state.wind.from);
    const billow = 7 + windRel * 5;
    for (const mx of [-len * 0.16, len * 0.2]) {
      ctx.fillStyle = sailColor;
      const sw = wid * 0.92 * sailScale;
      const sh = len * 0.3 * sailScale;
      ctx.beginPath();
      ctx.moveTo(mx - sh / 2, -sw / 2);
      ctx.quadraticCurveTo(mx + billow, 0, mx - sh / 2, sw / 2);
      ctx.quadraticCurveTo(mx - sh / 2 - 3, 0, mx - sh / 2, -sw / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#3a2c1c';
      ctx.beginPath();
      ctx.arc(mx, 0, 3, 0, TAU);
      ctx.fill();
    }
    // Pennant streaming aft.
    const pennant = ship.kind === 'player' ? '#c0392b' : ship.kind === 'navy' ? '#3a6ea5' : ship.kind === 'pirate' ? '#111111' : '#c9a45c';
    ctx.fillStyle = pennant;
    ctx.beginPath();
    ctx.moveTo(-len * 0.16, 0);
    ctx.lineTo(-len * 0.16 - 20, -3 + Math.sin(ship.bobPhase * 3) * 2);
    ctx.lineTo(-len * 0.16, 4);
    ctx.closePath();
    ctx.fill();
    // Muzzle flashes.
    if (ship.fireFlashL > 0 || ship.fireFlashR > 0) {
      ctx.fillStyle = 'rgba(255, 190, 80, 0.9)';
      const side = ship.fireFlashL > 0 ? -1 : 1;
      ctx.beginPath();
      ctx.arc(0, side * (wid / 2 + 8), 10, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // Damage flash and a small hull bar for enemies.
    if (ship.hitFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${ship.hitFlash * 1.4})`;
      ctx.beginPath();
      ctx.arc(sx, sy, spec.radius, 0, TAU);
      ctx.fill();
    }
    if (ship.kind !== 'player' && !sinking && ship.hull < ship.maxHull) {
      const w = 52;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - w / 2, sy - spec.radius - 16, w, 5);
      ctx.fillStyle = ship.hull / ship.maxHull > 0.35 ? PALETTE.good : PALETTE.danger;
      ctx.fillRect(sx - w / 2, sy - spec.radius - 16, w * Math.max(0, ship.hull / ship.maxHull), 5);
    }
  }

  function drawParticles(state, cam) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      if (sx < -40 || sy < -40 || sx > VIEW.width + 40 || sy > VIEW.height + 40) continue;
      const t = p.life / p.maxLife;
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(200,200,205,${0.24 * t})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'splash') {
        ctx.strokeStyle = `rgba(230,248,250,${0.8 * t})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (1.6 - t), 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'wake') {
        ctx.fillStyle = `rgba(207,238,242,${0.28 * t})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (1.5 - t * 0.5), 0, TAU);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,170,60,${t})`;
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      } else {
        ctx.fillStyle = `rgba(110,81,51,${0.9 * t})`;
        ctx.fillRect(sx - p.size / 2, sy - 2, p.size, 4);
      }
    }
  }

  function drawStorm(state, cam, time) {
    const cx = cam.x + VIEW.width / 2;
    const cy = cam.y + VIEW.height / 2;
    const d = Math.hypot(cx - state.storm.x, cy - state.storm.y);
    const depth = Math.max(0, 1 - d / (state.storm.r * 1.5));
    if (depth <= 0) return;
    ctx.fillStyle = `rgba(8, 16, 28, ${0.5 * depth})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.strokeStyle = `rgba(220,235,245,${0.5 * depth})`;
    ctx.lineWidth = 1.5;
    const slant = Math.cos(state.wind.from + Math.PI) * 14;
    for (let i = 0; i < 140; i += 1) {
      const h = hash2(i * 3, Math.floor(time * 2.2));
      const h2 = hash2(Math.floor(time * 2.2), i * 5);
      const sx = h * VIEW.width;
      const sy = (h2 * VIEW.height + time * 480) % VIEW.height;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + slant, sy + 16);
      ctx.stroke();
    }
  }

  /** Draw the whole world for one frame. opts.arcs=false hides the cannon wedges (title). */
  function draw(state, cam, time, opts = {}) {
    drawSea(state, cam, time);
    for (const reef of state.reefs) drawReef(reef, cam, time);
    for (const isle of state.islands) drawIsland(isle, cam, time);
    // Treasure X on the shore.
    if (state.treasure && !state.treasure.found) {
      const sx = state.treasure.x - cam.x;
      const sy = state.treasure.y - cam.y;
      if (inView(cam, state.treasure.x, state.treasure.y, 60)) {
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy - 10);
        ctx.lineTo(sx + 10, sy + 10);
        ctx.moveTo(sx + 10, sy - 10);
        ctx.lineTo(sx - 10, sy + 10);
        ctx.stroke();
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(sx, sy, 20 + Math.sin(time * 2) * 3, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Loot barrels.
    for (const item of state.loot) {
      if (!item.active || !inView(cam, item.x, item.y, 40)) continue;
      const sx = item.x - cam.x;
      const sy = item.y - cam.y + Math.sin(item.bob) * 2;
      ctx.fillStyle = '#7a5a34';
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#4a3419';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(sx - 3, sy - 3, 2.4, 0, TAU);
      ctx.fill();
    }
    // Cannon arcs under the ships.
    const player = state.player;
    if (opts.arcs !== false && player.sinking <= 0) {
      drawArc(player, -1, cam, player.reloadL <= 0 ? PALETTE.arcReady : PALETTE.arcReload);
      drawArc(player, 1, cam, player.reloadR <= 0 ? PALETTE.arcReady : PALETTE.arcReload);
    }
    for (const ship of state.ships) {
      if (ship.sinking > 0) continue;
      if (ship.fireFlashL > 0) drawArc(ship, -1, cam, PALETTE.arcEnemy);
      if (ship.fireFlashR > 0) drawArc(ship, 1, cam, PALETTE.arcEnemy);
    }
    for (const ship of state.ships) drawShip(ship, cam, state);
    if (player.active) drawShip(player, cam, state);
    // Cannonballs.
    ctx.fillStyle = '#1c1c22';
    for (const ball of state.balls) {
      if (!ball.active) continue;
      const sx = ball.x - cam.x;
      const sy = ball.y - cam.y;
      if (sx < -10 || sy < -10 || sx > VIEW.width + 10 || sy > VIEW.height + 10) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, TAU);
      ctx.fill();
    }
    drawParticles(state, cam);
    drawStorm(state, cam, time);
    // Chart edge: a parchment border where the world ends.
    ctx.strokeStyle = 'rgba(201,164,92,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-cam.x, -cam.y, WORLD.width, WORLD.height);
  }

  return { draw };
}
