import { Suspense, lazy } from 'react'

// A folding camera drone at real size, in a photo studio. The body is one
// lofted hull cut into nose, tub, tail and battery cover; the arms are carbon
// weave under a clear coat; each motor shows its copper windings; the props
// are hinged blades with pale tips. The camera hangs in a three-axis gimbal
// that holds it level in the hover and tips with `tilt`. Click the drone to
// start the motors, switch on `hover` to take off. `view` flies the camera
// round a product sheet (front, back, sides, top, bottom, gimbal, motor), and
// `explode` lifts the cover, the battery, the bells and the props apart.
// (Thin wrapper: the scene lives in drone/DroneScene.jsx.)
const Scene = lazy(() => import('../drone/DroneScene.jsx'))

export default function CameraDroneModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
