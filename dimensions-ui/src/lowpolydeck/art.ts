// All the card artwork, drawn with flat polygons on one canvas atlas: the 52
// faces, two jokers, the shared back and a plain swatch for the card edges.
// No image files. Curves are never used, so everything reads as low-poly.

import { JOKERS, RANKS, SUITS, cardId, createDeck, type CardId, type Joker, type Rank, type Suit } from './cards'

export const CELL_W = 360
export const CELL_H = 504
export const COLS = 8
export const ROWS = 7

export type CellKey = CardId | 'back' | 'edge'

const ORDER: CellKey[] = [...createDeck(true).map(cardId), 'back', 'edge']

/** Top-left pixel of a card's cell in the atlas. */
export function cellOrigin(key: CellKey): [number, number] {
  const i = ORDER.indexOf(key)
  return [(i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H]
}

const PAPER = '#f7f2e4'
const EDGE = '#d9d1bc'
const RED = '#c9313d'
const INK = '#262832'
const GOLD = '#e2ab3c'
const BLUE = '#33618e'
const SKIN = '#f1c59c'
const HAIR = '#7a4a2b'
const SILVER = '#c9ced8'
const WHITE = '#fbfaf6'
const NAVY = '#1d2a4f'

export const suitColor = (suit: Suit) => (suit === 'hearts' || suit === 'diamonds' ? RED : INK)

type Pt = [number, number]
type G = CanvasRenderingContext2D

/** Lighten (k > 0) or darken (k < 0) a #rrggbb colour. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const to = k > 0 ? 255 : 0
  const mix = (v: number) => Math.round(v + (to - v) * Math.abs(k))
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`
}

function poly(g: G, pts: Pt[], fill: string) {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

/** A polygon split into triangles round its centre, each lit by the way it faces. */
function facet(g: G, pts: Pt[], color: string, strength = 0.2, centre?: Pt) {
  const [cx, cy] = centre ?? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
  poly(g, pts, color)
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const mx = (a[0] + b[0]) / 2 - cx
    const my = (a[1] + b[1]) / 2 - cy
    // light from the upper left
    const lit = (-mx * 0.6 - my * 0.8) / (Math.hypot(mx, my) || 1)
    const fill = shade(color, lit * strength)
    poly(g, [[cx, cy], a, b], fill)
    g.strokeStyle = fill
    g.lineWidth = 0.6
    g.stroke()
  })
}

const ngon = (x: number, y: number, r: number, n: number, turn = 0): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return [x + Math.cos(a) * r, y + Math.sin(a) * r]
  })

const diamond = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y - h / 2],
  [x + w / 2, y],
  [x, y + h / 2],
  [x - w / 2, y],
]

// suit outlines in a unit box centred on the origin, y down
const HEART: Pt[] = [
  [0, -0.24], [0.13, -0.42], [0.3, -0.46], [0.45, -0.35], [0.5, -0.16], [0.43, 0.04], [0, 0.48],
  [-0.43, 0.04], [-0.5, -0.16], [-0.45, -0.35], [-0.3, -0.46], [-0.13, -0.42],
]
const SPADE: Pt[] = [
  [0, -0.5], [0.22, -0.27], [0.43, -0.06], [0.48, 0.13], [0.4, 0.28], [0.24, 0.33], [0.06, 0.2],
  [0.2, 0.5], [-0.2, 0.5], [-0.06, 0.2], [-0.24, 0.33], [-0.4, 0.28], [-0.48, 0.13], [-0.43, -0.06], [-0.22, -0.27],
]

function pip(g: G, suit: Suit, x: number, y: number, size: number, flip = false, color = suitColor(suit)) {
  const s = flip ? -size : size
  const at = (pts: Pt[]): Pt[] => pts.map(([px, py]) => [x + px * s, y + py * s])
  if (suit === 'hearts') facet(g, at(HEART), color, 0.22, at([[0, -0.02]])[0])
  else if (suit === 'spades') facet(g, at(SPADE), color, 0.3, at([[0, 0.02]])[0])
  else if (suit === 'diamonds') facet(g, at([[0, -0.5], [0.38, 0], [0, 0.5], [-0.38, 0]]), color, 0.28)
  else {
    facet(g, at([[0, 0], [0.16, 0.5], [-0.16, 0.5]]), color, 0.3)
    for (const [cx, cy] of [[0, -0.25], [-0.25, 0.11], [0.25, 0.11]] as Pt[]) {
      const [p] = at([[cx, cy]])
      facet(g, ngon(p[0], p[1], size * 0.24, 7, flip ? Math.PI / 2 : -Math.PI / 2), color, 0.3)
    }
    poly(g, at([[0, -0.1], [0.12, 0.08], [-0.12, 0.08]]), color)
  }
}

// ---- number cards and the ace ----
const L = 108
const C = CELL_W / 2
const R = CELL_W - 108
const TOP = 100
const BOT = CELL_H - 100
const MID = CELL_H / 2
const Q1 = TOP + (BOT - TOP) / 3
const Q3 = TOP + ((BOT - TOP) * 2) / 3
const PIPS: Record<string, Pt[]> = {
  '2': [[C, TOP], [C, BOT]],
  '3': [[C, TOP], [C, MID], [C, BOT]],
  '4': [[L, TOP], [R, TOP], [L, BOT], [R, BOT]],
  '5': [[L, TOP], [R, TOP], [C, MID], [L, BOT], [R, BOT]],
  '6': [[L, TOP], [R, TOP], [L, MID], [R, MID], [L, BOT], [R, BOT]],
  '7': [[L, TOP], [R, TOP], [C, (TOP + MID) / 2], [L, MID], [R, MID], [L, BOT], [R, BOT]],
  '8': [[L, TOP], [R, TOP], [C, (TOP + MID) / 2], [L, MID], [R, MID], [C, (MID + BOT) / 2], [L, BOT], [R, BOT]],
  '9': [[L, TOP], [R, TOP], [L, Q1], [R, Q1], [C, MID], [L, Q3], [R, Q3], [L, BOT], [R, BOT]],
  '10': [[L, TOP], [R, TOP], [C, (TOP + Q1) / 2], [L, Q1], [R, Q1], [L, Q3], [R, Q3], [C, (Q3 + BOT) / 2], [L, BOT], [R, BOT]],
}

/** Run a drawing twice: as is, and turned half way round the card. */
function twice(g: G, draw: () => void) {
  draw()
  g.save()
  g.translate(CELL_W, CELL_H)
  g.rotate(Math.PI)
  draw()
  g.restore()
}

function indices(g: G, rank: Rank, suit: Suit) {
  twice(g, () => {
    g.fillStyle = suitColor(suit)
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.font = '700 58px Georgia, "Times New Roman", serif'
    g.save()
    g.translate(38, 62)
    if (rank === '10') g.scale(0.7, 1)
    g.fillText(rank, 0, 0)
    g.restore()
    pip(g, suit, 38, 94, 40)
  })
}

// ---- court figures: one half-length figure, mirrored top and bottom ----
function face(g: G) {
  // neck, then a six-sided face lit down the left
  poly(g, [[164, 160], [196, 160], [200, 190], [160, 190]], shade(SKIN, -0.18))
  poly(g, [[180, 96], [146, 106], [142, 140], [156, 166], [180, 178]], shade(SKIN, 0.12))
  poly(g, [[180, 96], [214, 106], [218, 140], [204, 166], [180, 178]], shade(SKIN, -0.08))
  for (const x of [165, 195]) {
    poly(g, diamond(x, 130, 14, 8), INK)
    poly(g, [[x - 9, 119], [x + 9, 118], [x + 8, 122], [x - 8, 123]], HAIR)
  }
  poly(g, [[180, 128], [187, 150], [178, 151]], shade(SKIN, -0.22))
}

function torso(g: G, main: string, second: string) {
  poly(g, [[180, 178], [128, 188], [88, 214], [84, MID], [180, MID]], shade(main, 0.08))
  poly(g, [[180, 178], [232, 188], [272, 214], [276, MID], [180, MID]], shade(main, -0.14))
  poly(g, [[180, 184], [148, 188], [180, MID]], shade(second, 0.14))
  poly(g, [[180, 184], [212, 188], [180, MID]], shade(second, -0.12))
  facet(g, [[128, 188], [180, 210], [232, 188], [212, 182], [180, 194], [148, 182]], GOLD, 0.3)
  for (const x of [112, 248]) facet(g, diamond(x, 230, 24, 32), GOLD, 0.35)
}

function king(g: G, suit: Suit) {
  torso(g, suitColor(suit), BLUE)
  face(g)
  // hair, beard and moustache
  facet(g, [[146, 104], [134, 118], [128, 164], [146, 176], [150, 134]], SILVER, 0.3)
  facet(g, [[214, 104], [226, 118], [232, 164], [214, 176], [210, 134]], SILVER, 0.3)
  facet(g, [[146, 148], [163, 160], [197, 160], [214, 148], [206, 190], [180, 214], [154, 190]], SILVER, 0.28, [180, 178])
  poly(g, [[180, 152], [157, 156], [150, 168], [178, 160]], WHITE)
  poly(g, [[180, 152], [203, 156], [210, 168], [182, 160]], shade(SILVER, -0.1))
  // crown: three spikes with jewels
  facet(g, [[142, 108], [138, 62], [160, 82], [180, 52], [200, 82], [222, 62], [218, 108]], GOLD, 0.32, [180, 96])
  for (const [x, y] of [[138, 60], [180, 50], [222, 60]] as Pt[]) facet(g, ngon(x, y, 7, 6), suitColor(suit), 0.4)
  facet(g, diamond(180, 96, 20, 18), RED, 0.4)
  // sword, held upright on the right
  facet(g, [[262, 76], [272, 94], [271, 196], [253, 196], [252, 94]], SILVER, 0.35)
  facet(g, [[238, 196], [286, 196], [282, 210], [242, 210]], GOLD, 0.3)
  facet(g, ngon(262, 222, 15, 6), SKIN, 0.16)
}

function queen(g: G, suit: Suit) {
  // long hair falls behind the shoulders
  facet(g, [[180, 86], [138, 98], [124, 144], [114, 204], [150, 214], [158, 120]], HAIR, 0.3, [138, 150])
  facet(g, [[180, 86], [222, 98], [236, 144], [246, 204], [210, 214], [202, 120]], HAIR, 0.3, [222, 150])
  torso(g, suitColor(suit), GOLD)
  face(g)
  poly(g, [[140, 102], [180, 90], [220, 102], [196, 100], [180, 108], [164, 100]], HAIR)
  poly(g, [[168, 160], [180, 156], [192, 160], [180, 167]], RED)
  // tiara
  facet(g, [[146, 100], [142, 78], [158, 86], [168, 64], [180, 80], [192, 64], [202, 86], [218, 78], [214, 100], [180, 92]], GOLD, 0.34, [180, 88])
  facet(g, ngon(180, 74, 7, 6), BLUE, 0.4)
  for (let i = -3; i <= 3; i++) facet(g, ngon(180 + i * 10, 196 - Math.abs(i) * 3, 5, 5), WHITE, 0.16)
  // a flower in her hand
  poly(g, [[99, 148], [105, 148], [118, 232], [110, 232]], '#3f7d55')
  poly(g, [[108, 188], [134, 176], [118, 198]], '#57995f')
  facet(g, ngon(101, 140, 22, 7, -Math.PI / 2), suit === 'clubs' || suit === 'spades' ? BLUE : RED, 0.36)
  facet(g, ngon(101, 140, 9, 5), GOLD, 0.34)
  facet(g, ngon(115, 224, 14, 6), SKIN, 0.16)
}

function jack(g: G, suit: Suit) {
  torso(g, BLUE, suitColor(suit))
  face(g)
  facet(g, [[146, 100], [134, 122], [132, 162], [150, 154], [150, 118]], HAIR, 0.3)
  facet(g, [[214, 100], [226, 122], [228, 162], [210, 154], [210, 118]], HAIR, 0.3)
  poly(g, [[167, 161], [193, 161], [186, 166], [174, 166]], shade(RED, -0.2))
  // soft cap with a feather
  facet(g, [[136, 108], [130, 86], [156, 64], [204, 60], [234, 80], [224, 108], [180, 96]], suitColor(suit), 0.34, [180, 84])
  poly(g, [[136, 108], [180, 96], [224, 108], [222, 116], [180, 105], [138, 116]], GOLD)
  poly(g, [[214, 82], [262, 46], [272, 64], [236, 84]], WHITE)
  poly(g, [[214, 82], [272, 64], [268, 84], [232, 90]], SILVER)
  // halberd, held on the left
  poly(g, [[98, 72], [106, 72], [106, MID], [98, MID]], HAIR)
  facet(g, [[102, 46], [114, 76], [102, 88], [90, 76]], SILVER, 0.36)
  facet(g, [[98, 84], [76, 92], [74, 116], [98, 108]], SILVER, 0.36)
  facet(g, ngon(102, 204, 15, 6), SKIN, 0.16)
}

function court(g: G, rank: 'J' | 'Q' | 'K', suit: Suit) {
  const frame: Pt[] = [[80, 36], [280, 36], [296, 52], [296, CELL_H - 52], [280, CELL_H - 36], [80, CELL_H - 36], [64, CELL_H - 52], [64, 52]]
  poly(g, frame, suit === 'hearts' || suit === 'diamonds' ? '#f6dfb4' : '#d8e2ea')
  g.save()
  g.beginPath()
  frame.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.clip()
  twice(g, () => {
    // faceted backdrop behind the figure
    poly(g, [[64, 36], [180, 120], [64, MID]], 'rgba(255,255,255,0.4)')
    poly(g, [[296, 36], [180, 120], [296, MID]], 'rgba(0,0,0,0.05)')
    if (rank === 'K') king(g, suit)
    else if (rank === 'Q') queen(g, suit)
    else jack(g, suit)
    pip(g, suit, rank === 'J' ? 136 : 92, rank === 'J' ? 56 : 58, rank === 'J' ? 26 : 30)
  })
  // the sash across the middle, where the two halves meet
  poly(g, [[64, MID - 8], [296, MID - 8], [296, MID + 8], [64, MID + 8]], GOLD)
  for (let x = 84; x < 290; x += 32) facet(g, diamond(x, MID, 18, 14), suitColor(suit), 0.35)
  g.restore()
  g.beginPath()
  frame.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.strokeStyle = GOLD
  g.lineWidth = 6
  g.stroke()
}

// ---- jokers: a faceted jester ----
function joker(g: G, kind: Joker) {
  const main = kind === 'red' ? RED : INK
  const second = kind === 'red' ? GOLD : '#7d8aa8'
  twice(g, () => {
    g.fillStyle = main
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.font = '700 30px Georgia, "Times New Roman", serif'
    'JOKER'.split('').forEach((ch, i) => g.fillText(ch, 34, 44 + i * 30))
    facet(g, ngon(34, 204, 14, 5, -Math.PI / 2), second, 0.4)
  })
  // burst behind the head
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const b = a + Math.PI / 16
    poly(g, [[180, 250], [180 + Math.cos(a) * 112, 250 + Math.sin(a) * 168], [180 + Math.cos(b) * 112, 250 + Math.sin(b) * 168]], kind === 'red' ? '#f3dcae' : '#d6dde8')
  }
  // cap: three points, each with a bell
  facet(g, [[140, 224], [96, 200], [72, 236], [92, 168], [134, 170], [172, 204]], main, 0.34)
  facet(g, [[150, 210], [152, 148], [184, 92], [212, 150], [210, 210], [180, 196]], second, 0.34, [180, 176])
  facet(g, [[220, 224], [264, 200], [288, 236], [268, 168], [226, 170], [188, 204]], main, 0.34)
  for (const [x, y] of [[72, 242], [184, 86], [288, 242]] as Pt[]) facet(g, ngon(x, y, 14, 7), GOLD, 0.45)
  // face
  facet(g, [[140, 218], [180, 200], [220, 218], [216, 268], [180, 298], [144, 268]], '#f6e3cf', 0.14, [180, 244])
  poly(g, [[136, 216], [180, 196], [224, 216], [180, 214]], GOLD)
  for (const x of [162, 198]) {
    poly(g, diamond(x, 236, 18, 26), main)
    poly(g, diamond(x, 236, 9, 9), INK)
  }
  facet(g, ngon(180, 254, 10, 6), RED, 0.4)
  poly(g, [[152, 266], [170, 274], [190, 274], [208, 266], [194, 286], [166, 286]], '#8e2430')
  poly(g, [[164, 275], [196, 275], [190, 279], [170, 279]], WHITE)
  // zig-zag ruff and tunic
  poly(g, [[142, 340], [218, 340], [240, 410], [180, 440], [120, 410]], shade(main, 0.05))
  poly(g, [[180, 340], [218, 340], [240, 410], [180, 440]], shade(main, -0.16))
  for (let i = 0; i < 6; i++) {
    const x = 114 + i * 22
    const y = 318 + (i === 0 || i === 5 ? -10 : 0)
    facet(g, [[180, 292], [x, y], [x + 11, y + 40], [x + 22, y]], i % 2 ? second : WHITE, 0.2)
  }
  for (const y of [376, 404]) facet(g, diamond(180, y, 18, 22), GOLD, 0.45)
}

// ---- the shared back: navy and gold lattice round a faceted mandala ----
function back(g: G) {
  poly(g, [[0, 0], [CELL_W, 0], [CELL_W, CELL_H], [0, CELL_H]], PAPER)
  const frame = (m: number, cut: number): Pt[] => [
    [m + cut, m], [CELL_W - m - cut, m], [CELL_W - m, m + cut], [CELL_W - m, CELL_H - m - cut],
    [CELL_W - m - cut, CELL_H - m], [m + cut, CELL_H - m], [m, CELL_H - m - cut], [m, m + cut],
  ]
  poly(g, frame(18, 16), NAVY)
  poly(g, frame(34, 13), GOLD)
  poly(g, frame(40, 11), NAVY)

  g.save()
  g.beginPath()
  frame(46, 10).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.clip()
  const w = 44
  const h = 58
  for (let row = -5; row <= 5; row++)
    for (let col = -4; col <= 4; col++)
      for (const half of [0, 0.5]) {
        const x = C + (col + half) * w
        const y = MID + (row + half) * h
        facet(g, diamond(x, y, w * 0.74, h * 0.74), GOLD, 0.32)
        poly(g, diamond(x, y, w * 0.4, h * 0.4), NAVY)
      }
  g.restore()

  poly(g, diamond(C, MID, 224, 300), NAVY)
  poly(g, diamond(C, MID, 204, 276), GOLD)
  poly(g, diamond(C, MID, 190, 258), NAVY)
  const ring = (r: number, n: number, turn: number) => ngon(C, MID, r, n, turn)
  facet(g, ring(82, 16, 0), GOLD, 0.3)
  poly(g, ring(68, 16, 0), NAVY)
  // two interlocking stars of facets
  const star = (outer: number, inner: number, turn: number): Pt[] =>
    Array.from({ length: 16 }, (_, i) => {
      const a = turn + (i / 16) * Math.PI * 2
      const r = i % 2 ? inner : outer
      return [C + Math.cos(a) * r, MID + Math.sin(a) * r]
    })
  facet(g, star(66, 30, -Math.PI / 2), GOLD, 0.45)
  facet(g, star(40, 18, -Math.PI / 2 + Math.PI / 8), NAVY, 0.3)
  facet(g, ring(15, 8, Math.PI / 8), GOLD, 0.45)
  for (const dy of [-106, 106]) facet(g, diamond(C, MID + dy, 30, 42), GOLD, 0.4)
}

function drawCell(g: G, key: CellKey) {
  if (key === 'edge') return poly(g, [[0, 0], [CELL_W, 0], [CELL_W, CELL_H], [0, CELL_H]], EDGE)
  if (key === 'back') return back(g)
  poly(g, [[0, 0], [CELL_W, 0], [CELL_W, CELL_H], [0, CELL_H]], PAPER)
  // a few large, barely-there facets so the stock is not dead flat
  poly(g, [[0, 0], [CELL_W * 0.7, 0], [0, CELL_H * 0.45]], 'rgba(255,255,255,0.45)')
  poly(g, [[CELL_W, CELL_H], [CELL_W * 0.2, CELL_H], [CELL_W, CELL_H * 0.5]], 'rgba(120,96,50,0.05)')

  for (const kind of JOKERS) if (key === `joker-${kind}`) return joker(g, kind)
  for (const suit of SUITS)
    for (const rank of RANKS) {
      if (key !== `${suit}-${rank}`) continue
      if (rank === 'J' || rank === 'Q' || rank === 'K') court(g, rank, suit)
      else if (rank === 'A') {
        facet(g, ngon(C, MID, 132, 12, Math.PI / 12), '#ece3cb', 0.3)
        poly(g, ngon(C, MID, 114, 12, Math.PI / 12), PAPER)
        pip(g, suit, C, MID, 178)
      } else for (const [x, y] of PIPS[rank]) pip(g, suit, x, y, 68, y > MID + 1)
      indices(g, rank, suit)
    }
}

/** Draws the whole atlas on a new canvas. */
export function drawAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = COLS * CELL_W
  canvas.height = ROWS * CELL_H
  const g = canvas.getContext('2d')
  if (!g) throw new Error('PlayingCard: no 2D canvas context')
  for (const key of ORDER) {
    const [x, y] = cellOrigin(key)
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.rect(0, 0, CELL_W, CELL_H)
    g.clip()
    drawCell(g, key)
    g.restore()
  }
  return canvas
}
