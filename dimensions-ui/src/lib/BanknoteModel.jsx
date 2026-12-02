import { Suspense, lazy } from 'react'

// A banknote of a made-up country at real size, in a photo studio: cotton
// paper with security fibres, raised intaglio engraving, guilloche borders,
// per-note serials, a colour-shifting numeral, and a watermark and thread that
// appear when it is held to the light. The paper really bends (fold, curl,
// wear, a breeze); lay several out as a fan or a stack. Click to turn over.
// (Thin wrapper: the scene lives in banknote/BanknoteScene.jsx.)
const Scene = lazy(() => import('../banknote/BanknoteScene.jsx'))

export default function BanknoteModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
