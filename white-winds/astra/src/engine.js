import * as T from '../lib/three.module.min.js'
import { V, Draw, rng, clamp, smooth, sin, cos, exp, PI, abs, min, max } from './draw.js'
import { skyVert, skyFrag } from './sky.js'
import { vert, frag, mistVert, mistFrag, seaVert, seaFrag } from './materials.js'
import { postprocess } from './post.js'
import score from './cues.js'
const canvas = document.querySelector('#film')
export const gpu = new T.WebGLRenderer({
  canvas,
  powerPreference: 'high-performance',
  alpha: false,
  antialias: false,
})
gpu.info.autoReset = false
export const cam = new T.PerspectiveCamera(42, 16 / 9, 0.16, 760)
const reflected = cam.clone()
const uniforms = {
  time: 0,
  night: 0,
  dusk: 0,
  air: 0.009,
  hall: 0,
  blackout: 0,
  seaMist: 0.42,
  foggy: 1,
  shimmer: 0,
  phrase: 0,
  beat: 0,
  echo: 0,
  turn: 0,
  flash: 0,
  fade: 1,
  choir: 0,
  shadow: null,
  shadeSize: 2048,
  shadeVP: new T.Matrix4(),
  mirror: null,
  field: null,
  moon: null,
  earth: null,
  fog0: null,
  fog1: null,
  boat: V(0, 100, 0),
  circles: Array.from({ length: 5 }, () => new T.Vector4()),
  jewel: V(),
  sunDir: V(-0.82, 1, -0.51).normalize(),
  horizon: V(),
  zenith: V(),
  skyLight: V(),
  sunlight: V(),
}
export const U = Object.fromEntries(Object.entries(uniforms).map(([n, value]) => [n, { value }]))
const post = postprocess(gpu, U)
U.mirror.value = post.mirror.texture
export async function textures() {
  const loader = new T.TextureLoader()
  await Promise.all(
    ['field', 'moon', 'earth', 'fog0', 'fog1'].map(async (name) => {
      const tex = await loader.loadAsync(name + (['moon', 'earth'].includes(name) ? '.jpg' : '.png'))
      if (name === 'field' || name === 'earth' || name === 'moon') tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.premultiplyAlpha = false
      U[name].value = tex
      gpu.initTexture(tex)
    }),
  )
}
export function shader(vertexShader, fragmentShader, extra = {}) {
  return new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: U, side: T.DoubleSide, ...extra })
}
export const standard = shader(vert, frag)
const mistMat = shader(mistVert, mistFrag, { transparent: true, depthWrite: false, side: T.FrontSide })
const sky = new T.Mesh(
  new T.BoxGeometry(200, 200, 200),
  shader(skyVert, skyFrag, { depthWrite: false, side: T.BackSide }),
)
sky.frustumCulled = false
sky.renderOrder = 100
const water = new Draw()
water.quad(V(-620, 0, 620), V(620, 0, 620), V(620, 0, -620), V(-620, 0, -620), [1, 1, 1])
const sea = water.mesh(shader(seaVert, seaFrag))
sea.renderOrder = 3
const depthMat = new T.MeshDepthMaterial({ side: T.DoubleSide })
export class Stage {
  constructor(focus = V(0, 20, 0), span = 160, sun = V(-0.82, 1, -0.51), res = 2048) {
    this.root = new T.Scene()
    this.solid = new T.Group()
    this.root.add(this.solid)
    this.water = true
    this.sun = sun.normalize()
    this.focus = focus
    this.span = span
    this.res = res
    this.sprites = []
  }
  add(draw, fixed = true, mat = standard) {
    const mesh = draw instanceof Draw ? draw.mesh(mat) : draw
    ;(fixed ? this.solid : this.root).add(mesh)
    return mesh
  }
  bake() {
    if (this.map) return
    const s = this.span * 0.5,
      n = this.res
    const c = new T.OrthographicCamera(-s, s, s, -s, 1, 490)
    c.position.copy(this.focus).addScaledVector(this.sun, 237)
    c.lookAt(this.focus)
    c.updateMatrixWorld()
    this.vp = new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    this.map = new T.WebGLRenderTarget(n, n)
    this.map.depthTexture = new T.DepthTexture(n, n)
    gpu.setRenderTarget(this.map)
    const layer = new T.Scene()
    layer.add(this.solid)
    layer.overrideMaterial = depthMat
    gpu.render(layer, c)
    this.root.add(this.solid)
    gpu.setRenderTarget(null)
  }
  mist(x, y, z, w, h, a = 0.75) {
    this.sprites.push({ x, y, z, w, h, a })
  }
  clouds(count = 50, rad = 90, low = 1) {
    const random = rng(7592)
    for (let i = 0; i < count; i++) {
      const angle = random(0, PI * 2),
        r = random(rad * 0.24, rad * 1.6)
      this.mist(
        cos(angle) * r,
        random(1, 6) * low,
        sin(angle) * r,
        random(44, 112),
        random(5, 23) * low,
        random(0.38, 0.84),
      )
      if (i % 2 === 0)
        this.mist(
          cos(angle) * 190,
          random(30, 89),
          sin(angle) * 190,
          random(114, 216),
          random(46, 98),
          random(0.65, 0.98),
        )
    }
  }
  finish() {
    if (!this.sprites.length) return
    const p = [],
      uv = [],
      attr = [],
      idx = []
    this.sprites
      .sort((a, b) => a.z - b.z)
      .forEach(({ x, y, z, w, h, a }, i) => {
        for (let k = 0; k < 4; k++) {
          p.push(x, y, z)
          uv.push(k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0)
          attr.push(w, h, i % 4, a)
        }
        let j = i * 4
        idx.push(j, j + 1, j + 2, j, j + 2, j + 3)
      })
    const g = new T.BufferGeometry()
    for (const [key, data, n] of [
      ['position', p, 3],
      ['uv', uv, 2],
      ['seed', attr, 4],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(data, n))
    g.setIndex(idx)
    const obj = new T.Mesh(g, mistMat)
    obj.frustumCulled = false
    obj.renderOrder = 1
    this.add(obj, false)
  }
}
export function look(x, y, z, tx, ty, tz, fov = 42, roll = 0) {
  cam.position.set(x, y, z)
  cam.up.set(0, 1, 0)
  cam.lookAt(tx, ty, tz)
  cam.rotateZ(roll)
  cam.fov = (2 * Math.atan(Math.tan((fov * PI) / 360) * max(1, 1.47 / cam.aspect)) * 180) / PI
  cam.updateProjectionMatrix()
}
let internal = 1
export function quality(level) {
  internal = [1, 0.899, 0.798, 0.698][level]
  const size = gpu.getSize(new T.Vector2())
  post.size(Math.round(size.x * internal), Math.round(size.y * internal))
}
export function resize(w = innerWidth, h = innerHeight) {
  w = max(2, w)
  h = max(2, h)
  const ratio = min(window.devicePixelRatio || 1, Math.sqrt(2073600 / (w * h)))
  w = Math.round(w * ratio)
  h = Math.round(h * ratio)
  cam.aspect = w / h
  gpu.setSize(w, h, false)
  post.size(Math.round(w * internal), Math.round(h * internal))
}
export function previous(list, t) {
  let lo = -1,
    hi = list.length
  while (hi - lo > 1) {
    let i = (lo + hi) >> 1
    if (list[i][0] <= t) lo = i
    else hi = i
  }
  return lo
}
export function pulse(list, t, d = 0.44) {
  const i = previous(list, t)
  return i < 0 ? 0 : list[i][1] * exp(-(t - list[i][0]) / d)
}
const triads = []
for (let j = 0; j < 15; j++) for (let i = 0; i < 3; i++) triads.push([122.29 + j * 4.481 + i * 0.56, 1, i])
export function sceneTime(t) {
  U.time.value = t
  let dusk = smooth(215, 297, t),
    night = smooth(285, 323, t),
    hall = smooth(410, 414, t)
  const black = smooth(5.2, 14.3, t) * (1 - smooth(17, 25.4, t))
  U.dusk.value = dusk
  U.night.value = night
  U.blackout.value = black
  U.hall.value = hall
  U.seaMist.value = 0.43 + 2.35 * (1 - smooth(28, 52, t))
  U.air.value = 0.0045 + 0.0018 * (1 - smooth(30, 54, t))
  U.foggy.value = 0.88
  U.flash.value = 0.49 * exp(-abs(t - 25.27) * 1.67) + 0.995 * smooth(401, 412, t) * (1 - smooth(412, 420, t))
  U.fade.value = 1 - smooth(529, 540, t)
  U.beat.value = pulse(score.bass, t, 0.26)
  U.shimmer.value = pulse(score.treble, t, 0.38)
  U.turn.value = t * 0.074
  let i = previous(triads, t)
  U.phrase.value = i < 0 ? -10 : triads[i][2]
  U.echo.value = pulse(triads, t, 0.46) * 2.7
  if (t > 189) U.phrase.value = -10
  U.choir.value = pulse(score.melody, t, 0.86)
  U.boat.value.set(0, 100, 0)
  U.jewel.value.set(0, 6, 0)
  for (let r of U.circles.value) r.set(0, 0, 0, 0)
  function lighting(s, a, b, c, d) {
    U[s].value
      .set(...a)
      .lerp(V(...b), dusk)
      .lerp(V(...c), night)
      .lerp(V(...d), black)
  }
  lighting('horizon', [0.44, 0.804, 1.18], [0.84, 0.305, 0.135], [0.076, 0.153, 0.282], [0.12, 0.107, 0.149])
  lighting(
    'zenith',
    [0.001, 0.081, 0.316],
    [0.117, 0.118, 0.306],
    [0.001, 0.003, 0.019],
    [0.0007, 0.002, 0.011],
  )
  lighting('skyLight', [0.139, 0.252, 0.416], [0.162, 0.129, 0.21], [0.058, 0.13, 0.245], [0.017, 0.029, 0.067])
  lighting('sunlight', [1.68, 1.344, 0.865], [2.48, 0.869, 0.261], [0.28, 0.39, 0.63], [0.031, 0.071, 0.12])
}
export function drawStage(stage, t) {
  const { root, sun } = stage
  stage.bake()
  gpu.info.reset()
  U.shadow.value = stage.map.depthTexture
  U.shadeSize.value = stage.res
  U.shadeVP.value.copy(stage.vp)
  U.sunDir.value.copy(sun)
  root.add(sky)
  sky.position.copy(cam.position)
  cam.updateMatrixWorld()
  if (stage.water && t > 26 && cam.getWorldDirection(V()).y < 0.54) {
    reflected.copy(cam)
    reflected.position.y *= -1
    const forward = cam.getWorldDirection(V())
    forward.y *= -1
    reflected.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
    reflected.up.y *= -1
    reflected.up.negate()
    reflected.lookAt(reflected.position.clone().add(forward))
    const pitch = forward.y / Math.max(0.01, Math.hypot(forward.x, forward.z))
    const horizon = clamp(0.5 - (0.5 * pitch) / Math.tan((cam.fov * PI) / 360) - 0.24)
    const rt = post.mirror
    rt.scissor.set(0, Math.floor(rt.height * horizon), rt.width, rt.height)
    rt.scissorTest = true
    gpu.setRenderTarget(post.mirror)
    gpu.render(root, reflected)
    root.add(sea)
  }
  gpu.setRenderTarget(post.frame)
  gpu.render(root, cam)
  root.remove(sea, sky)
  post.finishFrame()
}
