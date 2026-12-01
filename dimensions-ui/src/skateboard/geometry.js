import * as THREE from 'three'

// Skateboard dimensions. 1 unit = 1 cm. An 8.0" x 31.5" popsicle deck, seven
// plies of maple 1.1 cm thick, with concave across the width and a kicktail at
// each end, on two trucks with 54 mm wheels. The nose is at +x.
export const L = 80
export const W = 20.3
export const T = 1.1
export const AXLE_Y = 2.7 // wheel centre height: 54 mm wheels
export const WHEEL_R = 2.7
export const WHEEL_W = 3.2
export const DECK_Y = 7.6 // deck top at the centre line, between the trucks
export const TRUCK_X = 20 // truck centres from the middle of the deck
export const AXLE_HALF = 10.6 // from the board centre line to each wheel centre
export const HOLES = [
  [-2.7, -2.05],
  [2.7, -2.05],
  [-2.7, 2.05],
  [2.7, 2.05],
] // bolt pattern round each truck centre: [x, z]

const A = L / 2
const B = W / 2
const RN = 12.5 // the nose and tail are a stretched half-circle this long

// popsicle plan: parallel rails, then an elliptical end
export const halfWidth = (x) => {
  const d = Math.abs(x) - (A - RN)
  return d <= 0 ? B : B * Math.sqrt(Math.max(0, 1 - (d / RN) * (d / RN)))
}
// kicktails: flat between the trucks, rising 5 cm over the last 14 cm
export const kick = (x) => {
  const d = Math.abs(x) - 26
  return d > 0 ? 5 * Math.pow(d / 14, 1.9) : 0
}
// concave: the rails sit 0.85 cm above the centre line
export const topY = (x, z) => DECK_Y + kick(x) + 0.85 * (z / B) * (z / B)

// The deck as three geometries: grip-taped top, printed bottom, and the ply
// edge all the way round. Sampled closer together toward the rounded ends.
export function deckGeometry() {
  const NS = 180
  const NT = 40
  const xs = Array.from({ length: NS + 1 }, (_, i) => A * Math.sin(-Math.PI / 2 + (Math.PI * i) / NS))
  const ts = Array.from({ length: NT + 1 }, (_, j) => Math.sin(-Math.PI / 2 + (Math.PI * j) / NT))

  const surface = (drop, flip) => {
    const pos = []
    const uv = []
    const idx = []
    for (let i = 0; i <= NS; i++) {
      for (let j = 0; j <= NT; j++) {
        const x = xs[i]
        const z = halfWidth(x) * ts[j]
        pos.push(x, topY(x, z) - drop, z)
        uv.push(x / L + 0.5, flip ? z / W + 0.5 : 0.5 - z / W)
      }
    }
    for (let i = 0; i < NS; i++) {
      for (let j = 0; j < NT; j++) {
        const a = i * (NT + 1) + j
        const b = a + NT + 1
        if (flip) idx.push(a, b, a + 1, b, b + 1, a + 1)
        else idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }

  // the edge: one loop round the outline, top rail to bottom rail
  const ring = []
  for (let i = 0; i <= NS; i++) ring.push([xs[i], halfWidth(xs[i])])
  for (let i = NS; i >= 0; i--) ring.push([xs[i], -halfWidth(xs[i])])
  const pos = []
  const uv = []
  const idx = []
  let run = 0
  ring.forEach(([x, z], k) => {
    if (k) run += Math.hypot(x - ring[k - 1][0], z - ring[k - 1][1])
    const y = topY(x, z)
    pos.push(x, y, z, x, y - T, z)
    uv.push(run / 12, 1, run / 12, 0)
  })
  for (let k = 0; k < ring.length - 1; k++) {
    const a = k * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const edge = new THREE.BufferGeometry()
  edge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  edge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  edge.setIndex(idx)
  edge.computeVertexNormals()

  return { top: surface(0, false), bottom: surface(T, true), edge }
}

// A 54 mm urethane wheel, turned round its own y axis: rounded lips, a slightly
// recessed face, and the bore for the bearings.
export function wheelProfile() {
  return [
    [0.72, -1.28],
    [1.86, -1.28],
    [1.96, -1.55],
    [2.3, -1.6],
    [2.6, -1.4],
    [2.7, -0.95],
    [2.72, 0],
    [2.7, 0.95],
    [2.6, 1.4],
    [2.3, 1.6],
    [1.96, 1.55],
    [1.86, 1.28],
    [0.72, 1.28],
  ].map(([r, y]) => new THREE.Vector2(r, y))
}

// The cast hanger seen from above: wide at the middle, tapering to the axle ends.
export function hangerGeometry() {
  const s = new THREE.Shape()
  const pts = [
    [-1.9, 0],
    [-1.75, 3.2],
    [-1.0, 6.4],
    [-0.85, 8.6],
    [-0.7, 9.1],
    [0.7, 9.1],
    [0.85, 8.6],
    [1.0, 6.4],
    [1.75, 3.2],
    [1.9, 0],
    [1.75, -3.2],
    [1.0, -6.4],
    [0.85, -8.6],
    [0.7, -9.1],
    [-0.7, -9.1],
    [-0.85, -8.6],
    [-1.0, -6.4],
    [-1.75, -3.2],
  ]
  s.moveTo(...pts[0])
  pts.slice(1).forEach((p) => s.lineTo(...p))
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.22, bevelSegments: 4, curveSegments: 8 })
  g.translate(0, 0, -0.65)
  g.rotateX(Math.PI / 2) // shape y -> world z, extrusion -> world y
  return g
}
