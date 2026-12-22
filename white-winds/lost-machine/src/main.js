// The page: loads everything, then keeps picture and sound together. The sound card's clock is the only clock.
import { E, init, resize } from './core.js'; import * as F from './film.js'; import { DUR, BELLS1, END } from './cues.js'; import { clamp, ss } from './common.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), stage = $('stage'), tool = q.has('tool');
const from = clamp(parseFloat(q.get('t')) || 0, 0, DUR - 1), fail = m => { $('load').className = 'off'; $('msg').textContent = m; };
addEventListener('error', e => (window.LOG ||= []).push(e.message)); addEventListener('unhandledrejection', e => (window.LOG ||= []).push(String(e.reason?.stack || e.reason)));

// ---- picture size: a 16:9 stage, at most 1080 lines of real pixels, drawn smaller when a shot is too heavy for this computer
let W = 0, H = 0, K = 1; const COST = { creek: .87, yard: .9 }, seen = {}; // share of full resolution that keeps 60 frames a second on an M4 with room to spare; single shots carry their own number (k in shots.js)
function fit() {
  const w = Math.min(innerWidth, innerHeight * 16 / 9), d = devicePixelRatio || 1; stage.style.width = w + 'px'; stage.style.height = w * 9 / 16 + 'px';
  const pw = Math.round(Math.min(w * d, +q.get('w') || 1920)); if (pw !== W) { W = pw; H = Math.round(pw * 9 / 16); resize(W, H, K); return true; } }
const scaleFor = s => +q.get('k') || Math.min(seen[s.set] ?? 1, s.k ?? COST[s.set] ?? 1);
function scale(k) { if (Math.abs(k - K) > .004) { K = k; resize(W, H, K); } }

// ---- the title, one letter or two on each bell
const NAME = 'A LOST MACHINE', AT = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6]; $('name').innerHTML = [...NAME].map(c => `<span>${c}</span>`).join('');
const letters = [...$('name').children];
function title(t) { const on = t > BELLS1[0] - .1 && t < 28.7; $('name').style.opacity = on ? 1 - ss(25.6, 28.2, t) : 0; if (on) letters.forEach((e, i) => e.style.opacity = .96 * ss(-.02, .55, t - BELLS1[AT[i]])); }
const picture = t => { const r = F.draw(t); title(t); return r; };

// ---- sound
let ctx, buf, src, base = 0, playing = false, waiting = false, now = from, smooth = null, floor = 0;
function startAt(t) { // (re)start the recording at t; a suspended context keeps it waiting
  if (src) { src.onended = null; try { src.stop(); } catch {} src.disconnect(); } src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); const c = ctx.currentTime + .02; src.start(c, t); base = t - c; floor = t; now = t; smooth = null; }
function heard() { // position in the recording that is leaving the loudspeakers right now
  const o = ctx.getOutputTimestamp?.(), p = performance.now(); let c = o && o.contextTime > 0 && p - o.performanceTime < 500 ? o.contextTime + (p - o.performanceTime) / 1000 : ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  return Math.max(floor, base + c); }
async function play() { if (now >= DUR - .1) startAt(0); if (st.classList.contains('on')) st.className = 'end gone'; await ctx.resume(); playing = true; smooth = null; ui(); requestAnimationFrame(frame); }
async function pause() { playing = false; await ctx.suspend(); ui(); }
const toggle = () => playing ? pause() : play(), st = $('start');
function ended() { playing = false; ctx.suspend(); ui(); clearTimeout(awake); awake = 0; stage.classList.remove('awake'); $('hint').textContent = 'again'; st.className = 'end on'; } // everything is dark; one small light stays on
st.onclick = () => { if (!st.classList.contains('on')) return; st.classList.add('gone'); st.classList.remove('on'); st.blur(); if (waiting) { waiting = false; startAt(from); controls(); } play(); };
function seek(t) { st.className = ''; t = clamp(t, 0, DUR - .05); startAt(t); if (!playing) picture(t); ui(); }

// ---- every frame
let last = 0, setNow = '', slow = 0, count = 0, shot = -1; const log = window.__log = { n: 0, slow: 0, by: {}, clocks: () => [now, heard(), playing] }; // read by the tests in tools/
function frame(p) {
  if (!playing) return; requestAnimationFrame(frame); if (p - last < 11.5) return; // on a 120 Hz screen draw every second refresh: an even 60 looks smoother than an uneven 90
  const h = heard(), dt = Math.min(.1, (p - last) / 1000); last = p;
  smooth = smooth === null || Math.abs(h - smooth - dt) > .045 ? h : smooth + dt + (h - smooth - dt) * .08; now = clamp(smooth, floor, DUR); // the audio clock moves in small jumps; follow it smoothly
  if (now >= DUR - .02) { ended(); return; }
  const i = F.find(now), s = F.SHOTS[i]; // adapt the resolution: normally only on a cut
  if (dt < .09) { count++; const late = dt > .0215; if (late) slow++; log.n++; if (late) log.slow++; const b = log.by[i] ||= [s.name, 0, 0, K]; b[1]++; if (late) b[2]++; b[3] = K; }
  if (i !== shot) { if (shot >= 0 && !q.get('k')) learn(F.SHOTS[shot]); shot = i; slow = count = 0; scale(scaleFor(s)); }
  else if (count >= 45 && slow > count * .4 && K > .62 && !q.get('k')) { seen[s.set] = Math.max(.6, K * .88); scale(seen[s.set]); slow = count = 0; }
  picture(now); if (awake) tick(); }
function learn(s) { if (count > 40 && slow > count * .06) seen[s.set] = Math.max(.6, scaleFor(s) * .93); }

// ---- controls
let awake = 0; const icon = { play: 'M3 1.5v13l11-6.5z', pause: 'M3 1.5h3.4v13H3zM9.6 1.5H13v13H9.6z' };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function tick() { const e = $('seek'); if (document.activeElement !== e || !e.matches(':active')) e.value = now; e.style.setProperty('--p', now / 375 * 100 + '%'); $('time').textContent = clock(now) + ' / ' + clock(DUR); }
function ui() { $('play').innerHTML = `<svg viewBox="0 0 16 16"><path d="${icon[playing ? 'pause' : 'play']}"/></svg>`; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); tick(); if (!playing) wake(); }
function wake() { clearTimeout(awake); stage.classList.add('awake'); tick(); awake = setTimeout(() => { if (playing) { stage.classList.remove('awake'); awake = 0; } }, 2200); }
const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
function controls() {
  $('bar').classList.add('ready'); ui(); clearTimeout(awake); awake = 0; stage.classList.remove('awake'); stage.addEventListener('pointermove', wake); $('c').addEventListener('click', toggle); $('play').onclick = toggle; $('full').onclick = fullscreen; $('seek').oninput = e => seek(+e.target.value);
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === ' ' || k === 'k') { if (e.target.closest?.('button')) return; toggle(); } else if (k === 'ArrowLeft' || k === 'ArrowRight') seek(now + (k === 'ArrowLeft' ? -5 : 5)); else if (k === 'Home') seek(0); else if (k === 'f') fullscreen(); else return; e.preventDefault(); wake(); }); }

// ---- begin
async function main() {
  const cv = $('c'); E.preserve = tool; try { init(cv); } catch (e) { console.error(e); return fail('This film needs WebGL 2. Please open it in a current version of Chrome with graphics acceleration turned on.'); }
  fit(); addEventListener('resize', () => { if (fit() && !playing && E.R) picture(now); });
  const bar = $('load').firstChild, step = (n, f) => bar.style.transform = `scaleX(${f * .9})`;
  if (tool) { await F.load(step); $('load').remove(); window.__film = { draw: (t, still = 1) => { E.still = !!still; const r = picture(t); return { shot: r.i, name: r.s.name, set: r.s.set, ...E.stats }; }, SHOTS: F.SHOTS, E, resize: (w, h, k) => { W = w; H = h; K = k; resize(w, h, k); } }; return; }
  ctx = new AudioContext({ latencyHint: 'playback' }); const sound = fetch('audio/lostmachine.mp3').then(r => { if (!r.ok) throw Error('no sound file'); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b));
  await F.load(step); resize(480, 270, 1); await F.warm(f => bar.style.transform = `scaleX(${.9 + .1 * f})`); resize(W, H, K); buf = await sound; $('load').className = 'off'; startAt(from);
  const auto = await Promise.race([ctx.resume().then(() => ctx.state === 'running'), new Promise(r => setTimeout(r, 250, false))]);
  if (auto) { controls(); return play(); }
  await ctx.suspend(); // the browser wants a click first: a small picture behind the title until then
  st.classList.add('on'); waiting = true; const idle = p => { if (!waiting) return; requestAnimationFrame(idle); F.start(p / 1000, from); }; requestAnimationFrame(idle);
  addEventListener('keydown', e => { if (waiting && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); st.click(); } }); }
main().catch(e => { console.error(e); fail('The film could not be loaded: ' + e.message); });
