import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Speaker from './Speaker.jsx'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'

const BG = '#eceeef'

// The views of a product sheet. 1 unit = 1 cm: the speaker is about 11 wide and 15 tall.
const VIEWS = {
  'three-quarter': (a) => from(V(0, 7.4, 0), V(-0.56, 0.52, 0.66), fit(12, 17, a) * 1.12),
  front: (a) => from(V(0, 7.6, 0), V(0, 0.02, 1), fit(11.5, 16.4, a)),
  back: (a) => from(V(0, 7.6, 0), V(0, 0.04, -1), fit(11.5, 16.4, a)),
  side: (a) => from(V(0, 7.6, 0), V(1, 0.02, 0), fit(11.5, 16.4, a)),
  'side-left': (a) => from(V(0, 7.6, 0), V(-1, 0.02, 0), fit(11.5, 16.4, a)),
  top: (a) => from(V(0, 15.4, 0), V(0, 1, 0.0001), fit(11.5, 11.5, a)),
  underside: (a) => from(V(0, 0, 0), V(0, -1, 0.0001), fit(11.5, 11.5, a)),
  'rear-quarter': (a) => from(V(0, 7.2, 0), V(0.56, 0.5, -0.68), fit(12, 17, a) * 1.12),
  buttons: () => from(V(0.6, 15.2, 0.4), V(-0.38, 0.62, 0.68), 13),
  ports: () => from(V(0, 2.5, -4.6), V(0.18, 0.12, -1), 10),
  exploded: (a) => from(V(0, 19.5, 0), V(-0.36, 0.14, 1), fit(15, 44, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function SpeakerScene({ view = 'three-quarter', explode = 0, autoRotate = false, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 1, far: 600 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}>
        <color attach="background" args={[BG]} />
        <hemisphereLight args={['#ffffff', '#b9bcbf', 0.3]} />
        <directionalLight position={[-9, 48, 16]} intensity={1.05} color="#fffaf2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={9} shadow-blurSamples={20}>
          <orthographicCamera attach="shadow-camera" args={[-20, 20, 20, -20, 5, 120]} />
        </directionalLight>
        <directionalLight position={[22, 14, -26]} intensity={0.4} color="#e8efff" />
        <Studio />
        <Speaker explode={view === 'exploded' ? 1 : explode} {...props} />
        {/* the floor is only its shadows, so it runs seamlessly into the backdrop */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
          <planeGeometry args={[400, 400]} />
          <shadowMaterial opacity={0.14} />
        </mesh>
        <ContactShadows position={[0, 0.002, 0]} scale={34} resolution={1024} blur={2.2} far={6} opacity={0.65} color="#1b1e22" />
        <CameraRig view={view} views={VIEWS} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={6} maxDistance={140} maxPolarAngle={Math.PI - 0.05} />
      </Canvas>
      <InfoHint>Click + and - for volume · click the dot to listen · click the mic to mute · switch to the exploded view to see inside · drag to orbit</InfoHint>
    </div>
  )
}
