// Boot, the music clock, start screen and controls. The picture is drawn from the clock alone, so any moment can be sought.
import { Engine, G, loadCommon } from './engine.js';
import { loadMusic, M, clamp, lerp, smooth } from './music.js';
import { WORLDS, PARTS, END } from './director.js';

const $ = s => document.querySelector(s), q = new URLSearchParams(location.search), canvas = $('canvas'), audio = $('audio'), start = $('#start'), begin = $('#eclipse'), seek = $('#seek');
const eng = new Engine(canvas), worlds = []; let lastId = '', cut = false, t0 = clamp(parseFloat(q.get('t')) || 0, 0, END - 1);

function frame(t) {
  let w = worlds[0]; for (const x of worlds) if (t >= x.from) w = x;
  Object.assign(eng.look, eng.defaultLook()); G.uT.value = t; G.uPl.value.set(0, 0, 0, 0); const id = w.world.name + ':' + w.world.update(t, eng);
  const out = smooth(END - 2.4, END - .3, t); if (out > 0) eng.look.fade = [...[0, 1, 2].map(i => lerp(eng.look.fade[i] * eng.look.fade[3], 0, out)), lerp(eng.look.fade[3], 1, out)];
  cut = id !== lastId; eng.render(w.world, cut); lastId = id;
}
const size = () => { eng.resize(innerWidth, innerHeight, devicePixelRatio || 1); still = 0; };

// ---- clock: audio.currentTime advances in small steps, so run on real time and lean toward it; snap when far off (seek, tab switch)
let clock = 0, then = 0, drawn = -1, still = 0, late = 0, calm = 0, wait = 600, tried = false, running = false;
function loop(now) {
  requestAnimationFrame(loop); const dt = (now - then) / 1000, a = audio.currentTime; then = now; if (!running) return;
  if (audio.paused || audio.seeking || audio.readyState < 3) clock = a; else { clock += dt; const e = a - clock; clock = Math.abs(e) > .08 ? a : clock + e * .05; }
  if (clock >= END) return finish();
  audio.volume = 1 - smooth(END - 2.4, END - .2, clock);
  // if this machine cannot hold 60 frames a second, give up some resolution. After a calm while, take it back at a cut, where nobody sees it. If that was too much, wait twice as long before the next try
  if (!audio.paused && dt < .2) {
    const slow = dt > .0215; late = Math.max(0, late + (slow ? 1 : -.05)); calm = slow ? Math.max(0, calm - 60) : calm + 1;
    if (late > 20 && eng.scale > .6) { eng.scale *= .88; late = calm = 0; if (tried) wait = Math.min(wait * 2, 9600); tried = false; size(); }
    else if (cut && eng.scale < 1 && calm > wait) { eng.scale = Math.min(1, eng.scale / .88); calm = 0; tried = true; size(); }
  }
  if (clock !== drawn) still = 0;
  if (still++ < 24) { frame(clock); drawn = clock; }          // a paused picture settles, then stops drawing
  if (document.body.classList.contains('ui')) showTime();
}

// ---- controls
const mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function showTime() { $('#time').textContent = `${mm(clock)} / ${mm(END)}`; if (document.activeElement !== seek || !seek.matches(':active')) seek.value = clock; seek.style.setProperty('--at', seek.value / END * 100 + '%'); let i = 0; PARTS.forEach((p, k) => { if (clock >= p[0]) i = k; }); [...$('#parts').children].forEach((b, k) => b.classList.toggle('on', k === i)); $('#play path').setAttribute('d', audio.paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14'); }
const go = t => { audio.currentTime = clamp(t, 0, END - .5); }, toggle = () => { audio.paused ? audio.play() : audio.pause(); wake(); }, full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
let nap; function wake() { if (!running) return; const c = document.body.classList; c.add('ui'); c.remove('idle'); showTime(); clearTimeout(nap); nap = setTimeout(() => { if (audio.paused) return; c.remove('ui'); c.add('idle'); }, 2600); }
seek.max = END; seek.oninput = () => go(+seek.value); $('#play').onclick = toggle; $('#full').onclick = full; canvas.onclick = toggle; canvas.ondblclick = full;
PARTS.forEach(([t, name], i) => { const b = document.createElement('button'); b.textContent = b.title = name; b.style.left = t / END * 100 + '%'; b.style.setProperty('--w', `calc(${((PARTS[i + 1]?.[0] ?? END) - t) / END * 100}% - 8px)`); b.onclick = () => go(t); $('#parts').append(b); });
for (const e of ['pointermove', 'pointerdown', 'focusin']) addEventListener(e, wake);
addEventListener('keydown', e => { if (!running || e.metaKey || e.ctrlKey || e.altKey) return; const k = { ' ': () => { if (e.target.matches('button')) return true; toggle(); }, ArrowRight: () => go(audio.currentTime + 5), ArrowLeft: () => go(audio.currentTime - 5), Home: () => go(0), f: full }[e.key]; if (k && !k()) { e.preventDefault(); wake(); } });

// ---- start and end
function enter() { running = true; begin.disabled = true; start.classList.add('gone'); document.body.classList.add('idle'); }
async function play() { audio.volume = 1; if (Math.abs(audio.currentTime - t0) > .05) audio.currentTime = t0; await audio.play(); enter(); }
function finish() { running = false; audio.pause(); document.body.classList.remove('ui', 'idle'); start.classList.remove('gone'); $('#hint').textContent = 'Again?'; begin.disabled = false; t0 = 0; }
begin.onclick = () => play().catch(e => { $('#hint').textContent = 'The browser could not play the recording: ' + e.message; });
canvas.addEventListener('webglcontextlost', () => { q.set('t', Math.floor(clock)); location.search = q; });

async function boot() {
  const only = q.get('only')?.split(','), list = WORLDS.filter(w => !only || only.includes(w.name)), test = q.has('test'); let n = 0; const step = (d = 1) => { n += d; start.style.setProperty('--p', Math.min(1, n / (list.length * 12 + 2))); };
  await Promise.all([loadMusic(), loadCommon()]); step(2); size();
  worlds.push(...await Promise.all(list.map(async w => { const world = await w.make(eng); step(3); return { from: w.from, world }; })));
  if (test) { hooks(); return; }
  // draw a few moments of every world now, so that no shader is compiled and no texture uploaded during the film
  for (const w of worlds) { const to = worlds[worlds.indexOf(w) + 1]?.from ?? END; for (let i = 0; i < 9; i++) { frame(lerp(w.from, to, (i + .5) / 9)); eng.r.getContext().finish(); step(); await new Promise(r => setTimeout(r)); } }
  lastId = ''; frame(t0); requestAnimationFrame(loop);
  if (audio.readyState < 1) await new Promise(r => { audio.onloadedmetadata = r; audio.load(); });
  try { await play(); } catch { start.classList.add('ready'); begin.disabled = false; begin.focus({ focusVisible: false }); $('#hint').innerHTML = '<b>Begin</b><br>Best with headphones and a dark room'; }
}
function hooks() {      // used by the screenshot and timing scripts
  window.__shot = (t, n = 14, type = 'image/jpeg') => { lastId = ''; for (let i = 0; i < n; i++) frame(t - (n - 1 - i) / 60); return canvas.toDataURL(type, .93); };
  window.__perf = (t, n = 40) => { const gl = eng.r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < 3; i++) frame(t + i / 60); sync(); const a = performance.now(); let cpu = 0; for (let i = 0; i < n; i++) { const c = performance.now(); frame(t + i / 60); cpu += performance.now() - c; } sync(); return [(performance.now() - a) / n, cpu / n, eng.r.info.render.calls, eng.r.info.render.triangles]; };
  Object.assign(window, { __eng: eng, __worlds: worlds, __G: G, __M: M, __ready: true });
}
window.__clock = () => clock;      // for the sync test
addEventListener('resize', () => eng.t && size());
boot().catch(e => { console.error(e); window.__err = String(e.stack || e); $('#hint').textContent = 'This page needs WebGL 2 and the files in assets/. ' + e.message; });
