import { FigureStage, clamp, mix, scenery, skeleton, thrifty, toRgb } from './AgentFigure.jsx'

// A knight of stained glass who acts out what an agent is doing. The figure is
// cut into coloured panes held by lead, with a crowned helm, a halo and a sword
// for the grand moments. Behind is a pointed window, and the sun moving across
// it brightens each pane in turn and throws colour on the floor. It runs on the
// Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2, max } = Math
const tweak = (name, p) => name === 'push-up' && (p.shift -= 14)
const DIMS = { tweak, arm: 22, neck: 24, headR: 17, shoulderX: 11.5, hipX: 6.8, armOut: 7, foot: 10, footDrop: 15, W: 240, floor: 210 }
const ARMED = { point: 1, celebrate: 1 }
const rough = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// seeds and streaks in old glass, drawn once for the page
let seeds
function flaws() {
  if (seeds) return seeds
  seeds = Object.assign(document.createElement('canvas'), { width: 180, height: 180 })
  const c = seeds.getContext('2d')
  for (let i = 0; i < 260; i++) {
    const x = rough(1, i) * 180
    const y = rough(2, i) * 180
    c.strokeStyle = `rgba(255,255,255,${0.05 + 0.12 * rough(3, i)})`
    c.lineWidth = 0.8
    c.beginPath()
    if (i % 3) c.arc(x, y, 0.5 + rough(4, i) * 1.4, 0, TAU)
    else {
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 9, y + 3 - rough(5, i) * 6, x + 18 + rough(6, i) * 16, y + 1)
    }
    c.stroke()
  }
  return seeds
}

function draw(ctx, p, o) {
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
  const t = o.clock
  const still = o.dt > 1
  const W = o.W
  ctx.lineJoin = ctx.lineCap = 'round'

  // ---- the sun, somewhere beyond the window
  const sun = [W / 2 + 74 * sin(t * 0.45), 70 + 26 * cos(t * 0.31)]
  const lit = (x, y) => 0.74 + 0.55 * o.light * Math.exp(-((x - sun[0]) ** 2 + (y - sun[1]) ** 2) / 5200)
  const css = (c, k) => `rgb(${c.map((v) => Math.round(clamp(v * k + max(0, k - 1) * 70, 0, 255))).join(',')})`
  const C = {}
  for (const k of ['colorA', 'colorB', 'colorC', 'steelColor', 'goldColor', 'skyColor', 'duskColor', 'roseColor']) C[k] = toRgb(o[k])
  const pal = [C.colorA, C.colorB, C.colorC]
  const robe = (h) => {
    if (o.mode === 'solid') return pal[0]
    let f = clamp(h) * 2
    if (o.mode === 'flow') f = (((f - t * 0.5) % 3) + 3) % 3
    const n = Math.min(Math.floor(f), 2)
    const k = o.mode === 'flow' || n < 2 ? f - n : 0
    return pal[n].map((v, i) => mix(v, pal[(n + 1) % 3][i], k))
  }

  // the matrix on the canvas is moved about below, so panes are lit by where they end up
  let frame = { x: 0, y: 0, a: 0 }
  const inFrame = (x, y, a, fn) => {
    const was = frame
    frame = { x, y, a }
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    fn()
    ctx.restore()
    frame = was
  }
  // one pane: brighter in the middle, then the lead round it
  const pane = (pts, color, seed = 0, dim = 1) => {
    let x = 0
    let y = 0
    for (const q of pts) {
      x += q[0] / pts.length
      y += q[1] / pts.length
    }
    const k = lit(frame.x + x * cos(frame.a) - y * sin(frame.a), frame.y + x * sin(frame.a) + y * cos(frame.a)) * (0.9 + 0.2 * rough(seed, 1)) * dim
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.closePath()
    if (o.small) ctx.fillStyle = css(color, k)
    else {
      const r = max(4, hypot(pts[0][0] - x, pts[0][1] - y) * 1.15)
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, css(color, k * 1.22))
      g.addColorStop(1, css(color, k * 0.84))
      ctx.fillStyle = g
    }
    ctx.fill()
    ctx.strokeStyle = o.leadColor
    ctx.lineWidth = o.lead
    ctx.stroke()
  }
  const round = (x, y, rx, ry, n = 14) => Array.from({ length: n }, (_, i) => [x + cos((i / n) * TAU) * rx, y + sin((i / n) * TAU) * ry])
  // a limb in panes, cut on a slant that alternates
  const limb = (a, b, w0, w1, cuts, colors, seed, dim) => {
    const len = hypot(b[0] - a[0], b[1] - a[1])
    inFrame(a[0], a[1], atan2(b[1] - a[1], b[0] - a[0]), () => {
      const edge = (f, s, n) => [len * f + (f > 0 && f < 1 ? (n % 2 ? 1 : -1) * s * 2.2 : 0), s * mix(w0, w1, f)]
      for (let i = 0; i < cuts.length - 1; i++) pane([edge(cuts[i], -1, i), edge(cuts[i + 1], -1, i + 1), edge(cuts[i + 1], 1, i + 1), edge(cuts[i], 1, i)], colors[i % colors.length], seed + i, dim)
    })
  }

  const dimOf = (i) => ((i ? 1 : -1) * sy > 0.3 ? 0.7 : 1)
  const steel = C.steelColor
  const deep = steel.map((v) => v * 0.78)
  const leg = (i) => {
    const [h, k, a] = legs[i]
    const d = dimOf(i)
    const q = toes[i]
    limb(h, k, 6.8, 5.6, [0, 0.5, 1], [steel, deep], 10 + i * 10, d)
    limb(k, a, 5.6, 4.4, [0, 0.55, 1], [deep, steel], 13 + i * 10, d)
    const len = hypot(q[0] - a[0], q[1] - a[1])
    const flip = q[0] < a[0] - 0.01 ? -1 : 1
    inFrame(a[0], a[1], atan2(q[1] - a[1], q[0] - a[0]), () => {
      // a pointed iron shoe
      pane([[-5, -3 * flip], [3, -4.4 * flip], [len * 0.6, 0], [len * 0.6, 6 * flip], [-5, 6 * flip]], steel, 16 + i, d)
      pane([[len * 0.6, 0], [len + 7, 5 * flip], [len + 6, 6 * flip], [len * 0.6, 6 * flip]], C.goldColor, 17 + i, d)
    })
    inFrame(k[0], k[1], atan2(a[1] - h[1], a[0] - h[0]), () => pane([[-5.5, 0], [0, -6.4], [5.5, 0], [0, 6.4]], C.goldColor, 18 + i, d))
  }
  const rig = o.rig
  rig.armed = mix(rig.armed ?? (ARMED[o.name] || 0), ARMED[o.name] || 0, still ? 1 : 1 - Math.exp(-o.dt * 7))
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const d = dimOf(i)
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    if (i === 1 && rig.armed > 0.03)
      inFrame(w[0], w[1], a, () => {
        const L = 37 * rig.armed
        pane([[4, -2.2], [L * 0.6, -2], [L * 0.6, 2], [4, 2.2]], steel, 50)
        pane([[L * 0.6, -2], [L, 0], [L * 0.6, 2]], [255, 250, 235], 51)
        pane([[3, -6.5 * rig.armed], [6, -6.5 * rig.armed], [6, 6.5 * rig.armed], [3, 6.5 * rig.armed]], C.goldColor, 52)
      })
    limb(s, e, 5.6, 4.9, [0, 0.5, 1], [robe(0.15), robe(0.35)], 30 + i * 10, d)
    limb(e, w, 4.9, 3.8, [0, 0.55, 1], [steel, deep], 33 + i * 10, d)
    inFrame(w[0], w[1], a, () => pane([[-2, -4], [4, -4.4], [7.6, -1.6], [7.6, 2], [3.5, 4.6], [-2, 4]], C.goldColor, 36 + i, d))
    inFrame(e[0], e[1], atan2(w[1] - s[1], w[0] - s[0]), () => pane([[-4.6, 0], [0, -5.4], [4.6, 0], [0, 5.4]], C.goldColor, 37 + i, d))
    pane(round(s[0], s[1], 7, 6.6, 8), steel, 38 + i, d)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)

  // ---- the surcoat: panes either side of a seam that turns with the body, and a rose
  const len = hypot(hip[0] - neck[0], hip[1] - neck[1])
  const wide = mix(1, 0.74, abs(sy))
  const seam = 5.5 * sy
  inFrame(neck[0], neck[1], atan2(hip[1] - neck[1], hip[0] - neck[0]) - Math.PI / 2, () => {
    const rows = [[-3, 7.5], [len * 0.22, 13.5], [len * 0.58, 11.5], [len * 0.78, 11], [len * 1.14, 14]]
    for (let n = 0; n < rows.length - 1; n++)
      for (const s of [-1, 1]) {
        const [y0, w0] = rows[n]
        const [y1, w1] = rows[n + 1]
        pane([[seam * 0.9, y0], [s * w0 * wide, y0], [s * w1 * wide, y1], [seam * 0.9, y1 + (n === 3 ? 2 : 0)]], n === 2 ? C.goldColor : robe(0.1 + n * 0.27 + (s > 0 ? 0.08 : 0)), 60 + n * 2 + s)
      }
    const rx = mix(1, 0.6, abs(sy))
    const y = len * 0.36
    for (let n = 0; n < 6; n++) {
      const a = (n / 6) * TAU + t * 0.25
      const q = (r, b) => [seam + cos(b) * r * rx, y + sin(b) * r]
      pane([[seam, y], q(6.6, a), q(7.4, a + 0.52), q(6.6, a + 1.05)], n % 2 ? C.roseColor : C.goldColor, 70 + n, 1.12)
    }
    pane(round(seam, y, 2.1 * rx, 2.1, 8), [255, 250, 235], 77)
  })
  if (p.split >= 0.5) legOrder.forEach(leg)

  // ---- the great helm, crowned, with light behind the eye slit
  const nod = ((p.lean + p.head) * (p.lean > 50 ? 0.3 : 0.65) * sy + p.side) * RAD
  inFrame(head[0], head[1], nod, () => {
    const w = mix(13, 12, abs(sy))
    const fx = 6 * sy
    for (const s of [-1, 0, 1]) pane([[s * 8 - 4.4, -12], [s * 8.6, -21 - (s ? 0 : 3)], [s * 8 + 4.4, -12]], C.goldColor, 80 + s)
    pane([[-w, -13], [fx, -13], [fx, -4], [-w - 0.6, -4]], steel, 84)
    pane([[fx, -13], [w, -13], [w + 0.6, -4], [fx, -4]], deep, 85)
    pane([[-w - 0.6, 1.5], [fx, 1.5], [fx, 17], [-w + 4, 13]], deep, 86)
    pane([[fx, 1.5], [w + 0.6, 1.5], [w - 4, 13], [fx, 17]], steel, 87)
    pane([[-w - 0.6, -4], [w + 0.6, -4], [w + 0.6, 1.5], [-w - 0.6, 1.5]], [34, 26, 44], 88)
    const shut = o.name === 'meditate' || (!still && t % 4.3 > 4.12)
    ctx.fillStyle = o.eyeColor
    for (const s of [-1, 1]) {
      const x = fx + s * mix(5.4, 4, abs(sy))
      for (const [r, a] of [[3.4, 0.25], [1.7, 1]]) {
        ctx.globalAlpha = a
        ctx.beginPath()
        ctx.ellipse(x, -1.2, r, shut ? 0.4 : r * 0.9, 0, 0, TAU)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
    // breaths: small gold studs that light in turn when it talks
    for (let n = 0; n < 3; n++) {
      ctx.fillStyle = o.name === 'talk' && sin(t * 11 - n * 1.4) > 0 ? o.eyeColor : o.leadColor
      ctx.beginPath()
      ctx.arc(fx + (fx >= 0 ? -1 : 1) * 4 + (n - 1) * 2.6, 7.2, 0.9, 0, TAU)
      ctx.fill()
    }
  })
  order.filter((i) => !behind(i)).forEach(arm)
  scenery(ctx, p, { ...o, shadow: false }, proj, [])

  // ---- behind: halo, then the window. Each thing goes in under what is there,
  // so within a pane the lead comes first and the glass after it.
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  const under = (trace, color, x, y, seed, dim, width = o.lead) => {
    ctx.beginPath()
    trace()
    ctx.strokeStyle = o.leadColor
    ctx.lineWidth = width
    ctx.stroke()
    ctx.fillStyle = css(color, lit(x, y) * dim * (0.86 + 0.28 * rough(seed, 2)))
    ctx.fill()
  }
  if (o.halo)
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * TAU + t * 0.12
      const b = a + TAU / 12
      const m = (a + b) / 2
      under(
        () => {
          ctx.arc(head[0], head[1], 25, a, b)
          ctx.arc(head[0], head[1], 15, b, a, true)
          ctx.closePath()
        },
        n % 2 ? C.goldColor : C.goldColor.map((v, i) => mix(v, C.roseColor[i], 0.35)),
        head[0] + cos(m) * 20,
        head[1] + sin(m) * 20,
        90 + n,
        1.08,
      )
    }
  if (o.window) {
    const [l, r, top, sill] = [24, W - 24, 6, o.floor + 5]
    const spring = 104 // where the arch starts to curve in
    const arch = () => {
      ctx.beginPath()
      ctx.moveTo(l, sill)
      ctx.lineTo(l, spring)
      ctx.quadraticCurveTo(l + 4, 40, W / 2, top)
      ctx.quadraticCurveTo(r - 4, 40, r, spring)
      ctx.lineTo(r, sill)
      ctx.closePath()
    }
    arch()
    ctx.strokeStyle = o.leadColor
    ctx.lineWidth = o.lead * 2.4
    ctx.stroke()
    ctx.clip()
    const [X, Y] = [W / 2, 100]
    const rings = [0, 38, 66, 98, 180]
    const N = o.small ? 8 : 12
    for (let k = 0; k < 4; k++)
      for (let n = 0; n < N; n++) {
        const a = ((n + (k % 2) / 2) / N) * TAU
        const b = a + TAU / N
        const m = (a + b) / 2
        const R = (rings[k] + rings[k + 1]) / 2
        const base = k === 1 ? (n % 2 ? C.roseColor : C.duskColor) : k === 3 ? (n % 3 ? C.skyColor : C.duskColor) : n % 2 ? C.skyColor : C.duskColor
        under(
          () => {
            ctx.arc(X, Y, rings[k + 1], a, b)
            ctx.arc(X, Y, max(0.01, rings[k]), b, a, true)
            ctx.closePath()
          },
          base,
          X + cos(m) * Math.min(R, 110),
          Y + sin(m) * Math.min(R, 110),
          110 + k * 13 + n,
          0.74,
          o.lead * 0.8,
        )
      }
  }
  ctx.restore()
  // the flaws in the glass, over every pane
  if (!o.small && o.texture > 0) {
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = clamp(o.texture)
    ctx.fillStyle = ctx.createPattern(flaws(), 'repeat')
    ctx.fillRect(0, 0, W, W)
    ctx.restore()
  }
  // ---- colour thrown on the floor, sliding the opposite way to the sun
  if (o.shadow) {
    const drift = (W / 2 - sun[0]) * 0.3
    ctx.save()
    ctx.translate(W / 2 + drift, o.floor + 17)
    ctx.scale(1, 0.2)
    ;[C.skyColor, C.colorA, C.goldColor, C.colorB, C.roseColor, C.colorC].forEach((c, n) => {
      const x = (n - 2.5) * 25
      const g = ctx.createRadialGradient(x, 0, 0, x, 0, 31)
      g.addColorStop(0, `rgba(${c.join(',')},${0.5 * clamp(o.light)})`)
      g.addColorStop(1, `rgba(${c.join(',')},0)`)
      ctx.fillStyle = g
      ctx.fillRect(x - 31, -31, 62, 62)
    })
    ctx.restore()
  }
}

const tile = thrifty(draw, 12)

export default function GlassKnight({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the surcoat: 'gradient' | 'flow' | 'solid'
  colorA = '#ff5a4a',
  colorB = '#d42a6a',
  colorC = '#7a2fb0',
  steelColor = '#b9d4ee',
  goldColor = '#ffc53d',
  roseColor = '#e8476a',
  skyColor = '#2a62c9',
  duskColor = '#1f8a94',
  eyeColor = '#fff3b0',
  leadColor = '#17131f',
  propColor = '#dcae6c',
  lead = 1.8, // how thick the lead is
  light = 1, // how strongly the sun shows through
  texture = 0.9, // the bubbles and streaks in the glass
  halo = true,
  window: arch = true, // the pointed window behind
  speed = 1,
  size = 360,
  shadow = true, // the colour thrown on the floor
  label = true,
  background = '#211c2b',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, steelColor, goldColor, roseColor, skyColor, duskColor, eyeColor, leadColor, propColor, lead, light, texture, halo, window: arch, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={goldColor} draw={tile} dims={DIMS} />
}
