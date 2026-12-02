import { FigureStage, clamp, mix, paintOf, scenery, skeleton } from './AgentFigure.jsx'
import { FACE, tweak } from './StickAgent.jsx'

// A hand-inked school kid who acts out what an agent is doing: curly hair,
// round glasses, a hoodie with a pocket and high-top trainers. Everything is
// an outlined shape with its own colour, and the hoodie can be a gradient. It
// runs on the Agent Figure's moves and the Stick Agent's expressions.

const TAU = Math.PI * 2
const RAD = Math.PI / 180
const { sin, cos, abs, hypot, atan2 } = Math

const HEAD = 23
const DIMS = { tweak, arm: 23, neck: 30, headR: 28, shoulderX: 7.5, hipX: 5.6, armOut: 9, foot: 11, footDrop: 16, W: 236, floor: 220 }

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
  const ink = o.lineColor
  const L = o.line
  // the hoodie's gradient runs from the shoulders to the hem, wherever the body is
  const hoodie = paintOf(ctx, { ...o, floor: hip[1] + 10, tall: 60 })
  ctx.lineCap = ctx.lineJoin = 'round'

  const path = (pts) => {
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
  }
  const stroke = (pts, width, color = ink) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    path(pts)
    ctx.stroke()
  }
  // an outlined tube: a sleeve or a trouser leg
  const tube = (pts, width, color) => {
    stroke(pts, width + L)
    stroke(pts, width - L, color)
  }
  // an outlined shape made of discs
  const discs = (list, grow) => {
    ctx.beginPath()
    for (const [x, y, r] of list) {
      ctx.moveTo(x + r + grow, y)
      ctx.arc(x, y, r + grow, 0, TAU)
    }
    ctx.fill()
  }
  const solid = (list, color) => {
    ctx.fillStyle = ink
    discs(list, L / 2)
    ctx.fillStyle = color
    discs(list, -L / 2)
  }
  const along = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f)]

  const leg = (i) => {
    const [h, k, a] = legs[i]
    const t = toes[i]
    const shoe = Array.from({ length: 13 }, (_, n) => {
      const f = n / 12
      const r = mix(4.6, 5.4, f)
      return [mix(a[0], t[0], f), mix(a[1], t[1], f) + 6.2 - r, r]
    })
    // the high-top: its collar runs up the ankle
    solid([...shoe, ...Array.from({ length: 6 }, (_, n) => [...along(a, k, n * 0.035), 4.5])], o.shoeColor)
    stroke([[mix(a[0], t[0], 0.35), mix(a[1], t[1], 0.35) - 1.6], [mix(a[0], t[0], 0.6), mix(a[1], t[1], 0.6) + 0.4]], 1.2)
    tube([h, k, along(k, a, 0.72)], 9.2, o.trouserColor)
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    const near = clamp(hypot(w[0] - e[0], w[1] - e[1]) / 10)
    const at = (f, g) => [w[0] + cos(a) * f * near + sin(a) * g, w[1] + sin(a) * f * near - cos(a) * g]
    const side = i ? clamp((abs(sy) - 0.2) / 0.3) * 2 - 1 : 1
    solid([[...at(1, 0), 3.6], [...at(3, 0), 4.3], [...at(5, 0), 4.2], [...at(3.5, side * 3.4), 2.4], [...at(5, side * 4.8), 2.3]], o.skinColor)
    tube([s, e, along(e, w, 0.9)], 8, hoodie)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 1.5
  const onFace = (i) => hypot(arms[i][2][0] - head[0], arms[i][2][1] - head[1]) < HEAD + 14 && arms[i][2][2] > neck[2] + 4 && p.lean < 40
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  // a skirt hangs from the hips and spreads with the thighs, standing or sitting
  const skirt = () => {
    if (o.outfit !== 'skirt') return
    const hem = legs.map((l, i) => [along(l[0], l[1], 0.62)[0] + (i ? 2.5 : -2.5) * cy, along(l[0], l[1], 0.62)[1]])
    const list = []
    for (let n = 0; n <= 10; n++)
      for (let m = 0; m <= 4; m++) {
        const q = along(along(hip, hem[0], n / 10), along(hip, hem[1], n / 10), m / 4)
        list.push([...q, mix(8.6, 7.4, n / 10)])
      }
    solid(list, o.skirtColor)
  }
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.7)
  const inHead = (fn) => {
    ctx.save()
    ctx.translate(head[0], head[1])
    ctx.rotate((nod * sy + p.side) * RAD)
    fn()
    ctx.restore()
  }

  order.filter(behind).forEach(arm)
  // hair that hangs behind the body: it sways, and streams back at a run
  if (o.hair === 'long')
    inHead(() => {
      const list = [[-4 * sy, 0, 22]]
      const back = clamp((p.lean - 6) / 10) * (p.lean < 40 ? 11 : 0)
      for (const side of [-1, 0, 1])
        for (let n = 0; n <= 6; n++) {
          const g = n / 6
          const sway = sin(o.clock * 2.6 + side - g * 1.4) * 1.6 * g - back * g * g * sy
          list.push([side * mix(16, 17, g) * mix(1, 0.4, abs(sy)) - 13 * sy + sway, mix(0, 33, g) - back * 0.5 * g, (n % 2 ? 7.4 : 8.4) - g * 1.2])
        }
      solid(list, o.hairColor)
    })
  if (p.split < 0.5) {
    legOrder.forEach(leg)
    skirt()
  }

  // ---- the hoodie
  const spine = [hip[0] - neck[0], hip[1] - neck[1]]
  const len = hypot(...spine) || 1
  const wide = mix(1, 0.86, abs(sy))
  const body = Array.from({ length: 25 }, (_, n) => {
    const f = n / 24
    const b = 1.6 * sy * sin(Math.PI * f)
    return [neck[0] + spine[0] * f * 0.94 - (spine[1] / len) * b, neck[1] + spine[1] * f * 0.94 + (spine[0] / len) * b, mix(9.4, 11.6, f) * wide]
  })
  solid(body, hoodie)
  // the hem band and the pocket turn with the body, the pocket round to its front
  const on = (f, g) => [neck[0] + spine[0] * f - (spine[1] / len) * g, neck[1] + spine[1] * f + (spine[0] / len) * g]
  stroke([on(0.98, -9.4 * wide), on(1.03, 0), on(0.98, 9.4 * wide)], 1.4)
  const front = -6 * sy
  const pw = 6 * mix(0.45, 1, abs(cy))
  stroke([on(0.88, front - pw), on(0.7, front - pw), on(0.56, front - pw * 0.55), on(0.56, front + pw * 0.55), on(0.7, front + pw), on(0.88, front + pw)].filter((_, n) => n < 5 || sy < 0.6), 1.4)
  // cross-legged, the shins lie over the skirt
  if (p.split >= 0.5) {
    skirt()
    legOrder.forEach(leg)
  }
  order.filter((i) => !behind(i) && !onFace(i)).forEach(arm)

  // ---- the head, drawn upright in its own frame and then tipped
  const want = FACE[o.name] || FACE.idle
  const f = (o.rig.face = o.rig.face || [...want])
  want.forEach((v, n) => (f[n] += (v - f[n]) * (1 - Math.exp(-o.dt * 8))))
  let [smile, open, brow, tilt, lid] = f
  if (o.name === 'talk') open *= 0.55 + 0.6 * abs(sin(o.clock * 7) * sin(o.clock * 2.9 + 1))
  const b = o.clock % 4.1
  if (b > 3.9) lid = Math.max(lid, sin(((b - 3.9) / 0.2) * Math.PI))

  const turn = p.yaw * 0.4
  const face = (az, el) => {
    const A = (az + turn) * RAD
    const E = (el - nod * cy * 0.6) * RAD
    return [(HEAD + 1) * sin(A) * cos(E), 3 - (HEAD + 2) * sin(E), cos(A)]
  }
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate((nod * sy + p.side) * RAD)

  // the hood bunched behind the neck, then the far ear, the skull and the near ear
  solid([[-9 * sy - 6 * cy, 25, 5], [-9 * sy, 26, 5.4], [-9 * sy + 6 * cy, 25, 5]], hoodie)
  const ears = [-1, 1].map((side) => {
    const A = (side * 90 + p.yaw * 0.62) * RAD
    return [(HEAD + 1) * sin(A), 4, cos(A)]
  })
  const ear = ([x, y]) => {
    solid([[x, y, 4.6]], o.skinColor)
    stroke([[x - 1, y - 1.4], [x + 1, y], [x - 0.6, y + 1.6]], 1.2)
  }
  ears.filter((e) => e[2] < 0.15).forEach(ear)
  solid([[0, -3, HEAD], [0, 0, HEAD], [0, 3, HEAD], [0, 5, HEAD - 1]], o.skinColor)
  ears.filter((e) => e[2] >= 0.15).forEach(ear)

  // curls: over the crown and, as the head turns, down the back of it
  const curls = []
  for (let n = 0; n < 9; n++) {
    const a = mix(168, 12, n / 8) + 26 * sy
    const r = n % 2 ? 7.6 : 6.6
    curls.push([cos(a * RAD) * 21, -sin(a * RAD) * 23 - 4, r])
  }
  for (const az of [-30, -10, 12, 32]) {
    const [x, y] = face(az, 52)
    curls.push([x * 1.15, y - 1, az === 12 ? 6.4 : 5.6])
  }
  if (o.hair === 'puffs')
    for (const side of [1, -1]) {
      const A = (side * 62 + p.yaw * 0.62) * RAD
      const x = 25 * sin(A)
      const bob = sin(o.clock * 4 + side) * 0.6
      solid([0, 1, 2, 3, 4, 5, 6].map((n) => [x + 6 * cos(n * 0.9), -22 + bob + 6 * sin(n * 0.9), 6.2]).concat([[x, -22 + bob, 8]]), o.hairColor)
    }
  solid([...curls, [-3 * sy, -18, 10]], o.hairColor)
  ctx.strokeStyle = o.curlColor
  ctx.lineWidth = 1.3
  curls.forEach(([x, y, r], n) => {
    if (n % 2) return
    ctx.beginPath()
    ctx.arc(x, y, r * 0.45, 0.4 + n, 3.6 + n)
    ctx.stroke()
  })

  // the headband runs over the crown from ear to ear
  if (o.headband) {
    const Y = p.yaw * 0.62 * RAD
    const band = []
    for (let n = 0; n <= 24; n++) {
      const a = mix(172, 8, n / 24) * RAD
      if (-cos(a) * sin(Y) > -0.12) band.push([26.5 * cos(a) * cos(Y) - 7 * sy * sin(a), -27 * sin(a) - 4])
    }
    stroke(band, 4.2 + L * 0.8)
    stroke(band, 4.2 - L * 0.5, o.bandColor)
  }

  // glasses, with the eyes behind them
  const eyes = [-1, 1].map((side) => face(side * 20, 4))
  const lens = 6.4
  const nearEar = ears[0]
  if (sy > 0.25) stroke([[eyes[0][0] - lens * eyes[0][2], eyes[0][1] - 1], [nearEar[0] + 2, nearEar[1] - 3]], 1.5, o.glassesColor)
  eyes.forEach(([x, y, z], n) => {
    const side = n ? 1 : -1
    const sq = mix(0.55, 1, z)
    ctx.beginPath()
    ctx.ellipse(x, y, lens * sq, lens, 0, 0, TAU)
    ctx.fillStyle = 'rgba(255,255,255,.75)'
    ctx.fill()
    ctx.strokeStyle = o.glassesColor
    ctx.lineWidth = 1.9
    ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle = ink
    ctx.beginPath()
    const ry = 3 * (1 - lid)
    if (ry < 0.8) {
      ctx.lineWidth = 1.5
      ctx.moveTo(x - 2.8 * sq, y)
      ctx.quadraticCurveTo(x, y + 2.2, x + 2.8 * sq, y)
      ctx.stroke()
    } else {
      ctx.ellipse(x + 0.8 * sy, y, 2 * sq, ry, 0, 0, TAU)
      ctx.fill()
    }
    if (o.lashes) {
      const ey = y - ry * 0.6
      ctx.lineWidth = 1.2
      ctx.beginPath()
      for (const k of [0, 1]) {
        ctx.moveTo(x + side * 1.5 * sq, ey + k * 1.2)
        ctx.lineTo(x + side * (3.6 + k * 0.5) * sq, ey - 1.7 + k * 1.6)
      }
      ctx.stroke()
    }
    const by = y - 9 - brow * 2
    ctx.lineWidth = 2.1
    ctx.beginPath()
    ctx.moveTo(x - 4 * sq, by + 0.6 - side * tilt * 2.4)
    ctx.quadraticCurveTo(x, by - 1.6, x + 4 * sq, by + 0.6 + side * tilt * 2.4)
    ctx.stroke()
  })
  stroke([[eyes[0][0] + lens * eyes[0][2] * 0.95, eyes[0][1] - 1], [eyes[1][0] - lens * mix(0.55, 1, eyes[1][2]), eyes[1][1] - 1]], 1.7, o.glassesColor)
  // a button nose and the mouth
  const [nx, ny] = face(2, -14)
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(nx, ny, 1.9, -0.3, Math.PI + 0.3)
  ctx.stroke()
  const [mx, my, mz] = face(0, -35)
  const mw = mix(3.4, 6.4, clamp(abs(smile))) * mix(0.65, 1, mz)
  const bend = smile * 3
  ctx.lineWidth = 1.9
  ctx.beginPath()
  ctx.moveTo(mx - mw, my - bend * 0.5)
  ctx.quadraticCurveTo(mx, my + bend * (1 - open * 0.7) - open * 2, mx + mw, my - bend * 0.5)
  if (open > 0.04) {
    ctx.quadraticCurveTo(mx, my + bend + open * 7.5, mx - mw, my - bend * 0.5)
    ctx.closePath()
    ctx.fillStyle = o.mouthColor
    ctx.fill()
  }
  ctx.stroke()
  ctx.restore()

  order.filter((i) => !behind(i) && onFace(i)).forEach(arm)
  scenery(ctx, p, o, proj, [...arms.flat(), ...legs.flat(), ...toes])
}

export default function DoodleKid({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the hoodie: 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#ffb347',
  colorB = '#f7685b',
  colorC = '#c9418f',
  hair = 'short', // 'short' | 'long' | 'puffs'
  outfit = 'jeans', // 'jeans' | 'skirt' (over leggings)
  headband = false,
  lashes = false,
  skirtColor = '#5b7be0',
  bandColor = '#ffd36e',
  skinColor = '#f2c9a5',
  hairColor = '#4a2c20',
  curlColor = '#8a5a42',
  glassesColor = '#1b1b1f',
  trouserColor = '#3d5a8c',
  shoeColor = '#f4f4f0',
  mouthColor = '#8e2f3c',
  lineColor = '#141216',
  propColor = '#9a98a3',
  line = 2.4,
  speed = 1,
  size = 340,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, hair, outfit, headband, lashes, skirtColor, bandColor, skinColor, hairColor, curlColor, glassesColor, trouserColor, shoeColor, mouthColor, lineColor, propColor, line, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={lineColor} draw={draw} dims={DIMS} />
}
