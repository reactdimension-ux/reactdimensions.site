import { FigureStage, clamp, mix, mixHex, scenery, skeleton } from './AgentFigure.jsx'

// A puppet cut out of coloured paper that acts out what an agent is doing.
// Each piece has a torn white edge, the fibre of the paper in it and a soft
// shadow on the piece below; brass pins hold the joints, and the whole thing
// moves on twos like stop-motion. It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2 } = Math
const DIMS = { arm: 22, neck: 24, headR: 22, shoulderX: 10, hipX: 6, armOut: 8, foot: 10, footDrop: 15, W: 226, floor: 206 }
const FPS = 12

// repeatable roughness for the edge of piece `seed` at point i
const rough = (seed, i) => {
  const v = sin(seed * 127.1 + i * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// the fibre and fleck of sugar paper, drawn once for every puppet on the page
let sheet
function fibre() {
  if (sheet) return sheet
  sheet = Object.assign(document.createElement('canvas'), { width: 160, height: 160 })
  const g = sheet.getContext('2d')
  for (let i = 0; i < 900; i++) {
    const x = rough(1, i) * 160
    const y = rough(2, i) * 160
    const a = rough(3, i) * TAU
    const l = 1 + rough(4, i) * 5
    g.strokeStyle = rough(5, i) > 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(40,25,10,.13)'
    g.lineWidth = 0.7
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + cos(a) * l, y + sin(a) * l)
    g.stroke()
  }
  return sheet
}

// outlines, as [x, y, normal x, normal y]: a tapered strip along x, and an oval
const strip = (len, r0, r1) => {
  const out = []
  const arc = (x, r, a0) => {
    for (let n = 0; n <= 8; n++) {
      const a = a0 + (n / 8) * Math.PI
      out.push([x + cos(a) * r, sin(a) * r, cos(a), sin(a)])
    }
  }
  const side = (xa, xb, ra, rb, s) => {
    const steps = Math.max(1, Math.round(len / 3))
    for (let n = 1; n < steps; n++) out.push([mix(xa, xb, n / steps), s * mix(ra, rb, n / steps), 0, s])
  }
  arc(len, r1, -Math.PI / 2)
  side(len, 0, r1, r0, 1)
  arc(0, r0, Math.PI / 2)
  side(0, len, r0, r1, -1)
  return out
}
const oval = (x, y, rx, ry, n = 40, a0 = 0, a1 = TAU) =>
  Array.from({ length: n }, (_, i) => {
    const a = mix(a0, a1, i / (a1 - a0 < TAU ? n - 1 : n))
    return [x + cos(a) * rx, y + sin(a) * ry, cos(a), sin(a)]
  })

function draw(ctx, now, o) {
  // on twos: hold each pose for a twelfth of a second
  const rig = o.rig
  if (!rig.held || !o.stopMotion || o.dt > 1 || o.clock - rig.at >= 1 / FPS || o.name !== rig.was) Object.assign(rig, { held: now, at: o.clock, was: o.name })
  const p = rig.held
  const time = o.stopMotion ? rig.at : o.clock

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
  const k = abs(ctx.getTransform().a) // shadows are measured in real pixels
  const weave = ctx.createPattern(fibre(), 'repeat')
  ctx.lineCap = ctx.lineJoin = 'round'

  // the jumper's colour along a piece, as a gradient in that piece's own frame
  const jumper = (x0, x1, from = 0, to = 1) => {
    if (o.mode === 'solid') return o.colorA
    const c = [o.colorA, o.colorB, o.colorC]
    const g = ctx.createLinearGradient(x0, 0, x1, 0)
    for (let n = 0; n <= 6; n++) {
      let f = mix(from, to, n / 6) * 2
      if (o.mode === 'flow') f = (((f - time * 0.8) % 3) + 3) % 3
      const j = Math.min(Math.floor(f), 2)
      g.addColorStop(n / 6, mixHex(c[j], c[(j + 1) % 3], o.mode === 'flow' || j < 2 ? f - j : 0))
    }
    return g
  }

  const trace = (pts, grow) => {
    ctx.beginPath()
    pts.forEach(([x, y, nx, ny], i) => {
      const d = grow(i)
      ctx[i ? 'lineTo' : 'moveTo'](x + nx * d, y + ny * d)
    })
    ctx.closePath()
  }
  // one piece of paper: the torn white edge throws the shadow, the colour sits on it
  const piece = (pts, fill, seed, torn = 1) => {
    ctx.save()
    ctx.shadowColor = 'rgba(40,25,15,.42)'
    ctx.shadowBlur = 3.4 * k * o.relief
    ctx.shadowOffsetX = 1.1 * k * o.relief
    ctx.shadowOffsetY = 1.7 * k * o.relief
    trace(pts, (i) => torn * o.tear * (0.35 + 0.95 * rough(seed, i)))
    ctx.fillStyle = o.edgeColor
    ctx.fill()
    ctx.restore()
    trace(pts, (i) => (rough(seed + 50, i) - 0.6) * 0.7 * torn)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.fillStyle = weave
    ctx.fill()
  }
  const along = (a, b, fn) => {
    ctx.save()
    ctx.translate(a[0], a[1])
    ctx.rotate(atan2(b[1] - a[1], b[0] - a[0]))
    fn(hypot(b[0] - a[0], b[1] - a[1]))
    ctx.restore()
  }
  const pin = (q, r = 1.9) => {
    if (!o.pins) return
    const g = ctx.createRadialGradient(q[0] - r * 0.4, q[1] - r * 0.4, 0.1, q[0], q[1], r)
    g.addColorStop(0, '#fff3c4')
    g.addColorStop(0.45, '#d9a83a')
    g.addColorStop(1, '#8a5f14')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(q[0], q[1], r, 0, TAU)
    ctx.fill()
  }

  const leg = (i) => {
    const [h, n, a] = legs[i]
    const t = toes[i]
    const s = 10 + i * 10
    along(n, a, (len) => piece(strip(len, 5, 4.3), o.trouserColor, s + 1))
    along([a[0], a[1] + 1], [t[0], t[1] + 1.6], (len) => piece(strip(len, 4.8, 4.7), o.bootColor, s + 2))
    along(h, n, (len) => piece(strip(len, 6, 5.2), o.trouserColor, s))
    pin(n)
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const q = 40 + i * 10
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    const side = i ? clamp((abs(sy) - 0.2) / 0.3) * 2 - 1 : 1
    ctx.save()
    ctx.translate(w[0], w[1])
    ctx.rotate(a)
    piece(oval(4, -side * 3.6, 3.2, 2, 14), o.accentColor, q + 3, 0.6)
    piece(oval(3.6, 0, 5.2, 4.1, 22), o.accentColor, q + 2, 0.8)
    ctx.restore()
    along(e, w, (len) => piece(strip(len, 4.5, 4.1), jumper(0, len, 0.5, 0.95), q + 1))
    along(s, e, (len) => piece(strip(len, 5, 4.5), jumper(0, len, 0.05, 0.5), q))
    pin(e)
    pin(s)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)

  // ---- the jumper, with a strip of pattern pasted across it
  const wide = mix(1, 0.82, abs(sy))
  along(neck, hip, (len) => {
    piece(strip(len * 0.88, 10 * wide, 12 * wide), jumper(-8, len + 10), 3)
    const band = []
    const at = len * 0.52
    const half = 10.2 * wide
    for (let n = 0; n <= 8; n++) band.push([at + (n % 2 ? 3.2 : 0.4), mix(-half, half, n / 8), 1, 0])
    for (let n = 8; n >= 0; n--) band.push([at - (n % 2 ? 0.4 : 3.2), mix(-half, half, n / 8), -1, 0])
    piece(band, o.accentColor, 4, 0.4)
  })
  if (p.split >= 0.5) legOrder.forEach(leg)
  if (p.split < 0.5 && abs(sy) > 0.4) pin([hip[0], hip[1] + 1], 2.1)

  // ---- the scarf: its tail swings, and streams out behind at a run
  const back = clamp((p.lean - 4) / 12) * (p.lean < 45 ? 1 : 0)
  const tail = Math.PI / 2 + sy * (0.25 + back * 0.95) + sin(time * 4) * (0.1 + back * 0.16) + 0.25 * cy
  const root = [neck[0] - 6 * sy - 5 * cy, neck[1] - 2]
  ctx.save()
  ctx.translate(root[0], root[1])
  ctx.rotate(tail)
  piece(strip(21, 3.4, 4.6), o.scarfColor, 6)
  ctx.restore()
  along([neck[0] - 7.5 * wide, neck[1] - 3], [neck[0] + 7.5 * wide, neck[1] - 3], (len) => piece(strip(len, 4.4, 4.4), o.scarfColor, 5))

  // ---- the head
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.75)
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate((nod * sy + p.side) * RAD)
  const ear = -13 * sy
  for (const side of [-1, 1]) {
    const z = -side * sy
    if (z > -0.5) piece(oval(side * 17 * cy + (abs(sy) > 0.3 ? ear * 0.2 : 0), 2, 3.6, 4.2, 16), o.skinColor, 70 + side, 0.6)
  }
  piece(oval(0, 1, 17, 17.5, 46), o.skinColor, 7)
  if (abs(sy) > 0.45) piece(oval(-5 * Math.sign(sy), 3, 3, 3.8, 16), o.skinColor, 72, 0.5)

  const fx = 8 * sy
  const squash = mix(1, 0.7, abs(sy))
  for (const side of [-1, 1]) piece(oval(fx + side * 10 * squash, 7.2, 3 * squash, 2.2, 16), o.cheekColor, 74 + side, 0)
  const shut = o.name === 'meditate' || time % 3.9 > 3.7
  ctx.strokeStyle = ctx.fillStyle = o.inkColor
  for (const side of [-1, 1]) {
    const x = fx + side * 6.3 * squash
    ctx.lineWidth = 1.6
    ctx.beginPath()
    if (shut) {
      ctx.arc(x, 0.4, 2.4, 0.3, Math.PI - 0.3)
      ctx.stroke()
    } else {
      ctx.ellipse(x, 1, 1.8 * squash, 2.5, 0, 0, TAU)
      ctx.fill()
    }
  }
  // the mouth opens for the cheerful ones, and flaps when it talks
  const want = { wave: 1, celebrate: 1, dance: 0.9, jump: 0.8, point: 0.5, talk: 0.75, run: 0.3 }[o.name] || 0
  const glum = { think: 1, work: 0.8, squat: 1, 'push-up': 1 }[o.name] || 0
  const ks = o.dt > 1 ? 1 : 1 - Math.exp(-o.dt * 8)
  rig.mouth = mix(rig.mouth ?? want, want, ks)
  rig.glum = mix(rig.glum ?? glum, glum, ks)
  const open = rig.mouth * (o.name === 'talk' ? 0.35 + 0.65 * abs(sin(time * 8)) : 1)
  const mx = fx + 1.5 * sy
  if (open > 0.12) piece(oval(mx, 9.4, 4.4 * squash, 5.4 * open, 16, 0, Math.PI), o.mouthColor, 76, 0.3)
  else {
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(mx - 3.6 * squash, 10.4 + rig.glum * 0.6)
    ctx.quadraticCurveTo(mx, 12.8 - rig.glum * 3, mx + 3.6 * squash, 10.4 + rig.glum * 0.6)
    ctx.stroke()
  }
  piece(oval(fx * 1.45, 5, mix(2.5, 3.6, abs(sy)), 2.3, 16), o.noseColor, 77, 0.4)

  // the woolly hat: crown, turned-up band, bobble
  const bob = sin(time * 6) * 0.8
  piece(oval(-3 * sy, -24 + bob * 0.3, 5.2, 5, 22), o.accentColor, 80, 1.5)
  piece([...oval(-1 * sy, -8, 16.8, 14.6, 26, Math.PI, TAU)], o.hatColor, 81)
  along([-15.6 - sy * 0.5, -8.2], [15.6 - sy * 0.5, -8.2], (len) => piece(strip(len, 3.5, 3.5), o.scarfColor, 82))
  ctx.restore()

  order.filter((i) => !behind(i)).forEach(arm)
  scenery(ctx, p, o, proj, [...arms.flat(), ...legs.flat(), ...toes])
}

export default function PaperPal({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the jumper: 'gradient' | 'flow' | 'solid'
  colorA = '#f2b33d',
  colorB = '#e8663f',
  colorC = '#b8395a',
  skinColor = '#f0c49c',
  hatColor = '#2f7f86',
  scarfColor = '#1f5a66',
  accentColor = '#f7e3b0', // bobble, mittens and the pattern on the jumper
  trouserColor = '#41557a',
  bootColor = '#7a4630',
  cheekColor = '#ea8f7c',
  noseColor = '#e2805e',
  mouthColor = '#8c2f3a',
  inkColor = '#2a2024',
  edgeColor = '#fffaf0', // the torn edge of every piece
  propColor = '#a08a72',
  tear = 1, // how ragged the edges are
  relief = 1, // how far the pieces stand off each other
  pins = true,
  stopMotion = true, // hold each pose for a twelfth of a second
  speed = 1,
  size = 340,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, skinColor, hatColor, scarfColor, accentColor, trouserColor, bootColor, cheekColor, noseColor, mouthColor, inkColor, edgeColor, propColor, tear, relief, pins, stopMotion, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={scarfColor} draw={draw} dims={DIMS} />
}
