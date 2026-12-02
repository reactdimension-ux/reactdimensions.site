import { FigureStage, clamp, mix, paintOf, scenery, skeleton } from './AgentFigure.jsx'

// A robot drawn as a moving blueprint that acts out what an agent is doing.
// Every part is a line drawing filled with the paper it sits on, its joints
// carry centre marks, and the sheet is annotated live: the true angle at the
// near elbow and knee, the overall height, and the path the hand has taken.
// It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2 } = Math
const DIMS = { arm: 23, neck: 24, headR: 15, shoulderX: 15, hipX: 6.5, armOut: 4, foot: 10, footDrop: 15, W: 240, floor: 208 }
const FONT = 'ui-monospace, Menlo, Consolas, monospace'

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
  const ink = paintOf(ctx, { ...o, tall: 160 })
  const L = o.line
  const still = o.dt > 1
  // at thumbnail size the writing would only be specks
  const roomy = ctx.canvas.width / Math.min(3, window.devicePixelRatio || 1) > 190

  ctx.lineCap = ctx.lineJoin = 'round'
  const part = (width = L) => {
    ctx.fillStyle = o.paperColor
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.stroke()
  }
  const line = (pts, width = L * 0.6, color = ink) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.stroke()
  }
  // a machined link between two joints, with a slot milled down it
  const link = (a, b, r0, r1) => {
    const t = atan2(b[1] - a[1], b[0] - a[0])
    const len = hypot(b[0] - a[0], b[1] - a[1])
    ctx.save()
    ctx.translate(a[0], a[1])
    ctx.rotate(t)
    ctx.beginPath()
    ctx.arc(0, 0, r0, Math.PI / 2, -Math.PI / 2)
    ctx.arc(len, 0, r1, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    part()
    if (len > 16) {
      ctx.beginPath()
      ctx.roundRect(len * 0.3, -1.3, len * 0.4, 2.6, 1.3)
      ctx.lineWidth = L * 0.55
      ctx.stroke()
    }
    ctx.restore()
  }
  // a pivot with its centre mark
  const pivot = (q, r) => {
    ctx.beginPath()
    ctx.arc(q[0], q[1], r, 0, TAU)
    part(L * 0.8)
    line([[q[0] - r * 0.5, q[1]], [q[0] + r * 0.5, q[1]]], L * 0.45)
    line([[q[0], q[1] - r * 0.5], [q[0], q[1] + r * 0.5]], L * 0.45)
  }

  const leg = (i) => {
    const [h, k, a] = legs[i]
    const t = toes[i]
    const d = hypot(t[0] - a[0], t[1] - a[1]) || 1
    const ang = atan2(t[1] - a[1], t[0] - a[0])
    const flip = cos(ang) < -0.001 ? -1 : 1
    ctx.save()
    ctx.translate(a[0], a[1])
    ctx.rotate(ang)
    ctx.scale(1, flip)
    ctx.beginPath()
    ctx.moveTo(-5, 6)
    ctx.lineTo(d + 4.5, 6)
    ctx.lineTo(d + 4.5, 3)
    ctx.lineTo(4, -2.5)
    ctx.lineTo(-5, -1)
    ctx.closePath()
    part()
    ctx.restore()
    line([[mix(a[0], t[0], 0.45), mix(a[1], t[1], 0.45) + 3.8], [t[0] + 3 * (cos(ang) || 1), t[1] + 3.8]], L * 0.45)
    link(k, a, 4.6, 3.4)
    link(h, k, 5.6, 4.6)
    pivot(a, 2.6)
    pivot(k, 3.6)
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    // a two-finger gripper
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    const grip = 0.32 + 0.16 * sin(o.clock * (o.name === 'work' ? 16 : 2.2) + i * 2)
    for (const side of [-1, 1]) {
      const q = a + side * grip
      const m = [w[0] + cos(a + side * 0.75) * 5, w[1] + sin(a + side * 0.75) * 5]
      line([w, m, [m[0] + cos(q - side * grip * 1.6) * 5, m[1] + sin(q - side * grip * 1.6) * 5]], L * 1.5)
    }
    link(e, w, 3.9, 2.9)
    link(s, e, 4.7, 3.9)
    pivot(w, 2.2)
    pivot(e, 3)
    pivot(s, 4)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)

  // ---- the body, drawn down the spine: chest plate, bellows, pelvis
  const up = atan2(hip[1] - neck[1], hip[0] - neck[0]) - Math.PI / 2
  const len = hypot(hip[0] - neck[0], hip[1] - neck[1])
  const wide = mix(14.5, 9.5, abs(sy))
  const turn = 6 * sy
  ctx.save()
  ctx.translate(neck[0], neck[1])
  ctx.rotate(up)
  line([[0, -10], [0, 0]], L * 3.4)
  ctx.beginPath()
  ctx.roundRect(-5.5, len * 0.5, 11, len * 0.42, 2)
  part()
  for (let n = 0; n < 4; n++) line([[-5.5, len * (0.62 + n * 0.065)], [5.5, len * (0.62 + n * 0.065)]], L * 0.5)
  ctx.beginPath()
  ctx.moveTo(-wide, -4)
  ctx.lineTo(wide, -4)
  ctx.lineTo(wide - 1, len * 0.38)
  ctx.lineTo(wide - 5, len * 0.58)
  ctx.lineTo(-wide + 5, len * 0.58)
  ctx.lineTo(-wide + 1, len * 0.38)
  ctx.closePath()
  part()
  // the gauge on the chest turns with it
  const gw = mix(1, 0.5, abs(sy))
  ctx.beginPath()
  ctx.ellipse(turn, len * 0.2, 5 * gw, 5, 0, 0, TAU)
  part(L * 0.7)
  const g = o.clock * 2.4
  line([[turn, len * 0.2], [turn + sin(g) * 3.6 * gw, len * 0.2 - cos(g) * 3.6]], L * 0.9, o.accentColor)
  line([[turn - 6 * gw, len * 0.42], [turn + 6 * gw, len * 0.42]], L * 0.5)
  line([[turn - 4 * gw, len * 0.49], [turn + 4 * gw, len * 0.49]], L * 0.5)
  ctx.beginPath()
  ctx.roundRect(-mix(9.5, 7, abs(sy)), len * 0.88, mix(19, 14, abs(sy)), 9.5, 3)
  part()
  ctx.restore()
  if (p.split >= 0.5) legOrder.forEach(leg)

  // ---- the head
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.75)
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate((nod * sy + p.side) * RAD)
  const hw = mix(14, 12, abs(sy))
  line([[-3 * sy, -11], [-3 * sy, -17.5]], L * 0.8)
  ctx.beginPath()
  ctx.arc(-3 * sy, -19, 2.1, 0, TAU)
  ctx.fillStyle = o.accentColor
  ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(o.clock * 5))
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = ink
  ctx.lineWidth = L * 0.7
  ctx.stroke()
  ctx.beginPath()
  ctx.roundRect(-hw, -11, hw * 2, 22.5, 4.5)
  part()
  const fx = 4.6 * sy
  const fw = mix(11, 7, abs(sy))
  ctx.beginPath()
  ctx.roundRect(fx - fw, -7.5, fw * 2, 15, 3)
  part(L * 0.6)
  const shut = o.name === 'meditate' || o.clock % 4.3 > 4.12
  for (const side of [-1, 1]) {
    const x = fx + side * fw * 0.5
    if (shut) {
      line([[x - 2.6 * gw, -1.8], [x + 2.6 * gw, -1.8]], L)
      continue
    }
    ctx.beginPath()
    ctx.ellipse(x, -2, 3.1 * mix(1, 0.7, abs(sy)), 3.1, 0, 0, TAU)
    ctx.strokeStyle = ink
    ctx.lineWidth = L * 0.8
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x + 0.5 * sy, -2, 1.2, 0, TAU)
    ctx.fillStyle = o.accentColor
    ctx.fill()
  }
  // the mouth is a trace: flat at rest, a wave when it talks
  const loud = { talk: 2, wave: 1.4, celebrate: 2, dance: 1.4, jump: 1.2, point: 1, run: 0.8 }[o.name] || 0.15
  line(
    Array.from({ length: 13 }, (_, n) => [fx + (n / 6 - 1) * fw * 0.62, 4.4 + loud * sin(n * 1.7 + o.clock * 13) * sin((n / 12) * Math.PI)]),
    L * 0.7,
  )
  // the bolt at the side shows as the head turns
  if (abs(sy) > 0.5) {
    ctx.beginPath()
    ctx.arc(-6.5 * Math.sign(sy), 1, 2.4, 0, TAU)
    part(L * 0.6)
  }
  ctx.restore()
  order.filter((i) => !behind(i)).forEach(arm)

  // ---- the notes on the sheet
  const near = sy >= 0 ? 0 : 1
  const note = (text, x, y, align = 'center', px = 6.4) => {
    ctx.save()
    ctx.translate(x, y)
    if (o.direction === 'left') ctx.scale(-1, 1) // the drawing is mirrored, the writing is not
    ctx.font = `600 ${px}px ${FONT}`
    ctx.textAlign = o.direction === 'left' && align !== 'center' ? (align === 'left' ? 'right' : 'left') : align
    ctx.textBaseline = 'middle'
    ctx.strokeStyle = o.paperColor
    ctx.lineWidth = 2.6
    ctx.strokeText(text, 0, 0)
    ctx.fillStyle = o.accentColor
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  if (o.notes && roomy) {
    const angle = (flatLimb, realLimb) => {
      const [a, b, c] = realLimb
      const u = [0, 1, 2].map((n) => a[n] - b[n])
      const v = [0, 1, 2].map((n) => c[n] - b[n])
      const deg = Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (hypot(...u) * hypot(...v)), -1, 1)) / RAD
      const [A, B, C] = flatLimb
      const t0 = atan2(A[1] - B[1], A[0] - B[0])
      let d = atan2(C[1] - B[1], C[0] - B[0]) - t0
      d = atan2(sin(d), cos(d))
      if (abs(d) > 2.95) d = abs(d) // a straight limb is always marked on the same side
      ctx.strokeStyle = o.accentColor
      ctx.lineWidth = 0.9
      ctx.beginPath()
      ctx.arc(B[0], B[1], 10, t0, t0 + d, d < 0)
      ctx.stroke()
      const m = t0 + d / 2
      note(`${Math.round(deg)}°`, B[0] + cos(m) * 19, B[1] + sin(m) * 16)
    }
    angle(arms[near], raw.arms[near])
    angle(legs[near], raw.legs[near])

    // overall height, between arrows
    const top = head[1] - 21
    const x = o.W - 17
    ctx.strokeStyle = o.accentColor
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x, o.floor)
    for (const [y, s] of [[top, 1], [o.floor, -1]]) {
      ctx.moveTo(x - 2, y + 4.5 * s)
      ctx.lineTo(x, y)
      ctx.lineTo(x + 2, y + 4.5 * s)
      ctx.moveTo(x - 6, y)
      ctx.lineTo(x + 5, y)
    }
    ctx.stroke()
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(head[0] + 8, top)
    ctx.lineTo(x - 7, top)
    ctx.stroke()
    ctx.setLineDash([])
    note(`${Math.round((o.floor - top) * 10)}`, x - 1, (top + o.floor) / 2)
    note(`FIG. ${o.name.toUpperCase()}`, 12, 14, 'left', 7)
    note('SCALE 1:10  mm', 12, 23, 'left', 5)
  }
  // where the near hand has been
  const path = (o.rig.path = still ? [] : o.rig.path || [])
  if (!still && o.notes) {
    if (!path.length || o.clock - path[path.length - 1][2] > 0.045) path.push([arms[near][2][0], arms[near][2][1], o.clock])
    while (path.length && o.clock - path[0][2] > 0.9) path.shift()
    ctx.fillStyle = o.accentColor
    for (const [x, y, t] of path) {
      ctx.globalAlpha = 0.8 * (1 - (o.clock - t) / 0.9)
      ctx.beginPath()
      ctx.arc(x, y, 0.9, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  scenery(ctx, p, { ...o, shadow: false }, proj, [])

  // ---- the sheet itself goes in last, behind everything
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.strokeStyle = o.gridColor
  ctx.globalAlpha = 0.75
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(8, o.floor + 0.6)
  ctx.lineTo(o.W - 8, o.floor + 0.6)
  for (let x = 12; x < o.W - 8; x += 8) {
    ctx.moveTo(x, o.floor + 0.6)
    ctx.lineTo(x - 5, o.floor + 6)
  }
  ctx.stroke()
  if (o.grid)
    for (const [gap, alpha] of [[40, 0.34], [8, 0.13]]) {
      ctx.globalAlpha = alpha
      ctx.lineWidth = 0.6
      ctx.beginPath()
      for (let q = 0; q <= o.W; q += gap) {
        ctx.moveTo(q, 0)
        ctx.lineTo(q, o.W)
        ctx.moveTo(0, q)
        ctx.lineTo(o.W, q)
      }
      ctx.stroke()
    }
  ctx.globalAlpha = 1
  ctx.fillStyle = o.paperColor
  ctx.fillRect(0, 0, o.W, o.W)
  ctx.restore()
}

export default function BlueprintBot({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'solid', // the linework: 'solid' | 'gradient' | 'flow' | 'diagonal' | 'radial'
  colorA = '#ffffff',
  colorB = '#ffffff',
  colorC = '#ffffff',
  paperColor = '#15489c',
  gridColor = '#cfe2ff',
  accentColor = '#ffd45e', // the notes, the eyes and the beacon
  propColor = '#7fa9e6',
  line = 1.5,
  notes = true, // angles, height, title and the path of the hand
  grid = true,
  speed = 1,
  size = 360,
  label = true,
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, paperColor, gridColor, accentColor, propColor, line, notes, grid }
  return <FigureStage {...{ activity, layout, speed, size, label, look, onChange }} background={paperColor} color={accentColor} draw={draw} dims={DIMS} />
}
