import { FigureStage, clamp, mix, onHold, scenery, skeleton, toRgb } from './AgentFigure.jsx'
import { FACE } from './StickAgent.jsx'

// A lump of modelling clay with eyes that acts out what an agent is doing.
// Each piece is built up in shrinking layers from shadow to highlight, so it
// looks round; thumbprints are pressed into it; and the surface shifts a
// little every frame, the way clay does when it is moved by hand. It runs on
// the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2, max, ceil } = Math
const tweak = (name, p) => name === 'push-up' && (p.shift -= 14) // room for the head
const DIMS = { tweak, arm: 20, neck: 17, headR: 19, shoulderX: 13.5, hipX: 8, armOut: 16, foot: 8, footDrop: 13, W: 214, floor: 196 }
const rough = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const css = (c) => `rgb(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')})`
const toward = (c, d, k) => c.map((v, i) => mix(v, d[i], k))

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
  const frame = (rig.frame = ((rig.frame || 0) + 1) % 997)
  // small tiles get fewer layers and wider spacing: the difference cannot be seen
  const small = g.canvas.width < 260 * Math.min(2, window.devicePixelRatio || 1)
  const layers = small ? 5 : 12
  const boil = (n) => (rough(n, frame) - 0.5) * 0.5 * o.boil

  // ---- the clay's colour at height h, from the crown (0) to the feet (1)
  const pal = [o.colorA, o.colorB, o.colorC].map(toRgb)
  const clay = (h) => {
    if (o.mode === 'solid') return pal[0]
    let f = clamp(h) * 2
    if (o.mode === 'flow') f = (((f - time * 0.7) % 3) + 3) % 3
    const n = Math.min(Math.floor(f), 2)
    return o.mode === 'flow' || n < 2 ? toward(pal[n], pal[(n + 1) % 3], f - n) : pal[2]
  }
  const SHADE = [44, 18, 58]
  const LIGHT = [255, 250, 236]
  // discs are [x, y, r, colour]: layers from shadow to highlight, each smaller and nearer the light
  const lump = (discs, seed, prints = 0) => {
    const wob = discs.map((d, n) => d[2] + boil(seed * 31 + n))
    for (let k = 0; k < layers; k++) {
      const f = k / (layers - 1)
      const tone = (c) => (f < 0.5 ? toward(c, SHADE, 0.42 * (1 - f * 2) ** 1.2) : toward(c, LIGHT, 0.34 * (f * 2 - 1) ** 1.5))
      discs.forEach(([x, y, , c], n) => {
        const r = wob[n] * (1 - 0.8 * f ** 1.25)
        g.fillStyle = css(tone(c))
        g.beginPath()
        g.arc(x - wob[n] * 0.36 * f, y - wob[n] * 0.42 * f, max(0.1, r), 0, TAU)
        g.fill()
      })
    }
    // thumbprints: a few ridges, pressed somewhere new each time it is touched
    if (!prints || !o.prints) return
    g.save()
    g.beginPath()
    discs.forEach(([x, y], n) => {
      g.moveTo(x + wob[n] * 0.9, y)
      g.arc(x, y, wob[n] * 0.9, 0, TAU)
    })
    g.clip()
    g.lineWidth = 0.55
    for (let n = 0; n < prints; n++) {
      const at = discs[Math.floor(rough(seed, n + 7) * discs.length)]
      const held = Math.floor(frame / 5) // a print lasts a few frames
      const x = at[0] + (rough(seed + n, held) - 0.5) * at[2]
      const y = at[1] + (rough(seed + n + 9, held) - 0.5) * at[2]
      const a = rough(seed + n, 3) * TAU
      for (let r = 1; r < 5; r++) {
        g.strokeStyle = r % 2 ? `rgba(50,15,50,${0.15 * o.prints})` : `rgba(255,255,255,${0.17 * o.prints})`
        g.beginPath()
        g.ellipse(x, y, r * 1.05, r * 1.5, a, 0.4, 5.2)
        g.stroke()
      }
    }
    g.restore()
  }
  const chain = (pts, radii, h0, h1) => {
    const out = []
    const total = pts.slice(1).reduce((t, q, n) => t + hypot(q[0] - pts[n][0], q[1] - pts[n][1]), 0) || 1
    let run = 0
    for (let n = 0; n < pts.length - 1; n++) {
      const [a, b] = [pts[n], pts[n + 1]]
      const d = hypot(b[0] - a[0], b[1] - a[1])
      const steps = max(1, ceil(d / (small ? 3 : 1.6)))
      for (let k = n ? 1 : 0; k <= steps; k++) {
        const f = k / steps
        out.push([mix(a[0], b[0], f), mix(a[1], b[1], f), mix(radii[n], radii[n + 1], f), clay(mix(h0, h1, (run + d * f) / total))])
      }
      run += d
    }
    return out
  }
  const shoe = toRgb(o.shoeColor)
  const extra = toRgb(o.accentColor)

  const leg = (i) => {
    const [h, k, a] = legs[i]
    const t = toes[i]
    lump(chain([h, k, a], [6.6, 6, 5.4], 0.62, 1), 20 + i, 1)
    lump([0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => [mix(a[0], t[0], f), mix(a[1], t[1], f) + 0.4, mix(5.4, 6, f), shoe]), 24 + i)
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    const end = clay(0.72)
    // three stubby fingers rolled on first, then the arm over them
    for (const b of [-0.75, 0, 0.75]) lump([0.5, 0.75, 1].map((f) => [w[0] + cos(a + b) * 7.4 * f, w[1] + sin(a + b) * 7.4 * f, 2.5, end]), 40 + i * 5 + b)
    lump(chain([s, e, w], [5.6, 4.9, 5.2], 0.32, 0.72), 30 + i, 1)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)

  // ---- the two horns, then head and body as one long lump
  const nod = ((p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.7) * sy + p.side) * RAD
  const at = (x, y) => [head[0] + x * cos(nod) - y * sin(nod), head[1] + x * sin(nod) + y * cos(nod)]
  for (const side of [-1, 1]) {
    const x = side * 10 * mix(1, 0.45, abs(sy)) - 3 * sy
    lump([0, 1, 2, 3, 4].map((n) => [...at(x + side * n * 0.7, -14 - n * 2.5 + sin(time * 5 + side) * n * 0.12), 4.6 - n * 0.55, extra]), 50 + side)
  }
  const wide = mix(1, 0.9, abs(sy))
  const low = [mix(neck[0], hip[0], 0.8), mix(neck[1], hip[1], 0.8)]
  lump(chain([head, neck, low], [18.5, 15 * wide, 16.5 * wide], 0, 0.62), 1, 5)
  // spots of another colour pressed into the back
  for (const [f, w, r] of [[0.15, 0.72, 3], [0.5, 0.86, 2.4], [0.82, 0.66, 3.2]]) {
    const x = mix(neck[0], low[0], f) - w * 14 * wide * (abs(sy) > 0.2 ? Math.sign(sy) : 1)
    lump([[x, mix(neck[1], low[1], f), r, extra]], 60 + f * 10)
  }
  if (p.split >= 0.5) legOrder.forEach(leg)

  // ---- the face
  const want = FACE[o.name] || FACE.idle
  const f = (rig.face = rig.face || [...want])
  want.forEach((v, n) => (f[n] += (v - f[n]) * (1 - Math.exp(-dt * 8))))
  let [smile, open, brow, tilt, lid] = f
  if (o.name === 'talk') open *= 0.4 + 0.7 * abs(sin(time * 7))
  const blink = time % 4 > 3.8
  const fx = 9.5 * sy
  const sq = mix(1, 0.74, abs(sy))
  const white = toRgb('#fffaf2')
  for (const side of [-1, 1]) {
    const x = fx + side * 6.8 * sq
    const [ex, ey] = at(x, -4)
    lump([[ex, ey, 5.5, white]], 70 + side)
    const [px, py] = at(x + 1.7 * sy, -3.6)
    if (blink || lid > 0.6) {
      lump([[ex, ey, 5.7, clay(0.04)]], 74 + side)
      const [a, b, c] = [at(x - 4, -3), at(x, -0.8), at(x + 4, -3)]
      g.strokeStyle = 'rgba(45,18,45,.75)'
      g.lineWidth = 1.2
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(...a)
      g.quadraticCurveTo(...b, ...c)
      g.stroke()
    } else {
      g.fillStyle = '#241526'
      g.beginPath()
      g.arc(px, py, 2.5, 0, TAU)
      g.fill()
      g.fillStyle = '#fff'
      g.beginPath()
      g.arc(px - 0.8, py - 0.9, 0.75, 0, TAU)
      g.fill()
    }
    // brows rolled into little sausages
    const by = -11.5 - brow * 1.6
    lump([-1, -0.5, 0, 0.5, 1].map((n) => [...at(x + n * 3.4 * sq, by + side * n * tilt * 2.4 + n * n * 0.8), 1.35, extra]), 80 + side)
  }
  const mw = mix(4, 7, clamp(abs(smile))) * sq
  const mx = fx + 1.5 * sy
  const curve = (y, b) => {
    const [a, m, c] = [at(mx - mw, y - b * 0.5), at(mx, y + b), at(mx + mw, y - b * 0.5)]
    return { a, m, c }
  }
  const lip = curve(6.4, smile * 3.2)
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(...lip.a)
  g.quadraticCurveTo(...lip.m, ...lip.c)
  if (open > 0.08) {
    g.quadraticCurveTo(...at(mx, 6.4 + smile * 3.2 + open * 11), ...lip.a)
    g.closePath()
    g.fillStyle = '#5a1c34'
    g.fill()
  }
  g.strokeStyle = 'rgba(60,20,45,.85)'
  g.lineWidth = 1.5
  g.stroke()

  order.filter((i) => !behind(i)).forEach(arm)
  scenery(g, p, o, proj, [...arms.flat(), ...legs.flat(), ...toes])
}

const draw = (ctx, p, o) => onHold(ctx, p, o, { fps: o.fps }, paint)

export default function ClayBuddy({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the clay: 'gradient' | 'flow' | 'solid'
  colorA = '#ffb05c',
  colorB = '#f2708a',
  colorC = '#8c5fd6',
  accentColor = '#3fc1b0', // horns, spots and brows
  shoeColor = '#3c4f8f',
  propColor = '#b08a6a',
  prints = 1, // how strong the thumbprints are
  boil = 1, // how much the surface shifts from frame to frame
  fps = 12, // stop-motion frames a second
  speed = 1,
  size = 340,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, accentColor, shoeColor, propColor, prints, boil, fps, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={shoeColor} draw={draw} dims={DIMS} />
}
