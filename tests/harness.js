'use strict';
// Runs the real script from m18-looper.html against small stand-ins for the browser. No dependencies.
// Nothing is heard or drawn: this checks logic and scheduling, not sound, layout or the M18 itself.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { Blob } = require('node:buffer');

const FILE = process.env.LOOPER || path.join(__dirname, '..', 'm18-looper.html');
const script = () => fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n').match(/^<script>\n([\s\S]*?)^<\/script>$/m)[1];

// Stands in for any DOM object: every property exists, every call returns another stand-in, and values that are set stick.
function anything() {
  const own = { listeners: {} };
  own.addEventListener = (n, f) => (own.listeners[n] ||= []).push(f);
  return new Proxy(function () {}, {
    get(_, p) {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === Symbol.iterator) return function* () {};
      if (p === 'then') return undefined;
      return p in own ? own[p] : (own[p] = anything());
    },
    set(_, p, v) { own[p] = v; return true; },
    apply: () => anything(),
    construct: () => anything(),
  });
}

function fakeIndexedDB(data) {
  const later = (r, ev, result) => { r.result = result; setImmediate(() => r[ev] && r[ev]()); return r; };
  const store = {
    get: k => ({ result: data.get(k) }),
    put: (v, k) => { data.set(k, v); return {}; },
    delete: k => { data.delete(k); return {}; },
  };
  return { open: () => later({}, 'onsuccess', { transaction: () => later({ objectStore: () => store }, 'oncomplete') }) };
}

function boot({ storage = {}, audio = new Map() } = {}) {
  const clock = { t: 1 }, timers = [], errors = [], workers = [], elements = {}, windowListeners = {};
  let timerId = 0;
  class Param {
    constructor() { this.value = 0; this.calls = []; }
    setTargetAtTime(v, t) { this.calls.push(['target', v, t]); }
    cancelAndHoldAtTime(t) { this.calls.push(['hold', t]); }
    setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} cancelScheduledValues() {}
  }
  class AudioNode {
    constructor() { for (const p of ['gain', 'frequency', 'Q', 'detune', 'delayTime', 'pan', 'threshold', 'ratio', 'attack', 'release', 'knee', 'playbackRate']) this[p] = new Param(); }
    connect() {} disconnect() {} setPeriodicWave() {} start(t) { this.startAt = t; } stop(t) { this.stopAt = t; }
  }
  class AudioContext {
    constructor() { Object.assign(this, { sampleRate: 48000, state: 'running', baseLatency: 0, outputLatency: 0, destination: {} }); }
    get currentTime() { return clock.t; }
    resume() { return Promise.resolve(); }
    createBuffer(c, n, sr) { const d = Array.from({ length: c }, () => new Float32Array(n)); return { length: n, duration: n / sr, sampleRate: sr, numberOfChannels: c, getChannelData: i => d[i] }; }
  }
  for (const n of ['Gain', 'BiquadFilter', 'Convolver', 'Delay', 'DynamicsCompressor', 'Analyser', 'Oscillator', 'BufferSource', 'StereoPanner', 'PeriodicWave']) AudioContext.prototype['create' + n] = () => new AudioNode();
  const localStorage = {
    data: { m18seen: '1', ...storage }, full: false,
    getItem(k) { return k in this.data ? this.data[k] : null; },
    setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); this.data[k] = String(v); },
    removeItem(k) { delete this.data[k]; },
  };
  const document = anything();
  document.getElementById = id => (elements[id] ||= anything());
  document.querySelectorAll = q => (q === '.hw' ? [anything(), anything(), anything()] : []);
  document.hidden = false;
  const env = {
    AudioContext, localStorage, document, Blob, TextEncoder, TextDecoder, performance, atob,
    console: { error: e => errors.push(e), log: console.log }, navigator: {}, URL: { createObjectURL: b => b, revokeObjectURL() {} },
    setTimeout: (f, ms) => { timers.push({ id: ++timerId, f, ms }); return timerId; },
    clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval() {}, requestAnimationFrame() {}, confirm: () => true, getSelection: () => '', devicePixelRatio: 1,
    addEventListener: (n, f) => (windowListeners[n] ||= []).push(f), indexedDB: fakeIndexedDB(audio), OfflineAudioContext: anything(),
    Worker: class { constructor() { this.posted = []; workers.push(this); } postMessage(m) { this.posted.push(m); } },
  };
  env.window = env;
  const context = vm.createContext(env), run = code => vm.runInContext(code, context);
  vm.runInContext(script(), context, { filename: 'm18-looper.js' });
  return {
    run, clock, timers, errors, workers, elements, localStorage, audio, windowListeners,
    json: code => JSON.parse(run(`JSON.stringify(${code})`)),
    advance(seconds) { const end = clock.t + seconds; while (clock.t < end) { clock.t += 0.02; run('run()'); } },
    fire(ms) { for (const t of timers.filter(t => t.ms === ms)) { timers.splice(timers.indexOf(t), 1); t.f(); } },
    settle: async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); },
  };
}
module.exports = { boot, script };
