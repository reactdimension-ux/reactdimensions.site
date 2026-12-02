import { FigureStage, blend, clamp, ease, limb, mix, paintOf, scenery, skeleton } from './AgentFigure.jsx'

// A hand-drawn stick character that acts out what an agent is doing: a big
// round head with a face that changes with the activity, a small outlined
// body, thin jointed limbs, mitten hands and shoes. It runs on the Agent
// Figure's moves, so it has the same activities and blends between them the
// same way; only the build and the drawing are its own.

const TAU = Math.PI * 2
const RAD = Math.PI / 180
const { sin, cos, abs, hypot, atan2 } = Math

const HEAD = 30

// The shared moves, adjusted for a big head and short arms.
export function tweak(name, p, t) {
  if (name === 'talk') {
    p.arm1 = limb(-10 + 3 * sin(t * 2), 12, 4 + 4 * sin(t * 2), 6)
    p.arm2.s2 -= 14
  }
  if (name === 'think') p.arm1 = limb(28, -16, 170 + 4 * sin(t * 3), -14) // a hand on the chin
  if (name === 'meditate') {
    const k = p.leg1.s / 114
    p.leg1 = p.leg2 = limb(128 * k, 46 * k, 40 * k, -64 * k)
    p.arm1 = p.arm2 = limb(4 * k, mix(3, 12, k), 46 * k, mix(3, 20, k))
  }
  if (name === 'push-up') p.shift -= 14 // room for the head
  p.yaw -= 16 * p.chair // turned a little towards you, so both legs show
  // arms go up round the head, not across the face
  for (const a of ['arm1', 'arm2']) {
    const q = p[a]
    const up = clamp((q.o - 70) / 30)
    const over = { ...q, o: Math.min(q.o, 86), o2: q.o2 > 120 ? 120 + (q.o2 - 120) * 0.5 : q.o2 }
    p[a] = blend(q, over, up)
    if (q.s > 100) p[a] = limb(100 + (q.s - 100) * 0.25, q.o, 100 + (q.s2 - 100) * 0.4, q.o2)
  }
}

const DIMS = { tweak, arm: 24, neck: 30, headR: HEAD, shoulderX: 5, hipX: 5, armOut: 14, foot: 11, footDrop: 16, W: 236, floor: 220 }

// what the face does: smile (-1..1), how open the mouth is, how high the brows
// are, how far they tilt (+ worried, - determined), how shut the eyes are
export const FACE = {
  idle: [0.5, 0, 0.2, 0.1, 0],
  walk: [0.5, 0, 0.2, 0, 0],
  run: [-0.1, 0.5, 0.1, -0.5, 0],
  jump: [0.8, 0.6, 0.8, 0.1, 0],
  wave: [0.9, 0.5, 0.6, 0.1, 0],
  talk: [0.1, 0.8, 0.6, 0.45, 0],
  think: [-0.35, 0, 0.5, -0.1, 0.15],
  point: [0.6, 0.35, 0.6, 0, 0],
  sit: [0.3, 0, 0, 0.1, 0.1],
  'sit-crossed': [0.6, 0, 0.1, 0.1, 0.3],
  work: [0.05, 0, -0.1, -0.35, 0.15],
  meditate: [0.5, 0, 0.1, 0.2, 1],
  dance: [0.9, 0.6, 0.7, 0, 0],
  celebrate: [1, 0.9, 1, 0.1, 0],
  squat: [-0.4, 0.2, 0, -0.5, 0],
  'push-up': [-0.5, 0.25, -0.1, -0.6, 0.1],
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
  const toes = raw.toes.map((q) => flat(q))
  const [c1, c2, h1, h2] = raw.torso.map(flat)
  const neck = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2, (c1[2] + c2[2]) / 2]
  const hip = [(h1[0] + h2[0]) / 2, (h1[1] + h2[1]) / 2]
  const head = flat(raw.head[0])
  const ink = o.lineColor
  const L = o.line
  const fill = paintOf(ctx, { ...o, tall: 176 })
  ctx.lineCap = ctx.lineJoin = 'round'

  const line = (pts, width = L) => {
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.stroke()
  }
  const discs = (list, grow = 0, dx = 0, dy = 0) => {
    ctx.beginPath()
    for (const [x, y, r] of list) {
      ctx.moveTo(x + dx + r + grow, y + dy)
      ctx.arc(x + dx, y + dy, r + grow, 0, TAU)
    }
  }
  // an outlined shape made of discs, shaded down the side away from the light
  const solid = (list, outline, dx, dy) => {
    const wash = (style, alpha = 1) => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = style
      ctx.fillRect(0, 0, o.W, o.W)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = ink
    discs(list, outline / 2)
    ctx.fill()
    ctx.save()
    discs(list, -outline / 2)
    ctx.clip()
    wash(fill)
    wash(o.shadeColor, o.shade)
    discs(list, -outline / 2, dx, dy)
    ctx.clip()
    wash(fill)
    ctx.restore()
  }

  const leg = (i) => {
    const [h, k, a] = legs[i]
    line([h, k, a])
    // the shoe: a heel under the ankle running into a rounder toe
    const t = toes[i]
    const shoe = Array.from({ length: 13 }, (_, n) => {
      const f = n / 12
      const r = mix(3.9, 5.1, ease(f * 1.3))
      return [mix(a[0], t[0], f), mix(a[1], t[1], f) + 6.2 - r, r]
    })
    ctx.fillStyle = ink
    discs(shoe)
    ctx.fill()
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    line([[mix(neck[0], s[0], 0.6), mix(neck[1], s[1], 0.6)], e, w])
    // the mitten follows the forearm, or lies flat when the hand is on the floor
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    const near = clamp(hypot(w[0] - e[0], w[1] - e[1]) / 10) // pointing at you, a hand is only its end
    const at = (f, g) => [w[0] + cos(a) * f * near + sin(a) * g, w[1] + sin(a) * f * near - cos(a) * g]
    const side = i ? clamp((abs(sy) - 0.2) / 0.3) * 2 - 1 : 1 // thumbs face in from the front, forwards from the side
    line([at(2, 0), at(7.5, 0)], 9)
    line([at(2.5, side * 2), at(6, side * 6)], 3.8)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 1.5
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  // an arm goes under the head, unless its hand is up in front of the face
  const onFace = (i) => hypot(arms[i][2][0] - head[0], arms[i][2][1] - head[1]) < HEAD + 9 && arms[i][2][2] > neck[2] + 4 && p.lean < 40
  order.filter(behind).forEach(arm)
  if (p.split < 0.5) legOrder.forEach(leg)

  // the body: a soft, slightly bowed bean, narrow at the neck
  const spine = [hip[0] - neck[0], hip[1] - neck[1]]
  const len = hypot(...spine) || 1
  const bean = Array.from({ length: 25 }, (_, n) => {
    const f = n / 24
    const b = 2.6 * sy * sin(Math.PI * f)
    return [neck[0] + spine[0] * f * 0.9 - (spine[1] / len) * b, neck[1] + spine[1] * f * 0.9 + (spine[0] / len) * b, mix(5.2, 9.6, ease(f * 0.6 + 0.25))]
  })
  solid(bean, L, 4, -1.5)
  if (p.split >= 0.5) legOrder.forEach(leg)

  order.filter((i) => !behind(i) && !onFace(i)).forEach(arm)

  // ---- the head
  solid([[head[0], head[1], HEAD]], L * 1.15, 6, -4)

  // the face eases from one expression to the next
  const want = FACE[o.name] || FACE.idle
  const f = (o.rig.face = o.rig.face || [...want])
  want.forEach((v, n) => (f[n] += (v - f[n]) * (1 - Math.exp(-o.dt * 8))))
  let [smile, open, brow, tilt, lid] = f
  if (o.name === 'talk') open *= 0.55 + 0.6 * abs(sin(o.clock * 7) * sin(o.clock * 2.9 + 1))
  const b = o.clock % 3.7
  if (b > 3.5) lid = Math.max(lid, sin(((b - 3.5) / 0.2) * Math.PI))

  // Features sit on the ball of the head. In profile the face is cheated
  // round towards you, as a cartoon's is, so both eyes stay in view.
  const turn = p.yaw * 0.37
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.7)
  const on = (az, el) => {
    const A = (az + turn) * RAD
    const E = (el - nod * cy * 0.6) * RAD
    return [HEAD * sin(A) * cos(E), -HEAD * sin(E), cos(A)]
  }
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate((nod * sy + p.side) * RAD)
  for (const side of [-1, 1]) {
    ctx.fillStyle = ctx.strokeStyle = ink
    const [x, y, z] = on(side * 17, 6)
    const ry = 5.1 * (1 - lid)
    ctx.lineWidth = 1.7
    ctx.beginPath()
    if (ry < 1) {
      ctx.moveTo(x - 3.4 * z, y)
      ctx.quadraticCurveTo(x, y + 2.6, x + 3.4 * z, y)
      ctx.stroke()
    } else {
      ctx.ellipse(x, y, 2.5 * mix(0.6, 1, z), ry, 0, 0, TAU)
      ctx.fill()
    }
    const [bx, by, bz] = on(side * 18, 24 + brow * 6)
    const w = 4 * mix(0.6, 1, bz)
    ctx.lineWidth = 2.3
    ctx.beginPath()
    ctx.moveTo(bx - w, by + 1 - side * tilt * 2.6)
    ctx.quadraticCurveTo(bx, by - 2.2, bx + w, by + 1 + side * tilt * 2.6)
    ctx.stroke()
  }
  const [mx, my, mz] = on(0, -27)
  const mw = mix(4, 7.5, clamp(abs(smile))) * mix(0.65, 1, mz)
  const bend = smile * 3.6
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(mx - mw, my - bend * 0.5)
  ctx.quadraticCurveTo(mx, my + bend * (1 - open * 0.7) - open * 2.2, mx + mw, my - bend * 0.5)
  if (open > 0.04) {
    ctx.quadraticCurveTo(mx, my + bend + open * 9, mx - mw, my - bend * 0.5)
    ctx.closePath()
    ctx.fillStyle = o.mouthColor
    ctx.fill()
  }
  ctx.stroke()
  ctx.restore()

  order.filter((i) => !behind(i) && onFace(i)).forEach(arm)
  scenery(ctx, p, o, proj, [...arms.flat(), ...legs.flat(), ...toes])
}

export default function StickAgent({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'solid', // 'solid' | 'gradient' | 'flow' | 'diagonal' | 'radial'
  colorA = '#ffffff', // the head and body
  colorB = '#ffffff',
  colorC = '#ffffff',
  lineColor = '#0a0a0a', // outline, limbs, hands, shoes and face
  shadeColor = '#8fa3bd',
  shade = 0.28, // how strong the shading down one side is
  mouthColor = '#ffffff',
  propColor = '#9a98a3',
  line = 3.2,
  speed = 1,
  size = 340,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, lineColor, shadeColor, shade, mouthColor, propColor, line, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={lineColor} draw={draw} dims={DIMS} />
}
