import * as THREE from 'three'
import { grid, smooth } from '../airliner/geometry.js'
import { canvasTexture } from '../airliner/textures.js'

// A steel-frame folding chair with a moulded plastic seat and backrest, built
// from its real dimensions. Units are metres. x runs across the chair, y is
// up from the floor and +z is forward (the way the sitter faces).
//
// Each side has two tubes that cross like an X: the long one runs from the
// front foot up and back into the backrest, the rear leg from the back foot
// up and forward to a bracket under the front of the seat. The seat pivots on
// the long tubes; folding swings its front edge up and draws the rear legs in
// until everything lies flat in the plane of the long tubes.

// ---------------------------------------------------------------- frame
export const TUBE_R = 0.011 // 22 mm tube
export const FRONT_X = 0.222 // centre lines of the long tubes
export const REAR_X = 0.195 // the rear legs nest inside them
export const F = new THREE.Vector2(0.235, 0) // front foot (z, y)
export const T = new THREE.Vector2(-0.235, 0.8) // top of the long tube's line
export const U = T.clone().sub(F).normalize() // up the long tube
export const N = new THREE.Vector2(-U.y, U.x).negate() // forward, square to it
export const TILT = Math.atan2(-U.x, U.y) // the long tube's lean from upright

// a point on the long tube's line at height y
export const onTube = (y) => F.clone().addScaledVector(U, y / U.y)

// The seat pivots on the long tubes at Q; its top surface passes through Q.
export const Q = onTube(0.43)
export const SEAT = { back: -0.19, front: 0.235, A: 0.195, t: 0.03 }
// where the rear legs pin under the front of the seat, in the seat's own frame
export const REAR_PIN = new THREE.Vector2(0.2, -SEAT.t - TUBE_R)
export const B = new THREE.Vector2(-0.235, 0) // rear foot, open

// the seat's frame at fold angle phi: its forward axis turned up by phi
const axes = (phi) => [new THREE.Vector2(Math.cos(phi), Math.sin(phi)), new THREE.Vector2(-Math.sin(phi), Math.cos(phi))]
export const seatPoint = (phi, v, h) => {
  const [a, b] = axes(phi)
  return Q.clone().addScaledVector(a, v).addScaledVector(b, h)
}

const R0 = seatPoint(0, REAR_PIN.x, REAR_PIN.y)
// where the rear leg crosses the long tube; it slides through a slot here
export const C = (() => {
  const d1 = R0.clone().sub(B)
  const d2 = U
  const t = ((F.x - B.x) * d2.y - (F.y - B.y) * d2.x) / (d1.x * d2.y - d1.y * d2.x)
  return B.clone().addScaledVector(d1, t)
})()
export const REAR_LEN = R0.distanceTo(B)
// fully folded the seat lies (almost) along the long tubes
export const PHI_MAX = Math.atan2(U.y, U.x) - THREE.MathUtils.degToRad(4)

// The mechanism at fold k (0 open .. 1 folded): the seat angle, the rear
// leg's top pin and foot, all in the chair's (z, y) plane.
export function mechanism(k) {
  const phi = PHI_MAX * smooth(k)
  const R = seatPoint(phi, REAR_PIN.x, REAR_PIN.y)
  const foot = R.clone().addScaledVector(C.clone().sub(R).normalize(), REAR_LEN)
  return { phi, R, foot }
}

// the long tube, from the floor into the backrest, as a closed tube
export function longTubeGeometry() {
  const a = onTube(0.03)
  const b = onTube(0.76)
  return capsule(new THREE.Vector3(0, a.y, a.x), new THREE.Vector3(0, b.y, b.x))
}

// a straight tube from a to b (Vector3s) with rounded ends
export function capsule(a, b, r = TUBE_R) {
  const len = a.distanceTo(b)
  const g = new THREE.CapsuleGeometry(r, len, 6, 20)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  g.applyQuaternion(q)
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}

// The rear leg along +y from its foot (y = 0) to its pin (y = REAR_LEN): a
// tube whose top is pressed flat where it pins to the seat bracket.
export function rearLegGeometry() {
  const g = new THREE.CylinderGeometry(TUBE_R, TUBE_R, REAR_LEN - 0.05, 20, 1, true)
  g.translate(0, 0.03 + (REAR_LEN - 0.05) / 2, 0)
  return g
}
export function rearLegTipGeometry() {
  // the flattened end: a short tapered blade with a round end
  const s = new THREE.Shape()
  s.moveTo(-TUBE_R, 0)
  s.lineTo(TUBE_R, 0)
  s.lineTo(0.009, 0.03)
  s.absarc(0, 0.03, 0.009, 0, Math.PI, false)
  s.lineTo(-TUBE_R, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 16 })
  g.rotateY(Math.PI / 2)
  g.translate(-0.003, 0, 0)
  return g
}

// The rubber glide on each foot: a cup over the tube end with a rolled rim
// and a flat, slightly domed base. Along +y, its base at y = 0.
export function glideGeometry() {
  const r = TUBE_R + 0.0028
  const pts = [
    [0, 0],
    [r - 0.004, 0],
    [r - 0.0005, 0.0012],
    [r, 0.004],
    [r, 0.03],
    [r - 0.0012, 0.0322],
    [TUBE_R, 0.0326],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(pts, 32)
}

// The stamped link outside each long tube: a flat bar with round ends and a
// pressed-in stiffening rib, `len` between its two rivet holes. In the side
// (y-z) plane, running +z from the first hole, `t` thick along x.
export function linkGeometry(len = 0.07, w = 0.024, t = 0.0035) {
  const r = w / 2
  const s = new THREE.Shape()
  s.absarc(0, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false)
  s.absarc(len, 0, r, -Math.PI / 2, Math.PI / 2, false)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 3, curveSegments: 24 })
  // shape x runs forward (+z), its depth outward along x
  g.rotateY(-Math.PI / 2)
  g.translate(t / 2, 0, 0)
  return g
}
// the rib pressed along the middle of the link, standing proud of it
export function linkRibGeometry(len = 0.07) {
  const g = new THREE.CapsuleGeometry(0.0032, len - 0.03, 4, 12)
  g.rotateX(Math.PI / 2)
  g.scale(0.45, 1, 1)
  g.translate(0, 0, len / 2)
  return g
}

// a dome-headed rivet on +y, its head 9 mm across
export function rivetGeometry(r = 0.0045) {
  const pts = []
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2)
    pts.push(new THREE.Vector2(r * Math.sin(a), 0.0022 * Math.cos(a)))
  }
  return new THREE.LatheGeometry(pts, 24)
}

// ---------------------------------------------------------------- mouldings
// A moulded panel: a rounded-rectangle outline (a superellipse, a little
// narrower at one end), its top surface shaped by height(x, v), a rolled edge
// and a flat underside `t` below. Built in the panel's own frame: x across, v
// along its length (z), height up (y). Returns the sitting face and the rest
// separately so they can wear different materials.
export function mouldingGeometry({ A, v0, v1, t, height, taper = 0, n = 5 }) {
  const Bh = (v1 - v0) / 2
  const vc = (v0 + v1) / 2
  const NA = 96 // round the outline
  const NR = 22 // rings out to the edge
  const e = t / 2
  const outline = (th, out = new THREE.Vector2()) => {
    const c = Math.cos(th)
    const s = Math.sin(th)
    const k = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n)
    const v = vc + Bh * s * k
    const w = A * (1 + taper * ((v - vc) / Bh))
    return out.set(w * c * k, v)
  }
  const P = new THREE.Vector2()
  const P2 = new THREE.Vector2()
  const D = new THREE.Vector2()
  const ring = (j) => (j / (NA - 1)) * Math.PI * 2
  // the outward direction of the outline at angle th
  const outward = (th, out) => {
    outline(th - 0.002, P2)
    outline(th + 0.002, D)
    D.sub(P2)
    return out.set(D.y, -D.x).normalize()
  }
  const O = new THREE.Vector2()
  const top = grid(
    NR,
    NA,
    (i, j, p, uv) => {
      const r = (i / (NR - 1)) ** 0.7
      outline(ring(j), P)
      const x = P.x * r
      const v = vc + (P.y - vc) * r
      p.set(x, height(x, v), v)
      uv.set(x / (2 * A) + 0.5, (v - v0) / (v1 - v0))
    },
    { wrap: true },
  )
  const NE = 12
  const rest = grid(
    NE + NR,
    NA,
    (i, j, p, uv) => {
      const th = ring(j)
      outline(th, P)
      if (i < NE) {
        // the rolled edge, from the top face round to the underside
        const a = (i / (NE - 1)) * Math.PI
        outward(th, O)
        const x = P.x + O.x * e * Math.sin(a)
        const v = P.y + O.y * e * Math.sin(a)
        p.set(x, height(P.x, P.y) - e * (1 - Math.cos(a)), v)
      } else {
        const r = 1 - (i - NE) / (NR - 1)
        const x = P.x * r
        const v = vc + (P.y - vc) * r
        // the underside follows the top a wall thickness below it
        p.set(x, height(x, v) - t, v)
      }
      uv.set(p.x / (2 * A) + 0.5, (p.z - v0) / (v1 - v0))
    },
    { wrap: true },
  )
  return { top, rest }
}

// the seat: raised at the sides, dished in the middle, a waterfall front edge
// and a slight lift at the back
export function seatGeometry() {
  const { A, back, front, t } = SEAT
  return mouldingGeometry({
    A,
    v0: back,
    v1: front,
    t,
    taper: 0.04,
    height: (x, v) => {
      const a = x / A
      return 0.011 * a * a - 0.006 * (1 - a * a) * smooth((v - back) / 0.12) * smooth((front - v) / 0.12) - 0.028 * smooth((v - 0.13) / 0.1) ** 2 + 0.007 * smooth((0.02 - v) / 0.2) * smooth((v - back) / 0.03)
    },
  })
}

// The backrest: curved round the sitter, a little cupped top to bottom. Its
// own frame has v running down the long tubes and height pointing forward.
// The long tubes run up inside the backrest's side walls, so it is thick
// enough (and set back far enough) that they never show through its face.
export const BACK = { A: 0.226, half: 0.112, t: 0.032, centre: 0.72, sink: -0.019 }
export function backrestGeometry() {
  const { A, half, t } = BACK
  return mouldingGeometry({
    A,
    v0: -half,
    v1: half,
    t,
    n: 4.2,
    taper: -0.03, // v runs down the tubes: a little wider at the top

    height: (x, v) => 0.036 * (x / A) ** 2 - 0.006 * (v / half) ** 2,
  })
}

// ---------------------------------------------------------------- textures
// The moulded sitting faces: a field of perforation dimples, set in from the
// edge and thinning out towards it, over the fine spark-eroded texture of the
// tool. A bump map, plus a roughness map so the dimples read darker.
// `margin` and `band` are fractions of the width; the dimples stop `margin`
// from the edge and thin out over the `band` inside that.
export function perforationMaps({ cols, rows, margin = 0.08, band = 0.1, aspect = 2 }) {
  const W = 1024
  const H = Math.round(W / aspect)
  const draw = (ctx, kind) => {
    ctx.fillStyle = kind === 'bump' ? 'rgb(128,128,128)' : 'rgb(200,200,200)'
    ctx.fillRect(0, 0, W, H)
    const dx = W / cols
    const dy = H / rows
    const edge = (p, m, b) => THREE.MathUtils.clamp((0.5 - Math.abs(p - 0.5) - m) / b, 0, 1)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = (i + 0.5 + (j % 2) * 0.5) * dx
        const y = (j + 0.5) * dy
        // a tidy field whose dimples shrink away towards its edge
        const fade = edge(x / W, margin, band) * edge(y / H, margin * aspect, band * aspect)
        if (fade < 0.2) continue
        const r = Math.min(dx, dy) * (0.12 + 0.14 * fade)
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = kind === 'bump' ? 'rgb(60,60,60)' : 'rgb(255,255,255)'
        ctx.fill()
      }
    if (kind === 'bump') {
      const img = ctx.getImageData(0, 0, W, H)
      const d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * 10
        d[i] += n
        d[i + 1] += n
        d[i + 2] += n
      }
      ctx.putImageData(img, 0, 0)
    }
  }
  const bump = canvasTexture(W, H, (ctx) => draw(ctx, 'bump'))
  const rough = canvasTexture(W, H, (ctx) => draw(ctx, 'rough'))
  bump.colorSpace = THREE.NoColorSpace
  rough.colorSpace = THREE.NoColorSpace
  return { bump, rough }
}

// the fine texture alone, for the backs and undersides
export function grainMap() {
  const t = canvasTexture(256, 256, (ctx, W, H) => {
    const img = ctx.createImageData(W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = 128 + (Math.random() - 0.5) * 22
      d[i] = d[i + 1] = d[i + 2] = n
      d[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  })
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 3)
  return t
}
