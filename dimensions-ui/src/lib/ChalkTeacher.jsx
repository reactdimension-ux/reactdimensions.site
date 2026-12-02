import { FigureStage, clamp, mix, onHold, paintOf, scenery, skeleton } from './AgentFigure.jsx'
import { FACE } from './StickAgent.jsx'

// A teacher sketched in chalk who acts out what an agent is doing. The lines
// wobble as if redrawn each frame, the tooth of the board breaks them up, old
// drawings linger as smudges, feet knock chalk dust loose when they land, and
// there is something written on the board for each activity. It runs on the
// Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2 } = Math
const DIMS = { arm: 22, neck: 25, headR: 17, shoulderX: 10, hipX: 6, armOut: 6, foot: 9, footDrop: 14, W: 232, floor: 212 }
const BOARD = { wave: 'Hello!', talk: 'a b c', think: '?', point: '2+2=4', work: '</>', celebrate: 'A+', meditate: 'om', walk: 'A > B', run: 'v=d/t', jump: 'g=9.8', dance: 'la la', squat: '1 2 3', 'push-up': '1 2 3', sit: 'break', 'sit-crossed': 'break' }
const rough = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// the tooth of the board: where chalk does not take, drawn once for the page
let tooth
function grain() {
  if (tooth) return tooth
  tooth = Object.assign(document.createElement('canvas'), { width: 192, height: 192 })
  const c = tooth.getContext('2d')
  for (let i = 0; i < 15000; i++) {
    c.fillStyle = `rgba(0,0,0,${0.25 + 0.6 * rough(3, i)})`
    c.fillRect(Math.floor(rough(1, i) * 192), Math.floor(rough(2, i) * 192), 1, rough(4, i) > 0.7 ? 2 : 1)
  }
  return tooth
}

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
  const still = dt > 1
  const L = o.line
  const chalk = o.chalkColor
  const coat = paintOf(g, { ...o, clock: time, floor: hip[1] + 14, tall: 66 })
  g.lineCap = g.lineJoin = 'round'

  let seed = 0
  const jig = (q) => {
    seed++
    return [q[0] + (rough(seed, frame) - 0.5) * o.wobble * 1.5, q[1] + (rough(seed + 400, frame) - 0.5) * o.wobble * 1.5]
  }
  const path = (pts) => {
    g.beginPath()
    pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
  }
  // a line gone over twice, not quite in the same place
  const line = (pts, color = chalk, width = L) => {
    g.strokeStyle = color
    for (const a of [0.85, 0.45]) {
      g.globalAlpha = a
      g.lineWidth = width * (a > 0.5 ? 1 : 0.7)
      path(pts.map(jig))
      g.stroke()
    }
    g.globalAlpha = 1
  }
  const wipe = (fn) => {
    g.globalCompositeOperation = 'destination-out'
    fn()
    g.globalCompositeOperation = 'source-over'
  }
  // a limb: its outline, rubbed out inside, then shaded with the side of the stick
  const tube = (pts, width, color, fill = 0.28) => {
    const q = pts.map(jig)
    g.strokeStyle = color
    g.lineWidth = width + L
    path(q)
    g.stroke()
    wipe(() => {
      g.lineWidth = width - L
      g.stroke()
    })
    g.globalAlpha = fill
    g.lineWidth = width - L
    g.stroke()
    g.globalAlpha = 1
  }
  const discs = (list, color, fill = 0.28) => {
    const j = list.map((d) => [...jig(d), d[2]])
    const run = (grow) => {
      g.beginPath()
      for (const [x, y, r] of j) {
        g.moveTo(x + Math.max(0.1, r + grow), y)
        g.arc(x, y, Math.max(0.1, r + grow), 0, TAU)
      }
      g.fill()
    }
    g.fillStyle = color
    run(L / 2)
    wipe(() => run(-L / 2))
    if (fill) {
      g.globalAlpha = fill
      run(-L / 2)
      g.globalAlpha = 1
    }
  }
  const along = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f)]

  // ---- on the board behind: something about what is going on
  const words = BOARD[o.name]
  if (o.notes && words) {
    rig.wrote = rig.word === words ? (rig.wrote || 0) + (still ? 9 : dt) : still ? 9 : 0
    rig.word = words
    const shown = words.slice(0, Math.ceil(clamp(rig.wrote * 1.1) * words.length))
    g.save()
    g.translate(o.W * 0.2, 40)
    if (o.direction === 'left') g.scale(-1, 1)
    g.rotate(-0.06)
    g.font = '700 21px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.globalAlpha = 0.8
    g.fillStyle = o.accentColor
    g.fillText(shown, 0, 0)
    g.restore()
    const w = words.length * 5.5
    line([[o.W * 0.2 - w, 55], [o.W * 0.2, 57], [o.W * 0.2 + w, 54]], o.accentColor, L * 0.7)
  }

  const leg = (i) => {
    const [h, k, a] = legs[i]
    const t = toes[i]
    discs([0, 0.25, 0.5, 0.75, 1].map((f) => [mix(a[0], t[0], f), mix(a[1], t[1], f) + 1.4, 4.7]), chalk, 0.5)
    tube([h, k, along(k, a, 0.86)], 9, chalk, 0.1)
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    // the pointer comes out for teaching
    if (i === 1 && (o.name === 'point' || o.name === 'talk')) line([[w[0] - cos(a - 0.3) * 4, w[1] - sin(a - 0.3) * 4], [w[0] + cos(a - 0.3) * 30, w[1] + sin(a - 0.3) * 30]], o.accentColor, L * 1.2)
    discs([[w[0] + cos(a) * 3, w[1] + sin(a) * 3, 4.3], [w[0] + cos(a) * 4 + sin(a) * 3.4, w[1] + sin(a) * 4 - cos(a) * 3.4, 2]], chalk, 0.12)
    tube([s, e, along(e, w, 0.92)], 8.2, coat)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)

  // ---- the cardigan, buttoned down the front, and a bow tie
  const wide = mix(1, 0.82, abs(sy))
  discs(Array.from({ length: 22 }, (_, n) => [...along(neck, hip, (n / 21) * 0.94), mix(9, 11.6, n / 21) * wide]), coat, 0.3)
  const len = hypot(hip[0] - neck[0], hip[1] - neck[1]) || 1
  const n1 = [-(hip[1] - neck[1]) / len, (hip[0] - neck[0]) / len]
  const on = (f, x) => [mix(neck[0], hip[0], f) - n1[0] * x, mix(neck[1], hip[1], f) - n1[1] * x]
  const front = 6.5 * sy
  for (let n = 0; n < 5; n++) line([on(0.3 + n * 0.14, front - 11 * Math.sign(sy || 1) * 0.5 - 3), on(0.38 + n * 0.14, front - 11 * Math.sign(sy || 1) * 0.5 + 2)], coat, L * 0.6)
  line([on(0.1, front), on(1.06, front)], chalk, L * 0.7)
  for (const f of [0.35, 0.6, 0.85]) discs([[...on(f, front + 2.6), 0.8]], chalk, 0.8)
  if (p.split >= 0.5) legOrder.forEach(leg)
  const tie = on(-0.02, front * 0.9)
  for (const s of [-1, 1]) {
    path([tie, [tie[0] + s * 6 * wide, tie[1] - 3.4], [tie[0] + s * 6 * wide, tie[1] + 3.4], tie].map(jig))
    g.fillStyle = o.accentColor
    g.globalAlpha = 0.85
    g.fill()
    g.globalAlpha = 1
  }

  // ---- the head: a bun, a fringe and square glasses
  const want = FACE[o.name] || FACE.idle
  const f = (rig.face = rig.face || [...want])
  want.forEach((v, n) => (f[n] += (v - f[n]) * (1 - Math.exp(-dt * 8))))
  let [smile, open, brow, tilt, lid] = f
  if (o.name === 'talk') open *= 0.4 + 0.7 * abs(sin(time * 7))
  if (time % 4.2 > 4) lid = 1
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.75)
  g.save()
  g.translate(head[0], head[1])
  g.rotate((nod * sy + p.side) * RAD)
  discs([[-8 * sy, -20, 6.4]], o.hairColor, 0.5)
  line([[-8 * sy - 3, -21], [-8 * sy, -23.5], [-8 * sy + 3, -20], [-8 * sy - 1, -18]], o.hairColor, L * 0.6)
  discs([[0, -1.5, 15.5], [0, 1.5, 15.5]], chalk, 0.1)
  // hair over the crown, and down the back as the head turns
  const cap = []
  for (let n = 0; n <= 14; n++) {
    const a = mix(196 + 34 * sy * (n < 7 ? -1 : 0), 344 - 8 * sy, n / 14) * RAD
    cap.push([cos(a) * 12.8, sin(a) * 12.8 - 1.5, n > 11 ? 3 : 4])
  }
  discs(cap, o.hairColor, 0.55)
  for (let n = 0; n < 4; n++) line([[-9 + n * 5, -11 - (n % 2)], [-6 + n * 5, -14.5]], o.hairColor, L * 0.6)
  const fx = 7.5 * sy
  const sq = mix(1, 0.7, abs(sy))
  if (abs(sy) > 0.3) line([[fx - 10 * sq * Math.sign(sy), 0], [-7 * Math.sign(sy), 0.5]], chalk, L * 0.6)
  for (const s of [-1, 1]) {
    const x = fx + s * 6 * sq
    const w = 4.5 * sq
    line([[x - w, -3.6], [x + w, -3.6], [x + w, 4], [x - w, 4], [x - w, -3.6]], o.accentColor, L * 0.75)
    g.fillStyle = chalk
    if (lid > 0.6) line([[x - 2.4 * sq, 0.4], [x, 1.8], [x + 2.4 * sq, 0.4]], chalk, L * 0.7)
    else {
      g.beginPath()
      g.ellipse(x + sy * 0.6, 0.3, 1.4, 2 * (1 - lid), 0, 0, TAU)
      g.fill()
    }
    line([[x - 3.6 * sq, -6.4 - brow * 1.4 - s * tilt * 1.8], [x + 3.6 * sq, -6.4 - brow * 1.4 + s * tilt * 1.8]], chalk, L * 0.8)
  }
  line([[fx - 1.6 * sq, 0], [fx + 1.6 * sq, 0]], o.accentColor, L * 0.7)
  const mx = fx + 1.2 * sy
  const mw = mix(3, 5, clamp(abs(smile))) * sq
  const top = [[mx - mw, 9 - smile * 1.4], [mx, 9 + smile * 1.5], [mx + mw, 9 - smile * 1.4]]
  if (open > 0.1) line([...top, [mx, 9.6 + smile * 1.5 + open * 4.4], top[0]], chalk, L * 0.75)
  else line(top, chalk, L * 0.8)
  g.restore()

  order.filter((i) => !behind(i)).forEach(arm)
  scenery(g, p, { ...o, shadow: false }, proj, [])
  // the floor is a ruled line
  g.globalCompositeOperation = 'destination-over'
  line([[18, o.floor + 2], [o.W / 2, o.floor + 2.6], [o.W - 18, o.floor + 2]], chalk, L * 0.7)
  g.globalCompositeOperation = 'source-over'

  // ---- dust, knocked loose when a foot comes down
  rig.dust = still ? [] : rig.dust || []
  const low = [0, 1].map((i) => o.floor - legs[i][2][1] < 8.5)
  if (!still && rig.low)
    low.forEach((d, i) => {
      if (!d || rig.low[i]) return
      const hard = o.name === 'jump' || o.name === 'celebrate' ? 12 : o.name === 'run' ? 6 : 2
      for (let n = 0; n < hard; n++) rig.dust.push({ x: legs[i][2][0] + (rough(n, frame) - 0.5) * 14, y: o.floor, vx: (rough(n + 50, frame) - 0.5) * 42 - (o.name === 'run' ? 34 * sy : 0), vy: -8 - rough(n + 90, frame) * 22, age: 0 })
    })
  rig.low = low
  rig.dust = rig.dust.filter((d) => d.age < 0.9)
  for (const d of rig.dust) {
    d.age += dt
    d.x += d.vx * dt
    d.y += d.vy * dt
    d.vy += 18 * dt
    g.globalAlpha = clamp(0.34 * (1 - d.age / 0.95) * o.dust)
    g.fillStyle = chalk
    g.beginPath()
    g.arc(d.x, d.y, 1.6 + d.age * 6, 0, TAU)
    g.fill()
  }
  g.globalAlpha = 1

  // the tooth of the board breaks up every mark; it stays put, as a board does
  const N = g.canvas.width
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'destination-out'
  g.globalAlpha = o.grain
  g.fillStyle = g.createPattern(grain(), 'repeat')
  g.fillRect(0, 0, N, N)
  g.globalAlpha = 1

  // ---- smudges: each drawing is wiped, but not well
  if (!rig.smear || rig.smear.width !== N) rig.smear = Object.assign(document.createElement('canvas'), { width: N, height: N })
  const m = rig.smear.getContext('2d')
  g.globalCompositeOperation = 'destination-over'
  if (o.smudge && !still) g.drawImage(rig.smear, 0, 0)
  g.restore()
  if (still) return m.clearRect(0, 0, N, N)
  m.globalCompositeOperation = 'destination-out'
  m.fillStyle = 'rgba(0,0,0,.2)'
  m.fillRect(0, 0, N, N)
  m.globalCompositeOperation = 'source-over'
  m.globalAlpha = 0.1 * o.smudge
  m.drawImage(g.canvas, N * 0.004, N * 0.002)
  m.globalAlpha = 1
}

const draw = (ctx, p, o) => onHold(ctx, p, o, { fps: o.fps }, paint)

export default function ChalkTeacher({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the cardigan: 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#ffe08a',
  colorB = '#ff9d8a',
  colorC = '#e58ad0',
  chalkColor = '#f4f1e6',
  accentColor = '#8fd8f0', // the writing, glasses, tie and pointer
  hairColor = '#f2c078',
  propColor = '#c9cfc4',
  line = 1.8,
  wobble = 1, // how much the lines shift from frame to frame
  grain: tooth = 0.75, // how much the board breaks up the chalk
  smudge = 1,
  dust = 1,
  notes = true, // the writing on the board
  fps = 10,
  speed = 1,
  size = 360,
  label = true,
  background = '#23443a',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, chalkColor, accentColor, hairColor, propColor, line, wobble, grain: tooth, smudge, dust, notes, fps }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={chalkColor} draw={draw} dims={DIMS} />
}
