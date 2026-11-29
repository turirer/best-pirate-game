// The heads-up display: hull and sail gauges, the wind rose, gold and fame, the crew
// and cargo panel, and the sea chart in the corner. Drawn over the world each frame.
import { FONT, FONT_SMALL, GOODS, GUN, PALETTE, SAILS, VIEW, WORLD } from './settings.js';
import { wrapAngle } from './world.js';

const TAU = Math.PI * 2;

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.strokeStyle = 'rgba(244,234,210,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

function drawWindRose(ctx, state, x, y) {
  const r = 34;
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.arc(x, y, r + 8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `11px ${FONT_SMALL}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y - r + 2);
  ctx.fillText('S', x, y + r + 4);
  ctx.fillText('W', x - r + 2, y + 4);
  ctx.fillText('E', x + r - 2, y + 4);
  // Arrow pointing where the wind blows TO.
  const to = state.wind.from + Math.PI;
  const len = 10 + state.wind.strength * 20;
  ctx.strokeStyle = '#7fc9e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(to) * len * 0.4, y - Math.sin(to) * len * 0.4);
  ctx.lineTo(x + Math.cos(to) * len, y + Math.sin(to) * len);
  ctx.stroke();
  ctx.fillStyle = '#7fc9e8';
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(to) * (len + 7), y + Math.sin(to) * (len + 7));
  ctx.lineTo(x + Math.cos(to + 2.5) * 7, y + Math.sin(to + 2.5) * 7);
  ctx.lineTo(x + Math.cos(to - 2.5) * 7, y + Math.sin(to - 2.5) * 7);
  ctx.closePath();
  ctx.fill();
  // The player's heading tick.
  const p = state.player;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(p.heading) * (r - 4), y + Math.sin(p.heading) * (r - 4));
  ctx.stroke();
}

function drawChart(ctx, state, x, y, w, h) {
  panel(ctx, x - 6, y - 6, w + 12, h + 12);
  ctx.fillStyle = '#123a4a';
  ctx.fillRect(x, y, w, h);
  const sx = (wx) => x + (wx / WORLD.width) * w;
  const sy = (wy) => y + (wy / WORLD.height) * h;
  // Islands as parchment blobs; ports ringed in gold.
  for (const isle of state.islands) {
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.arc(sx(isle.x), sy(isle.y), Math.max(3, (isle.r / WORLD.width) * w), 0, TAU);
    ctx.fill();
    if (isle.port) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  // Storm cell.
  ctx.fillStyle = 'rgba(120,140,170,0.35)';
  ctx.beginPath();
  ctx.arc(sx(state.storm.x), sy(state.storm.y), (state.storm.r / WORLD.width) * w, 0, TAU);
  ctx.fill();
  // Ships: enemies red, merchants pale, the player a gold arrow.
  for (const ship of state.ships) {
    if (ship.sinking > 0) continue;
    ctx.fillStyle = ship.kind === 'merchant' ? '#d8cdb2' : '#e5534b';
    ctx.beginPath();
    ctx.arc(sx(ship.x), sy(ship.y), 2.6, 0, TAU);
    ctx.fill();
  }
  if (state.treasure && !state.treasure.found) {
    ctx.strokeStyle = '#ff6b5e';
    ctx.lineWidth = 1.8;
    const tx = sx(state.treasure.x);
    const ty = sy(state.treasure.y);
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty - 4);
    ctx.lineTo(tx + 4, ty + 4);
    ctx.moveTo(tx + 4, ty - 4);
    ctx.lineTo(tx - 4, ty + 4);
    ctx.stroke();
  }
  const p = state.player;
  ctx.save();
  ctx.translate(sx(p.x), sy(p.y));
  ctx.rotate(p.heading);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.4);
  ctx.lineTo(-4, 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `11px ${FONT_SMALL}`;
  ctx.textAlign = 'left';
  ctx.fillText('THE CHART', x, y - 10);
}

export function createHud(ctx) {
  function draw(state, world, prompt) {
    const p = state.player;
    ctx.textAlign = 'left';

    // Top-left: ship status.
    panel(ctx, 12, 12, 268, 108);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('The Widow\'s Gale', 24, 36);
    ctx.font = `12px ${FONT_SMALL}`;
    ctx.fillStyle = PALETTE.inkDim;
    ctx.fillText('Hull', 24, 56);
    bar(ctx, 66, 47, 132, 11, p.hull / p.maxHull, p.hull / p.maxHull > 0.35 ? PALETTE.good : PALETTE.danger);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(`${Math.ceil(Math.max(0, p.hull))}/${p.maxHull}`, 206, 56);
    const sailNames = ['Furled', 'Half sail', 'Full sail'];
    ctx.fillStyle = PALETTE.inkDim;
    ctx.fillText(`Sails: ${sailNames[p.sail]}`, 24, 76);
    ctx.fillText(`Speed: ${(p.speed / 12).toFixed(1)} kn`, 130, 76);
    ctx.fillText(`Guns: ${p.cannons}/side`, 24, 94);
    const reload = (side) => (side <= 0 ? 'READY' : `${side.toFixed(1)}s`);
    ctx.fillStyle = p.reloadL <= 0 ? PALETTE.good : PALETTE.inkDim;
    ctx.fillText(`Q ${reload(p.reloadL)}`, 130, 94);
    ctx.fillStyle = p.reloadR <= 0 ? PALETTE.good : PALETTE.inkDim;
    ctx.fillText(`E ${reload(p.reloadR)}`, 190, 94);
    if (p.wanted > 0) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `600 12px ${FONT_SMALL}`;
      ctx.fillText(`WANTED ${'★'.repeat(p.wanted)}`, 24, 112);
    }

    // Top-right: wind rose + purse.
    drawWindRose(ctx, state, VIEW.width - 66, 62);
    panel(ctx, VIEW.width - 252, 118, 240, 58);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`⚜ ${p.gold} gold`, VIEW.width - 238, 142);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `13px ${FONT_SMALL}`;
    ctx.fillText(`Fame ${p.fame}   ·   Sunk ${state.sunk}`, VIEW.width - 238, 163);

    // Bottom-left: crew & cargo panel.
    const cargoLines = GOODS.filter((g) => p.cargo[g.id] > 0);
    const panelH = 44 + Math.max(1, cargoLines.length) * 16;
    const py = VIEW.height - panelH - 12;
    panel(ctx, 12, py, 252, panelH);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`Crew ${p.crew}  ·  Hold ${world.cargoTotal()}/${p.cargoCap}`, 24, py + 22);
    ctx.font = `12px ${FONT_SMALL}`;
    if (cargoLines.length === 0) {
      ctx.fillStyle = PALETTE.inkDim;
      ctx.fillText('Hold empty — trade at a port ⚓', 24, py + 40);
    } else {
      cargoLines.forEach((g, i) => {
        ctx.fillStyle = PALETTE.inkDim;
        ctx.fillText(g.name, 24, py + 40 + i * 16);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillText(`× ${p.cargo[g.id]}`, 130, py + 40 + i * 16);
      });
    }

    // Bottom-right: the chart.
    drawChart(ctx, state, VIEW.width - 212, VIEW.height - 168, 200, 150);

    // Messages, centre top.
    ctx.textAlign = 'center';
    state.messages.forEach((m, i) => {
      ctx.font = `600 ${i === state.messages.length - 1 ? 20 : 16}px ${FONT}`;
      ctx.fillStyle = i === state.messages.length - 1 ? PALETTE.ink : PALETTE.inkDim;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 5;
      ctx.fillText(m.text, VIEW.width / 2, 44 + i * 26);
      ctx.shadowBlur = 0;
    });

    // Context prompt (dock / dig).
    if (prompt) {
      ctx.font = `600 17px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 5;
      ctx.fillText(prompt, VIEW.width / 2, VIEW.height - 36);
      ctx.shadowBlur = 0;
    }

    // Enemy sail warning: an arrow at the screen edge toward the nearest hostile.
    let nearest = null;
    let best = Infinity;
    for (const ship of state.ships) {
      if (ship.kind === 'merchant' || ship.sinking > 0) continue;
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      if (d < best) { best = d; nearest = ship; }
    }
    if (nearest && best < 1100) {
      const bearing = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      const rel = wrapAngle(bearing - p.heading);
      const side = Math.abs(rel) < Math.PI / 4 ? 'ahead' : Math.abs(rel) > (3 * Math.PI) / 4 ? 'astern' : rel > 0 ? 'to starboard' : 'to port';
      ctx.font = `13px ${FONT_SMALL}`;
      ctx.fillStyle = 'rgba(229,83,75,0.9)';
      ctx.fillText(`⚠ Enemy sail ${side} — ${Math.round(best / 12)} cables`, VIEW.width / 2, VIEW.height - 58);
    }
    ctx.textAlign = 'left';
  }

  return { draw };
}
