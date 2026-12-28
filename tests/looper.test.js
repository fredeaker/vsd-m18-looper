'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm');
const { Blob } = require('node:buffer');
const { boot, script } = require('./harness');

// 100 BPM, the default: one bar lasts 2.4 s
const NOTE = (o = {}) => JSON.stringify({ t: 0, d: 0, p: 0, oct: 0, v: 1, l: 24, ...o });
const layer = (id, ...ev) => `{id:'${id}',at:1,ev:[${ev.join()}]}`;
async function playing(setup = '') { const a = boot(); a.run('initAudio();' + setup); await a.run('start(false)'); return a; }

test('the script parses and every scene has 15 keys', () => {
  new vm.Script(script());
  const a = boot();
  for (const s of ['"mix"', '"fx"', '"setup"', '"loops"', '"chords"', 0, 1, 2, 3]) assert.equal(a.run(`scene=${s};defs().length`), 15, String(s));
});

test('repeat plays at the rate on its key', async () => {
  for (const [mode, hits] of [[1, 8], [2, 16], [3, 32]]) {
    const a = await playing(`S.inst[0].mode=${mode};globalThis.hits=0;{const f=playDrum;playDrum=(...x)=>{hits++;return f(...x);};}`);
    a.advance(0.3); a.run('padDown(0,0);hits=0'); a.advance(2.4);
    assert.ok(Math.abs(a.run('hits') - hits) <= 1, `mode ${mode}: ${a.run('hits')} hits, expected ${hits}`);
  }
});

test('changing the loop length never changes its notes', () => {
  const a = boot(); a.run(`S.sections[0][0]={len:8,layers:[${layer('x', NOTE({ d: 9 }))}]}`);
  const before = a.json('curTrack(0).layers'), seen = [];
  for (let i = 0; i < 4; i++) { a.run('setLen(0)'); seen.push(a.run('curTrack(0).len')); }
  assert.deepEqual(seen, [1, 2, 4, 8]); assert.deepEqual(a.json('curTrack(0).layers'), before);
});

test('doubling copies the notes once, and leaves hidden notes alone', () => {
  const a = boot(); a.run(`S.sections[0][0]={len:1,layers:[${layer('x', NOTE({ t: 96 }))},${layer('y', NOTE(), NOTE({ t: 400 }))}]};doubleLen(0)`);
  assert.equal(a.run('curTrack(0).len'), 2);
  assert.deepEqual(a.json('curTrack(0).layers.map(l=>l.ev.map(e=>e.t))'), [[96, 480], [0, 400]]);
  a.run('curTrack(0).len=8;doubleLen(0)'); assert.equal(a.run('curTrack(0).len'), 8);
});

test('on Setup, tapping a length changes it and holding doubles it', () => {
  const a = boot(); a.run(`scene='setup';S.sections[0][0]={len:1,layers:[${layer('x', NOTE())}]}`);
  a.run('press(0);release(0)'); assert.deepEqual(a.json('[curTrack(0).len,curTrack(0).layers[0].ev.length]'), [2, 1]);
  a.run('press(0)'); a.fire(600); a.run('release(0)'); assert.deepEqual(a.json('[curTrack(0).len,curTrack(0).layers[0].ev.length]'), [4, 2]);
});

test('a release can be brought forward but not pushed back', () => {
  const a = boot(); a.run(`initAudio();globalThis.made=[];{const f=ctx.createOscillator.bind(ctx);ctx.createOscillator=()=>{const n=f();made.push(n);return n;};}globalThis.vc=playNote(1,0,40,1,1,'loop')`);
  const end = () => a.run('made[0].stopAt');
  a.run('vc.rel(9)'); const late = end(); a.run('vc.rel(12)'); assert.equal(end(), late);
  a.run('vc.rel(3)'); assert.ok(end() < 4);
});

test('a pattern switch cuts notes held over from the old pattern', async () => {
  const a = boot(); a.run(`initAudio();globalThis.made=[];{const f=ctx.createOscillator.bind(ctx);ctx.createOscillator=()=>{const n=f();made.push(n);return n;};}S.sections[0][2]={len:4,layers:[${layer('x', NOTE({ l: 1536 }))}]}`);
  await a.run('start(false)'); a.advance(0.5);
  assert.ok(a.run('Math.min(...made.map(n=>n.stopAt))') > 10);
  a.run('goSection(1)'); a.advance(2.2);
  assert.equal(a.run('S.sec'), 1); assert.ok(a.run('Math.max(...made.map(n=>n.stopAt))') < 4.5);
});

test('turning AUTO off, and BREAK, both cut a held chord', async () => {
  for (const act of ["scene='chords';press(1);release(1)", "scene='fx';press(11)"]) {
    const a = boot(); a.run(`initAudio();globalThis.made=[];{const f=ctx.createOscillator.bind(ctx);ctx.createOscillator=()=>{const n=f();made.push(n);return n;};}S.auto.on=true;S.prog[0].st=[{d:0,q:0,b:4}]`);
    await a.run('start(false)'); a.advance(0.5);
    assert.ok(a.run('Math.min(...made.map(n=>n.stopAt))') > 10);
    a.run(act); assert.ok(a.run('Math.max(...made.map(n=>n.stopAt))') < 5, act);
  }
});

test('coming back to a pattern in one take starts a new layer', async () => {
  const a = await playing('T.rec=true');
  a.run('T.rec=true;addEvent(0,{d:0,p:0,v:1},0);goSection(1)'); a.advance(2.6); assert.equal(a.run('S.sec'), 1);
  a.run('goSection(0)'); a.advance(2.4); assert.equal(a.run('S.sec'), 0);
  a.run('addEvent(0,{d:1,p:0,v:1},T.origin)'); assert.equal(a.run('curTrack(0).layers.length'), 2);
  a.run('undo(0)'); assert.deepEqual(a.json('curTrack(0).layers.map(l=>l.ev[0].d)'), [0]);
});

test('a new kit never takes over loops made with a deleted one', () => {
  const a = boot(); a.run(`renderPanel=()=>{};newKit();S.sections[0][0].layers=[{id:'a',at:1,ev:[{t:0,d:0,p:S.kits[0].id,v:1}]}];delKit(S.kits[0]);newKit()`);
  assert.equal(a.run('S.kits[0].n'), 'KIT 1'); assert.equal(a.run('uKit(curTrack(0).layers[0].ev[0].p)==null'), true);
});

test('holding COPY undoes a paste over another pattern, and holding again redoes it', () => {
  const a = boot(); a.run(`S.sections[0][0].layers=[${layer('new', NOTE())}];S.sections[1][0].layers=[${layer('old', NOTE())}];S.prog[1].st=[{d:4,q:0,b:1}]`);
  const b = () => a.json('[S.sections[1][0].layers[0].id,S.prog[1].st.length]'), hold = () => { a.run('press(14)'); a.fire(600); a.run('release(14)'); };
  a.run('press(14);release(14);press(11);release(11)'); assert.deepEqual(b(), ['new', 0]);
  hold(); assert.deepEqual(b(), ['old', 1]); assert.equal(a.run('copying'), false);
  hold(); assert.deepEqual(b(), ['new', 0]);
});

test('cleared notes restored after a restart play straight away', async () => {
  const a = await playing(); a.run(`addEvent(0,${NOTE()},5000);clearTrack(0);stop()`); await a.run('start(false)'); a.run('undo(0)');
  assert.equal(a.run("'from' in curTrack(0).layers[0].ev[0]"), false);
});

test('saving keeps up with constant changes and happens when the page closes', () => {
  const a = boot(); a.run('S.bpm=111;touch();S.bpm=112;touch()'); assert.equal(a.timers.filter(t => t.ms === 400).length, 1);
  a.fire(400); assert.equal(JSON.parse(a.localStorage.data.m18looper).bpm, 112);
  a.run('S.bpm=113;touch()'); a.windowListeners.pagehide.forEach(f => f()); assert.equal(JSON.parse(a.localStorage.data.m18looper).bpm, 113);
});

test('a failed save is reported, and the notice clears once saving works', () => {
  const a = boot(); a.localStorage.full = true; a.run('touch()'); a.fire(400);
  assert.match(a.elements.notice.textContent, /aren’t being saved/);
  a.localStorage.full = false; a.run('touch()'); a.fire(400); assert.equal(a.elements.notice.hidden, true);
});

test('a save that can’t be read is kept and reported', () => {
  for (const raw of ['{broken', '{"v":2,"bpm":77}']) {
    const a = boot({ storage: { m18looper: raw } });
    assert.equal(a.localStorage.data.m18backup, raw); assert.match(a.elements.notice.textContent, /original is kept/);
    a.run('saveNow()'); assert.equal(boot({ storage: a.localStorage.data }).run('backup'), raw);
  }
});

test('damaged fields are repaired and the rest of the song survives', () => {
  const raw = JSON.stringify({ v: 1, bpm: 'fast', scale: 'constructor', auto: { on: true }, sections: [[{ len: 3, layers: [{ id: 'a', at: 1, ev: [null, { t: 0, d: 99, p: 0 }] }] }], null], slots: ['gone'], smp: { '"><img>': {} } });
  const a = boot({ storage: { m18looper: raw } });
  assert.equal(a.run('S.bpm'), 100); assert.equal(a.run('S.scale'), 'Minor'); assert.deepEqual(a.json('S.auto'), { on: true, k: 2, p: 2, style: 0, oct: 0 });
  assert.equal(a.run('curTrack(0).len'), 2); assert.equal(a.run('curTrack(0).layers[0].ev.length'), 1); assert.equal(a.run('curTrack(0).layers[0].ev[0].d'), 9);
  assert.deepEqual(a.json('S.smp'), {}); assert.equal(a.localStorage.data.m18backup, raw);
});

test('a good save, including one from before a field existed, loads unchanged', () => {
  const a = boot(); a.run('demo();S.clk={id:"1",n:"Synth"};S.bpm=97.53'); const song = a.json('S');
  const b = boot({ storage: { m18looper: JSON.stringify(song) } }); assert.deepEqual(b.json('S'), song); assert.equal(b.run('backup'), null);
  delete song.auto; delete song.clkOff; const c = boot({ storage: { m18looper: JSON.stringify(song) } });
  assert.deepEqual(c.json('S.auto'), c.json('fresh().auto')); assert.equal(c.run('backup'), null);
});

const SMP = `{n:'Clap',use:'hit',g:.8,pk:1,dur:1,root:60,ct:0,bars:1}`;
async function packed() {
  const a = boot({ audio: new Map([['sone', new Uint8Array([1, 2, 3]).buffer], ['stwo', new Uint8Array([4, 5]).buffer]]) });
  a.run(`S.bpm=123;S.smp={sone:${SMP},stwo:{...${SMP},use:'loop'}};S.kits=[{id:'u:kx',n:'KIT 1',pads:['sone',...Array(9).fill(null)]}];S.slots[2]='stwo';S.clips[0].on=['stwo'];S.sections[0][2].layers=[{id:'a',at:1,ev:[{t:0,d:0,p:'u:sone',oct:0,v:1,l:24}]}]`);
  return (await a.run('packSong()')).blob;
}
const named = (blob, name = 'x.m18song') => Object.assign(blob, { name });

test('a song file carries the song and its audio to another browser', async () => {
  const file = named(await packed()), b = boot({ audio: new Map([['sold', new ArrayBuffer(1)]]) });
  b.run(`S.smp={sold:${SMP}};S.nudge=55`); await b.run('f=>openSong(f)')(file); await b.settle();
  const S = b.json('S'), [one, two] = Object.keys(S.smp);
  assert.equal(S.bpm, 123); assert.equal(S.nudge, 55); assert.notEqual(one, 'sone');
  assert.equal(S.kits[0].pads[0], one); assert.equal(S.slots[2], two); assert.deepEqual(S.clips[0].on, [two]); assert.equal(S.sections[0][2].layers[0].ev[0].p, 'u:' + one);
  assert.deepEqual([...new Uint8Array(b.audio.get(one))], [1, 2, 3]); assert.deepEqual([...new Uint8Array(b.audio.get(two))], [4, 5]);
  assert.equal(b.audio.has('sold'), false); assert.equal(JSON.parse(b.localStorage.data.m18looper).bpm, 123);
});

test('a bad song file changes nothing', async () => {
  const good = await packed();
  for (const f of [new Blob(['not a song at all']), new Blob([]), good.slice(0, good.size - 1), good.slice(0, 40)]) {
    const b = boot(); b.run('S.bpm=88'); await b.run('f=>openSong(f)')(named(f)); await b.settle();
    assert.equal(b.run('S.bpm'), 88); assert.equal(b.audio.size, 0); assert.match(b.run('songMsg'), /Couldn’t open/);
  }
});

test('if the opened song can’t be saved, the old audio is kept', async () => {
  const file = named(await packed()), b = boot({ audio: new Map([['sold', new ArrayBuffer(1)]]) });
  b.run(`S.smp={sold:${SMP}}`); b.localStorage.full = true; await b.run('f=>openSong(f)')(file); await b.settle();
  assert.equal(b.audio.has('sold'), true);
});

test('plucked notes are rendered in a Worker before they are needed', () => {
  const a = boot(); a.run('initAudio();S.inst[3].p=19;S.inst[3].mode=1'); a.workers.length = 0; a.run('warmPlucks()');
  const w = a.workers[0], ids = w.posted.map(m => m[0]); assert.equal(ids.length, 9); // ten chords share nine notes
  for (const m of a.json('[0,5,9].flatMap(d=>midisFor(3,19,{d,oct:0,ch:true}))')) assert.ok(ids.includes('PIANO' + m));
  a.run('warmPlucks()'); assert.equal(w.posted.length, ids.length, 'not asked for twice');
  // run the Worker's source by itself: it must not depend on anything outside it
  let out; const ctx = vm.createContext({ postMessage: m => { out = m; } }); vm.runInContext(a.run('PLUCKSRC()'), ctx);
  for (const n of ['PIANO', 'HARP']) { ctx.onmessage({ data: ['id', a.json(`PATCHES[3].find(p=>p.n==='${n}')`), 261.6, 8000] }); assert.ok(out[1].length > 8000); assert.ok(out[1].every(Number.isFinite)); assert.ok(Math.max(...out[1].map(Math.abs)) > 0.99); }
  w.onmessage({ data: [ids[0], new Float32Array(10)] }); assert.equal(a.run('plucks.size'), 1);
});

test('the note cache is limited but never drops notes in use', () => {
  const a = boot(); a.run(`initAudio();ctx.createBuffer=(c,n)=>({length:n,getChannelData:()=>({set(){}})});wanted=new Set(['keep']);for(const n of ['keep','a','b','c','d']) addPluck(n,{length:15e6})`);
  assert.deepEqual(a.json('[...plucks.keys()]'), ['keep', 'd']);
});

test('one failing track doesn’t stop the others or repeat a tick', async () => {
  const a = await playing(`S.sections[0][0].layers=[${layer('x', NOTE())}];S.sections[0][1].layers=[${layer('y', NOTE())}];globalThis.bad=0;globalThis.good=0;playDrum=()=>{bad++;throw new Error('boom');};{const f=playNote;playNote=(...x)=>{good++;return f(...x);};}`);
  a.advance(1); assert.equal(a.run('bad'), 1); assert.equal(a.run('good'), 1); assert.ok(a.run('T.tick') > 100); assert.equal(a.errors.length, 1);
});

test('the page repaints only while playing or after a change', () => {
  const a = boot(); a.run('globalThis.n=0;drawLane=()=>{n++;};renderUI=()=>{uiStale=false;};renderKeys=()=>{dirty=false;};for(const e of laneEls){e.c.clientWidth=9;e.c.clientHeight=9;}$("ewrap").scrollLeft=$("ewrap").clientWidth=$("ewrap").clientHeight=0;frame()');
  assert.equal(a.run('n'), 4); a.run('frame();frame()'); assert.equal(a.run('n'), 4);
  a.run('touch();frame()'); assert.equal(a.run('n'), 8); a.run('laneEls[0].c.clientWidth=10;frame()'); assert.equal(a.run('n'), 12);
});

test('a bare click works a key, and a mouse press isn’t counted twice', () => {
  const a = boot(); a.run('globalThis.el=document.createElement("button");bindKey(el,0);globalThis.n=0;{const f=press;press=i=>{n++;f(i);};}');
  const on = a.run('el.listeners'), send = n => on[n].forEach(f => f({ button: 0, pointerId: 1 }));
  send('click'); assert.equal(a.run('n'), 1); assert.equal(a.run('!!downs[0]'), true); a.fire(150); assert.equal(a.run('!!downs[0]'), false);
  send('pointerdown'); send('pointerup'); send('click'); assert.equal(a.run('n'), 2);
});

test('swing timing converts both ways, and tempo changes don’t move the position', async () => {
  const a = await playing('S.swing=3');
  for (const t of [0, 13, 24, 47, 100]) assert.ok(Math.abs(a.run(`unwarp(warp(${t}))`) - t) < 1e-9);
  a.advance(1); const before = a.run('tickTime(T.tick)'); a.run('setBpm(150)'); assert.ok(Math.abs(a.run('tickTime(T.tick)') - before) < 1e-9);
});

test('chords are named and shifted in key', () => {
  const a = boot(); a.run("S.root=0;S.scale='Major'");
  assert.deepEqual(a.json('[0,1,4,6].map(p=>chordName(p))'), ['C', 'Dm', 'G', 'B°']);
  a.run('S.prog[0].st=[{d:0,q:0,b:1},{d:4,q:0,b:1}]'); assert.deepEqual(a.json('[shiftAt(0),shiftAt(BAR),shiftAt(2*BAR)]'), [0, -3, 0]);
});

test('undone layers can be redone one at a time, or all together once the track is empty', async () => {
  const a = await playing(`S.sections[0][0].layers=[${layer('x', NOTE())},${layer('y', NOTE())}]`), ids = () => a.json('curTrack(0).layers.map(l=>l.id)');
  a.run('undo(0)'); assert.deepEqual(ids(), ['x']); a.run('redo(0)'); assert.deepEqual(ids(), ['x', 'y']); assert.equal(a.run('canRedo(0)'), false);
  a.run('undo(0);undo(0)'); assert.deepEqual(ids(), []); a.run('undo(0)'); assert.deepEqual(ids(), ['x', 'y']);
  a.run('undo(0);clearTrack(0);redo(0)'); assert.deepEqual(ids(), ['x']); a.run('redo(0)'); assert.deepEqual(ids(), ['x', 'y']);
  a.run('undo(0);saveNow()'); assert.equal(a.localStorage.data.m18looper.includes('undone'), false);
  a.run('T.rec=true;addEvent(0,{d:0,p:0,v:1},0)'); assert.equal(a.run('canRedo(0)'), false, 'a new take replaces the redo steps');
});

test('a sound can be applied to a whole loop and taken back', () => {
  const a = boot(); a.run(`S.sections[0][2].layers=[${layer('x', NOTE({ p: 1 }))},${layer('y', NOTE({ p: 2 }))}];S.inst[2].p=5`);
  const p = () => a.json('curTrack(2).layers.map(l=>l.ev[0].p)');
  a.run('applySound(2)'); assert.deepEqual(p(), [5, 5]);
  a.run('S.inst[2].p=6;applySound(2)'); assert.deepEqual(p(), [6, 6]);
  a.run('applySound(2)'); assert.deepEqual(p(), [1, 2]);
});

test('a new key waits for the next bar while playing, and restarts held notes in it', async () => {
  const a = await playing(`S.root=0;S.scale='Major';S.sections[0][2]={len:4,layers:[${layer('x', NOTE({ l: 1536 }))}]};globalThis.got=[];{const f=playNote;playNote=(...x)=>{got.push(x[2]);return f(...x);};}`);
  a.advance(0.5); a.run('setKey({root:2});setKey({scale:"Minor"})'); assert.deepEqual(a.json('[S.root,S.scale,keyNow().root]'), [0, 'Major', 2]);
  a.advance(2.2); assert.deepEqual(a.json('[S.root,S.scale,T.key]'), [2, 'Minor', null]);
  assert.equal(a.run('got.length'), 2); assert.equal(a.run('got[1]-got[0]'), 2);
  a.run('setKey({root:5});stop()'); assert.equal(a.run('S.root'), 5);
  a.run('setKey({root:7})'); assert.equal(a.run('S.root'), 7, 'straight away when stopped');
});

test('the key and scale keys on Setup open a list', () => {
  const a = boot(); a.run('go("setup");press(5);release(5)'); assert.deepEqual(a.json('[defs().length,defs()[3].t]'), [15, 'C']);
  a.run('press(12);release(12);press(0);release(0)'); assert.equal(a.run('NOTES[S.root]'), 'A'); assert.equal(a.run('cview'), 'main');
  a.run('press(6);release(6)'); assert.equal(a.run('defs().length'), 15); a.run('press(11);release(11)'); assert.equal(a.run('S.scale'), 'Major');
});

test('Record on Mix opens an instrument, and holding it undoes a layer and stays on Mix', async () => {
  const a = boot(); a.run(`initAudio();S.sections[0][0].layers=[${layer('x', NOTE())}]`);
  a.run('press(16);release(16)'); await a.settle(); assert.deepEqual(a.json('[scene,T.rec]'), [0, true]);
  a.run('stop();go("mix");start(false)'); await a.settle();
  a.run('press(16)'); a.fire(600); a.run('release(16)'); assert.deepEqual(a.json('[scene,T.rec,T.playing,curTrack(0).layers.length]'), ['mix', false, true, 0]);
});

test('MORE reaches chords, audio loops, setup and FX', () => {
  for (const [i, s] of ['chords', 'loops', 'setup', 'fx'].entries()) { const a = boot(); a.run(`press(9);release(9);press(${i});release(${i})`); assert.equal(a.run('scene'), s); }
});

test('tapping along sets the recording delay, and too few or uneven taps change nothing', async () => {
  const tapping = async (late) => {
    const a = boot(); a.run('initAudio();S.nudge=7'); await a.run('CAL.start()'); const t0 = a.run('CAL.t0');
    late.forEach((ms, n) => { a.clock.t = t0 + (n + 4) * 0.75 + ms / 1000; a.run('CAL.step();press(17)'); });
    a.clock.t = t0 + 20; a.run('CAL.step()'); assert.deepEqual(a.json('[CAL.on,T.playing,CAL.n]'), [false, false, 12]); return a.run('S.nudge');
  };
  assert.equal(await tapping([40, 44, 38, 40, 41, 39, 40, 90]), 40);
  assert.equal(await tapping([40, 40]), 7); assert.equal(await tapping([-200, 200, -150, 150, -100, 100, 0, 180]), 7);
});
