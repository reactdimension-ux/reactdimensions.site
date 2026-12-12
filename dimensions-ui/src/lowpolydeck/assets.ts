// Geometry and materials for the cards. There is one material and one atlas
// texture for every card; each card's slab is a single mesh (one draw call)
// whose front, back and chamfer just point at different cells of the atlas.
// Everything is shared, counted, and disposed when the last card unmounts.

import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { CELL_H, CELL_W, COLS, ROWS, cellOrigin, drawAtlas, type CellKey } from './art'
import { CARD_H, CARD_T, CARD_W, type CardId } from './cards'

const CHAMFER = 0.012
const CORNER = 0.085

type P2 = [number, number]

// the card outline: a rectangle with two-facet corners, anticlockwise
function outline(w: number, h: number, r: number): P2[] {
  const pts: P2[] = []
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ]
  for (const [cx, cy, a0] of corners)
    for (let i = 0; i <= 2; i++) {
      const a = a0 + (i / 2) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  return pts
}

function cardGeometry(face: CellKey): THREE.BufferGeometry {
  const outer = outline(CARD_W, CARD_H, CORNER)
  const inner = outline(CARD_W - CHAMFER * 2, CARD_H - CHAMFER * 2, CORNER - CHAMFER)
  const positions: number[] = []
  const uvs: number[] = []

  const uvFor = (cell: CellKey, a: number, b: number): P2 => {
    const [x, y] = cellOrigin(cell)
    return [(x + a * CELL_W) / (COLS * CELL_W), 1 - (y + (1 - b) * CELL_H) / (ROWS * CELL_H)]
  }
  const push = (p: P2, z: number, uv: P2) => {
    positions.push(p[0], p[1], z)
    uvs.push(...uv)
  }
  // the two flat faces, as fans
  for (const [z, cell, dir] of [
    [CARD_T / 2, face, 1],
    [-CARD_T / 2, 'back', -1],
  ] as [number, CellKey, number][]) {
    const uv = ([x, y]: P2) => uvFor(cell, (x * dir) / CARD_W + 0.5, y / CARD_H + 0.5)
    for (let i = 1; i < inner.length - 1; i++) {
      const tri = dir > 0 ? [inner[0], inner[i], inner[i + 1]] : [inner[0], inner[i + 1], inner[i]]
      for (const p of tri) push(p, z, uv(p))
    }
  }
  // chamfer, side and chamfer, as three strips of quads
  const rings: [P2[], number][] = [
    [inner, -CARD_T / 2],
    [outer, -CARD_T / 2 + CHAMFER],
    [outer, CARD_T / 2 - CHAMFER],
    [inner, CARD_T / 2],
  ]
  const plain = uvFor('edge', 0.5, 0.5)
  for (let r = 0; r < rings.length - 1; r++) {
    const [a, za] = rings[r]
    const [b, zb] = rings[r + 1]
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      push(a[i], za, plain)
      push(a[j], za, plain)
      push(b[j], zb, plain)
      push(a[i], za, plain)
      push(b[j], zb, plain)
      push(b[i], zb, plain)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.computeVertexNormals() // not indexed, so every facet stays flat
  return g
}

// the highlight: a flat rim just outside the card
function rimGeometry(): THREE.BufferGeometry {
  const hole = outline(CARD_W, CARD_H, CORNER)
  const shape = new THREE.Shape(outline(CARD_W + 0.09, CARD_H + 0.09, CORNER + 0.045).map(([x, y]) => new THREE.Vector2(x, y)))
  shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)).reverse()))
  return new THREE.ShapeGeometry(shape)
}

export interface CardAssets {
  material: THREE.MeshStandardMaterial
  geometry: (id: CardId) => THREE.BufferGeometry
  rim: THREE.BufferGeometry
  rimMaterial: THREE.MeshBasicMaterial
  /** A box the size of the card, for pointer hits. */
  hit: THREE.BufferGeometry
  hitMaterial: THREE.MeshBasicMaterial
}

function createAssets(): CardAssets & { dispose: () => void } {
  const map = new THREE.CanvasTexture(drawAtlas())
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map, flatShading: true, roughness: 0.82, metalness: 0 })
  const cache = new Map<CardId, THREE.BufferGeometry>()
  const rim = rimGeometry()
  const rimMaterial = new THREE.MeshBasicMaterial({ color: '#ffc94a', side: THREE.DoubleSide })
  const hit = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T)
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  return {
    material,
    rim,
    rimMaterial,
    hit,
    hitMaterial,
    geometry(id) {
      let g = cache.get(id)
      if (!g) cache.set(id, (g = cardGeometry(id)))
      return g
    },
    dispose() {
      cache.forEach((g) => g.dispose())
      for (const d of [map, material, rim, rimMaterial, hit, hitMaterial]) d.dispose()
    },
  }
}

let shared: ReturnType<typeof createAssets> | null = null
let users = 0

/** The shared card assets; null until after the first render. */
export function useCardAssets(): CardAssets | null {
  const [assets, setAssets] = useState<CardAssets | null>(null)
  useEffect(() => {
    shared ??= createAssets()
    users += 1
    setAssets(shared)
    return () => {
      users -= 1
      // wait a tick, so a remount (or strict mode) reuses the atlas
      queueMicrotask(() => {
        if (users === 0 && shared) {
          shared.dispose()
          shared = null
        }
      })
    }
  }, [])
  return assets
}
