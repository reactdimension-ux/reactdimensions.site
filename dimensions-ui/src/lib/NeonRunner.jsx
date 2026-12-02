import { FigureStage, clamp, ease, mix, paintOf, scenery, skeleton } from './AgentFigure.jsx'

// A figure bent out of neon tube that acts out what an agent is doing. The
// glow is built from wide faint strokes under a bright core, the tube stutters
// as it warms up, and the hands and feet leave trails of light that stream
// back when it walks or runs. It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const { sin, cos, abs, min, hypot } = Math
const DIMS = { arm: 22, neck: 25, headR: 13, shoulderX: 12, hipX: 5.5, armOut: 3, foot: 9, footDrop: 14, W: 220, floor: 200 }
const PACE = { walk: 60, run: 170 } // how fast the ground goes by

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
  const torso = raw.torso.map(flat)
  const head = flat(raw.head[0])
  const color = paintOf(ctx, { ...o, tall: 150 })
  const rig = o.rig
  const still = o.dt > 1

  // ---- the supply: a stutter as it strikes, then steady with the odd buzz
  rig.lit = (rig.lit || 0) + (still ? 9 : o.dt)
  let power = 1
  if (o.flicker && rig.lit < 1.2) power = rig.lit < 0.12 ? 0.1 : sin(rig.lit * 47) * sin(rig.lit * 23) > 0.15 - rig.lit * 0.6 ? 1 : 0.2
  const buzz = o.flicker && !still && o.clock % 5.3 > 5.05 && sin(o.clock * 90) > 0 ? 0.35 : 1

  ctx.lineCap = ctx.lineJoin = 'round'
  const W = o.tube
  const glow = (trace, level = 1, width = W, paint = color) => {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = paint
    for (const [k, a] of [[8, 0.022], [6.8, 0.026], [5.7, 0.032], [4.7, 0.04], [3.8, 0.052], [3, 0.07], [2.3, 0.1], [1.7, 0.16]]) {
      ctx.globalAlpha = min(1, a * o.glow * level * power)
      ctx.lineWidth = width * k
      trace()
      ctx.stroke()
    }
    ctx.restore()
    // the glass, then the light inside it
    ctx.strokeStyle = paint
    ctx.globalAlpha = mix(0.18, 1, level * power)
    ctx.lineWidth = width
    trace()
    ctx.stroke()
    ctx.strokeStyle = '#ffffff'
    ctx.globalAlpha = 0.82 * level * power
    ctx.lineWidth = width * 0.36
    trace()
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  // tube does not fold: every joint is a bend
  const bent = (pts, r = 7) => () => {
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]]
      const ka = min(0.45, r / (hypot(a[0] - b[0], a[1] - b[1]) || 1))
      const kc = min(0.45, r / (hypot(c[0] - b[0], c[1] - b[1]) || 1))
      ctx.lineTo(mix(b[0], a[0], ka), mix(b[1], a[1], ka))
      ctx.quadraticCurveTo(b[0], b[1], mix(b[0], c[0], kc), mix(b[1], c[1], kc))
    }
    const e = pts[pts.length - 1]
    ctx.lineTo(e[0], e[1])
  }

  // ---- trails of light, carried back as the ground goes by
  rig.v = mix(rig.v || 0, PACE[o.name] || 0, still ? 1 : 1 - Math.exp(-o.dt * 4))
  rig.dist = (rig.dist || 0) + (still ? 0 : rig.v * o.dt)
  const ends = [arms[0][2], arms[1][2], ...toes.map((t) => [t[0], t[1] + 3.5])]
  rig.trail = still || !o.trail ? [] : rig.trail || []
  if (!still && o.trail && o.dt > 0) {
    for (const t of rig.trail) {
      t.age += o.dt
      t.x -= rig.v * o.dt * sy
    }
    rig.trail.push({ age: 0, x: 0, at: ends.map((q) => [q[0], q[1]]) })
    rig.trail = rig.trail.filter((t) => t.age < o.trail)
  }
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = color
  ctx.lineCap = 'butt' // round ends would overlap into beads
  for (let i = 1; i < rig.trail.length; i++) {
    const a = rig.trail[i - 1]
    const b = rig.trail[i]
    const k = (1 - b.age / o.trail) ** 1.6
    ctx.globalAlpha = 0.5 * k * power
    ctx.lineWidth = W * mix(0.3, 1.1, k)
    ctx.beginPath()
    for (let e = 0; e < 4; e++) {
      if (hypot(a.at[e][0] + a.x - b.at[e][0] - b.x, a.at[e][1] - b.at[e][1]) < 0.25) continue // a hand at rest leaves nothing
      ctx.moveTo(a.at[e][0] + a.x, a.at[e][1])
      ctx.lineTo(b.at[e][0] + b.x, b.at[e][1])
    }
    ctx.stroke()
  }
  ctx.restore()

  // ---- the figure, far side first and dimmer
  const far = (i) => mix(1, 0.42, ease(((i ? 1 : -1) * sy * 1.2 + 0) / 1))
  const order = sy >= 0 ? [1, 0] : [0, 1]
  const limbs = (i) => {
    const level = far(i) * (i ? buzz : 1)
    const [h, k, a] = legs[i]
    const t = toes[i]
    glow(bent([h, k, [a[0], a[1] + 3], [t[0], t[1] + 3.5]], 6), level)
    glow(bent(arms[i]), level)
  }
  limbs(order[0])

  // the body is one closed loop from the shoulders to the hips
  const [c1, c2, h1, h2] = torso
  const pad = 5.5 * abs(sy)
  const loop = [[c1[0] - pad, c1[1] + 1], [c2[0] + pad, c2[1] + 1], [h1[0] + pad * 0.7, h1[1]], [h2[0] - pad * 0.7, h2[1]]]
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  glow(() => {
    ctx.beginPath()
    const s = mid(loop[3], loop[0])
    ctx.moveTo(s[0], s[1])
    loop.forEach((q, i) => {
      const n = loop[(i + 1) % 4]
      const b = loop[(i + 3) % 4]
      const kb = min(0.45, 6 / (hypot(b[0] - q[0], b[1] - q[1]) || 1))
      const kn = min(0.45, 6 / (hypot(n[0] - q[0], n[1] - q[1]) || 1))
      ctx.lineTo(mix(q[0], b[0], kb), mix(q[1], b[1], kb))
      ctx.quadraticCurveTo(q[0], q[1], mix(q[0], n[0], kn), mix(q[1], n[1], kn))
    })
    ctx.closePath()
  }, 0.9)
  limbs(order[1])

  // the head: a ring with a visor that faces where it is going
  glow(() => {
    ctx.beginPath()
    ctx.arc(head[0], head[1], DIMS.headR, 0, Math.PI * 2)
  })
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.4 : 0.8)
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate((nod * sy + p.side) * RAD)
  const blink = o.name === 'meditate' || o.clock % 4 > 3.85 ? 0.25 : 1
  const vx = 5.5 * sy
  const vw = mix(6.5, 3.6, abs(sy))
  glow(
    () => {
      ctx.beginPath()
      ctx.moveTo(vx - vw, -1)
      ctx.quadraticCurveTo(vx, -1 + 1.6 * cy, vx + vw, -1)
    },
    blink,
    W * 0.8,
    o.visorColor,
  )
  ctx.restore()

  // ---- the chair and desk in plain tube, and the floor running past
  scenery(ctx, p, { ...o, shadow: false }, proj, [])
  if (o.shadow) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    const g = ctx.createLinearGradient(20, 0, o.W - 20, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, 'rgba(255,255,255,.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.strokeStyle = g
    ctx.lineWidth = 1.4
    ctx.setLineDash([16, 9])
    ctx.lineDashOffset = rig.dist * Math.sign(sy || 1)
    ctx.beginPath()
    ctx.moveTo(20, o.floor + 5)
    ctx.lineTo(o.W - 20, o.floor + 5)
    ctx.stroke()
    ctx.setLineDash([])
    // light pooled on the floor
    const lift = 1 / (1 + p.lift / 26)
    ctx.translate(head[0] * 0.2 + torso[2][0] * 0.8, o.floor + 7)
    ctx.scale(1, 0.14)
    const pool = ctx.createRadialGradient(0, 0, 2, 0, 0, 62)
    pool.addColorStop(0, o.colorC)
    pool.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = 0.55 * clamp(o.glow) * power * lift
    ctx.fillStyle = pool
    ctx.fillRect(-62, -62, 124, 124)
    ctx.restore()
  }
}

export default function NeonRunner({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#27e6ff',
  colorB = '#8a5bff',
  colorC = '#ff3fa4',
  visorColor = '#fff27a',
  propColor = '#4d4a78',
  tube = 3.6, // how thick the tube is
  glow = 1, // how strong the glow is
  trail = 0.35, // how long the light trails last, in seconds (0 for none)
  flicker = true,
  speed = 1,
  size = 340,
  shadow = true, // the floor line and the light pooled on it
  label = true,
  background = '#0b0818',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, visorColor, propColor, tube, glow, trail, flicker, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={colorA} draw={draw} dims={DIMS} />
}
