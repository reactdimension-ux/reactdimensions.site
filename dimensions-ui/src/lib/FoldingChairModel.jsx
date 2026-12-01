import { Suspense, lazy } from 'react'

// A steel-frame folding chair at real size: crossed powder-coated tubes on
// rubber glides, a moulded seat that pivots on the long tubes and a curved,
// perforated backrest riveted to them. `fold` folds it flat (click the chair
// to fold or open it), `explode` pulls it apart, and `view` flies the camera
// round the views of a product sheet. Drag to orbit.
// (Thin wrapper: the scene lives in foldingchair/FoldingChairScene.jsx.)
const Scene = lazy(() => import('../foldingchair/FoldingChairScene.jsx'))

export default function FoldingChairModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
