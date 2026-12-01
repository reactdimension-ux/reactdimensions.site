import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { CameraRig, FOV, InfoHint, Studio, V, fit, from } from '../airliner/stage.jsx'
import { Effects } from '../gameboard/stage.jsx'
import Drone from './Drone.jsx'
import { FRONT, GIMBAL } from './geometry.js'

const BG = '#eceeef'

// The views of the reference sheet the drone was built from: front, back, both
// sides, top and bottom, the two three-quarters, close-ups of the gimbal and a
// motor, and the exploded view. 1 unit = 1 cm: the drone is about 48 across
// its propellers and 10 tall.
const C = V(0, 4.6, -2.6)
const VIEWS = {
  'three-quarter': (a) => from(C.clone(), V(-0.6, 0.4, 0.74), fit(56, 30, a)),
  front: (a) => from(V(0, 4.9, 0), V(0, 0.07, 1), fit(51, 14, a)),
  back: (a) => from(V(0, 4.9, 0), V(0, 0.07, -1), fit(51, 14, a)),
  left: (a) => from(V(0, 4.9, -2.9), V(1, 0.05, 0), fit(48, 14, a)),
  right: (a) => from(V(0, 4.9, -2.9), V(-1, 0.05, 0), fit(48, 14, a)),
  top: (a) => from(V(0, 6, -2.9), V(0, 1, -0.0001), fit(50, 48, a)),
  bottom: (a) => from(V(0, 3, -2.9), V(0, -1, 0.0001), fit(50, 48, a)),
  'rear-quarter': (a) => from(C.clone(), V(0.62, 0.42, -0.72), fit(56, 30, a)),
  gimbal: () => from(V(0.5, 3.9, GIMBAL.z), V(0.46, 0.08, 1), 17),
  motor: () => from(V(FRONT.x - 0.6, FRONT.top + 0.4, FRONT.z), V(0.55, 0.5, 0.8), 15),
  exploded: (a) => from(V(0, 13.5, -2.6), V(-0.6, 0.26, 0.74), fit(56, 44, a)),
}
export const VIEW_NAMES = Object.keys(VIEWS)

export default function DroneScene({ view = 'three-quarter', explode = 0, autoRotate = false, ambientOcclusion = true, ...props }) {
  const start = useMemo(() => VIEWS['three-quarter'](1.6).pos.toArray(), [])
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none' }}>
      <Canvas shadows="variance" dpr={[1, 2]} camera={{ position: start, fov: FOV, near: 1, far: 1200 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <color attach="background" args={[BG]} />
        <hemisphereLight args={['#ffffff', '#bfc2c5', 0.32]} />
        <directionalLight position={[-22, 64, 26]} intensity={1.1} color="#fffaf2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={7} shadow-blurSamples={18}>
          <orthographicCamera attach="shadow-camera" args={[-46, 46, 46, -46, 5, 160]} />
        </directionalLight>
        <directionalLight position={[30, 16, -34]} intensity={0.45} color="#e8efff" />
        {/* the floor's bounce, so the underside reads */}
        <directionalLight position={[4, -40, 10]} intensity={0.5} color="#f3f4f5" />
        <Studio />
        <Drone explode={view === 'exploded' ? Math.max(explode, 1) : explode} {...props} />
        {/* the floor is only its shadows, so it runs seamlessly into the backdrop */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
          <planeGeometry args={[900, 900]} />
          <shadowMaterial opacity={0.16} />
        </mesh>
        <ContactShadows position={[0, 0.002, -2.6]} scale={64} resolution={1024} blur={2} far={7} opacity={0.5} color="#1b1e22" />
        <CameraRig view={view} views={VIEWS} />
        <Effects ao={ambientOcclusion} radius={1.1} />
        <OrbitControls makeDefault enablePan={false} autoRotate={autoRotate} autoRotateSpeed={0.6} minDistance={7} maxDistance={260} maxPolarAngle={Math.PI - 0.05} />
      </Canvas>
      <InfoHint>Click the drone to start or stop its motors · switch on hover to take off · tilt the camera in its gimbal · the exploded view lifts the cover, battery and props · drag to orbit</InfoHint>
    </div>
  )
}
