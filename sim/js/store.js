// Practice log. Everything is saved in this browser (localStorage), per member.
// Export / import JSON lets a team merge logs from several devices.
const KEY = 'ed-biobuzz-sim-log-v1';

const blank = () => ({ version: 1, lastMember: null, members: {} });
let data = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || !d.members) return blank();
    return d;
  } catch { return blank(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ } }

const uid = () => Math.random().toString(36).slice(2, 9);

export const Store = {
  members() { return Object.entries(data.members).map(([id, m]) => ({ id, name: m.name })).sort((a, b) => a.name.localeCompare(b.name)); },
  last() { return data.lastMember && data.members[data.lastMember] ? data.lastMember : null; },
  setLast(id) { data.lastMember = id; save(); },
  get(id) { return data.members[id]; },
  addMember(name) {
    name = name.trim().slice(0, 40);
    if (!name) return null;
    const ex = Object.entries(data.members).find(([, m]) => m.name.toLowerCase() === name.toLowerCase());
    if (ex) return ex[0];
    const id = uid();
    data.members[id] = { name, created: Date.now(), sessions: [] };
    data.lastMember = id; save();
    return id;
  },
  removeMember(id) { delete data.members[id]; if (data.lastMember === id) data.lastMember = null; save(); },
  addSession(id, s) {
    const m = data.members[id]; if (!m) return;
    m.sessions.push({ id: uid(), ts: Date.now(), ...s });
    save();
  },
  removeSession(mid, sid) {
    const m = data.members[mid]; if (!m) return;
    m.sessions = m.sessions.filter(s => s.id !== sid); save();
  },
  stats(id) {
    const m = data.members[id]; if (!m) return null;
    const ss = m.sessions;
    const matches = ss.filter(s => s.kind === 'match');
    const sum = (arr, f) => arr.reduce((a, s) => a + (f(s) || 0), 0);
    const avg = (arr, f) => arr.length ? sum(arr, f) / arr.length : 0;
    const shots = sum(ss, s => s.shots), made = sum(ss, s => s.made);
    const cyc = ss.filter(s => s.cycle > 0);
    return {
      sessions: ss.length, matches: matches.length,
      seconds: sum(ss, s => s.seconds),
      avgScore: avg(matches, s => s.score),
      best: matches.reduce((a, s) => Math.max(a, s.score || 0), 0),
      avgTips: avg(matches, s => s.tips),
      avgFlower: avg(matches, s => s.flowerPieces),
      accuracy: shots ? made / shots : 0,
      shots, made,
      avgCycle: avg(cyc, s => s.cycle),
      recent: matches.slice(-20).map(s => s.score || 0),
      list: [...ss].sort((a, b) => b.ts - a.ts),
    };
  },
  exportJSON() { return JSON.stringify(data, null, 1); },
  importJSON(text) {
    const d = JSON.parse(text);
    if (!d || !d.members) throw new Error('Not a practice log file');
    let added = 0;
    for (const [id, m] of Object.entries(d.members)) {
      let tid = Object.entries(data.members).find(([, x]) => x.name.toLowerCase() === String(m.name).toLowerCase())?.[0];
      if (!tid) { tid = id in data.members ? uid() : id; data.members[tid] = { name: m.name, created: m.created || Date.now(), sessions: [] }; }
      const have = new Set(data.members[tid].sessions.map(s => s.id));
      for (const s of m.sessions || []) if (!have.has(s.id)) { data.members[tid].sessions.push(s); added++; }
    }
    save(); return added;
  },
  exportCSV() {
    const rows = [['member', 'date', 'kind', 'mode', 'minutes', 'score', 'tips', 'flower_pieces', 'garden_pieces', 'shots', 'made', 'avg_cycle_s', 'note']];
    for (const m of Object.values(data.members)) for (const s of m.sessions)
      rows.push([m.name, new Date(s.ts).toISOString(), s.kind, s.mode || '', ((s.seconds || 0) / 60).toFixed(1), s.score ?? '', s.tips ?? '', s.flowerPieces ?? '', s.gardenPieces ?? '', s.shots ?? '', s.made ?? '', s.cycle ? s.cycle.toFixed(1) : '', (s.note || '').replace(/[\r\n,]+/g, ' ')]);
    return rows.map(r => r.map(c => /[",]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
  },
};

export const Settings = {
  key: 'ed-biobuzz-sim-settings-v1',
  load(defaults) { try { return { ...defaults, ...JSON.parse(localStorage.getItem(this.key) || '{}') }; } catch { return { ...defaults }; } },
  save(s) { try { localStorage.setItem(this.key, JSON.stringify(s)); } catch { /* ignore */ } },
  loadBinds(def) { try { const b = JSON.parse(localStorage.getItem(this.key + '-binds') || 'null'); return b ? { ...def, ...b } : structuredClone(def); } catch { return structuredClone(def); } },
  saveBinds(b) { try { localStorage.setItem(this.key + '-binds', JSON.stringify(b)); } catch { /* ignore */ } },
  loadPad(def) { try { const b = JSON.parse(localStorage.getItem(this.key + '-pad') || 'null'); return b ? { ...def, ...b } : structuredClone(def); } catch { return structuredClone(def); } },
  savePad(b) { try { localStorage.setItem(this.key + '-pad', JSON.stringify(b)); } catch { /* ignore */ } },
};
