import { Suspense, lazy } from 'react'

// A studio condenser microphone at real size, in a photo studio. An anodised
// body under a woven-wire grille (worked out per pixel, wires going over and
// under), in a flat-strap yoke on a heavy base. Drag the front knobs for gain
// and headphone volume, click to mute, click the back knob for the polar
// pattern. Underneath: USB-C, a headphone jack, a 3/8" thread and XLR. `view`
// flies round the product sheet (front, back, sides, top, bottom, three-
// quarters, a close-up) and `exploded` lifts out grille, foam, capsule, shock
// mount and circuit board. Drag to orbit.
// (Thin wrapper: the scene lives in microphone/MicrophoneScene.jsx.)
const Scene = lazy(() => import('../microphone/MicrophoneScene.jsx'))

export default function MicrophoneModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
