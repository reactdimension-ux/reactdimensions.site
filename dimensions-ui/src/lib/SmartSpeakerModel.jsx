import { Suspense, lazy } from 'react'

// A fabric-wrapped smart speaker at real size, in a photo studio. The sleeve is
// a woven cloth with its own normal map and sheen; the plate has four working
// buttons and a ring of light that shows volume, listening and mute. The back
// has a recess with USB-C, a 3.5 mm jack and a switch. `view` flies the camera
// round a product sheet (front, back, side, top, underside, buttons, ports),
// and `exploded` pulls it apart into plate, light board, chassis, drivers,
// sleeve and base. Drag to orbit.
// (Thin wrapper: the scene lives in speaker/SpeakerScene.jsx.)
const Scene = lazy(() => import('../speaker/SpeakerScene.jsx'))

export default function SmartSpeakerModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
