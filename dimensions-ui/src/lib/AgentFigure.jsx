import { useEffect, useRef, useState } from 'react'

// A pictogram person that acts out what an agent is doing. It is a jointed
// figure in 3D, drawn flat: every limb is a rounded bar with a thin gap where
// it passes in front of another, so it can turn from the front to a side
// profile and blend from any activity into the next. Sitting down is a real
// movement: the body leans, the feet stay put, then one leg crosses the other.
// The colour is a gradient laid over the whole silhouette.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, max, min, abs } = Math
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
export const mix = (a, b, k) => a + (b - a) * k
export const ease = (x) => {
  const k = clamp(x)
  return k * k * k * (k * (k * 6 - 15) + 10)
}
// a value through [time, value] keys, eased between them
const keys = (u, list) => {
  for (let i = 1; i < list.length; i++) if (u < list[i][0]) return mix(list[i - 1][1], list[i][1], ease((u - list[i - 1][0]) / (list[i][0] - list[i - 1][0])))
  return list[list.length - 1][1]
}

// ---------------------------------------------------------------- the body
const THIGH = 33
const SHIN = 33
const TORSO = 40
const ARM = 22 // upper arm and forearm alike
const NECK = 23
const HEAD_R = 12
const LEG_R = 6.2
const ARM_R = 5
const HIP_X = 6.7
const SHOULDER_X = 18.2
const SEAT = SHIN + LEG_R // hip height when sitting with the shins upright
const VIEW_W = 208 // the square the figure is drawn in, and the floor in it
const FLOOR = 194
// the build of this figure; other characters on the same moves bring their own
const BODY = { arm: ARM, neck: NECK, headR: HEAD_R, shoulderX: SHOULDER_X, hipX: HIP_X, armOut: 0, foot: 0, footDrop: LEG_R, W: VIEW_W, floor: FLOOR }

// ---------------------------------------------------------------- poses
// Angles are in degrees and absolute: `s` swings a bar forward from hanging
// straight down, `o` moves it out from the body. arm1/leg1 are on the side
// nearest the viewer in the side profile.
export const limb = (s = 0, o = 0, s2 = s, o2 = o) => ({ s, o, s2, o2 })
const pose = (p = {}) => ({
  yaw: 0, lean: 0, side: 0, head: 0, lift: 0, shift: 0, plant: 0, chair: 0, desk: 0, split: 0,
  arm1: limb(0, 3), arm2: limb(0, 3), leg1: limb(), leg2: limb(),
  ...p,
})
export const blend = (a, b, k) => {
  const out = {}
  for (const key in b) out[key] = typeof b[key] === 'object' ? blend(a[key], b[key], k) : mix(a[key], b[key], k)
  return out
}

const stride = (phase, { base, swing, flex0, flex }) => {
  const s = base + swing * sin(phase)
  return limb(s, 0, s - flex0 - flex * max(0, cos(phase + 0.35)) ** 1.3, 0)
}

// on the chair: k runs from standing to seated, c crosses the near leg over
function seated(k, c = 0, more = {}) {
  return pose({
    yaw: 72,
    plant: 1,
    shift: 14 * k,
    chair: clamp(k * 3),
    lean: 36 * sin(Math.PI * k) - 5 * k,
    arm1: limb(mix(-14 * sin(Math.PI * k), 24, k), 4, mix(0, 66, k), mix(3, -8, k)),
    arm2: limb(mix(-14 * sin(Math.PI * k), 24, k), 4, mix(0, 66, k), mix(3, -8, k)),
    // the knee lifts over the other before the shin swings across
    leg1: limb(90 * k + 19 * c + 12 * sin(Math.PI * c), -9 * c, 23 * c + 34 * sin(Math.PI * c), -14 * c),
    leg2: limb(90 * k, 0, 0, 0),
    ...more,
  })
}

const MOVES = {
  idle: (t) => {
    const b = sin(t * 1.9)
    return pose({ plant: 1, side: sin(t * 0.8) * 1.2, arm1: limb(0, 3.5 + b, 2, 3 + b), arm2: limb(0, 3.5 + b, 2, 3 + b), head: b * 1.5 })
  },
  walk: (t) => {
    const p = t * TAU * 0.9
    const g = { base: 2, swing: 25, flex0: 5, flex: 46 }
    const a = (ph) => limb(-25 * sin(ph), 2, -25 * sin(ph) + 17 - 9 * sin(ph), 0)
    return pose({ yaw: 90, lean: 3, leg1: stride(p, g), leg2: stride(p + Math.PI, g), arm1: a(p), arm2: a(p + Math.PI) })
  },
  run: (t) => {
    const p = t * TAU * 1.45
    const g = { base: 16, swing: 45, flex0: 18, flex: 84 }
    const a = (ph) => limb(-8 - 46 * sin(ph), 4, 84 - 40 * sin(ph), -6)
    return pose({ yaw: 90, lean: 15, head: -8, lift: 8 * sin(p) ** 2, leg1: stride(p, g), leg2: stride(p + Math.PI, g), arm1: a(p), arm2: a(p + Math.PI) })
  },
  jump: (t) => {
    const u = t % 2
    const c = keys(u, [[0, 0], [0.45, 1], [0.66, 0], [1.16, 0], [1.36, 0.75], [1.8, 0], [2, 0]])
    const air = clamp((u - 0.62) / 0.58)
    const tuck = sin(Math.PI * air)
    const arm = keys(u, [[0, 0], [0.45, -48], [0.75, 158], [1.1, 130], [1.5, 20], [1.85, 0], [2, 0]])
    const leg = limb(66 * c + 32 * tuck, 0, -40 * c - 44 * tuck, 0)
    return pose({ yaw: 70, plant: 1 - tuck * 0.2, lean: 34 * c, lift: 30 * 4 * air * (1 - air), leg1: leg, leg2: leg, arm1: limb(arm, 5), arm2: limb(arm, 5) })
  },
  wave: (t) => pose({ plant: 1, side: -2 + sin(t * 2) * 1.5, head: 2, arm2: limb(0, 112, 0, 168 + 24 * sin(t * 8)), arm1: limb(0, 4) }),
  talk: (t) => {
    const a = sin(t * 2.6)
    const b = sin(t * 3.4 + 1)
    return pose({ yaw: 34, plant: 1, lean: 2 + a, head: 3 * b, arm1: limb(12 + 8 * a, 12, 82 + 24 * a, 14 + 10 * b), arm2: limb(10 + 8 * b, 14, 74 + 26 * b, 20 + 12 * a) })
  },
  think: (t) => pose({ yaw: 32, plant: 1, lean: 2, head: 7 + 2 * sin(t * 1.3), side: sin(t * 0.9), arm1: limb(75, -15, 220 + 4 * sin(t * 3), -33), arm2: limb(8, 5, 80, -55) }),
  point: (t) => {
    const k = 3 * sin(t * 4)
    return pose({ yaw: 12, plant: 1, side: 2, arm2: limb(0, 88 + k, 0, 92 + k), arm1: limb(0, 42, 0, -38) })
  },
  sit: (t) => seated(ease(t / 1.5), 0, {}),
  'sit-crossed': (t) => {
    const p = seated(ease(t / 1.5), ease((t - 1.35) / 1.1))
    // settled: the crossed foot swings a little
    const still = ease((t - 2.4) / 0.8)
    p.leg1.s2 += 6 * sin(t * 2.4) * still
    p.head = 2 * sin(t * 1.1) * still
    return p
  },
  work: (t) => {
    const k = ease(t / 1.4)
    const d = ease((t - 0.9) / 0.8)
    const p = seated(k)
    p.desk = d
    p.shift = 2 * k
    p.lean += 8 * d
    p.head = 10 * d
    p.arm1 = blend(p.arm1, limb(16, 4, 84 + 5 * sin(t * 17), -6), d)
    p.arm2 = blend(p.arm2, limb(16, 4, 84 + 5 * sin(t * 13 + 2), -6), d)
    return p
  },
  meditate: (t) => {
    const k = ease(t / 1.8)
    const up = ease((t - 2) / 1.6)
    const leg = limb(114 * k, 36 * k, 52 * k, -62 * k)
    const arm = limb(4 * k, 3 + 21 * k, 60 * k, 3 - 3 * k) // hands on the knees
    return pose({ lean: 26 * sin(Math.PI * k), split: ease((k - 0.6) / 0.4), lift: up * (9 + 3 * sin(t * 1.7)), leg1: leg, leg2: leg, arm1: arm, arm2: arm })
  },
  dance: (t) => {
    const a = sin(t * 4.6)
    const bob = 0.5 - 0.5 * cos(t * 9.2)
    const up = (k) => limb(10, mix(38, 128, k), 10, mix(-30, 172, k))
    const leg = (k) => limb(26 * bob + 18 * k, 10, -22 * bob - 34 * k, 4)
    return pose({ yaw: 18 * a, side: 10 * a, head: -4, arm1: up(ease(0.5 - a / 2)), arm2: up(ease(0.5 + a / 2)), leg1: leg(max(0, a)), leg2: leg(max(0, -a)) })
  },
  celebrate: (t) => {
    const u = (t * 1.5) % 1
    const air = 4 * u * (1 - u)
    const arm = limb(0, 142 + 12 * sin(t * 12), 0, 158 + 16 * sin(t * 12))
    const leg = limb(16 * (1 - air), 10 * air, -14 * (1 - air), 14 * air)
    return pose({ lift: 20 * air, arm1: arm, arm2: arm, leg1: leg, leg2: leg })
  },
  squat: (t) => {
    const c = 0.5 - 0.5 * cos(t * 2.4)
    const leg = limb(94 * c, 3, -32 * c, 2)
    const arm = limb(88 * c, 3)
    return pose({ yaw: 74, plant: 1, shift: 6 * c, lean: 34 * c, head: -18 * c, leg1: leg, leg2: leg, arm1: arm, arm2: arm })
  },
  'push-up': (t, D) => {
    const h = mix(min(42, 2 * D.arm - 1.5), 17, 0.5 - 0.5 * cos(t * 3)) // shoulder above the hands
    const a = Math.asin((h + ARM_R - D.footDrop) / (TORSO + THIGH + SHIN)) / RAD
    const e = Math.acos(h / (2 * D.arm)) / RAD
    const leg = limb(a - 90)
    const arm = limb(-e, 4, e, 2)
    return pose({ yaw: 90, lean: 90 - a, head: -14, shift: 14, leg1: leg, leg2: leg, arm1: arm, arm2: arm })
  },
}

export const FIGURE_ACTIVITIES = ['auto', ...Object.keys(MOVES)]
export const FIGURE_COLOR_MODES = ['gradient', 'flow', 'diagonal', 'radial', 'solid']
export const FIGURE_VIEWS = ['auto', 'front', 'three-quarter', 'side']
const YAW = { front: 0, 'three-quarter': 42, side: 90 }
const LABEL = { idle: 'Ready', walk: 'On my way', run: 'Running', jump: 'Jumping', wave: 'Hello', talk: 'Explaining', think: 'Thinking', point: 'Look here', sit: 'Waiting', 'sit-crossed': 'Taking a break', work: 'Working', meditate: 'Recharging', dance: 'Dancing', celebrate: 'Done', squat: 'Warming up', 'push-up': 'Training' }
const CYCLE = ['wave', 'walk', 'run', 'think', 'work', 'celebrate', 'sit-crossed', 'meditate', 'dance']
const HOLD = { work: 5, 'sit-crossed': 6, meditate: 6 }

// ---------------------------------------------------------------- skeleton
const step = (p, len, s, o, side) => [p[0] + side * len * sin(o * RAD), p[1] - len * cos(o * RAD) * cos(s * RAD), p[2] + len * cos(o * RAD) * sin(s * RAD)]

export function skeleton(p, D = BODY) {
  const le = p.lean * RAD
  const si = p.side * RAD
  const up = [sin(si), cos(si) * cos(le), cos(si) * sin(le)]
  const across = [cos(si), -sin(si), 0]
  // a big head is held up when the body is down flat
  const hd = (p.lean + p.head - (D.foot ? 0.5 * max(0, p.lean - 40) : 0)) * RAD
  const at = (o, d, k) => [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k]
  const chest = at([0, 0, 0], up, TORSO)
  const head = at(chest, [sin(si), cos(si) * cos(hd), cos(si) * sin(hd)], D.neck)
  const arm = (a, side) => {
    // a raised arm takes its shoulder up and in with it
    const up1 = max(0, -cos(a.o * RAD) * cos(a.s * RAD))
    const s = at(at(chest, across, side * D.shoulderX * (1 - 0.25 * up1)), up, 2.2 * up1)
    const e = step(s, D.arm, a.s, a.o + D.armOut, side)
    return [s, e, step(e, D.arm, a.s2, a.o2, side)]
  }
  const leg = (l, side) => {
    const h = [side * D.hipX, 0, 0]
    const k = step(h, THIGH, l.s, l.o, side)
    return [h, k, step(k, SHIN, l.s2, l.o2, side)]
  }
  const b = {
    arms: [arm(p.arm1, -1), arm(p.arm2, 1)],
    legs: [leg(p.leg1, -1), leg(p.leg2, 1)],
    // the hips of the torso are the tops of the legs, so the two run into each other
    torso: [at(at(chest, up, -1.6), across, -6.5), at(at(chest, up, -1.6), across, 6.5), [D.hipX, 0, 0], [-D.hipX, 0, 0]],
    collar: [at(chest, across, -1), at(chest, across, 1)],
    head: [head],
    toes: [],
  }
  // whatever is lowest rests on the floor; a planted foot stays where it is
  let low = Infinity
  b.legs.flat().forEach((q) => (low = min(low, q[1] - LEG_R)))
  b.arms.flat().forEach((q) => (low = min(low, q[1] - ARM_R)))
  low = min(low, head[1] - D.headR)
  // Feet, for a figure that has them: flat on the floor, square to the shin off it.
  if (D.foot) {
    const ground = min(b.legs[0][2][1], b.legs[1][2][1])
    b.toes = b.legs.map((l, i) => {
      const a = l[2]
      const k = max(clamp((a[1] - ground) / 12), clamp((p.lean - 50) / 20))
      const t = mix(0, max(-90, i ? p.leg2.s2 : p.leg1.s2), k) * RAD
      const out = (i ? 1 : -1) * mix(0.4 * (1 - k * 0.6), -0.95, p.split) // folded, the feet tuck across
      return [a[0] + D.foot * out, a[1] + D.foot * sin(t), a[2] + D.foot * cos(t) * 0.92]
    })
    b.toes.forEach((q) => (low = min(low, q[1] - LEG_R * 0.8)))
    low = min(low, -7)
  }
  const dz = -b.legs[1][2][2] * p.plant + p.shift
  ;[...b.arms, ...b.legs, b.torso, b.collar, b.head, b.toes].forEach((list) =>
    list.forEach((q) => {
      q[1] += p.lift - low
      q[2] += dz
    }),
  )
  return b
}

// the outline round a set of circles [x, y, r], pulled tight
function wrap(circles) {
  const pts = []
  for (const [x, y, r] of circles) for (let i = 0; i < 40; i++) pts.push([x + r * cos((i / 40) * TAU), y + r * sin((i / 40) * TAU)])
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => {
    const h = []
    for (const q of list) {
      while (h.length > 1) {
        const [a, b] = h.slice(-2)
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break
        h.pop()
      }
      h.push(q)
    }
    return h.slice(0, -1)
  }
  return [...half(pts), ...half(pts.reverse())]
}

// ---------------------------------------------------------------- drawing
function draw(ctx, p, o) {
  const yaw = p.yaw * RAD
  const cy = cos(yaw)
  const sy = sin(yaw)
  // turned by yaw and seen from very slightly above: [x, y, depth]
  const proj = (q, tilt = 0.12) => {
    const z = -q[0] * sy + q[2] * cy
    return [o.W / 2 + q[0] * cy + q[2] * sy, o.floor - q[1] + z * tilt, z]
  }
  // the body itself is seen dead level, so its shoulders and hips line up from
  // the side; only folded legs are tilted, to lay the shins in front
  const flat = (q) => proj(q, 0.12 * p.split)
  const raw = skeleton(p)
  const arms = raw.arms.map((l) => l.map(flat))
  const legs = raw.legs.map((l) => l.map(flat))
  const torso = raw.torso.map(flat)
  const collar = raw.collar.map(flat)
  const head = flat(raw.head[0])
  const w = o.build

  const line = (pts, width) => {
    ctx.lineWidth = width
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.stroke()
  }
  const cut = (pts, width, k = 1) => {
    if (o.gap <= 0) return
    ctx.save()
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'destination-out'
    line(pts, width + o.gap * 2 * k)
    ctx.restore()
  }
  // A limb from its joint outwards. `root` ties it into the body, the gap only
  // opens a little way down it, and a far limb fades from the joint rather than
  // at it, so nothing shows a seam at the shoulder or the hip.
  const bar = (pts, width, far, root) => {
    const [j, k] = pts
    const down = (f) => [mix(j[0], k[0], f), mix(j[1], k[1], f)]
    for (let i = 1; i < 8; i++) cut([down(0.1 + i * 0.06), down(0.16 + i * 0.06)], width, i / 8)
    cut([down(0.6), ...pts.slice(1)], width)
    paint(pts, width, far, root)
  }
  const paint = (pts, width, far, root) => {
    const [j] = pts
    const alpha = 1 - o.depth * ease(-far / 14)
    if (alpha < 0.995) {
      const g = ctx.createRadialGradient(j[0], j[1], width * 0.45, j[0], j[1], width * 1.7)
      g.addColorStop(0, '#000')
      g.addColorStop(1, `rgba(0,0,0,${alpha})`)
      ctx.strokeStyle = g
    }
    line(root ? [root, ...pts] : pts, width)
    ctx.strokeStyle = '#000'
  }

  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = ctx.fillStyle = '#000'
  const LW = LEG_R * 2 * w
  const AW = ARM_R * 2 * w
  const depth = (l) => (l[1][2] + l[2][2]) / 2
  const mid = (torso[0][2] + torso[2][2]) / 2
  const armOrder = [0, 1].sort((a, b) => depth(arms[a]) - depth(arms[b]))
  const rootX = [-1, 1].map((side) => -side * sy * SHOULDER_X) // how near each side of the body is
  const behind = (i) => depth(arms[i]) < mid - 3

  armOrder.filter(behind).forEach((i) => bar(arms[i], AW, rootX[i], collar[i]))
  const legOrder = abs(sy) > 0.2 ? (sy > 0 ? [1, 0] : [0, 1]) : [1, 0]
  legOrder.forEach((i) => bar(legs[i], LW, rootX[i]))

  // the torso: one smooth outline round the chest and the tops of the legs,
  // a little deeper below the shoulders from the side
  const chestR = mix(6.4, 5.5, abs(sy)) * w
  // the top of the chest stays level with the tops of the shoulders
  const spine = [0, 1].map((a) => (torso[2][a] + torso[3][a] - torso[0][a] - torso[1][a]) / 2)
  const drop = (chestR - AW / 2 - 1.6) / max(8, Math.hypot(...spine))
  ctx.beginPath()
  const rib = [0, 1].map((a) => (torso[0][a] + torso[1][a]) / 2 + spine[a] * 0.36)
  wrap([[...rib, mix(5, 7.3, abs(sy)) * w], ...torso.map((q, i) => (i < 2 ? [q[0] + spine[0] * drop, q[1] + spine[1] * drop, chestR] : [q[0], q[1], LW / 2]))]).forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
  ctx.closePath()
  ctx.fill()

  // folded legs come in front of the body, one shin over the other
  if (p.split > 0.01)
    legOrder.forEach((i) => {
      const [, k, a] = legs[i]
      cut([[mix(k[0], a[0], 0.45), mix(k[1], a[1], 0.45)], a], LW, p.split)
      paint(legs[i], LW, rootX[i])
    })

  cut([head, [head[0] + 0.01, head[1]]], HEAD_R * 2)
  ctx.beginPath()
  ctx.arc(head[0], head[1], HEAD_R, 0, TAU)
  ctx.fill()

  armOrder.filter((i) => !behind(i)).forEach((i) => bar(arms[i], AW, rootX[i], collar[i]))

  // ---- the colour, laid over the silhouette
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = paintOf(ctx, o)
  ctx.fillRect(0, 0, o.W, o.W)

  scenery(ctx, p, o, proj, [...arms.flat(), ...legs.flat(), ...torso])
}

// the gradient (or flat colour) for a whole figure
export function paintOf(ctx, o) {
  let fill = o.colorA
  if (o.mode !== 'solid') {
    let g
    if (o.mode === 'radial') g = ctx.createRadialGradient(o.W / 2, o.floor - 92, 4, o.W / 2, o.floor - 78, 92)
    else if (o.mode === 'diagonal') g = ctx.createLinearGradient(o.W / 2 - 50, o.floor - (o.tall || 145), o.W / 2 + 50, o.floor)
    else g = ctx.createLinearGradient(0, o.floor - (o.tall || 148), 0, o.floor)
    if (o.mode === 'flow') {
      // the three colours travel down the body and loop
      const c = [o.colorA, o.colorB, o.colorC]
      const ph = ((o.clock * 0.28) % 1) * 3
      const n = 12
      for (let i = 0; i <= n; i++) {
        const x = ((((i / n) * 2 - ph) % 3) + 3) % 3
        const j = Math.floor(x)
        g.addColorStop(i / n, mixHex(c[j], c[(j + 1) % 3], x - j))
      }
    } else {
      g.addColorStop(0, o.colorA)
      g.addColorStop(0.5, o.colorB)
      g.addColorStop(1, o.colorC)
    }
    fill = g
  }
  return fill
}

// The chair, desk and shadow go in behind what has been drawn, the laptop in front.
export function scenery(ctx, p, o, proj, joints) {
  const w = o.build || 1
  const line = (pts, width) => {
    ctx.lineWidth = width
    ctx.beginPath()
    pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.stroke()
  }
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = ctx.fillStyle = o.propColor
  const seg = (a, b, width) => line([proj(a), proj(b)], width)
  const slab = (x, y, z0, z1, width) => {
    const q = [[-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]].map((c) => proj(c))
    ctx.lineWidth = width
    ctx.beginPath()
    q.forEach((c, i) => ctx[i ? 'lineTo' : 'moveTo'](c[0], c[1]))
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  if (p.desk > 0.01) {
    const z = p.shift + (1 - p.desk) * 16
    ctx.globalAlpha = p.desk
    ctx.globalCompositeOperation = 'source-over'
    seg([0, 52, z - 4], [0, 52, z + 16], 2.6)
    seg([0, 52, z + 16], [0, 70, z + 23], 2.6)
  }
  ctx.globalCompositeOperation = 'destination-over'
  if (p.desk > 0.01) {
    const z = p.shift + (1 - p.desk) * 16
    slab(15, 48, z - 5, z + 38, 3)
    for (const x of [-14, 14]) seg([x, 48, z + 35], [x, 2, z + 35], 3)
  }
  if (p.chair > 0.01) {
    const z = p.shift - THIGH
    const y = SEAT - LEG_R * w - 2
    const rise = (1 - p.chair) * 6
    ctx.globalAlpha = p.chair
    slab(11, y - rise, z - 9, z + 13, 3.4)
    for (const x of [-11, 11]) {
      seg([x, y - rise, z + 11], [x, 2, z + 13], 2.8)
      seg([x, y - rise, z - 9], [x, 2, z - 12], 2.8)
      seg([x, y - rise, z - 11], [x, y + 36 - rise, z - 16], 2.8)
    }
    for (const h of [22, 35]) seg([-11, y + h - rise, z - 11 - h * 0.14], [11, y + h - rise, z - 11 - h * 0.14], 4)
  }
  ctx.globalAlpha = 1
  if (o.shadow) {
    // it spreads under whatever the body covers, and fades as the body leaves the floor
    const xs = joints.filter((q) => o.floor - q[1] < 50 + p.lift).map((q) => q[0])
    const a = min(...xs)
    const b = max(...xs)
    const k = 1 / (1 + p.lift / 26)
    ctx.save()
    ctx.translate((a + b) / 2, o.floor + 3)
    ctx.scale(((b - a) / 2 + 9) * mix(0.75, 1, k), 4.6)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, `rgba(0,0,0,${0.3 * k})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  ctx.globalCompositeOperation = 'source-over'
}

export function toRgb(h) {
  const s = h.replace('#', '')
  const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// For characters that move on held frames (sprites, stop-motion, redrawn
// chalk): `paint` draws a frame into a canvas of its own `fps` times a second
// and that is shown until the next. `res` makes it a small grid of pixels.
export function onHold(ctx, p, o, { fps = 12, res = 0, crisp = false, soft = crisp }, paint) {
  const rig = o.rig
  const N = res || ctx.canvas.width
  const still = o.dt > 1
  const fresh = !rig.buf || rig.buf.width !== N
  if (fresh) rig.buf = Object.assign(document.createElement('canvas'), { width: N, height: N })
  if (fresh || still || o.name !== rig.was || o.clock - rig.at >= 1 / fps) {
    const g = rig.buf.getContext('2d', { willReadFrequently: soft })
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, N, N)
    if (!crisp) g.setTransform(N / o.W, 0, 0, N / o.W, 0, 0)
    const dt = still ? 9 : min(0.2, o.clock - (rig.at ?? o.clock))
    rig.at = o.clock - (fresh && !still ? Math.random() / fps : 0) // so a page of them does not all draw at once
    rig.was = o.name
    paint(g, p, o, o.clock, dt, rig)
  }
  ctx.imageSmoothingEnabled = !crisp
  ctx.drawImage(rig.buf, 0, 0, o.W, o.W)
}

// For detailed characters: full size is drawn every frame, a small tile a few
// times a second and told so (`o.small`), so it can leave out what cannot be seen.
export const thrifty = (fn, fps = 15) => (ctx, p, o) =>
  ctx.canvas.width < 200 * min(3, window.devicePixelRatio || 1) ? onHold(ctx, p, o, { fps, soft: true }, (g, q, w, time, dt) => fn(g, q, { ...w, dt, small: true })) : fn(ctx, p, o)

export function mixHex(a, b, k) {
  const n = (h) => {
    const s = h.replace('#', '')
    return parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s.slice(0, 6), 16)
  }
  const x = n(a)
  const y = n(b)
  const ch = (s) => Math.round(mix((x >> s) & 255, (y >> s) & 255, k))
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

// ---------------------------------------------------------------- one figure
function Figure({ activity, size, speed, view, direction, draw: drawWith, dims, ...look }) {
  const canvas = useRef()
  const live = useRef({})
  const redraw = useRef()
  live.current = { activity, speed, view, direction, drawWith, dims, ...look }

  useEffect(() => {
    const el = canvas.current
    const ctx = el.getContext('2d')
    const dpr = min(3, window.devicePixelRatio || 1)
    el.width = Math.round(size * dpr)
    el.height = Math.round(size * dpr)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const s = (el.rig = el.rig || { name: live.current.activity, t: 0, clock: 0, from: null, k: 1, pose: null })
    let raf = 0
    let last = 0
    let seen = true

    const frame = (now) => {
      const w = live.current
      // a page of small tiles is drawn at 30 frames a second, which is plenty at that size
      if (size < 160 && last && now - last < 28) {
        raf = requestAnimationFrame(frame)
        return
      }
      const dt = last ? min(0.05, (now - last) / 1000) * w.speed : 0
      last = now
      s.clock += dt
      s.t += dt
      if (w.activity !== s.name) {
        s.from = s.pose
        s.name = w.activity
        s.t = 0
        s.k = 0
      }
      // a still frame shows the pose once it has settled
      let p = (MOVES[s.name] || MOVES.idle)(still.matches ? 3.1 : s.t, w.dims)
      w.dims.tweak?.(s.name, p, still.matches ? 3.1 : s.t)
      if (w.view in YAW) p.yaw = YAW[w.view]
      if (s.from && !still.matches) {
        s.k = min(1, s.k + dt / (s.from.chair > 0.5 || s.from.split > 0.5 ? 1.1 : 0.65))
        const up = s.from.chair * (1 - p.chair) // getting up takes a lean forward
        const lean = 30 * up * sin(Math.PI * s.k)
        p = blend(s.from, p, ease(s.k))
        p.lean += lean
        if (s.k >= 1) s.from = null
      }
      s.pose = p
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      const k = el.width / w.dims.W
      ctx.setTransform(w.direction === 'left' ? -k : k, 0, 0, k, w.direction === 'left' ? el.width : 0, 0)
      w.drawWith(ctx, p, { ...w, W: w.dims.W, floor: w.dims.floor, clock: s.clock, name: s.name, dt: still.matches ? 9 : dt, rig: s })
      raf = seen && !still.matches ? requestAnimationFrame(frame) : 0
    }
    const start = () => {
      if (raf) return
      last = 0
      raf = requestAnimationFrame(frame)
    }
    redraw.current = start
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      if (seen) start()
    })
    io.observe(el)
    still.addEventListener('change', start)
    start()
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      still.removeEventListener('change', start)
    }
  }, [size])
  // with reduced motion nothing is looping, so a changed prop needs its own frame
  useEffect(() => redraw.current?.())

  return <canvas ref={canvas} aria-hidden style={{ display: 'block', width: size, height: size }} />
}

// The frame round a figure: one at a time (or cycling, on 'auto') with a label,
// or a grid of every activity. `draw` and `dims` make it a different character.
export function FigureStage({ activity, layout, speed, size, label, background, color, look, draw: drawWith, dims, onChange }) {
  const [i, setI] = useState(0)
  const auto = activity === 'auto' && layout === 'single'
  useEffect(() => {
    if (!auto) return
    const t = setTimeout(() => setI((n) => (n + 1) % CYCLE.length), ((HOLD[CYCLE[i]] || 3.4) * 1000) / speed)
    return () => clearTimeout(t)
  }, [auto, i, speed])

  const all = { ...look, speed, draw: drawWith, dims }
  const text = { font: '600 14px/1 "Plus Jakarta Sans", system-ui, sans-serif', color }

  if (layout === 'grid')
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: 8, width: 'min(100%, 1000px)', padding: 12, boxSizing: 'border-box', borderRadius: 16, background }}>
        {Object.keys(MOVES).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => onChange?.({ activity: name, layout: 'single' })}
            style={{ display: 'grid', justifyItems: 'center', gap: 4, padding: '6px 4px 12px', border: 'none', borderRadius: 14, background: 'rgba(128,128,140,.1)', cursor: onChange ? 'pointer' : 'default', ...text, fontSize: 12 }}
          >
            <Figure activity={name} size={112} {...all} />
            {name}
          </button>
        ))}
      </div>
    )

  const now = activity === 'auto' ? CYCLE[i] : MOVES[activity] ? activity : 'idle'
  return (
    <div role="img" aria-label={`Agent: ${LABEL[now]}`} style={{ display: 'inline-grid', justifyItems: 'center', gap: 4, padding: 16, borderRadius: 16, background }}>
      <Figure activity={now} size={size} {...all} />
      {label && <span style={text}>{LABEL[now]}</span>}
    </div>
  )
}

export default function AgentFigure({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // 'gradient' | 'flow' | 'diagonal' | 'radial' | 'solid'
  colorA = '#ff8a3d',
  colorB = '#f0447c',
  colorC = '#6a4df5',
  propColor = '#9a98a3',
  speed = 1,
  size = 320,
  build = 1, // how thick the limbs are
  gap = 1.1, // the gap where one limb passes another
  depth = 0.35, // how much the far limbs fade
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, propColor, build, gap, depth, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={colorMode === 'solid' ? colorA : colorB} draw={draw} dims={BODY} />
}
