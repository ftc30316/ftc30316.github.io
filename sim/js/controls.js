// Keyboard + gamepad input with rebindable actions.
import { DEFAULT_BINDS, DEFAULT_PAD, ACTIONS } from './config.js';
import { Settings } from './store.js';

export class Controls {
  constructor(settings) {
    this.settings = settings;
    this.binds = Settings.loadBinds(DEFAULT_BINDS);
    this.pad = Settings.loadPad(DEFAULT_PAD);
    this.keys = new Set();
    this.padDown = new Set();       // pad buttons held now
    this.prev = {};                  // action -> bool last frame
    this.cur = {};
    this.edge = {};
    this.listening = null;           // rebind capture callback
    this.axes = { x: 0, y: 0, r: 0 };
    this.padName = null;
    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
    addEventListener('blur', () => { this.keys.clear(); });
  }

  onKey(e, down) {
    if (e.defaultPrevented || e.target?.closest?.('evergreen-navbar')) {
      if (!down) this.keys.delete(e.code);
      return;
    }
    if (this.listening && down) {
      e.preventDefault();
      if (e.code === 'Escape') { this.listening(null); return; }
      this.listening({ key: e.code }); return;
    }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    // stop the page from scrolling / activating buttons while driving
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }

  // Capture the next key or pad button press. cb receives {key} | {btn} | null (cancel)
  capture(cb) {
    this.listening = r => { this.listening = null; this.capturePad = false; cb(r); };
    this.capturePad = true;
    this.padSnapshot = new Set(this.readButtons());
  }

  readButtons() {
    const out = [];
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) p.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.6) out.push(i); });
    return out;
  }

  held(a) {
    for (const k of this.binds[a] || []) if (this.keys.has(k)) return true;
    for (const b of this.pad[a] || []) if (this.padDown.has(b)) return true;
    return false;
  }

  update() {
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = [...pads].find(x => x && x.connected);
    this.padName = p ? p.id.replace(/\(.*?\)/g, '').trim().slice(0, 40) : null;
    this.padDown = new Set(this.readButtons());
    if (this.listening && this.capturePad) {
      for (const b of this.padDown) if (!this.padSnapshot.has(b)) { this.listening({ btn: b }); break; }
    }
    const dz = this.settings.deadzone;
    const ax = (v) => { v = v || 0; if (Math.abs(v) < dz) return 0; return Math.sign(v) * (Math.abs(v) - dz) / (1 - dz); };
    let gx = 0, gy = 0, gr = 0;
    if (p) { gx = ax(p.axes[0]); gy = -ax(p.axes[1]); gr = ax(p.axes[2]); }
    const kx = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
    const ky = (this.held('forward') ? 1 : 0) - (this.held('back') ? 1 : 0);
    const kr = (this.held('turnRight') ? 1 : 0) - (this.held('turnLeft') ? 1 : 0);
    let x = Math.abs(gx) > Math.abs(kx) ? gx : kx;
    let y = Math.abs(gy) > Math.abs(ky) ? gy : ky;
    let r = Math.abs(gr) > Math.abs(kr) ? gr : kr;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    this.axes = { x: x * this.settings.moveSens, y: y * this.settings.moveSens, r: r * (this.settings.invertTurn ? -1 : 1) * this.settings.turnSens };
    for (const a of ACTIONS) {
      const v = this.held(a.id);
      this.cur[a.id] = v;
      this.edge[a.id] = v && !this.prev[a.id];
      this.prev[a.id] = v;
    }
  }

  down(a) { return !!this.cur[a]; }
  pressed(a) { return !!this.edge[a]; }

  setKey(action, index, code) { const arr = this.binds[action] = [...(this.binds[action] || [])]; arr[index] = code; this.binds[action] = arr.filter(Boolean); Settings.saveBinds(this.binds); }
  addKey(action, code) { const arr = this.binds[action] = [...(this.binds[action] || [])]; if (!arr.includes(code)) arr.push(code); Settings.saveBinds(this.binds); }
  removeKey(action, code) { this.binds[action] = (this.binds[action] || []).filter(c => c !== code); Settings.saveBinds(this.binds); }
  addBtn(action, b) { const arr = this.pad[action] = [...(this.pad[action] || [])]; if (!arr.includes(b)) arr.push(b); Settings.savePad(this.pad); }
  removeBtn(action, b) { this.pad[action] = (this.pad[action] || []).filter(c => c !== b); Settings.savePad(this.pad); }
  reset() { this.binds = structuredClone(DEFAULT_BINDS); this.pad = structuredClone(DEFAULT_PAD); Settings.saveBinds(this.binds); Settings.savePad(this.pad); }
}

export function keyLabel(code) {
  if (!code) return '';
  const map = { ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt',
    Space: 'Space', BracketLeft: '[', BracketRight: ']', Escape: 'Esc', Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Quote: "'", Backquote: '`',
    Minus: '-', Equal: '=', Backslash: '\\', Enter: 'Enter', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  if (map[code]) return map[code];
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-Up', 'D-Down', 'D-Left', 'D-Right', 'Home'];
export const padLabel = i => PAD_NAMES[i] || ('Btn ' + i);
