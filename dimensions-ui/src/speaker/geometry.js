import * as THREE from 'three'

// Smart speaker dimensions. 1 unit = 1 cm. A fabric-wrapped, slightly bulged
// cone 13.3 cm tall, on a soft-touch rubber plinth, under a flat control plate.
export const R_BASE = 5.12 // fabric radius at the plinth
export const R_TOP = 4.36 // fabric radius under the top rim
export const Y0 = 1.7 // top of the plinth = bottom of the fabric
export const Y1 = 15.0 // top edge of the fabric
export const TOP = 15.42 // the control plate surface
export const NOTCH = { w: 1.75, y0: 1.4, y1: 3.4, r: 0.35 } // the port recess in the back of the fabric

const V2 = (x, y) => new THREE.Vector2(x, y)

export function arc(cx, cy, r, a0, a1, n = 8) {
  const o = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    o.push(V2(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
  }
  return o
}

// the fabric bulges a hair between its two edges, like a pulled-tight sleeve
export const fabricR = (y) => {
  const t = (y - Y0) / (Y1 - Y0)
  return R_BASE + (R_TOP - R_BASE) * t + 0.14 * Math.sin(Math.PI * t)
}

export function fabricProfile() {
  const pts = []
  const N = 48
  for (let i = 0; i <= N; i++) {
    const y = Y0 + ((Y1 - 0.25 - Y0) * i) / N
    pts.push(V2(fabricR(y), y))
  }
  const r = fabricR(Y1 - 0.25)
  pts.push(...arc(r - 0.25, Y1 - 0.25, 0.25, 0, Math.PI / 2, 6))
  return pts
}

export function plinthProfile() {
  return [
    V2(0, 0),
    V2(4.5, 0),
    ...arc(4.5, 0.55, 0.55, -Math.PI / 2, 0, 8),
    V2(5.2, 0.9),
    V2(5.3, 1.25),
    V2(5.28, 1.5),
    V2(5.2, 1.64),
    V2(5.12, Y0),
    V2(0, Y0),
  ]
}

// the machined-look rim between the fabric and the control plate
export function rimProfile() {
  return [V2(4.41, Y1 - 0.12), V2(4.46, 15.08), V2(4.44, 15.24), V2(4.34, 15.36), V2(4.18, 15.415), V2(4.0, TOP)]
}

export function buttonProfile() {
  return [V2(0, 0), V2(0.64, 0), V2(0.64, 0.045), V2(0.6, 0.085), V2(0.5, 0.105), V2(0, 0.11)]
}

// where the four controls sit on the plate: [x, z]
export const BUTTONS = {
  plus: [0, -2.15],
  minus: [0, 2.15],
  action: [2.15, 0],
  mic: [-2.15, 0],
}
