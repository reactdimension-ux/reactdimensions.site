import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'
import { Effects } from '../gameboard/stage.jsx'
import FoldingChair from './FoldingChair.jsx'
import { FRONT_X, Q } from './geometry.js'

const BG = '#e6e6e4'

// The views of the product sheet the chair was built from: front, back, both
// sides, top and bottom, the two three-quarters, a close-up of the hinge and
// an exploded view (which also pulls the chair apart).
// a little headroom, so the folded chair (which stands taller) fits too
const T = V(0, 0.44, 0)
const VIEWS = {
  'three-quarter': (a) => from(T.clone(), V(-0.62, 0.36, 0.95), fit(0.62, 0.99, a)),
  front: (a) => from(T.clone(), V(0, 0.12, 1), fit(0.5, 0.97, a)),
  back: (a) => from(T.clone(), V(0, 0.12, -1), fit(0.5, 0.97, a)),
  side: (a) => from(T.clone(), V(-1, 0.04, 0), fit(0.55, 0.97, a)),
  'side-right': (a) => from(T.clone(), V(1, 0.04, 0), fit(0.55, 0.97, a)),
  top: (a) => from(V(0, 0.45, 0), V(0, 1, 0.12), fit(0.55, 0.6, a)),
  bottom: (a) => from(V(0, 0.4, 0), V(0, -1, 0.12), fit(0.55, 0.6, a)),
  'rear-quarter': (a) => from(T.clone(), V(0.7, 0.36, -0.85), fit(0.62, 0.99, a)),
  backrest: () => from(V(0.06, 0.7, -0.05), V(0.42, 0.12, 1), 0.62),
  hinge: () => from(V(-FRONT_X, Q.y - 0.02, Q.x + 0.01), V(-0.85, 0.22, 0.5), 0.3),
  exploded: (a) => from(V(0, 0.45, 0), V(-0.7, 0.34, 0.9), fit(0.85, 1.05, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function FoldingChairScene({ view = 'three-quarter', autoRotate = false, ambientOcclusion = true, explode = 0, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 0.01, far: 800 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <color attach="background" args={[BG]} />
        <hemisphereLight args={['#ffffff', '#c4c6c8', 0.35]} />
        <directionalLight position={[-1.2, 3.2, 1.7]} intensity={1.1} color="#fffaf3" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.002} shadow-radius={8} shadow-blurSamples={16}>
          {/* wide enough that no visible floor falls outside it and reads as shadow */}
          <orthographicCamera attach="shadow-camera" args={[-2.6, 2.6, 2.6, -2.6, 0.5, 9]} />
        </directionalLight>
        <directionalLight position={[2, 1.3, -2.4]} intensity={0.5} color="#eef3ff" />
        <Studio />
        <FoldingChair explode={view === 'exploded' ? Math.max(explode, 1) : explode} {...props} />
        {/* the floor is only its shadows, so it runs seamlessly into the backdrop; big enough
            that its far edge never shows below the horizon */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.001} receiveShadow>
          <planeGeometry args={[600, 600]} />
          <shadowMaterial opacity={0.2} />
        </mesh>
        <CameraRig view={view} views={VIEWS} />
        <Effects ao={ambientOcclusion} radius={0.03} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={0.2} maxDistance={8} />
      </Canvas>
      <InfoHint>Click the chair to fold or open it · drag to orbit · scroll to zoom</InfoHint>
    </div>
  )
}
