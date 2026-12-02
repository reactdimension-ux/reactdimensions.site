import { FigureStage, clamp, mix, onHold, scenery, skeleton, toRgb } from './AgentFigure.jsx'
import { FACE } from './StickAgent.jsx'

// A little plumed knight in real pixels that acts out what an agent is doing.
// Every frame is plotted cell by cell on a small grid (no smoothing anywhere),
// with a one-cell outline, a tunic dithered between your colours, a cape that
// streams back at a run, and stepped sprite timing. It runs on the Agent
// Figure's moves.

const RAD = Math.PI / 180
const { sin, cos, abs, floor, ceil, round, min, max, hypot } = Math
const tweak = (name, p) => name === 'push-up' && (p.shift -= 14) // room for the head
const DIMS = { tweak, arm: 20, neck: 23, headR: 19, shoulderX: 10.5, hipX: 6.5, armOut: 8, foot: 8, footDrop: 13, W: 208, floor: 190 }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function paint(g, p, o, time, dt, rig) {
  const sy = sin(p.yaw * RAD)
  const cy = cos(p.yaw * RAD)
  const proj = (q, tilt = 0.12) => {
    const z = -q[0] * sy + q[2] * cy
    return [o.W / 2 + q[0] * cy + q[2] * sy, o.floor - q[1] + z * tilt, z]
  }
  const flat = (q) => proj(q, 0.12 * p.split)
  const raw = skeleton(p, DIMS)
  const arms = raw.arms.map((l) => l.map(flat))
  const legs = raw.legs.map((l) => l.map(flat))
  const toes = raw.toes.map(flat)
  const [c1, c2, h1, h2] = raw.torso.map(flat)
  const neck = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2, (c1[2] + c2[2]) / 2]
  const hip = [(h1[0] + h2[0]) / 2, (h1[1] + h2[1]) / 2]
  const head = flat(raw.head[0])

  // ---- the grid
  const N = g.canvas.width
  const s = N / o.W
  const img = g.createImageData(N, N)
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return
    const i = (y * N + x) * 4
    img.data[i] = c[0]
    img.data[i + 1] = c[1]
    img.data[i + 2] = c[2]
    img.data[i + 3] = 255
  }
  const C = {}
  for (const k of ['skin', 'metal', 'plume', 'cape', 'boot', 'glove', 'line', 'colorA', 'colorB', 'colorC']) C[k] = toRgb(o[k] || o[k + 'Color'])
  const dark = (c, k = 0.72) => c.map((v) => v * k)
  // a part is a set of discs: a one-cell outline first, then its colour
  const part = (discs, color, outline = true) => {
    const fill = (grow, fn) => {
      for (const [x, y, r] of discs) {
        const X = x * s
        const Y = y * s
        const R = max(0.6, r * s) + grow
        for (let j = floor(Y - R); j <= ceil(Y + R); j++) for (let i = floor(X - R); i <= ceil(X + R); i++) if ((i + 0.5 - X) ** 2 + (j + 0.5 - Y) ** 2 <= R * R) set(i, j, fn(i, j))
      }
    }
    if (outline) fill(1, () => C.line)
    fill(0, typeof color === 'function' ? color : () => color)
  }
  const chain = (pts, radii) => {
    const out = []
    for (let n = 0; n < pts.length - 1; n++) {
      const [a, b] = [pts[n], pts[n + 1]]
      const steps = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) * s))
      for (let k = 0; k <= steps; k++) out.push([mix(a[0], b[0], k / steps), mix(a[1], b[1], k / steps), mix(radii[n], radii[n + 1], k / steps)])
    }
    return out
  }
  // the tunic: three colours from the shoulders to the hem, mixed by dither
  const top = neck[1] * s - 4
  const span = max(6, (hip[1] - neck[1]) * s + 9)
  const tunic = (shade) => (i, j) => {
    let f = o.mode === 'solid' ? 0 : clamp((o.mode === 'diagonal' ? j - top + (i - neck[0] * s) * 0.6 : j - top) / span) * 2
    if (o.mode === 'flow') f = (((f - time * 0.9) % 3) + 3) % 3
    const n = floor(f)
    const next = f - n > (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16
    const c = [C.colorA, C.colorB, C.colorC][(n + (next ? 1 : 0)) % 3]
    return shade ? dark(c) : c
  }

  const farOf = (i) => (i ? 1 : -1) * sy > 0.3
  const leg = (i) => {
    const [h, k, a] = legs[i]
    const far = farOf(i)
    const t = toes[i]
    part(chain([h, k, a], [5.4, 5, 4.4]), far ? dark(C.metal) : C.metal)
    part(chain([[mix(k[0], a[0], 0.55), mix(k[1], a[1], 0.55)], a, [t[0], t[1] + 1]], [5, 5, 4.6]), far ? dark(C.boot) : C.boot)
  }
  const arm = (i) => {
    const far = farOf(i)
    const [a, e, w] = arms[i]
    part(chain([a, e, w], [5, 4.6, 4.2]), tunic(far))
    part([[w[0], w[1], 5]], far ? dark(C.glove) : C.glove)
    part([[a[0], a[1], 5.8]], far ? dark(C.metal) : C.metal) // a shoulder plate
  }

  // ---- the cape hangs from the shoulders on the far side of the way it faces
  const back = clamp((p.lean - 2) / 12) * (p.lean < 45 ? 1 : 0)
  const flap = sin(time * (4 + back * 9))
  const cape = () => {
    const root = [neck[0] - 5 * sy, neck[1] + 2]
    const down = [hip[0] - neck[0], hip[1] - neck[1]]
    const pts = []
    for (let n = 0; n <= 6; n++) {
      const f = n / 6
      const away = -sy * (6 * f + back * 30 * f) + flap * f * 2.5
      pts.push([root[0] + down[0] * f * 1.35 + away, root[1] + down[1] * f * (1.35 - back * 0.7) - back * 4 * f])
    }
    const r = mix(15, 5, abs(sy))
    for (const q of pts) q[1] = min(q[1], o.floor - r - 1) // it gathers on the floor, not through it
    part(chain(pts, pts.map((_, n) => mix(6, r, n / 6))), (i, j) => ((i + floor(j / 3)) % 5 === 0 ? dark(C.cape) : C.cape))
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  cape()
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)
  const wide = mix(1, 0.82, abs(sy))
  const end = [mix(neck[0], hip[0], 0.92), mix(neck[1], hip[1], 0.92)]
  part(chain([[neck[0], neck[1] + 3], end], [10 * wide, 11 * wide]), tunic(false))
  // the belt and its buckle
  const belt = [mix(neck[0], hip[0], 0.74), mix(neck[1], hip[1], 0.74)]
  const lean = [-(hip[1] - neck[1]), hip[0] - neck[0]].map((v) => v / (hypot(hip[0] - neck[0], hip[1] - neck[1]) || 1))
  part(chain([[belt[0] + lean[0] * 10 * wide, belt[1] + lean[1] * 10 * wide], [belt[0] - lean[0] * 10 * wide, belt[1] - lean[1] * 10 * wide]], [1.4, 1.4]), C.boot, false)
  part([[belt[0] + 6 * sy, belt[1], 2.2]], C.plume, false)
  if (p.split >= 0.5) legOrder.forEach(leg)
  order.filter((i) => !behind(i)).forEach(arm)

  // ---- the head: an open helmet with a plume that bobs
  const nod = ((p.lean + p.head) * (p.lean > 50 ? 0.3 : 0.6) * sy + p.side) * RAD
  const at = (x, y) => [head[0] + x * cos(nod) - y * sin(nod), head[1] + x * sin(nod) + y * cos(nod)]
  const disc = (x, y, r) => [...at(x, y), r]
  const bob = sin(time * 8) * 1.2
  part([disc(-2 * sy, -20, 4), disc(-7 * sy, -23 + bob, 4.6), disc(-13 * sy, -21 + bob, 4), disc(-17 * sy, -16 + bob * 1.5, 3)], C.plume)
  part([disc(0, 0, 17)], (i, j) => {
    const x = (i + 0.5) / s - head[0] + 5 * sy
    const y = (j + 0.5) / s - head[1]
    return x * 0.6 + y > 12 ? dark(C.metal) : x < -5 && x > -10 && y < -5 && y > -11 ? [255, 255, 255] : C.metal
  })
  const fx = 6.5 * sy
  const fw = mix(1, 0.74, abs(sy))
  part(chain([at(fx - 7 * fw, 2.5), at(fx + 7 * fw, 2.5)], [7.2, 7.2]), C.skin, true)

  const want = FACE[o.name] || FACE.idle
  let [, open] = want
  if (o.name === 'talk') open *= abs(sin(time * 7)) > 0.5 ? 1 : 0.15
  const shut = want[4] > 0.8 || time % 3.6 > 3.42
  const cell = (x, y, w, h, c) => {
    const [X, Y] = at(x, y)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(round(X * s - w / 2) + i, round(Y * s - h / 2) + j, c)
  }
  const u = max(1, round(s * 3.2))
  for (const side of [-1, 1]) cell(fx + side * 5.4 * fw, 1, u, shut ? 1 : max(2, round(s * 6.4)), C.line)
  const mouth = [150, 45, 52]
  if (open > 0.3) cell(fx + 1.5 * sy, 7.6, max(2, round(s * 6.5)), max(1, round(s * 4)), mouth)
  else cell(fx + 1.5 * sy, 7.4, max(2, round(s * 6)), 1, want[0] < 0 ? C.line : mouth)

  // ---- a chequered shadow, then the furniture snapped to the same grid
  if (o.shadow) {
    const xs = [...legs.flat(), ...toes, hip].filter((q) => o.floor - q[1] < 50 + p.lift).map((q) => q[0] * s)
    const k = 1 / (1 + p.lift / 30)
    const mid = (min(...xs) + max(...xs)) / 2
    const half = ((max(...xs) - min(...xs)) / 2 + 4) * mix(0.7, 1, k)
    const y0 = floor(o.floor * s) + 1
    for (let j = 0; j < 2; j++)
      for (let x = floor(mid - half + j * 2); x <= mid + half - j * 2; x++) {
        const i = ((y0 + j) * N + x) * 4
        if (x >= 0 && x < N && y0 + j < N && !img.data[i + 3] && (x + j) % 2) img.data.set([40, 36, 60, 255], i)
      }
  }
  g.putImageData(img, 0, 0)
  if (p.chair > 0.01 || p.desk > 0.01) {
    g.save()
    g.setTransform(s, 0, 0, s, 0, 0)
    scenery(g, { ...p, chair: p.chair > 0.5 ? 1 : 0, desk: p.desk > 0.5 ? 1 : 0 }, { ...o, shadow: false }, proj, []) // whole or not at all: pixels do not fade
    g.restore()
    const snap = g.getImageData(0, 0, N, N)
    for (let i = 3; i < snap.data.length; i += 4) snap.data[i] = snap.data[i] > 110 ? 255 : 0
    g.putImageData(snap, 0, 0)
  }
}

const draw = (ctx, p, o) => onHold(ctx, p, o, { fps: o.fps, res: round(o.pixels), crisp: true }, paint)

export default function PixelHero({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the tunic: 'gradient' | 'flow' | 'diagonal' | 'solid'
  colorA = '#ffcf4a',
  colorB = '#f2704a',
  colorC = '#b03a78',
  skinColor = '#f0b98d',
  metalColor = '#a9b6cf',
  plumeColor = '#35c9a5',
  capeColor = '#3f5fd0',
  bootColor = '#6b4433',
  gloveColor = '#e9e4d6',
  lineColor = '#1f1a33',
  propColor = '#9a6b45',
  pixels = 72, // cells across the sprite
  fps = 12, // sprite frames a second
  speed = 1,
  size = 340,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, skinColor, metalColor, plumeColor, capeColor, bootColor, gloveColor, lineColor, propColor, pixels, fps, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={lineColor} draw={draw} dims={DIMS} />
}
