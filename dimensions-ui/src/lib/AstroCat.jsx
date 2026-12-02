import { FigureStage, clamp, ease, mix, paintOf, scenery, skeleton, thrifty } from './AgentFigure.jsx'
import { FACE } from './StickAgent.jsx'

// A cat in a spacesuit, in the flat colours and grain of an old space poster,
// that acts out what an agent is doing. The bubble helmet carries reflections
// that slide as the head turns, steps and jumps float in low gravity, the tail
// has its own sleeve, and there is a moon underfoot and a ringed planet behind.
// It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, abs, hypot, atan2, max, min } = Math

// less gravity: higher, slower arcs, and a drift when it is doing nothing much
function tweak(name, p, t) {
  if (name === 'jump') p.lift *= 1.35
  else if (name === 'celebrate') p.lift = p.lift * 1.5 + 2
  else if (name === 'run') p.lift = p.lift * 2 + 2
  else if (name === 'walk') p.lift += 3.5 * abs(sin(t * TAU * 0.9)) ** 2
  else if (name === 'idle') p.lift += 3 + 2 * sin(t * 1.4)
  if (name === 'push-up') p.shift -= 14
}
const DIMS = { tweak, arm: 21, neck: 27, headR: 25, shoulderX: 11, hipX: 7, armOut: 10, foot: 9, footDrop: 14, W: 246, floor: 214 }
const rough = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// the grain of cheap poster ink, drawn once for the page
let speck
function grain() {
  if (speck) return speck
  speck = Object.assign(document.createElement('canvas'), { width: 160, height: 160 })
  const c = speck.getContext('2d')
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = rough(5, i) > 0.5 ? `rgba(255,244,220,${0.1 + 0.2 * rough(3, i)})` : `rgba(20,10,40,${0.1 + 0.24 * rough(3, i)})`
    c.fillRect(Math.floor(rough(1, i) * 160), Math.floor(rough(2, i) * 160), 1, 1)
  }
  return speck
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
  const suit = paintOf(ctx, { ...o, floor: hip[1] + 50, tall: 110 })
  const rig = o.rig
  const still = o.dt > 1
  const t = o.clock
  ctx.lineCap = ctx.lineJoin = 'round'

  // ---- flat shapes in two tones: the colour, and a crescent of shade
  const trace = (list, grow = 0, dx = 0, dy = 0) => {
    ctx.beginPath()
    for (const [x, y, r] of list) {
      const R = max(0.1, r + grow)
      ctx.moveTo(x + dx + R, y + dy)
      ctx.arc(x + dx, y + dy, R, 0, TAU)
    }
  }
  const shape = (list, color, { shade = 1, by = 3, dim = 0 } = {}) => {
    if (o.small) {
      trace(list)
      ctx.fillStyle = color
      return ctx.fill()
    }
    ctx.save()
    trace(list)
    ctx.fillStyle = color
    ctx.fill()
    ctx.clip()
    // shade everything, then put the colour back, moved towards the light
    ctx.fillStyle = o.shadeColor
    ctx.globalAlpha = 0.42 * shade
    trace(list)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = color
    trace(list, 0, -by, -by * 0.6)
    ctx.fill()
    if (dim) {
      ctx.globalAlpha = dim
      ctx.fillStyle = o.shadeColor
      trace(list)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }
  const chain = (pts, radii) => {
    const out = []
    for (let n = 0; n < pts.length - 1; n++) {
      const [a, b] = [pts[n], pts[n + 1]]
      const steps = max(2, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / (o.small ? 3.5 : 1.5)))
      for (let k = n ? 1 : 0; k <= steps; k++) out.push([mix(a[0], b[0], k / steps), mix(a[1], b[1], k / steps), mix(radii[n], radii[n + 1], k / steps)])
    }
    return out
  }
  // a ring round a limb: the joints of the suit
  const cuff = (a, b, f, r, color = o.trimColor, w = 2.6) => {
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const c = [mix(a[0], b[0], f), mix(a[1], b[1], f)]
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.moveTo(c[0] + n[0] * r, c[1] + n[1] * r)
    ctx.lineTo(c[0] - n[0] * r, c[1] - n[1] * r)
    ctx.stroke()
    ctx.lineCap = 'round'
  }

  const far = (i) => ((i ? 1 : -1) * sy > 0.3 ? 0.3 : 0)
  const leg = (i) => {
    const [h, k, a] = legs[i]
    const q = toes[i]
    shape(chain([h, k, a], [7.6, 7, 6.4]), suit, { dim: far(i) })
    cuff(h, k, 0.94, 6.9)
    shape(chain([[a[0], a[1] - 3], [a[0], a[1]], [q[0], q[1] + 0.5]], [6.4, 6.2, 5.8]), o.trimColor, { dim: far(i) })
    ctx.strokeStyle = o.shadeColor
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(a[0] - 4, a[1] + 5.6)
    ctx.lineTo(q[0] + 4 * (q[0] >= a[0] ? 1 : -1), q[1] + 5.6)
    ctx.stroke()
  }
  const arm = (i) => {
    const [s, e, w] = arms[i]
    const down = clamp((w[1] - (o.floor - 14)) / 8) * clamp((p.lean - 40) / 20)
    let a = atan2(w[1] - e[1], w[0] - e[0])
    if (down) a = mix(a, 0, down)
    shape([[w[0] + cos(a) * 3, w[1] + sin(a) * 3, 5.6], [w[0] + cos(a) * 3.5 + sin(a) * 4, w[1] + sin(a) * 3.5 - cos(a) * 4, 2.8]], o.trimColor, { dim: far(i) })
    shape(chain([s, e, w], [6.8, 6, 5.4]), suit, { dim: far(i) })
    cuff(s, e, 0.9, 6)
    cuff(e, w, 0.92, 5.5, o.accentColor)
  }

  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const order = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const behind = (i) => depth(arms[i]) < neck[2] - 2

  // ---- the tail in its sleeve, curling slowly
  const pts = [[hip[0] - 7 * sy, hip[1] - 3]]
  let dir = mix(Math.PI / 2 - 1.2, Math.PI / 2 + sy * 0.95, abs(sy))
  for (let n = 0; n < 8; n++) {
    const q = pts[n]
    dir += (sy >= 0 ? 1 : -1) * (0.08 + n * 0.055) + sin(t * 2 - n * 0.6) * 0.09
    pts.push([q[0] + cos(dir) * 6.4, min(q[1] + sin(dir) * 6.4, o.floor - 4)])
  }
  const tail = () => {
    shape(chain(pts, [5, 4.8, 4.6, 4.5, 4.4, 4.3, 4.2, 4.2, 4.6]), suit, { by: 2 })
    for (const n of [2, 4, 6]) cuff(pts[n], pts[n + 1], 0.5, 4.3, o.trimColor, 2)
  }
  // ---- the pack, with a blinking light
  const pack = [mix(neck[0], hip[0], 0.36) - 12.5 * sy, mix(neck[1], hip[1], 0.36)]
  const backpack = () => {
    shape(chain([[pack[0], pack[1] - 7], [pack[0], pack[1] + 11]], [mix(13.5, 7, abs(sy)), mix(13.5, 7, abs(sy))]), o.trimColor)
    ctx.fillStyle = o.accentColor
    ctx.globalAlpha = still || t % 1.3 < 0.65 ? 1 : 0.3
    ctx.beginPath()
    ctx.arc(pack[0] - 2 * sy, pack[1] - 11, 2, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 1
  }

  tail()
  backpack()
  order.filter(behind).forEach(arm)
  const legOrder = sy > 0.2 ? [1, 0] : [0, 1]
  if (p.split < 0.5) legOrder.forEach(leg)
  const wide = mix(1, 0.84, abs(sy))
  shape(chain([[neck[0], neck[1] + 3], [mix(neck[0], hip[0], 0.88), mix(neck[1], hip[1], 0.88)]], [12.5 * wide, 13.6 * wide]), suit, { by: 4 })
  cuff(neck, hip, 0.86, 13.4 * wide)
  // the panel on the chest: two buttons, a dial, and a hose round to the pack
  const mid = [mix(neck[0], hip[0], 0.46) + 6.5 * sy, mix(neck[1], hip[1], 0.46)]
  const lean = atan2(hip[1] - neck[1], hip[0] - neck[0]) - Math.PI / 2
  ctx.strokeStyle = o.accentColor
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(mid[0] - 4 * sy, mid[1] + 3)
  ctx.quadraticCurveTo(mix(mid[0], pack[0], 0.5), mid[1] + 15, mix(mid[0], pack[0], 0.82) - 8 * cy, mid[1] + 5)
  ctx.stroke()
  ctx.save()
  ctx.translate(mid[0], mid[1])
  ctx.rotate(lean)
  ctx.scale(mix(1, 0.62, abs(sy)), 1)
  ctx.fillStyle = o.trimColor
  ctx.beginPath()
  ctx.roundRect(-7.5, -5.5, 15, 11, 2.4)
  ctx.fill()
  ;[o.accentColor, o.colorA, o.shadeColor].forEach((c, n) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(-4.4 + n * 4.4, -1.6, 1.5, 0, TAU)
    ctx.fill()
  })
  ctx.fillStyle = o.shadeColor
  ctx.fillRect(-5, 1.8, 10 * (still ? 0.7 : 0.45 + 0.5 * abs(sin(t * 1.7))), 1.7)
  ctx.restore()
  if (p.split >= 0.5) legOrder.forEach(leg)
  order.filter((i) => !behind(i) && hypot(arms[i][2][0] - head[0], arms[i][2][1] - head[1]) > 32).forEach(arm)

  // ---- the helmet: a collar, the glass behind, the cat, the glass in front
  const nod = ((p.lean + p.head) * (p.lean > 50 ? 0.3 : 0.65) * sy + p.side) * RAD
  const R = 24
  ctx.save()
  ctx.translate(head[0], head[1])
  ctx.rotate(nod)
  ctx.fillStyle = o.trimColor
  ctx.beginPath()
  ctx.ellipse(0, 20, 14.5, 6.5, 0, 0, TAU)
  ctx.fill()
  ctx.globalAlpha = 0.3
  ctx.fillStyle = o.glassColor
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.fill()
  ctx.globalAlpha = 1

  const want = FACE[o.name] || FACE.idle
  const f = (rig.face = rig.face || [...want])
  want.forEach((v, n) => (f[n] += (v - f[n]) * (1 - Math.exp(-o.dt * 8))))
  let [smile, open, , tilt, lid] = f
  if (o.name === 'talk') open *= 0.35 + 0.7 * abs(sin(t * 7))
  if (!still && t % 4.4 > 4.2) lid = 1
  const fx = 6 * sy
  const sq = mix(1, 0.72, abs(sy))
  // ears, then the head over their roots
  for (const s of [-1, 1]) {
    const x = s * 9.5 * mix(1, 0.5, abs(sy)) - 2 * sy
    const flick = !still && sin(t * 1.9 + s) > 0.96 ? 2 : 0
    for (const [k, c] of [[1, o.furColor], [0.52, o.noseColor]]) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.moveTo(x - 5.6 * k, -7)
      ctx.lineTo(x + s * (2.5 + flick), -10 - 9.5 * k)
      ctx.lineTo(x + 5.6 * k, -7)
      ctx.closePath()
      ctx.fill()
    }
  }
  shape([[0, 2, 14.2], [-4, 4, 12.4], [4, 4, 12.4]], o.furColor, { by: 2.5, shade: 0.7 })
  // forehead stripes and a pale muzzle
  ctx.strokeStyle = o.shadeColor
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 1.8
  for (const s of [-1, 0, 1]) {
    ctx.beginPath()
    ctx.moveTo(fx * 0.7 + s * 4 * sq, -10.6 + abs(s))
    ctx.lineTo(fx * 0.8 + s * 3.2 * sq, -6.4 + abs(s) * 0.5)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = o.muzzleColor
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(fx * 1.25 + s * 2.9 * sq, 8, 4.1 * sq, 3.5, 0, 0, TAU)
    ctx.fill()
  }
  for (const s of [-1, 1]) {
    const x = fx + s * 6.4 * sq
    ctx.strokeStyle = o.inkColor
    ctx.lineWidth = 1.5
    if (lid > 0.6) {
      ctx.beginPath()
      ctx.moveTo(x - 3.2 * sq, 1.5)
      ctx.quadraticCurveTo(x, 4, x + 3.2 * sq, 1.5)
      ctx.stroke()
    } else {
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(x, 1.4, 3.4 * sq, 3.9 * (1 - lid * 0.8), 0, 0, TAU)
      ctx.clip()
      ctx.fillStyle = o.eyeColor
      ctx.fillRect(x - 5, -4, 10, 11)
      ctx.fillStyle = o.inkColor
      ctx.beginPath()
      ctx.ellipse(x + 0.7 * sy, 1.4, (1.1 + open * 0.8) * sq, 3.5, 0, 0, TAU)
      ctx.fill()
      // a lid across the top gives it a mood
      ctx.fillStyle = o.furColor
      ctx.beginPath()
      ctx.moveTo(x - 5, -5)
      ctx.lineTo(x + 5, -5)
      ctx.lineTo(x + 5, -1.7 + max(0, -tilt) * -s * 4 + s * max(0, tilt) * 1.5)
      ctx.lineTo(x - 5, -1.7 + max(0, -tilt) * s * 4 - s * max(0, tilt) * 1.5)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(x - 1, 0, 0.9, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    // whiskers
    ctx.strokeStyle = o.muzzleColor
    ctx.lineWidth = 0.7
    for (const n of [-1, 0, 1]) {
      ctx.beginPath()
      ctx.moveTo(fx * 1.25 + s * 5.5 * sq, 8 + n * 1.1)
      ctx.lineTo(fx * 1.1 + s * 14.5 * mix(1, 0.8, abs(sy)), 7.4 + n * 3.2)
      ctx.stroke()
    }
  }
  const nx = fx * 1.35
  ctx.strokeStyle = o.inkColor
  ctx.lineWidth = 1.2
  if (open > 0.1) {
    ctx.fillStyle = '#7c2440'
    ctx.beginPath()
    ctx.ellipse(nx, 10.2, 2.8 * sq, 3.4 * open, 0, 0, Math.PI)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(nx - 3.6 * sq, 9.6 - smile * 0.8)
  ctx.quadraticCurveTo(nx - 1.6 * sq, 10.4 + smile * 1.2, nx, 8)
  ctx.quadraticCurveTo(nx + 1.6 * sq, 10.4 + smile * 1.2, nx + 3.6 * sq, 9.6 - smile * 0.8)
  ctx.stroke()
  ctx.fillStyle = o.noseColor
  ctx.beginPath()
  ctx.moveTo(nx - 2 * sq, 5.6)
  ctx.lineTo(nx + 2 * sq, 5.6)
  ctx.lineTo(nx, 8)
  ctx.fill()

  // the glass: a rim, and reflections that slide the other way as it turns
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.clip()
  ctx.globalAlpha = 0.2
  ctx.fillStyle = o.glassColor
  ctx.fillRect(-R, -R, R * 2, R * 2)
  const slide = -sy * 4 + sin(t * 0.7) * 1.2
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.85
  ctx.lineWidth = 3.4
  ctx.beginPath()
  ctx.arc(slide * 0.4, 0, R - 5, 3.5, 4.25)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(slide * 0.4, 0, R - 5, 4.42, 4.56)
  ctx.stroke()
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(0, 0, R - 4.5, 0.2, 1.1)
  ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = o.glassColor
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.stroke()
  ctx.fillStyle = o.accentColor
  ctx.beginPath()
  ctx.ellipse(0, 22.5, 13, 3.2, 0, 0, TAU)
  ctx.fill()
  ctx.restore()
  order.filter((i) => !behind(i) && hypot(arms[i][2][0] - head[0], arms[i][2][1] - head[1]) <= 32).forEach(arm)

  scenery(ctx, p, o, proj, [...legs.flat(), ...toes])

  // ---- the poster behind: moon, planet, stars, sky (nearest first, each going in behind)
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  if (o.poster) {
    const W = o.W
    for (const [x, y, r] of [[38, 14, 10], [186, 18, 13], [120, 25, 8], [78, 27, 5]]) {
      ctx.fillStyle = o.shadeColor
      ctx.globalAlpha = 0.28
      ctx.beginPath()
      ctx.ellipse(x, o.floor + y - 6, r, r * 0.3, 0, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = o.moonColor
    ctx.beginPath()
    ctx.ellipse(W / 2, o.floor + 98, W * 0.95, 98, 0, 0, TAU)
    ctx.fill()
    // a ringed planet: front of the ring, the ball, the back of the ring
    const ring = (a, b) => {
      ctx.strokeStyle = o.accentColor
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.ellipse(W * 0.79, 46, 32, 8, -0.35, a, b)
      ctx.stroke()
    }
    ring(0, Math.PI)
    const g = ctx.createLinearGradient(W * 0.79 - 18, 28, W * 0.79 + 18, 64)
    g.addColorStop(0, o.colorA)
    g.addColorStop(1, o.colorC)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(W * 0.79, 46, 18, 0, TAU)
    ctx.fill()
    ring(Math.PI, TAU)
    ctx.fillStyle = '#fff6dc'
    for (let n = 0; n < (o.small ? 14 : 34); n++) {
      ctx.globalAlpha = 0.45 + 0.5 * sin((still ? 0 : t) * (1 + rough(8, n) * 2) + n * 2) ** 2
      const x = rough(6, n) * W
      const y = rough(7, n) * (o.floor - 14)
      const r = 0.5 + rough(9, n) ** 3 * 1.9
      ctx.beginPath()
      for (let k = 0; k < 8; k++) ctx.lineTo(x + cos((k / 8) * TAU) * r * (k % 2 ? 0.35 : 1.4), y + sin((k / 8) * TAU) * r * (k % 2 ? 0.35 : 1.4))
      ctx.fill()
    }
    ctx.globalAlpha = 1
    const sky = ctx.createLinearGradient(0, 0, 0, o.floor)
    sky.addColorStop(0, o.skyColor)
    sky.addColorStop(1, o.duskColor)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, W)
  }
  // the grain lies over everything that has been printed
  ctx.globalCompositeOperation = 'source-atop'
  ctx.globalAlpha = clamp(o.grain)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = ctx.createPattern(grain(), 'repeat')
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}

const tile = thrifty(draw, 12)

export default function AstroCat({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the suit: 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#ffd9a0',
  colorB = '#f2885a',
  colorC = '#cf4a5c',
  trimColor = '#f7ecd6', // boots, gloves, pack and rings
  accentColor = '#3fb8ae',
  furColor = '#8d93a8',
  muzzleColor = '#f4ede2',
  noseColor = '#e88a8f',
  eyeColor = '#ffe27a',
  glassColor = '#bfe8ee',
  inkColor = '#221a38',
  shadeColor = '#3a2358',
  skyColor = '#1c1a44',
  duskColor = '#6a3468',
  moonColor = '#d9b98c',
  propColor = '#c9a57c',
  poster = true, // the sky, the planet and the moon
  grain: ink = 0.7,
  speed = 1,
  size = 360,
  shadow = true,
  label = true,
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, trimColor, accentColor, furColor, muzzleColor, noseColor, eyeColor, glassColor, inkColor, shadeColor, skyColor, duskColor, moonColor, propColor, poster, grain: ink, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, look, onChange }} background={poster ? skyColor : 'transparent'} color={poster ? trimColor : colorC} draw={tile} dims={DIMS} />
}
