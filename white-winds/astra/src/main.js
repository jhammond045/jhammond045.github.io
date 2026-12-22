import { glass } from './glass.js'
import { court, cloister, crossing, stair } from './palace.js'
import { gpu, resize, sceneTime, drawStage, U, textures, quality } from './engine.js'
import { lagoon } from './lagoon.js'
import { smooth, clamp } from './draw.js'
const $ = (id) => document.getElementById(id),
  audio = $('score'),
  hud = $('hud'),
  seek = $('seek'),
  cover = $('cover')
const END = 540,
  params = new URLSearchParams(location.search)
const qa = params.has('study'),
  start = clamp(+params.get('t') || 0, 0, END - 0.02)
// The media element is the only transport clock. Jumping backward reproduces the same image.
let count = 0,
  epoch = 0,
  level = 0,
  recovery = 0
function budget() {
  const now = performance.now()
  if (!count) epoch = now
  if (++count < 91) return
  const fps = 90000 / (now - epoch)
  count = 0
  if (fps < 54 && level < 3) {
    level++
    recovery = 0
    quality(level)
  } else if (fps > 58.1 && level > 0 && ++recovery >= 5) {
    level--
    recovery = 0
    quality(level)
  } else if (fps < 57) recovery = 0
}
let ready = false,
  showing = false,
  ended = false,
  last = -1,
  timer,
  clock
function display(t) {
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
}
const sceneCuts = [
  [154.81, 'lagoon'],
  [187.795, 'court'],
  [228.695, 'cloister'],
  [261.315, 'crossing'],
  [309.955, 'lagoon'],
  [349.595, 'court'],
  [412, 'stair'],
  [Infinity, 'glass'],
]
let sets
function render(t, force = false) {
  if (!sets || (!force && last === t)) return
  const s = sets[sceneCuts.find(([end]) => t < end)[1]]
  sceneTime(t)
  s.update(t)
  drawStage(s, t)
  last = t
}
function show(action = true) {
  clearTimeout(timer)
  showing = action
  cover.classList.toggle('active', action)
  cover.inert = !action
  hud.classList.remove('shown')
  document.body.classList.toggle('still', !action)
}
function ui() {
  if (showing) return
  document.body.classList.remove('still')
  hud.classList.add('shown')
  clearTimeout(timer)
  if (!audio.paused) timer = setTimeout(() => show(false), 1950)
}
function paint(force = false) {
  const t = Math.min(audio.currentTime, END)
  audio.volume = 1 - smooth(529, 540, t)
  if (t >= END) {
    audio.pause()
    hud.classList.remove('shown')
    if (!ended) {
      ended = true
      $('play').textContent = 'Play again'
      clock = setTimeout(() => show(), 1350)
    }
  }
  render(t, force)
  seek.value = t
  $('pos').textContent = display(t)
}
async function play() {
  if (!ready) return
  if (ended) {
    clearTimeout(clock)
    ended = false
    audio.currentTime = 0
    audio.volume = 1
    render(0, true)
  }
  try {
    await audio.play()
    show(false)
  } catch (e) {
    if (e.name !== 'AbortError') show()
  }
}
function toggle() {
  if (!ready) return
  if (audio.paused) play()
  else audio.pause()
}
function jump(t) {
  if (!ready) return
  ended = false
  clearTimeout(clock)
  audio.currentTime = clamp(t, 0, END - 0.002)
  paint(true)
  ui()
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}
function loop() {
  if (!audio.paused) {
    paint()
    if (!qa && !document.hidden) budget()
  } else count = 0
  requestAnimationFrame(loop)
}
async function main() {
  const loaded = audio.readyState
    ? Promise.resolve()
    : new Promise((r) => audio.addEventListener('loadedmetadata', r, { once: true }))
  await Promise.all([textures(), loaded])
  sets = {
    lagoon: lagoon(),
    court: court(),
    cloister: cloister(),
    crossing: crossing(),
    stair: stair(),
    glass: glass(),
  }
  resize()
  // Warm every material, geometry and shadow cache before starting the clock.
  for (const cue of [69, 163, 202, 243, 360, 470]) render(cue, true)
  audio.currentTime = start
  audio.volume = 1 - smooth(529, 540, start)
  render(start, true)
  $('loading').remove()
  ready = true
  if (qa) {
    window.study = { gpu, render: (t) => render(t, true), sets, U, audio, play, paint, jump, show, resize }
    show(false)
  } else await play()
  audio.onpause = () => {
    $('pause').textContent = '▶'
    if (!ended) {
      paint()
      ui()
    }
  }
  audio.onplay = () => {
    $('pause').textContent = 'Ⅱ'
    show(false)
  }
  audio.onseeked = () => paint(true)
  cover.onclick = play
  $('pause').onclick = toggle
  $('full').onclick = full
  $('film').onclick = toggle
  seek.oninput = () => jump(+seek.value)
  window.addEventListener('pointermove', ui)
  window.addEventListener('resize', () => {
    resize()
    paint(true)
  })
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === $('full')) return
    if (e.key === ' ' || e.key === 'k' || e.key === 'Enter') {
      e.preventDefault()
      toggle()
    } else if (e.key === 'f') full()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      jump(audio.currentTime + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 30 : 5))
    }
  })
  audio.ontimeupdate = () => {
    if (document.hidden && audio.currentTime >= 529) {
      audio.volume = 1 - smooth(529, 540, audio.currentTime)
      if (audio.currentTime >= END) paint()
    }
  }
  document.addEventListener('visibilitychange', () => {
    count = 0
    if (!document.hidden) paint(true)
  })
  loop()
}
main().catch((e) => {
  console.error(e)
  $('loading')?.remove()
  $('play').textContent = 'Unable to load'
  show()
})
