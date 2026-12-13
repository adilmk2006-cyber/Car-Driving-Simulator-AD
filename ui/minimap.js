// Heading-up mini-map around the learner's car.
import { drawMap, SIG_COLORS, signalMarkers } from './mapRender.js';

export class Minimap {
  constructor(canvas, net, map, signals) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.net = net; this.map = map; this.signals = signals;
    this.markers = signalMarkers(net);
    this.scale = 1.15; // px per metre
  }
  draw(player, traffic, peds) {
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#b9a67f'; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H * 0.6);
    ctx.scale(this.scale, this.scale);
    ctx.rotate(player.yaw);
    ctx.translate(-player.x, -player.z);
    ctx.imageSmoothingEnabled = true;
    drawMap(ctx, this.map);
    // signals
    for (const m of this.markers) {
      const st = this.signals.stateForArm(this.net.nodes[m.node], m.arm);
      ctx.fillStyle = SIG_COLORS[st]; ctx.beginPath(); ctx.arc(m.x, m.z, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    // pedestrians
    ctx.fillStyle = '#ffe14d';
    for (const p of peds.list) { if (Math.abs(p.x - player.x) > 140 || Math.abs(p.z - player.z) > 140) continue; ctx.fillStyle = p.hit ? '#ff3b30' : p.jaywalking ? '#ff9f1c' : '#ffe14d'; ctx.beginPath(); ctx.arc(p.x, p.z, 1.3, 0, Math.PI * 2); ctx.fill(); }
    // vehicles
    for (const v of traffic.vehicles) {
      if (Math.abs(v.x - player.x) > 150 || Math.abs(v.z - player.z) > 150) continue;
      ctx.save(); ctx.translate(v.x, v.z); ctx.rotate(-v.yaw);
      ctx.fillStyle = v.crashed > 0 ? '#ff6b6b' : v.emergency ? ((performance.now() / 350 | 0) % 2 ? '#ff3030' : '#3a7bff') : '#e8eef7';
      ctx.fillRect(-v.halfW, -v.halfLen, v.halfW * 2, v.halfLen * 2);
      ctx.restore();
    }
    ctx.restore();
    // player arrow (always centred, pointing up)
    ctx.save();
    ctx.translate(W / 2, H * 0.6);
    ctx.fillStyle = '#2f9bff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // north marker
    const r = W / 2 - 12;
    // world north (0,-1) rotated by the heading-up transform
    const px = W / 2 + Math.sin(player.yaw) * r, py = H / 2 - Math.cos(player.yaw) * r;
    ctx.fillStyle = '#ff5a4f'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', px, py);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  }
}
