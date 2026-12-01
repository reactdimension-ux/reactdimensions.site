import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Skateboard from './Skateboard.jsx'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'

const BG = '#eef0f1'

// The views of a product sheet. 1 unit = 1 cm: the board is 80 long, 21 wide and 12 tall.
const VIEWS = {
  'three-quarter': (a) => from(V(0, 5, 0), V(-0.5, 0.55, 0.72), fit(86, 34, a) * 1.05),
  top: (a) => from(V(0, 7.6, 0), V(0, 1, 0.0001), fit(84, 24, a)),
  bottom: (a) => from(V(0, 4, 0), V(0, -1, 0.0001), fit(84, 26, a)),
  side: (a) => from(V(0, 6, 0), V(0, 0.03, 1), fit(84, 16, a)),
  front: () => from(V(0, 5, 0), V(1, 0.1, 0.0001), 84),
  'rear-quarter': (a) => from(V(0, 5, 0), V(0.5, 0.5, -0.72), fit(86, 34, a) * 1.05),
  truck: () => from(V(20, 4.2, 0), V(0.35, -0.08, 0.93), 46),
  wheel: () => from(V(20, 2.8, 10.6), V(0.42, 0.2, 0.88), 20),
  exploded: (a) => from(V(0, 13, 0), V(-0.42, 0.42, 0.8), fit(92, 44, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function SkateboardScene({ view = 'three-quarter', explode = 0, autoRotate = false, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 1, far: 1200 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}>
        <color attach="background" args={[BG]} />
        <hemisphereLight args={['#ffffff', '#b9bcbf', 0.32]} />
        <directionalLight position={[-18, 110, 34]} intensity={1.05} color="#fffaf2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={10} shadow-blurSamples={20}>
          <orthographicCamera attach="shadow-camera" args={[-55, 55, 55, -55, 10, 240]} />
        </directionalLight>
        <directionalLight position={[40, 30, -60]} intensity={0.4} color="#e8efff" />
        <Studio />
        <Skateboard explode={view === 'exploded' ? 1 : explode} {...props} />
        {/* the floor is only its shadows, so it runs seamlessly into the backdrop */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
          <planeGeometry args={[600, 600]} />
          <shadowMaterial opacity={0.13} />
        </mesh>
        <ContactShadows position={[0, 0.002, 0]} scale={130} resolution={1024} blur={2.4} far={12} opacity={0.6} color="#1b1e22" />
        <CameraRig view={view} views={VIEWS} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={10} maxDistance={320} maxPolarAngle={Math.PI - 0.05} />
      </Canvas>
      <InfoHint>Click the deck to ollie · click a wheel to flick it · turn on rolling, or lean the deck to see the trucks steer · drag to orbit</InfoHint>
    </div>
  )
}
