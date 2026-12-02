import { FigureStage, clamp, ease, mix, scenery, skeleton, thrifty, toRgb } from './AgentFigure.jsx'

// A fox folded from paper that acts out what an agent is doing. It is a real
// little 3D model: every limb, the head and the tail are made of flat facets,
// turned with the body, lit from one side and drawn from back to front, so
// the folds catch the light as it moves. It opens up from a flat sheet when it
// first appears. It runs on the Agent Figure's moves.

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const { sin, cos, max, min } = Math
const tweak = (name, p) => name === 'push-up' && (p.shift -= 8)
const DIMS = { tweak, arm: 21.5, neck: 22, headR: 17, shoulderX: 10, hipX: 6.5, armOut: 6, foot: 9, footDrop: 14, W: 232, floor: 208 }

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const LIGHT = unit([-0.55, 0.75, 0.6])
const REF = unit([0.6, 0.33, -0.73]) // a direction no limb is likely to point, to hang its section on

// the head, looking along +z: the right half, mirrored for the left
const H = { tip: [0, -4.5, 22], fore: [0, 7.5, 10], crown: [0, 12.5, 0], back: [0, 2, -11.5], jaw: [0, -10, 8], nape: [0, -9, -6], brow: [7, 6, 9], cheek: [14.5, -3.5, 2.5], muzzle: [4.6, -3.8, 11.5] }
const HEAD = [
  ['fore', 'brow', 'muzzle', 0],
  ['fore', 'muzzle', 'tip', 0],
  ['brow', 'cheek', 'muzzle', 0],
  ['muzzle', 'cheek', 'jaw', 1],
  ['muzzle', 'jaw', 'tip', 1],
  ['crown', 'brow', 'fore', 0],
  ['crown', 'cheek', 'brow', 0],
  ['crown', 'back', 'cheek', 0],
  ['back', 'nape', 'cheek', 0],
  ['nape', 'jaw', 'cheek', 1],
]

function draw(ctx, p, o) {
  const sy = sin(p.yaw * RAD)
  const cy = cos(p.yaw * RAD)
  const proj = (q, tilt = 0.12) => {
    const z = -q[0] * sy + q[2] * cy
    return [o.W / 2 + q[0] * cy + q[2] * sy, o.floor - q[1] + z * tilt, z]
  }
  const b = skeleton(p, DIMS)
  const rig = o.rig
  const still = o.dt > 1
  rig.born = still || !o.unfold ? 9 : (rig.born || 0) + o.dt
  const opened = ease(rig.born / 1.1)

  // ---- colours, by height: the coat runs through yours from the ears to the feet
  const pal = [o.colorA, o.colorB, o.colorC].map(toRgb)
  const white = toRgb(o.bellyColor)
  const sock = toRgb(o.sockColor)
  const tall = 150
  const coat = (y) => {
    if (o.mode === 'solid') return pal[0]
    let f = clamp(1 - y / tall) * 2
    if (o.mode === 'flow') f = (((f - o.clock * 0.6) % 3) + 3) % 3
    const n = min(Math.floor(f), 2)
    const k = o.mode === 'flow' || n < 2 ? f - n : 0
    return pal[n].map((v, i) => mix(v, pal[(n + 1) % 3][i], k))
  }

  // ---- facets, gathered first and drawn back to front
  const faces = []
  const unfoldAt = (q) => {
    if (opened >= 1) return q
    const a = (1 - opened) * 2.2
    const x = q[0] * mix(1.9, 1, opened)
    const z = q[2] * mix(1.9, 1, opened)
    return [x * cos(a) + z * sin(a), q[1] * opened, -x * sin(a) + z * cos(a)]
  }
  // `out` is a point inside the solid the facet belongs to; without it both sides show
  const face = (pts, color, out, lift = 0) => {
    const q = pts.map(unfoldAt)
    const mid = q.reduce((s, v) => add(s, v, 1 / q.length), [0, 0, 0])
    let n = unit(cross(sub(q[1], q[0]), sub(q[2], q[0])))
    if (out && dot(n, sub(mid, unfoldAt(out))) < 0) n = n.map((v) => -v)
    // the normal as the viewer sees it
    const v = [n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy]
    if (v[2] < 0) {
      if (out && opened >= 1) return
      v.forEach((_, i) => (v[i] = -v[i]))
    }
    const s = q.map((c) => proj(c, 0.12 * p.split))
    faces.push({ s, z: s.reduce((t, c) => t + c[2], 0) / s.length + lift, color, lit: dot(v, LIGHT) })
  }
  // rings of `sides` corners round a line of [point, radius], closed to a point at each end
  const loft = (line, most, color, flatten = 1) => {
    const sides = o.small ? Math.max(3, most - 1) : most
    const rings = line.map(([c, r], i) => {
      const d = unit(sub(line[min(line.length - 1, i + 1)][0], line[max(0, i - 1)][0]))
      const u = unit(add(REF, d, -dot(REF, d)))
      const w = cross(d, u)
      return Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * TAU + (i % 2 ? Math.PI / sides : 0)
        return add(add(c, u, cos(a) * r), w, sin(a) * r * flatten)
      })
    })
    for (let i = 0; i < rings.length - 1; i++) {
      const mid = add(line[i][0], sub(line[i + 1][0], line[i][0]), 0.5)
      const [A, B] = [rings[i], rings[i + 1]]
      // the rings are half a step apart, so the skin between them is triangles
      const e = i % 2
      for (let k = 0; k < sides; k++) {
        const n = (k + 1) % sides
        const tri = e ? [[A[k], B[k], B[n]], [A[k], B[n], A[n]]] : [[A[k], A[n], B[k]], [A[n], B[n], B[k]]]
        for (const t of tri) face(t, color((i + 0.5) / (rings.length - 1), t), mid)
      }
    }
    for (const [r, i, j] of [[rings[0], 0, 1], [rings[rings.length - 1], line.length - 1, line.length - 2]]) {
      const tip = add(line[i][0], unit(sub(line[i][0], line[j][0])), line[i][1] * 0.6)
      for (let k = 0; k < sides; k++) face([r[k], r[(k + 1) % sides], tip], color(i ? 1 : 0, [r[k]]), line[j][0])
    }
  }
  const height = (t) => t.reduce((s, v) => s + v[1], 0) / t.length
  const fur = (_, t) => coat(height(t))
  const part = (a, c, f) => add(a, sub(c, a), f)

  b.legs.forEach(([h, k, a], i) => {
    loft([[h, 6.6], [part(h, k, 0.5), 6.8], [k, 4.6]], 5, fur)
    loft([[k, 4.6], [part(k, a, 0.4), 4.4], [part(k, a, 0.95), 3.4]], 5, (f, t) => (f > 0.4 ? sock : fur(f, t)))
    const t = b.toes[i]
    loft([[add(a, [0, -1.4, 0]), 4], [add(part(a, t, 0.5), [0, -1.6, 0]), 4.4], [add(t, [0, -2, 0]), 3.4]], 4, () => sock)
  })
  b.arms.forEach(([s, e, w]) => {
    loft([[s, 5], [part(s, e, 0.5), 4.6], [e, 3.7]], 5, fur)
    loft([[e, 3.7], [part(e, w, 0.5), 3.8], [w, 3.2], [add(w, unit(sub(w, e)), 5), 3.6]], 5, (f, t) => (f > 0.4 ? sock : fur(f, t)))
  })

  // ---- the body, with a bib of white paper down the front
  const chest = part(b.torso[0], b.torso[1], 0.5)
  const hips = part(b.torso[2], b.torso[3], 0.5)
  const spine = sub(chest, hips)
  const front = unit(cross([1, 0, 0], spine)) // forwards, square to the spine
  const f = front[2] * cos(p.lean * RAD) + front[1] * -sin(p.lean * RAD) < 0 ? front.map((v) => -v) : front
  const bib = (_, t) => {
    const mid = t.reduce((s, v) => add(s, v, 1 / t.length), [0, 0, 0])
    const along = dot(sub(mid, hips), unit(spine))
    const axis = add(hips, unit(spine), along)
    const r = unit(sub(mid, axis))
    return dot(r, f) > 0.62 && t.length > 2 ? white : coat(mid[1])
  }
  loft([[add(hips, spine, 0.02), 9], [add(hips, spine, 0.32), 10.5], [add(hips, spine, 0.66), 11.5], [add(hips, spine, 1), 9], [add(hips, spine, 1.2), 5]], 6, bib)

  // ---- the tail: it swishes, and lifts at a run
  const wag = o.clock * ({ dance: 7, celebrate: 8, wave: 6, run: 6 }[o.name] || 2.4)
  const lively = clamp((p.lean - 4) / 14) * (p.lean < 45 ? 1 : 0)
  let at = add(add(hips, f, -7), [0, 1, 0])
  const tail = []
  const sizes = [2.6, 5.6, 8, 8.8, 7.6, 4.6, 1]
  let pitch = mix(-38, 4, lively)
  for (let i = 0; i < sizes.length; i++) {
    tail.push([[...at], sizes[i]])
    const swing = sin(wag - i * 0.55) * (9 + i * 5) * RAD + (p.chair > 0.3 ? 0.9 * p.chair : 0.25)
    const a = (pitch + i * 13) * RAD
    at = add(at, [sin(swing) * cos(a) * 8.2, sin(a) * 8.2, -cos(swing) * cos(a) * 8.2])
    at[1] = max(at[1], sizes[min(i + 1, 6)] * 0.9 + p.lift)
  }
  loft(tail, 5, (k, t) => (k > 0.62 ? white : fur(k, t)))

  // ---- the head
  const nod = (p.lean + p.head) * (p.lean > 50 ? 0.3 : 0.7) * RAD
  const roll = p.side * RAD
  const turn = (v) => {
    const [x, y, z] = v.map((c) => c * 1.2)
    const y1 = y * cos(nod) - z * sin(nod)
    const z1 = y * sin(nod) + z * cos(nod)
    return add(b.head[0], [x * cos(roll) + y1 * sin(roll), -x * sin(roll) + y1 * cos(roll), z1])
  }
  const heart = turn([0, 0, 0])
  loft([[add(hips, spine, 1.04), 6.6], [turn([0, -4, -2]), 6.4]], 5, bib)
  const shut = o.name === 'meditate' || (!still && o.clock % 3.9 > 3.72)
  const perk = sin(o.clock * 2.3) > 0.93 ? 2 : 0
  for (const s of [-1, 1]) {
    const m = (q) => turn([q[0] * s, q[1], q[2]])
    for (const [i, j, k, pale] of HEAD) {
      const t = [m(H[i]), m(H[j]), m(H[k])]
      face(t, pale ? white : coat(height(t)), heart)
    }
    // the ear: a folded triangle, dark at the tip, with a pale lining
    const [l, r, bk, tip] = [m([2, 9, 2]), m([12.5, 1, 1]), m([7.5, 5, -7]), m([12 + perk, 25, -2])]
    const [l2, r2] = [part(l, tip, 0.62), part(r, tip, 0.62)]
    const inside = m([8, 11, -2])
    face([l, r, r2, l2], toRgb(o.earColor), inside)
    face([l2, r2, tip], sock, inside)
    face([l, bk, tip], coat(b.head[0][1] + 16), inside)
    face([r, bk, tip], coat(b.head[0][1] + 16), inside)
    // the eye lies on the facet between the brow and the muzzle
    const on = unit(cross(sub(H.cheek, H.brow), sub(H.muzzle, H.brow))).map((v) => v * (cross(sub(H.cheek, H.brow), sub(H.muzzle, H.brow))[2] < 0 ? -1 : 1))
    const c = add(add(part(H.brow, part(H.cheek, H.muzzle, 0.62), 0.48), on, 0.5), [0, 0.2, 0])
    const up = unit(sub(H.brow, part(H.cheek, H.muzzle, 0.5)))
    const side = cross(on, up)
    const h = shut ? 0.45 : 2.3
    const eye = [add(c, side, 3), add(c, up, h), add(c, side, -2.8), add(c, up, -h * 0.75)].map(m)
    face(eye, toRgb(o.eyeColor), heart, 6)
    if (!shut) face([add(add(c, up, 1.2), on, 0.2), add(add(add(c, up, 0.2), side, 1.1), on, 0.2), add(add(c, up, 0.1), on, 0.2)].map(m), [255, 255, 255], heart, 7)
    face([m([0, -2.2, 22.4]), m([2.6, -3.4, 20.4]), m([0, -6.2, 22])], toRgb(o.eyeColor), heart, 6)
  }

  // ---- draw them, far to near, each with a pale crease along its edges
  faces.sort((a, c) => a.z - c.z)
  ctx.lineJoin = 'bevel'
  for (const { s, color, lit } of faces) {
    const k = lit * o.contrast
    const c = color.map((v, i) => clamp(v * mix(0.62, 1.04, clamp(0.45 + k * 0.62)) + (k > 0.72 ? (k - 0.72) * 130 : 0) + (i === 2 && k < 0.2 ? 10 : 0), 0, 255))
    const fill = `rgb(${c.map(Math.round).join(',')})`
    ctx.beginPath()
    s.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
    ctx.closePath()
    // one stroke does for both the crease and the hairline between neighbours
    const edge = o.small ? 0 : clamp(0.17 * o.crease)
    ctx.fillStyle = fill
    ctx.strokeStyle = edge ? `rgb(${c.map((v) => Math.round(mix(v, 255, edge))).join(',')})` : fill
    ctx.lineWidth = 0.55
    ctx.fill()
    ctx.stroke()
  }
  const joints = [...b.legs.flat(), ...b.toes, ...tail.map((t) => t[0])].map((q) => proj(q))
  scenery(ctx, p, o, proj, joints)
}

const tile = thrifty(draw, 12)

export default function OrigamiFox({
  activity = 'auto',
  layout = 'single', // 'single' | 'grid' (every activity at once; click one to pick it)
  view = 'auto', // 'auto' | 'front' | 'three-quarter' | 'side'
  direction = 'right', // which way the side profile faces
  colorMode = 'gradient', // the coat: 'gradient' | 'flow' | 'solid'
  colorA = '#ffab4a',
  colorB = '#f27238',
  colorC = '#c94a4a',
  bellyColor = '#fff6e8', // bib, cheeks and the tip of the tail
  sockColor = '#4a2b33',
  earColor = '#f7cdb4',
  eyeColor = '#241820',
  propColor = '#b39a80',
  contrast = 1, // how strongly the folds are lit
  crease = 1, // the pale line along each fold
  unfold = true, // open up from a flat sheet when it first appears
  speed = 1,
  size = 350,
  shadow = true,
  label = true,
  background = 'transparent',
  onChange,
}) {
  const look = { view, direction, mode: colorMode, colorA, colorB, colorC, bellyColor, sockColor, earColor, eyeColor, propColor, contrast, crease, unfold, shadow }
  return <FigureStage {...{ activity, layout, speed, size, label, background, look, onChange }} color={colorC} draw={tile} dims={DIMS} />
}
