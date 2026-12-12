# Low-poly playing cards

A full deck in React Three Fiber. The artwork is drawn with flat polygons on a canvas at run time, so there are no image files.

```tsx
import { useRef } from 'react'
import { PlayingCardDeck, type PlayingCardDeckHandle } from './lowpolydeck'

const deck = useRef<PlayingCardDeckHandle>(null)

<div style={{ height: 560 }}>
  <PlayingCardDeck ref={deck} layout="fan" includeJokers />
</div>
<button onClick={() => deck.current?.shuffle()}>Shuffle</button>
```

A single card goes inside your own `<Canvas>`:

```tsx
<PlayingCard suit="hearts" rank="Q" faceUp={false} position={[0, 0, 0]} onClick={toggle} />
<PlayingCard joker="black" />
```

## `PlayingCardDeck`

| Prop | Type | Default | |
|---|---|---|---|
| `layout` | `'stack' \| 'fan' \| 'grid'` | `'grid'` | Changes are animated |
| `faceUp` | `boolean` | `true` | All cards |
| `includeJokers` | `boolean` | `false` | 52 or 54 cards |
| `background`, `tableColor` | `string` | dark green | |
| `autoRotate` | `boolean` | `false` | Pauses while a card is open |
| `onFocusChange` | `(card \| null) => void` | | The card opened by a click |
| `className`, `style` | | | On the wrapper, which fills its parent |

Ref: `shuffle()` reorders the pile (`stack` and `fan`). `grid` always stays sorted by suit, so there you only see the scatter.

Controls: hover lifts a card · click opens it · click again or **Flip** turns it over · click elsewhere, **Close** or Escape puts it back · drag to orbit, scroll to zoom.

## `PlayingCard`

`suit` + `rank`, or `joker`, plus `faceUp`, `position`, `rotation`, `scale`, `onClick`. It is 1 × 1.4 scene units, faces +z and flips about y.

## Notes

- One material and one atlas texture (2880 × 3528) serve every card. Each card is one mesh. They are disposed when the last card unmounts.
- The canvas renders on demand, so an idle deck costs nothing.
- With `prefers-reduced-motion`, flips, layout changes and camera moves happen instantly and auto-rotate is off.
