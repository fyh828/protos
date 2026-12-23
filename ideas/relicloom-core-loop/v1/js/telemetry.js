// Playtest telemetry (plan 6.10): events go to localStorage and can be exported as JSON.
// Every event carries sessionId, testerId, a timestamp and the current level id.
const KEY = 'relicloom.telemetry.v1';
const TESTER_KEY = 'relicloom.testerId';
const MAX_EVENTS = 20000;

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export class Telemetry {
  constructor(testerFromUrl) {
    this.sessionId = rid();
    if (testerFromUrl) localStorage.setItem(TESTER_KEY, testerFromUrl);
    this.testerId = testerFromUrl || localStorage.getItem(TESTER_KEY) || 'anon';
    this.level = null;
    try { this.events = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { this.events = []; }
    this.saveTimer = null;
    window.addEventListener('pagehide', () => this.flush());
  }

  setTester(id) {
    this.testerId = id || 'anon';
    localStorage.setItem(TESTER_KEY, this.testerId);
  }

  log(type, data = {}) {
    const now = Date.now();
    this.events.push({
      type, t: now, at: new Date(now).toISOString(),
      sessionId: this.sessionId, testerId: this.testerId, level: this.level, ...data,
    });
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 400);
  }

  flush() {
    clearTimeout(this.saveTimer);
    try { localStorage.setItem(KEY, JSON.stringify(this.events)); } catch { /* storage full: keep in memory */ }
  }

  export() {
    this.flush();
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), events: this.events }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `relicloom-telemetry-${this.testerId}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  clear() { this.events = []; this.flush(); }
}
