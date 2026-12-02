import { FigureStage, clamp, mix, paintOf, scenery, skeleton } from './AgentFigure.jsx'

// A ninja painted in brush and ink who acts out what an agent is doing. Each
// limb is one loaded stroke that swells as it moves faster and runs dry at the
// end, quick hands and feet leave a sweep of pale wash, landings spatter ink,
// and a scarf is blown about behind. It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2, min, max } = Math
const tweak = (name, p) => name === 'push-up' && (p.shift -= 10)
const DIMS = { tweak, arm: 22, neck: 19, headR: 14, shoulderX: 10, hipX: 6, armOut: 5, foot: 9, footDrop: 14, W: 226, floor: 206 }
const PACE = { walk: 45, run: 150 }
const rough = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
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
  const ink = paintOf(ctx, { ...o, tall: 150 })
  const rig = o.rig
  const still = o.dt > 1
  const dt = still ? 0 : o.dt
  const pace = (rig.pace = mix(rig.pace || 0, PACE[o.name] || 0, still ? 1 : 1 - Math.exp(-dt * 4)))
  ctx.lineCap = ctx.lineJoin = 'round'

  // how fast each hand and foot is going, smoothed
  const ends = [arms[0][2], arms[1][2], legs[0][2], legs[1][2]]
  rig.v = ends.map((q, i) => {
    const was = rig.ends?.[i]
    const v = was && dt > 0 ? min(600, hypot(q[0] - was[0], q[1] - was[1]) / dt) : 0
    return mix(rig.v?.[i] || 0, v, dt > 0 ? 1 - Math.exp(-dt * 14) : still ? 1 : 0)
  })
  rig.ends = ends.map((q) => [q[0], q[1]])

  // ---- a brush stroke through the points: a ragged ribbon, then dry streaks
  const brush = (pts, w0, w1, seed, { alpha = 1, dry = 0.5, paint = ink } = {}) => {
    const path = []
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[max(0, i - 1)]
      const b = pts[i]
      const c = pts[i + 1]
      const d = pts[min(pts.length - 1, i + 2)]
      for (let n = i ? 1 : 0; n <= 9; n++) {
        const t = n / 9
        // a little of the spline, so joints bend the way a wrist does
        path.push([0, 1].map((k) => mix(mix(b[k], c[k], t), 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3), 0.55)))
      }
    }
    const N = path.length - 1
    const rows = path.map((q, i) => {
      const a = path[max(0, i - 1)]
      const b = path[min(N, i + 1)]
      const l = hypot(b[0] - a[0], b[1] - a[1]) || 1
      return { q, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], r: (mix(w0, w1, i / N) / 2) * (0.9 + 0.1 * sin((i / N) * 9 + seed)) }
    })
    const at = (i, s) => [rows[i].q[0] + rows[i].n[0] * rows[i].r * s, rows[i].q[1] + rows[i].n[1] * rows[i].r * s]
    ctx.globalAlpha = alpha
    ctx.fillStyle = paint
    ctx.beginPath()
    for (let i = 0; i <= N; i++) ctx.lineTo(...at(i, 0.9 + 0.26 * rough(seed, i)))
    const tip = atan2(rows[N].n[1], rows[N].n[0])
    ctx.arc(rows[N].q[0], rows[N].q[1], rows[N].r, tip, tip - Math.PI, true)
    for (let i = N; i >= 0; i--) ctx.lineTo(...at(i, -0.9 - 0.26 * rough(seed + 5, i)))
    const tail = atan2(rows[0].n[1], rows[0].n[0])
    ctx.arc(rows[0].q[0], rows[0].q[1], rows[0].r, tail + Math.PI, tail, true)
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
    if (dry * o.dry <= 0) return
    // where the bristles have run out, the paper shows
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    for (let b = 0; b < 6; b++) {
      const s = mix(-0.75, 0.75, b / 5) + (rough(seed + 9, b) - 0.5) * 0.2
      const from = Math.floor(N * mix(0.35, 0.85, rough(seed + 2, b)))
      const to = min(N, from + Math.ceil(N * mix(0.15, 0.45, rough(seed + 3, b))))
      ctx.globalAlpha = clamp(dry * o.dry * mix(0.3, 1, rough(seed + 4, b)))
      ctx.lineWidth = mix(0.35, 1, rough(seed + 6, b))
      ctx.beginPath()
      for (let i = from; i <= to; i++) ctx.lineTo(...at(i, s))
      ctx.stroke()
    }
    ctx.restore()
  }

  // ---- sweeps of pale wash behind anything quick
  rig.sweep = still ? [] : (rig.sweep || []).filter((s) => (s.age += dt) < 0.3)
  if (dt > 0) {
    for (const s of rig.sweep) s.x -= pace * dt * sy
    rig.sweep.push({ age: 0, x: 0, at: rig.ends, v: [...rig.v] })
  }
  if (o.wash > 0) {
    ctx.strokeStyle = ink
    ctx.lineCap = 'butt'
    for (let i = 1; i < rig.sweep.length; i++) {
      const a = rig.sweep[i - 1]
      const b = rig.sweep[i]
      for (let e = 0; e < 4; e++) {
        const k = clamp((b.v[e] - 90) / 200) * (1 - b.age / 0.3)
        if (k <= 0.02) continue
        for (const s of [-3, -0.6, 2.4]) {
          ctx.globalAlpha = clamp(0.2 * k * o.wash)
          ctx.lineWidth = 2.2 * k + 0.3
          ctx.beginPath()
          ctx.moveTo(a.at[e][0] + a.x, a.at[e][1] + s)
          ctx.lineTo(b.at[e][0] + b.x, b.at[e][1] + s)
          ctx.stroke()
        }
      }
    }
    ctx.globalAlpha = 1
    ctx.lineCap = 'round'
  }

  // ---- the scarf: hangs and stirs at rest, streams out behind at a run
  const blow = clamp(pace / 130)
  const aim = Math.PI / 2 + (abs(sy) > 0.25 ? sy : 0.55) * mix(0.5, 1.5, blow) // from straight down to nearly level
  const scarf = [[neck[0] - 3 * sy, neck[1] - 3]]
  for (let i = 1; i < 10; i++) {
    const a = aim + sin(o.clock * mix(2.6, 9, blow) - i * 0.75) * mix(0.16, 0.42, blow) * (i / 9 + 0.15)
    const q = scarf[i - 1]
    scarf.push([q[0] + cos(a) * 5.4, min(o.floor - 3, q[1] + sin(a) * 5.4)])
  }
  brush(scarf, 5, 8.5, 70, { paint: o.accentColor, dry: 0.7 })
  brush(scarf.slice(0, 7).map((q, i) => [q[0] + i * 0.4, q[1] + i * 1.7]), 4, 6, 74, { paint: o.accentColor, dry: 0.8, alpha: 0.85 })

  // ---- the figure
  const far = (i) => ((i ? 1 : -1) * sy > 0.3 ? 0.62 : 1) // far limbs are painted with thinner ink
  const swell = (i) => 1 + min(0.5, rig.v[i] * 0.0011) * o.swell
  const leg = (i) => {
    const [h, k, a] = legs[i]
    const t = toes[i]
    const s = swell(2 + i)
    const w = [a[0], a[1] + 0.5]
    brush([h, k, w], 12.5 * s, 7 * s, 20 + i * 10, { alpha: far(i), dry: 0.35 + rig.v[2 + i] * 0.0015 })
    brush([w, [t[0], t[1] + 2]], 8 * s, 6.5, 24 + i * 10, { alpha: far(i), dry: 0 })
  }
  const arm = (i) => {
    const [s0, e, w] = arms[i]
    const s = swell(i)
    const l = hypot(w[0] - e[0], w[1] - e[1]) || 1
    const hand = [w[0] + ((w[0] - e[0]) / l) * 4, w[1] + ((w[1] - e[1]) / l) * 4]
    brush([s0, e, hand], 9.5 * s, 6.4 * s, 40 + i * 10, { alpha: far(i), dry: 0.35 + rig.v[i] * 0.0015 })
    // a wrap round the wrist
    const n = [-(w[1] - e[1]) / l, (w[0] - e[0]) / l]
    for (const f of [0.66, 0.8]) {
      ctx.strokeStyle = o.paperColor
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(mix(e[0], w[0], f) - n[0] * 3.6, mix(e[1], w[1], f) - n[1] * 3.6)
      ctx.lineTo(mix(e[0], w[0], f + 0.05) + n[0] * 3.6, mix(e[1], w[1], f + 0.05) + n[1] * 3.6)
      ctx.stroke()
    }
  }
  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2
  order.filter(behind).forEach(arm)
  // a sword slung across the back
  const back = -6 * sy
  brush([[neck[0] + back + 13 * (cy || 0.2) + 2, neck[1] - 13], [mix(neck[0], hip[0], 0.8) + back - 12 * cy - 5 * sy, mix(neck[1], hip[1], 0.8)]], 3, 3.6, 60, { dry: 0.2 })
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)
  const wide = mix(1, 0.8, abs(sy))
  brush([[neck[0], neck[1] + 3], [mix(neck[0], hip[0], 0.5) - 1.5 * sy, mix(neck[1], hip[1], 0.5)], [mix(neck[0], hip[0], 0.95), mix(neck[1], hip[1], 0.95)]], 22 * wide, 17 * wide, 3, { dry: 0.45 })
  // the sash
  const sash = [mix(neck[0], hip[0], 0.78), mix(neck[1], hip[1], 0.78)]
  const tl = hypot(hip[0] - neck[0], hip[1] - neck[1]) || 1
  const across = [-(hip[1] - neck[1]) / tl, (hip[0] - neck[0]) / tl]
  brush([[sash[0] + across[0] * 9 * wide, sash[1] + across[1] * 9 * wide], [sash[0] - across[0] * 9 * wide, sash[1] - across[1] * 9 * wide]], 5, 4.6, 65, { paint: o.accentColor, dry: 0.3 })
  if (p.split >= 0.5) legOrder.forEach(leg)

  // the scarf goes once round the neck
  brush([[neck[0] - 8 * wide, neck[1] - 3], [neck[0] + 1.5 * sy, neck[1] - 1], [neck[0] + 8 * wide, neck[1] - 3]], 7, 6.5, 68, { paint: o.accentColor, dry: 0.4 })

  // ---- the head: one round dab, a slit of skin, and the eyes
  const nod = ((p.lean + p.head) * (p.lean > 50 ? 0.35 : 0.75) * sy + p.side) * RAD
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate(nod)
  ctx.fillStyle = ink
  ctx.beginPath()
  for (let n = 0; n < 40; n++) {
    const a = (n / 40) * TAU
    const r = 13.2 + rough(8, n) * 1.1
    ctx.lineTo(cos(a) * r, sin(a) * r * 1.03)
  }
  ctx.fill()
  const fx = 5 * sy
  const sw = mix(9, 6.4, abs(sy))
  ctx.fillStyle = o.skinColor
  ctx.beginPath()
  ctx.ellipse(fx, -1.2, sw, 3.5, 0, 0, TAU)
  ctx.fill()
  const shut = o.name === 'meditate' || (!still && o.clock % 4.1 > 3.93)
  const fierce = { run: 1, 'push-up': 1, squat: 1, work: 0.6, think: 0.5, jump: 0.5 }[o.name] || 0
  rig.fierce = mix(rig.fierce ?? fierce, fierce, still ? 1 : 1 - Math.exp(-dt * 8))
  ctx.strokeStyle = ctx.fillStyle = '#17151a'
  for (const s of [-1, 1]) {
    const x = fx + s * sw * 0.48
    ctx.lineWidth = 1.3
    ctx.beginPath()
    if (shut) {
      ctx.moveTo(x - 2, -1)
      ctx.quadraticCurveTo(x, 0.4, x + 2, -1)
      ctx.stroke()
    } else {
      ctx.ellipse(x + 0.6 * sy, -0.8, 1.25, 1.9, 0, 0, TAU)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(x - 2.4, -3.6 + s * rig.fierce * 1.1)
    ctx.lineTo(x + 2.4, -3.6 - s * rig.fierce * 1.1)
    ctx.stroke()
  }
  brush([[-12.6, -6.4], [0, -8 + cy], [12.6, -6.4]], 4, 3.6, 80, { paint: o.accentColor, dry: 0.3 })
  ctx.restore()
  order.filter((i) => !behind(i)).forEach(arm)

  // ---- spatter, when a foot comes down hard
  rig.drops = still ? [] : (rig.drops || []).filter((d) => (d.age += dt) < 1.5)
  const down = [0, 1].map((i) => o.floor - legs[i][2][1] < 8.5)
  if (dt > 0 && rig.down)
    down.forEach((d, i) => {
      if (!d || rig.down[i]) return
      const hard = { jump: 12, celebrate: 8, run: 5, walk: 1, dance: 2 }[o.name] || 0
      const seed = o.clock * 13 + i
      for (let n = 0; n < hard; n++) rig.drops.push({ x: legs[i][2][0], y: o.floor - 2, vx: (rough(seed, n) - 0.5) * 120 - pace * 0.4 * sy, vy: -30 - rough(seed, n + 20) * 95, r: 0.6 + rough(seed, n + 40) ** 2 * 2.6, age: 0 })
    })
  rig.down = down
  ctx.fillStyle = ink
  for (const d of rig.drops) {
    if (d.y < o.floor + 3) {
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.vy += 420 * dt
    }
    const landed = d.y >= o.floor + 3
    ctx.globalAlpha = clamp((1.5 - d.age) * 1.3) * clamp(o.spatter)
    ctx.beginPath()
    ctx.ellipse(d.x, min(d.y, o.floor + 3), d.r * (landed ? 1.8 : 1), d.r * (landed ? 0.5 : 1), 0, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  scenery(ctx, p, { ...o, shadow: false }, proj, [])

  // ---- behind it all: one stroke of ground, and the sun
  ctx.globalCompositeOperation = 'destination-over'
  if (o.ground) {
    ctx.strokeStyle = ink
    for (let n = 0; n < 7; n++) {
      ctx.globalAlpha = 0.14 + 0.16 * rough(90, n)
      ctx.lineWidth = 0.5 + rough(91, n) * 1.3
      ctx.beginPath()
      ctx.moveTo(22 + rough(92, n) * 26, o.floor + 2 + n * 0.75)
      ctx.quadraticCurveTo(o.W / 2, o.floor + 3.4 + n * 0.6, o.W - 20 - rough(93, n) * 60, o.floor + 1.6 + n * 0.8)
      ctx.stroke()
    }
  }
  if (o.sun) {
    ctx.globalAlpha = 0.9
    ctx.fillStyle = o.sunColor
    ctx.beginPath()
    for (let n = 0; n < 120; n++) {
      const a = (n / 120) * TAU
      const r = 33 + rough(95, n) * 0.6
      ctx.lineTo(o.W * 0.73 + cos(a) * r, 62 + sin(a) * r)
    }
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

export default function InkNinja({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the ink: 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#17151c',
  colorB = '#2b2740',
  colorC = '#4a3350',
  accentColor = '#c8322b', // scarf, sash and headband
  sunColor = '#ecb09a',
  skinColor = '#eec39c',
  paperColor = '#f4ecdb',
  propColor = '#8d8278',
  swell = 1, // how much a fast stroke thickens
  dry = 1, // how soon the brush runs dry
  wash = 1, // the pale sweep behind quick hands and feet
  spatter = 1,
  sun = true,
  ground = true,
  speed = 1,
  size = 350,
  label = true,
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, accentColor, sunColor, skinColor, paperColor, propColor, swell, dry, wash, spatter, sun, ground }
  return <FigureStage {...{ activity, layout, speed, size, label, look, onChange }} background={paperColor} color={accentColor} draw={draw} dims={DIMS} />
}
