import { Suspense, lazy, useRef, useState } from 'react'

// A low-poly deck of 52 cards (54 with jokers) as a stack, a fan or a grid,
// with a shuffle button for the docs page.
// (Thin wrapper: the component lives in lowpolydeck/PlayingCardDeck.tsx.)
const Deck = lazy(() => import('../lowpolydeck/PlayingCardDeck.tsx').then((m) => ({ default: m.PlayingCardDeck })))

export default function LowPolyCardDeckModel({ height = 520, style, ...props }) {
  const deck = useRef(null)
  const [hint, setHint] = useState(false)
  const pill = { position: 'absolute', zIndex: 5, border: 'none', cursor: 'pointer', background: '#f7f2e4', color: '#1d2a4f', borderRadius: 999, boxShadow: '0 4px 14px rgba(0,0,0,.28)' }
  return (
    <div style={{ position: 'relative', width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Deck ref={deck} {...props} />
      </Suspense>
      <button type="button" style={{ ...pill, left: 12, top: 12, padding: '11px 18px', font: '600 11px/1 ui-monospace, Menlo, monospace', letterSpacing: '0.1em', textTransform: 'uppercase' }} onClick={() => deck.current?.shuffle()}>
        Shuffle
      </button>
      {hint && (
        <div role="tooltip" style={{ position: 'absolute', zIndex: 5, right: 12, bottom: 50, maxWidth: 300, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.95)', color: '#2a2925', font: '500 11px/1.6 ui-monospace, Menlo, monospace' }}>
          Hover a card to lift it · click to bring it up close, click again to turn it over · click away or press Escape to put it back · drag to orbit, scroll to zoom · Shuffle reorders the stack and the fan
        </div>
      )}
      <button
        type="button"
        aria-label="How to use"
        aria-expanded={hint}
        onClick={() => setHint((h) => !h)}
        style={{ ...pill, right: 12, bottom: 12, width: 30, height: 30, padding: 0, font: 'italic 700 15px/1 Georgia, serif' }}
      >
        i
      </button>
    </div>
  )
}
