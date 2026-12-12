export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const JOKERS = ['red', 'black'] as const

export type Suit = (typeof SUITS)[number]
export type Rank = (typeof RANKS)[number]
export type Joker = (typeof JOKERS)[number]

/** Which card: a suit and a rank, or a joker. */
export type CardIdentity = { suit: Suit; rank: Rank; joker?: never } | { joker: Joker; suit?: never; rank?: never }
export type CardId = `${Suit}-${Rank}` | `joker-${Joker}`

// scene units
export const CARD_W = 1
export const CARD_H = 1.4
export const CARD_T = 0.024

export const cardId = (c: CardIdentity): CardId => (c.joker ? `joker-${c.joker}` : `${c.suit}-${c.rank}`)

/** Every card, suit by suit (ace to king), with the jokers last. */
export function createDeck(includeJokers = false): CardIdentity[] {
  const cards: CardIdentity[] = SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })))
  if (includeJokers) cards.push(...JOKERS.map((joker) => ({ joker })))
  return cards
}
