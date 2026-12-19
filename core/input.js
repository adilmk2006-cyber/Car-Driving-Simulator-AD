// Keyboard, mouse (head look) and Gamepad API input.
export const CONTROLS_HELP = [
  ['W / ↑', 'Accelerate (in R: brake; stopped in R: release, then hold W again for Drive)'],
  ['S / ↓', 'Brake (keep holding at a red light: the car stays in D and auto-hold engages). For Reverse: stop, release S, then press and hold S again'],
  ['A / D or ← / →', 'Steer left / right'],
  ['Q / E', 'Left / right indicator (press again to cancel)'],
  ['H', 'Hazard lights'],
  ['Space', 'Handbrake (hold)'],
  ['C', 'Camera: cockpit / chase / top-down'],
  ['Z / X (tap)', 'Check left / right side mirror'],
  ['Z / X (hold)', 'Look over your left / right shoulder (blind spot)'],
  ['R (hold)', 'Check the rear-view mirror'],
  ['Right mouse (hold + move)', 'Free head look'],
  ['L', 'Headlights on / off'],
  ['G', 'Horn'],
  ['T', 'Replay the last 10 seconds (top-down)'],
  ['Backspace', 'Recover the car onto the nearest lane'],
  ['Esc', 'Pause menu / violation log / end drive'],
  ['F1', 'Show this help'],
  ['Gamepad', 'Left stick steer, RT/LT pedals, LB/RB indicators, Y camera, B hazards, A handbrake, right stick look']
];

export class Input {
  constructor(target) {
    this.keys = new Set();
    this.handlers = {};
    this.throttle = 0; this.brake = 0; this.steer = 0;
    this.mouseLook = null;
    this._mouse = { down: false, x: 0, y: 0, yaw: 0, pitch: 0 };
    this.enabled = true;
    this.padIndex = null;
    this._padPrev = {};
    window.addEventListener('keydown', (e) => this._down(e));
    window.addEventListener('keyup', (e) => this._up(e));
    window.addEventListener('blur', () => this.keys.clear());
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('mousedown', (e) => { if (e.button === 2) { this._mouse.down = true; this._mouse.x = e.clientX; this._mouse.y = e.clientY; this._mouse.yaw = 0; this._mouse.pitch = 0; } });
    window.addEventListener('mouseup', (e) => { if (e.button === 2) { this._mouse.down = false; } });
    window.addEventListener('mousemove', (e) => {
      if (!this._mouse.down) return;
      this._mouse.yaw -= (e.clientX - this._mouse.x) * 0.0055; this._mouse.pitch -= (e.clientY - this._mouse.y) * 0.004;
      this._mouse.x = e.clientX; this._mouse.y = e.clientY;
    });
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = e.gamepad.index; this._emit('gamepad', e.gamepad.id); });
    window.addEventListener('gamepaddisconnected', () => { this.padIndex = null; });
  }
  on(action, fn) { (this.handlers[action] = this.handlers[action] || []).push(fn); }
  _emit(action, arg) { for (const fn of this.handlers[action] || []) fn(arg); }
  _down(e) {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F1', 'Backspace'].includes(k)) e.preventDefault();
    if (e.repeat) { this.keys.add(k); return; }
    this.keys.add(k);
    const map = { KeyQ: 'indicatorLeft', KeyE: 'indicatorRight', KeyH: 'hazard', KeyC: 'camera', KeyL: 'headlights', KeyT: 'replay', Backspace: 'recover', Escape: 'pause', F1: 'help', KeyP: 'pause' };
    if (map[k]) this._emit(map[k]);
  }
  _up(e) { this.keys.delete(e.code); }
  has(...codes) { return codes.some((c) => this.keys.has(c)); }

  // Returns the driving input for this frame
  poll(dt) {
    const out = { throttle: 0, brake: 0, steer: 0, handbrake: false, glance: null, mouseLook: null, padLook: null, horn: false, analogSteer: false };
    if (!this.enabled) { this.throttle = this.brake = 0; return out; }
    const up = this.has('KeyW', 'ArrowUp'), dn = this.has('KeyS', 'ArrowDown');
    const lt = this.has('KeyA', 'ArrowLeft'), rt = this.has('KeyD', 'ArrowRight');
    // keyboard pedal ramps for smoother control
    this.throttle = up ? Math.min(1, this.throttle + dt * 2.2) : Math.max(0, this.throttle - dt * 6);
    this.brake = dn ? Math.min(1, this.brake + dt * 3.0) : Math.max(0, this.brake - dt * 8);
    out.throttle = this.throttle; out.brake = this.brake;
    out.steer = (lt ? 1 : 0) - (rt ? 1 : 0);
    out.handbrake = this.has('Space');
    out.horn = this.has('KeyG');
    if (this.has('KeyZ')) out.glance = 'left'; else if (this.has('KeyX')) out.glance = 'right'; else if (this.has('KeyR')) out.glance = 'rear';
    if (this._mouse.down) out.mouseLook = { yaw: this._mouse.yaw, pitch: this._mouse.pitch };
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = this.padIndex !== null ? pads[this.padIndex] : null;
    if (pad) {
      const dz = (v, d = 0.08) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
      const sx = dz(pad.axes[0] || 0);
      if (sx !== 0) { out.steer = -sx; out.analogSteer = true; }
      const rtv = pad.buttons[7] ? pad.buttons[7].value : 0, ltv = pad.buttons[6] ? pad.buttons[6].value : 0;
      if (rtv > 0.02) out.throttle = Math.max(out.throttle, rtv);
      if (ltv > 0.02) out.brake = Math.max(out.brake, ltv);
      if (pad.buttons[0] && pad.buttons[0].pressed) out.handbrake = true;
      out.padLook = { x: dz(pad.axes[2] || 0, 0.15), y: dz(pad.axes[3] || 0, 0.15) };
      const edge = (i, action) => {
        const p = !!(pad.buttons[i] && pad.buttons[i].pressed);
        if (p && !this._padPrev[i]) this._emit(action);
        this._padPrev[i] = p;
      };
      edge(4, 'indicatorLeft'); edge(5, 'indicatorRight'); edge(3, 'camera'); edge(1, 'hazard'); edge(9, 'pause'); edge(8, 'replay');
      if (pad.buttons[14] && pad.buttons[14].pressed) out.glance = 'left';
      if (pad.buttons[15] && pad.buttons[15].pressed) out.glance = 'right';
      if (pad.buttons[12] && pad.buttons[12].pressed) out.glance = 'rear';
    }
    return out;
  }
}
