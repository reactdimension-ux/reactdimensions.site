import * as THREE from 'three'
import { chordPair, grid, join, ladder, loft, profile, rib, smooth } from '../airliner/geometry.js'
import { hull } from '../helicopter/geometry.js'

// Every surface of a folding camera drone, built from its real dimensions
// (about 22 cm of body, 36 cm between opposite motors). 1 unit = 1 cm. The
// nose points along +z, y is up from the floor it stands on. The body is a
// hull lofted through superelliptic sections (the helicopter's), stationed
// from the nose (s = 0) to the tail (s = LENGTH).

export const LENGTH = 22
export const NOSE = 11 // z of the tip of the nose
export const PROP_R = 10.6
export const HINGE = 1.05 // from the prop shaft to each blade's hinge pin

// where things sit
export const FRONT = { x: 13.3, z: 9.2, pod: 6.75, top: 7.5 } // front motor pods (centre height, top face)
export const REAR = { x: 13.6, z: -15.0, pod: 2.3, top: 3.05 }
export const SHOULDER = { x: 4.2, y: 7.05, z: 6.2 } // front arm hinge
export const HIP = { x: 3.25, y: 4.15, z: -7.3 } // rear arm hinge
export const GIMBAL = { y: 2.6, z: 9.5, yawZ: 7.9, rollZ: 6.85 } // the camera's centre and the two motors behind it
export const LID = { s0: 7.2, s1: 20.6, y: 7.85 } // the cover over the battery
export const BELLY = 2.6

const lerp = (a, b, t) => a + (b - a) * t
const spow = (c, p) => Math.sign(c) * Math.abs(c) ** p
const TAU = Math.PI * 2

// ---------------------------------------------------------------- body
// A brow over the camera, a deep belly behind it, a flat underside and a
// blunt tail. The chin steps down 3.4 cm behind the gimbal.
export const shell = hull({
  top: profile([[0, 7.9], [0.5, 8.28], [2, 8.6], [5, 8.78], [9, 8.82], [15, 8.72], [19.5, 8.38], [LENGTH, 7.95]]),
  bot: profile([[0, 6.3], [0.5, 6.06], [1.2, 6.0], [4.7, 6.0], [5.5, 4.3], [6.3, 3.0], [7.6, BELLY], [17, BELLY], [20, 2.9], [LENGTH, 3.55]]),
  waist: profile([[0, 7.1], [4.6, 7.05], [6.5, 6.3], [10, 5.9], [LENGTH, 5.8]]),
  beam: profile([[0, 3.45], [0.5, 3.95], [2, 4.3], [5, 4.42], [9, 4.25], [14, 3.85], [19, 3.2], [LENGTH, 2.75]]),
  sq: () => 3.4,
  sqLo: profile([[0, 3.4], [4.6, 3.6], [7.6, 5.5], [LENGTH, 5.5]]),
})

// hull frame (x aft, z to port) to the drone's (z forward)
const turn = (v) => v.set(v.z, v.y, NOSE - v.x)
// a point on the skin at station s and angle th (0 at the keel, pi at the crown, up the +x side)
export const skinPoint = (s, th, lift = 0, out = new THREE.Vector3()) => turn(shell.point(s, th, lift, out))
export const topY = (s) => shell.point(s, Math.PI).y
export const seamTheta = (s, y = LID.y) => shell.thetaAt(s, y)

// the rounded end of the hull at station `end`: the section pulled in by `inset`
function capPoint(s, inset, th, out) {
  const k = shell.section(s)
  const cs = Math.cos(th)
  const up = cs > 0 ? k.dn : k.up
  const p = 2 / (cs > 0 ? k.nLo : k.n)
  return out.set(Math.max(0, k.w - inset) * spow(Math.sin(th), p), k.cy - Math.max(0, up - inset) * spow(cs, p), NOSE - s)
}

// A piece of the skin. `rows` are stations (numbers) or cap rows ({ s, inset,
// flat }); th runs from th0(s) to th1(s). Rows on the hull proper take their
// normals from the hull itself, so pieces cut from it meet without a seam.
function skin(rows, th0, th1, nt, { wrap = false, flip = false, lift = 0 } = {}) {
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  const g = grid(
    rows.length,
    nt + 1,
    (i, j, P, U) => {
      const r = rows[i]
      const s = typeof r === 'number' ? r : r.s
      const th = lerp(th0(s), th1(s), j / nt)
      if (typeof r === 'number') skinPoint(s, th, lift, P)
      else if (r.flat) P.set(0, shell.section(s).cy, NOSE - s)
      else capPoint(s, r.inset, th, P)
      U.set(s / LENGTH, th / TAU)
    },
    { wrap, flip },
  )
  const n = g.attributes.normal
  const E = 2e-3
  rows.forEach((r, i) => {
    if (typeof r !== 'number') return
    for (let j = 0; j <= nt; j++) {
      const th = lerp(th0(r), th1(r), j / nt)
      skinPoint(r + E, th, 0, A).sub(skinPoint(r - E, th, 0, C))
      skinPoint(r, th + E, 0, B).sub(skinPoint(r, th - E, 0, C))
      A.cross(B).normalize()
      if (flip) A.negate()
      n.setXYZ(i * (nt + 1) + j, A.x, A.y, A.z)
    }
  })
  return g
}

// a rounded-off end: a flat face with a filleted edge of radius r
const endCap = (end, r, dir) => {
  const rows = [{ s: end, flat: true }]
  rows.push({ s: end, inset: r * 2.2 }, { s: end, inset: r })
  for (let k = 1; k < 7; k++) {
    const a = (k / 7) * (Math.PI / 2)
    rows.push({ s: end + dir * r * (1 - Math.cos(a)), inset: r * (1 - Math.sin(a)) })
  }
  return rows
}
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n))

const full0 = () => 0
const full1 = () => TAU
const NT = 128

// the nose, the chin and everything forward of the battery cover
export function noseGeometry() {
  const R = 0.36
  const rows = [...endCap(0, R, 1), ...span(R, 1.6, 10), ...span(1.6, 4.4, 10).slice(1), ...span(4.4, LID.s0, 26).slice(1)]
  return skin(rows, full0, full1, NT, { wrap: true })
}
// the tail, aft of the battery cover
export function tailGeometry() {
  const R = 0.55
  const cap = endCap(LENGTH, R, -1).reverse()
  return skin([...span(LID.s1, LENGTH - R, 10), ...cap], full0, full1, NT, { wrap: true })
}
// the tub between them: both sides and the belly, open on top where the battery goes
export function tubGeometry() {
  return skin(
    span(LID.s0, LID.s1, 40),
    (s) => -seamTheta(s),
    (s) => seamTheta(s),
    NT,
  )
}
// the cover over the battery, a hair smaller than its opening so the shut line shows
export function lidGeometry() {
  const gap = 0.035
  const rows = span(LID.s0 + gap, LID.s1 - gap, 40)
  const outer = skin(
    rows,
    (s) => seamTheta(s, LID.y + gap),
    (s) => TAU - seamTheta(s, LID.y + gap),
    80,
  )
  const inner = skin(
    rows,
    (s) => seamTheta(s, LID.y + gap),
    (s) => TAU - seamTheta(s, LID.y + gap),
    80,
    { flip: true, lift: -0.14 },
  )
  return join([outer, inner])
}

// ---------------------------------------------------------------- arms
// A straight arm from a to b with a rounded-box section that tapers along it.
export function armGeometry(a, b, [w0, h0], [w1, h1], { n = 5, rise = 0 } = {}) {
  const d = b.clone().sub(a)
  const len = d.length()
  d.normalize()
  const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(side, d)
  const NU = 24
  const NV = 48
  return grid(NU + 1, NV + 1, (i, j, P, U) => {
    const t = i / NU
    const k = smooth(t)
    const f = (j / NV) * TAU
    const w = lerp(w0, w1, k) / 2
    const h = lerp(h0, h1, k) / 2
    P.copy(a)
      .addScaledVector(d, len * t)
      .addScaledVector(side, w * spow(Math.cos(f), 2 / n))
      .addScaledVector(up, h * spow(Math.sin(f), 2 / n) + rise * Math.sin(Math.PI * t))
    U.set((t * len) / 1.5, (j / NV) * 4)
  })
}

// ---------------------------------------------------------------- propeller
// One folding blade along +z from its hinge pin, leading edge towards -x:
// a narrow root, the widest chord a third of the way out, washout along the
// span and a raked tip. `mirror` gives the blade for a prop turning the other way.
export function bladeGeometry(mirror = false) {
  const L = PROP_R - HINGE
  const st = [0, 0.12, 0.3, 0.55, 0.85, 1.2]
  for (let k = 1; k <= 22; k++) st.push(1.2 + ((L - 2.4) * k) / 22)
  for (const d of [0.9, 0.62, 0.4, 0.24, 0.12, 0.05, 0]) st.push(L - d)
  const chord = profile([[0, 0.62], [0.35, 0.78], [1.2, 1.3], [2.9, 1.82], [5.2, 1.6], [7.6, 1.2], [L - 0.9, 0.96], [L, 0.9]])
  const frames = st.map((r) => {
    const q = r / L
    const tip = smooth((r - (L - 1.0)) / 1.0)
    const c = chord(r) * (1 - 0.72 * tip ** 2.2)
    const root = smooth(r / 1.4)
    return {
      O: new THREE.Vector3(-0.36 * c + 0.42 * tip * tip, 0.02 * root, r),
      n: new THREE.Vector3(0, 1, 0),
      c,
      tc: lerp(0.3, 0.085, root),
      m: 0.045 * root,
      tw: THREE.MathUtils.degToRad(lerp(23, 6.5, smooth(q * 1.15)) * root),
      q,
    }
  })
  const rows = frames.map((f) => rib(f, 1, 14, f.q))
  const g = join([loft(rows, { flip: true }), ...ladder(...chordPair(frames[0], 0, 1, 8)), ...ladder(...chordPair(frames[frames.length - 1], 0, 1, 8))])
  if (mirror) {
    g.scale(-1, 1, 1)
    const idx = g.index.array
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.computeVertexNormals()
  }
  return g
}

// ---------------------------------------------------------------- turned parts
const V2 = (x, y) => new THREE.Vector2(x, y)
export const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg)

// the motor's bell: a cup with a chamfered rim, open underneath over the windings
export const bellGeometry = () =>
  lathe([[1.08, 0], [1.33, 0.04], [1.36, 0.14], [1.36, 0.86], [1.3, 1.02], [1.12, 1.14], [0.56, 1.17], [0.5, 1.26], [0.36, 1.3], [0, 1.3]], 72)
// the pod at the end of an arm that the motor sits in
export const podGeometry = () =>
  lathe([[0, -0.78], [1.0, -0.78], [1.3, -0.7], [1.46, -0.5], [1.5, -0.2], [1.5, 0.5], [1.44, 0.68], [1.3, 0.75], [0, 0.75]], 64)
// a front landing leg, hanging from the pod: an oval blade down to a rubber foot
export function legGeometry(len) {
  const g = lathe([[0.5, -len + 0.36], [0.47, -len + 0.5], [0.5, -len * 0.85], [0.66, -len * 0.4], [0.8, -0.5], [0.86, 0]], 40)
  g.scale(1, 1, 0.66)
  g.computeVertexNormals()
  return g
}
export function footGeometry() {
  const g = lathe([[0, 0], [0.36, 0], [0.5, 0.05], [0.55, 0.2], [0.5, 0.38]], 40)
  g.scale(1, 1, 0.7)
  g.computeVertexNormals()
  return g
}
// lens parts, about the y axis with the front of the lens at +y
export const lensRingGeometry = () => lathe([[1.08, -0.1], [1.1, 0.2], [1.06, 0.3], [0.94, 0.33], [0.88, 0.27], [0.86, 0.08]], 96)
export const lensHoodGeometry = () => lathe([[0.62, 0.08], [0.6, -0.06], [0.52, -0.16], [0.44, -0.2]], 64)
export const lensGlassGeometry = () => {
  const pts = []
  for (let k = 0; k <= 12; k++) {
    const a = (k / 12) * 0.62
    pts.push([Math.sin(a) * 0.76, Math.cos(a) * 0.76 - 0.76 * Math.cos(0.62)])
  }
  return lathe(pts.reverse(), 64)
}

// a flat strap with round ends, in the xy plane, t thick: the gimbal's arms
export function strapGeometry(pts, r, t) {
  const s = new THREE.Shape()
  const n = pts.length
  // the outline is the hull of circles of radius r on a polyline: walk out and back
  const off = (i, sign) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [pts[i][0] - ((b[1] - a[1]) / l) * r * sign, pts[i][1] + ((b[0] - a[0]) / l) * r * sign]
  }
  const dir = (i, j) => Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0])
  s.moveTo(...off(0, 1))
  for (let i = 1; i < n; i++) s.lineTo(...off(i, 1))
  const a1 = dir(n - 2, n - 1)
  s.absarc(pts[n - 1][0], pts[n - 1][1], r, a1 + Math.PI / 2, a1 - Math.PI / 2, true)
  for (let i = n - 2; i >= 0; i--) s.lineTo(...off(i, -1))
  const a0 = dir(0, 1)
  s.absarc(pts[0][0], pts[0][1], r, a0 - Math.PI / 2, a0 - (3 * Math.PI) / 2, true)
  const g = new THREE.ExtrudeGeometry(s, { depth: t - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 20 })
  g.translate(0, 0, -(t - 0.08) / 2)
  return g
}

// a flat plate w x h with corners of radius r, t thick, facing +z: buttons, windows, covers
export function plateGeometry(w, h, r, t, bevel = 0.02) {
  const s = new THREE.Shape()
  const x = w / 2 - bevel
  const y = h / 2 - bevel
  const k = Math.max(0.001, r - bevel)
  s.moveTo(-x + k, -y)
  s.lineTo(x - k, -y)
  s.absarc(x - k, -y + k, k, -Math.PI / 2, 0, false)
  s.lineTo(x, y - k)
  s.absarc(x - k, y - k, k, 0, Math.PI / 2, false)
  s.lineTo(-x + k, y)
  s.absarc(-x + k, y - k, k, Math.PI / 2, Math.PI, false)
  s.lineTo(-x, -y + k)
  s.absarc(-x + k, -y + k, k, Math.PI, Math.PI * 1.5, false)
  const d = Math.max(0.001, t - 2 * bevel)
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -d / 2)
  return g
}
