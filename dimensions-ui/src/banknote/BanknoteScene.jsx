import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Banknote from './Banknote.jsx'
import { NOTE } from './textures.js'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'

const BG = '#eceae4'
const HELD_Y = NOTE.h / 2 + 3.2

// 1 unit = 1 cm: the note is 15.6 x 6.63. `held up` raises it in front of a
// light box, where the watermark, the thread and the far side's print show.
const VIEWS = {
  'three-quarter': (a) => from(V(0, 0.3, 0.3), V(-0.28, 0.86, 0.72), fit(17, 9.5, a)),
  front: (a) => from(V(0, 0, 0), V(0, 1, 0.02), fit(16.8, 7.6, a)),
  back: (a) => from(V(0, 0, 0), V(0, 1, 0.02), fit(16.8, 7.6, a)),
  edge: () => from(V(0, 0.5, 0), V(0.38, 0.13, 1), 21),
  macro: () => from(V(-5.7, 0.05, -2.45), V(0.3, 0.86, 0.5), 7.5),
  'held up': (a) => from(V(0, HELD_Y, -1), V(0, 0.02, 1), fit(16.8, 7.6, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function BanknoteScene({ view = 'three-quarter', side = 'front', held = false, backlight = false, autoRotate = false, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  const up = view === 'held up' || held
  const lit = view === 'held up' || backlight
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 0.5, far: 600 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.7 }}>
        <color attach="background" args={[lit ? '#2a2b2d' : BG]} />
        <hemisphereLight args={['#ffffff', '#c9c6bd', lit ? 0.12 : 0.4]} />
        <directionalLight position={[-14, 24, 12]} intensity={lit ? 0.35 : 1.25} color="#fff8ee" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-radius={8} shadow-blurSamples={20}>
          <orthographicCamera attach="shadow-camera" args={[-14, 14, 14, -14, 2, 80]} />
        </directionalLight>
        <directionalLight position={[16, 10, -18]} intensity={lit ? 0.1 : 0.35} color="#e9f0ff" />
        <Studio />
        <Banknote side={view === 'back' ? 'back' : side} held={up} backlight={lit} {...props} />
        {/* the light box behind a held note */}
        {lit && (
          <mesh position={[0, HELD_Y, -9]}>
            <planeGeometry args={[46, 30]} />
            <meshBasicMaterial color={[1.6, 1.58, 1.5]} toneMapped={false} />
          </mesh>
        )}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.002} receiveShadow>
          <planeGeometry args={[400, 400]} />
          <shadowMaterial opacity={0.12} />
        </mesh>
        <ContactShadows position={[0, 0.001, 0]} scale={30} resolution={1024} blur={1.6} far={4} opacity={0.5} color="#1b1e22" />
        <CameraRig view={view} views={VIEWS} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={3} maxDistance={120} maxPolarAngle={Math.PI - 0.05} />
      </Canvas>
      <InfoHint>Click the note to turn it over · switch to held up to see the watermark and thread against the light · tilt the view to see the 100 change colour · fold, curl and wear bend the paper · drag to orbit</InfoHint>
    </div>
  )
}
