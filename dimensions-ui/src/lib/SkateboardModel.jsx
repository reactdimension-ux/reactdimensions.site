import { Suspense, lazy } from 'react'

// A complete skateboard at real size, in a photo studio: a seven-ply maple deck
// with concave and kicktails, grip tape with a grit normal map, a printed
// graphic under a clear coat, cast trucks with kingpins and bushings, and 54 mm
// urethane wheels on bearings. `lean` tilts the deck and the trucks steer;
// `rolling` spins the wheels. Click a wheel to flick it, click the deck to
// ollie. `view` flies the camera round a product sheet and `explode` pulls the
// hardware apart. Drag to orbit.
// (Thin wrapper: the scene lives in skateboard/SkateboardScene.jsx.)
const Scene = lazy(() => import('../skateboard/SkateboardScene.jsx'))

export default function SkateboardModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
