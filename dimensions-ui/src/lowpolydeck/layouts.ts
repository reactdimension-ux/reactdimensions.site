// Where every card rests in each layout. The table is the y = 0 plane; a
// card at rest lies flat, its top towards -z, turned by `yaw` about y.

import { CARD_H, CARD_T, CARD_W, RANKS, SUITS, type CardIdentity } from './cards'

export type DeckLayout = 'stack' | 'fan' | 'grid'

export interface Pose {
  position: [number, number, number]
  yaw: number
}

/** The part of the table a layout covers, and how steeply to look at it. */
export interface Frame {
  width: number
  depth: number
  centreZ: number
  /** How far the cards rise off the table. */
  height: number
  elevation: number // camera angle above the table, radians
}

const GAP_X = 0.13
const GAP_Z = 0.15
const FAN_RADIUS = 3.7
const FAN_HALF = 1.31
const FAN_Z = 2.4

// a fixed scatter per place in the pile, so the stack is not ruler-straight
const jitter = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return s - Math.floor(s) - 0.5
}

const gridRows = (cards: CardIdentity[]) => (cards.some((c) => c.joker) ? SUITS.length + 1 : SUITS.length)

/** `order` is the card's place in the deck, 0 at the bottom. */
export function poseFor(layout: DeckLayout, card: CardIdentity, order: number, cards: CardIdentity[]): Pose {
  if (layout === 'stack')
    return { position: [jitter(order, 1) * 0.035, CARD_T / 2 + order * CARD_T * 1.02, jitter(order, 2) * 0.035], yaw: jitter(order, 3) * 0.07 }
  if (layout === 'fan') {
    const a = cards.length > 1 ? -FAN_HALF + (order / (cards.length - 1)) * FAN_HALF * 2 : 0
    return { position: [Math.sin(a) * FAN_RADIUS, CARD_T / 2 + order * 0.008, FAN_Z - Math.cos(a) * FAN_RADIUS], yaw: -a }
  }
  // grid: a row per suit, ace to king; the jokers on a last row
  const rows = gridRows(cards)
  const col = card.joker ? (card.joker === 'red' ? 5.5 : 6.5) : RANKS.indexOf(card.rank)
  const row = card.joker ? SUITS.length : SUITS.indexOf(card.suit)
  return { position: [(col - (RANKS.length - 1) / 2) * (CARD_W + GAP_X), CARD_T / 2, (row - (rows - 1) / 2) * (CARD_H + GAP_Z)], yaw: 0 }
}

export function frameFor(layout: DeckLayout, cards: CardIdentity[]): Frame {
  if (layout === 'stack') return { width: 2.8, depth: 2.6, centreZ: 0, height: cards.length * CARD_T, elevation: 0.85 }
  if (layout === 'fan') {
    const reach = FAN_RADIUS + CARD_H / 2
    const near = FAN_Z - Math.cos(FAN_HALF) * FAN_RADIUS + CARD_H / 2
    const far = FAN_Z - reach
    return { width: Math.sin(FAN_HALF) * reach * 2 + CARD_W * 0.6, depth: near - far, centreZ: (near + far) / 2, height: 0.4, elevation: 1.08 }
  }
  const rows = gridRows(cards)
  return { width: RANKS.length * (CARD_W + GAP_X), depth: rows * (CARD_H + GAP_Z), centreZ: 0, height: 0, elevation: 1.3 }
}
