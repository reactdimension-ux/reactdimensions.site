import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Microphone from './Microphone.jsx'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'

const BG = '#f2f2f1'

// The views of the product sheet. 1 unit = 1 cm: the microphone stands about
// 23 tall and 11.7 across the yoke knobs. `bottom` swings the body up in the
// yoke so its underside faces the camera, as on the sheet.
const VIEWS = {
  'three-quarter': (a) => from(V(0, 11.6, 0), V(-0.62, 0.2, 0.78), fit(12, 24, a) * 1.08),
  front: (a) => from(V(0, 11.5, 0), V(0, 0.03, 1), fit(12, 23.6, a)),
  back: (a) => from(V(0, 11.5, 0), V(0, 0.03, -1), fit(12, 23.6, a)),
  'left side': (a) => from(V(0, 11.5, 0), V(-1, 0.03, 0), fit(11, 23.6, a)),
  'right side': (a) => from(V(0, 11.5, 0), V(1, 0.03, 0), fit(11, 23.6, a)),
  top: () => from(V(0, 11, 0), V(0, 1, 0.0001), 66),
  bottom: (a) => from(V(0, 13.2, 3), V(0, -0.02, 1), fit(12, 9.5, a)),
  'rear-quarter': (a) => from(V(0, 11.6, 0), V(0.62, 0.2, -0.78), fit(12, 24, a) * 1.08),
  detail: () => from(V(0.2, 10.6, 2.2), V(0.45, -0.38, 1), 25),
  exploded: (a) => from(V(0, 22.6, 0), V(-0.4, 0.12, 1), fit(12, 45, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function MicrophoneScene({ view = 'three-quarter', explode = 0, tilt = 0, autoRotate = false, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 1, far: 800 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}>
        <color attach="background" args={[BG]} />
        <hemisphereLight args={['#ffffff', '#b9bcbf', 0.35]} />
        <directionalLight position={[-12, 50, 22]} intensity={1.15} color="#fffaf2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={10} shadow-blurSamples={20}>
          <orthographicCamera attach="shadow-camera" args={[-24, 24, 24, -24, 5, 140]} />
        </directionalLight>
        {/* a cool rim from behind picks out the grille's edge and the yoke */}
        <directionalLight position={[26, 18, -30]} intensity={0.55} color="#e8efff" />
        <Studio />
        <Microphone explode={view === 'exploded' ? 1 : explode} tilt={view === 'bottom' ? 90 : tilt} {...props} />
        {/* the floor is only its shadows, so it runs seamlessly into the backdrop */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
          <planeGeometry args={[500, 500]} />
          <shadowMaterial opacity={0.13} />
        </mesh>
        <ContactShadows position={[0, 0.002, 0]} scale={30} resolution={1024} blur={2} far={5} opacity={0.7} color="#1b1e22" />
        <CameraRig view={view} views={VIEWS} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={6} maxDistance={160} maxPolarAngle={Math.PI - 0.05} />
      </Canvas>
      <InfoHint>Drag the front knobs up or down for gain and headphone volume · click the top knob or the light to mute · click the back knob to change the polar pattern · try the bottom and exploded views · drag to orbit</InfoHint>
    </div>
  )
}
