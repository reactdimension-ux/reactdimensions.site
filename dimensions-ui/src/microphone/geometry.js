import * as THREE from 'three'
import { arc } from '../speaker/geometry.js'

// Studio USB/XLR microphone dimensions. 1 unit = 1 cm, y up, the front (the
// knobs) faces +z. Traced from a product sheet: a 6.4 cm metal body under a
// woven-wire grille, hung in a flat-strap yoke on a weighted round base.

export const BASE = { r: 5.0, h: 1.3 }
export const BODY = { r: 3.2, y0: 6.0, y1: 14.3, fillet: 0.42 }
export const COLLAR = { y0: 14.3, y1: 16.1, r: 3.25 }
export const GRILLE = { r: 3.13, y0: 16.05, y1: 19.75, top: 22.8, n: 2.6 }
export const PIVOT = 13.0 // the yoke knobs' axis: the body tilts round it
export const YOKE = { x: 4.0, bottom: 3.25, t: 0.5, w: 2.4, bend: 1.55 }

// where the front controls sit (height of each centre)
export const FRONT = { led: 13.72, gain: 11.85, gainLabel: 10.72, vol: 9.05, volLabel: 7.62 }
export const BACK = { pattern: 12.0, jack: 8.55 }
export const KNOB = { r: 0.9, h: 0.88 }

const V2 = (x, y) => new THREE.Vector2(x, y)

// The body: a straight can with a soft rounded bottom edge, closed underneath.
export function bodyProfile() {
  const { r, y0, y1, fillet: f } = BODY
  return [V2(0, y0), V2(r - f, y0), ...arc(r - f, y0 + f, f, -Math.PI / 2, 0, 12).slice(1), V2(r, y1 - 0.06), V2(r - 0.05, y1)]
}

// The collar: a brighter machined ring with chamfered edges and a shadow gap
// either side, and a lip that turns in to hold the grille.
export function collarProfile() {
  const { y0, y1, r } = COLLAR
  return [
    V2(BODY.r - 0.06, y0 + 0.005),
    V2(r - 0.07, y0 + 0.03),
    V2(r, y0 + 0.1),
    V2(r, y1 - 0.12),
    V2(r - 0.04, y1 - 0.05),
    V2(r - 0.1, y1),
    V2(GRILLE.r - 0.02, y1),
    V2(GRILLE.r - 0.12, y1 - 0.05),
  ]
}

// The grille's outline: a straight wall, then a squarish dome (a superellipse),
// so from the front it reads as a tall rounded rectangle. Each point carries
// its distance along the outline (cm), which the wire pattern is laid out by.
export function grilleProfile(scale = 1) {
  const { r, y0, y1, top, n } = GRILLE
  const pts = []
  for (let i = 0; i <= 14; i++) pts.push(V2(r, y0 + ((y1 - y0) * i) / 14))
  const M = 56
  for (let i = 1; i <= M; i++) {
    const a = (i / M) * (Math.PI / 2)
    pts.push(V2(r * Math.cos(a) ** (2 / n), y1 + (top - y1) * Math.sin(a) ** (2 / n)))
  }
  pts[pts.length - 1].x = 0
  const out = pts.map((p) => V2(p.x * scale, y0 + (p.y - y0) * scale))
  let s = 0
  out.forEach((p, i) => {
    if (i) s += p.distanceTo(out[i - 1])
    p.s = s
  })
  return out
}

// A lathe whose seam sits at the back (u = 0 at -z, 0.5 at the front, rising
// toward +x), with v taken from the profile's own `s` or from a height range.
export function lathe(profile, segments, { v } = {}) {
  const g = new THREE.LatheGeometry(profile, segments, Math.PI, Math.PI * 2)
  if (v) {
    const pos = g.attributes.position
    const uv = g.attributes.uv
    const rows = profile.length
    for (let i = 0; i < uv.count; i++) uv.setY(i, v(profile[i % rows], pos.getY(i)))
  }
  return g
}

// Sweep a rounded rectangle along a path in the xy-plane: `w` across (z),
// `t` through (along the path's in-plane normal). Normals are analytic, so the
// strap stays smooth where the loop closes.
export function sweepStrap(path, w, t, rc = 0.12, seg = 4) {
  const cs = []
  const hw = w / 2
  const ht = t / 2
  rc = Math.min(rc, ht, hw)
  const corners = [
    [ht - rc, hw - rc, 0],
    [-(ht - rc), hw - rc, Math.PI / 2],
    [-(ht - rc), -(hw - rc), Math.PI],
    [ht - rc, -(hw - rc), (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, a0] of corners)
    for (let i = 0; i <= seg; i++) {
      const a = a0 + ((Math.PI / 2) * i) / seg
      cs.push([cx + Math.cos(a) * rc, cy + Math.sin(a) * rc, Math.cos(a), Math.sin(a)])
    }
  cs.push(cs[0])
  const P = path.length
  const C = cs.length
  const pos = new Float32Array(P * C * 3)
  const nor = new Float32Array(P * C * 3)
  const uvs = new Float32Array(P * C * 2)
  let len = 0
  for (let i = 0; i < P; i++) {
    const a = path[Math.max(0, i - 1)]
    const b = path[Math.min(P - 1, i + 1)]
    const tx = b.x - a.x
    const ty = b.y - a.y
    const l = Math.hypot(tx, ty) || 1
    const nx = -ty / l
    const ny = tx / l
    if (i) len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
    for (let j = 0; j < C; j++) {
      const [cn, cz, dn, dz] = cs[j]
      const k = (i * C + j) * 3
      pos[k] = path[i].x + nx * cn
      pos[k + 1] = path[i].y + ny * cn
      pos[k + 2] = cz
      nor[k] = nx * dn
      nor[k + 1] = ny * dn
      nor[k + 2] = dz
      uvs[(i * C + j) * 2] = j / (C - 1)
      uvs[(i * C + j) * 2 + 1] = len
    }
  }
  const idx = []
  for (let i = 0; i < P - 1; i++)
    for (let j = 0; j < C - 1; j++) {
      const a = i * C + j
      const b = a + C
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(idx)
  return g
}

// The yoke's centreline: down one side, round the bend, across, round and up.
export function yokePath() {
  const { x, bottom, bend } = YOKE
  const pts = []
  const top = PIVOT
  for (let i = 0; i <= 10; i++) pts.push(V2(x, top - ((top - bottom - bend) * i) / 10))
  for (let i = 1; i <= 16; i++) {
    const a = -((Math.PI / 2) * i) / 16
    pts.push(V2(x - bend + Math.cos(a) * bend, bottom + bend + Math.sin(a) * bend))
  }
  for (let i = 1; i < 12; i++) pts.push(V2(x - bend - ((2 * (x - bend)) * i) / 12, bottom))
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 - ((Math.PI / 2) * i) / 16
    pts.push(V2(-x + bend + Math.cos(a) * bend, bottom + bend + Math.sin(a) * bend))
  }
  for (let i = 1; i <= 10; i++) pts.push(V2(-x, bottom + bend + ((top - bottom - bend) * i) / 10))
  return pts
}

// The grille band's centreline: over the dome from side to side (the xy-plane).
export function bandPath(lift = 0.035) {
  const prof = grilleProfile()
  const right = prof.map((p) => V2(p.x + lift, p.y))
  // push the band's path out along the dome's normal rather than straight sideways
  for (let i = 1; i < prof.length - 1; i++) {
    const a = prof[i - 1]
    const b = prof[i + 1]
    const tx = b.x - a.x
    const ty = b.y - a.y
    const l = Math.hypot(tx, ty)
    right[i] = V2(prof[i].x + (ty / l) * lift, prof[i].y - (tx / l) * lift)
  }
  right[right.length - 1] = V2(0, GRILLE.top + lift)
  right[0].y -= 0.3
  const left = right
    .slice(0, -1)
    .reverse()
    .map((p) => V2(-p.x, p.y))
  return [...right, ...left]
}

// A disc with rounded edges, lying in xz (axis y): hubs, caps, buttons.
export function roundedDisc(r, t, b = 0.08, seg = 64) {
  b = Math.min(b, t / 2, r)
  const pts = [V2(0, 0), V2(r - b, 0), ...arc(r - b, b, b, -Math.PI / 2, 0, 5).slice(1), ...arc(r - b, t - b, b, 0, Math.PI / 2, 5).slice(1), V2(0, t)]
  return new THREE.LatheGeometry(pts, seg)
}

// A knurled knob (axis y, sitting on y = 0): a lathe whose skirt is pressed
// into `ribs` flat-topped ribs, with a rounded crown.
export function knurledKnob({ r, h, ribs = 36, depth = 0.045, crown = 0.12, seg = 288 }) {
  const pts = [V2(r - 0.05, 0), V2(r, 0.05), V2(r, h - crown), ...arc(r - crown, h - crown, crown, 0, Math.PI / 2, 6).slice(1), V2(r * 0.55, h), V2(r * 0.52, h - 0.025), V2(0, h - 0.04)]
  const g = new THREE.LatheGeometry(pts, seg)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const y = p.getY(i)
    const rr = Math.hypot(x, z)
    if (rr < r * 0.6) continue
    // fade the ribs out over the crown
    const fade = THREE.MathUtils.smoothstep(h - y, crown * 0.2, crown * 1.1)
    const a = Math.atan2(z, x)
    const c = 0.5 + 0.5 * Math.cos(a * ribs)
    const k = 1 - (depth * fade * THREE.MathUtils.smoothstep(c, 0.25, 0.75)) / rr
    p.setX(i, x * k)
    p.setZ(i, z * k)
  }
  g.computeVertexNormals()
  return g
}

// The base: a heavy disc with a polished chamfer and a top that rises gently
// to a boss in the middle, on a rubber pad.
export function baseProfile() {
  const { r, h } = BASE
  return [
    V2(0, 0.12),
    V2(r - 0.2, 0.12),
    ...arc(r - 0.2, 0.32, 0.2, -Math.PI / 2, 0, 6).slice(1),
    V2(r, 0.92),
    V2(r - 0.04, 1.0),
    V2(r - 0.2, 1.06),
    V2(r - 0.34, 1.08),
    V2(2.2, 1.2),
    V2(1.75, h),
    V2(0, h),
  ]
}
