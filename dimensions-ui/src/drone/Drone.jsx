import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { smooth } from '../airliner/geometry.js'
import { glowTexture } from '../airliner/textures.js'
import { discTexture } from '../helicopter/textures.js'
import {
  BELLY,
  FRONT,
  GIMBAL,
  HINGE,
  HIP,
  LID,
  NOSE,
  PROP_R,
  REAR,
  SHOULDER,
  armGeometry,
  bellGeometry,
  bladeGeometry,
  footGeometry,
  legGeometry,
  lensGlassGeometry,
  lensHoodGeometry,
  lensRingGeometry,
  lidGeometry,
  noseGeometry,
  plateGeometry,
  podGeometry,
  strapGeometry,
  tailGeometry,
  topY,
  tubGeometry,
} from './geometry.js'
import { bellTexture, bladeTexture, bodyTexture, carbonTextures, grainTexture, lensTextTexture, markTexture, windingTexture } from './textures.js'

// A folding camera drone at real size (1 unit = 1 cm), standing on its front
// legs and rear motor pods. The body is one lofted hull cut into nose, tub,
// tail and battery cover; the arms are carbon weave under a clear coat; each
// motor shows its copper windings under the bell and through its spokes; the
// props are two hinged blades with pale tips. The camera hangs in a three-axis
// gimbal that keeps it level while the drone hovers and tips with `tilt`.
// Click the drone to start or stop the motors. `explode` lifts the cover, the
// battery, the bells and the props and drops the gimbal.

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const OMEGA = 62 // rad/s the props are drawn turning at, flat out
const HOVER = 15
const LIFT = { rig: 7, lid: 10, battery: 4.6, bell: 1.5, prop: 3.6, gimbal: -4.8 }

function useTwoWay(prop, key, onChange) {
  const [v, setV] = useState(prop)
  useEffect(() => setV(prop), [prop])
  return [
    v,
    (next) => {
      setV(next)
      onChange?.({ [key]: next })
    },
  ]
}

// the four motors: front pair high on the shoulders, rear pair low at the hips
const MOTORS = [
  { id: 'fr', sx: 1, front: true, mirror: false, rest: 0.95, fold: [0.1, -0.16] },
  { id: 'fl', sx: -1, front: true, mirror: true, rest: -0.95, fold: [-0.07, 0.13] },
  { id: 'rr', sx: 1, front: false, mirror: true, rest: -0.72, fold: [0.14, 0.05] },
  { id: 'rl', sx: -1, front: false, mirror: false, rest: 0.72, fold: [-0.12, -0.09] },
].map((m) => {
  const P = m.front ? FRONT : REAR
  return { ...m, x: m.sx * P.x, z: P.z, pod: P.pod, top: P.top }
})

// a vision sensor: a domed black window in a thin bezel, looking along +z
function Eye({ r = 0.36, mat, ...props }) {
  const R = r * 1.7
  const a = Math.asin(1 / 1.7)
  return (
    <group {...props}>
      <mesh material={mat.bezel}>
        <torusGeometry args={[r, 0.055, 12, 40]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-z={-R * Math.cos(a) + 0.01} material={mat.glass}>
        <sphereGeometry args={[R, 32, 10, 0, Math.PI * 2, 0, a]} />
      </mesh>
      <mesh position-z={0.012} material={mat.iris}>
        <ringGeometry args={[r * 0.28, r * 0.5, 32]} />
      </mesh>
    </group>
  )
}

function Screw({ mat, r = 0.13, ...props }) {
  return (
    <group {...props}>
      <mesh rotation-x={Math.PI / 2} material={mat.steel}>
        <cylinderGeometry args={[r, r, 0.06, 16]} />
      </mesh>
      <mesh position-z={0.032} material={mat.black}>
        <circleGeometry args={[r * 0.5, 6]} />
      </mesh>
    </group>
  )
}

export default function Drone({
  bodyColor = '#494b50',
  accentColor = '#ea8a2c',
  propColor = '#3a3c40',
  explode = 0,
  tilt = 0,
  motors: motorsProp = false,
  hover: hoverProp = false,
  lights = true,
  onChange,
}) {
  const [motors, setMotors] = useTwoWay(motorsProp, 'motors', onChange)
  const [hover, setHover] = useTwoWay(hoverProp, 'hover', onChange)
  const [point, setPoint] = useState(false)
  useCursor(point, 'pointer')

  // ---- geometry: built once ----
  const geo = useMemo(() => {
    const arm = (m) =>
      m.front
        ? armGeometry(V(m.sx * (SHOULDER.x + 0.2), SHOULDER.y, SHOULDER.z), V(m.sx * (FRONT.x - 1.15), FRONT.pod + 0.05, FRONT.z - 0.3), [2.0, 1.45], [1.5, 1.1])
        : armGeometry(V(m.sx * (HIP.x + 0.2), HIP.y, HIP.z), V(m.sx * (REAR.x - 0.95), REAR.pod + 0.1, REAR.z + 0.7), [1.9, 1.4], [1.45, 1.05])
    return {
      nose: noseGeometry(),
      tub: tubGeometry(),
      tail: tailGeometry(),
      lid: lidGeometry(),
      arms: MOTORS.map(arm),
      pod: podGeometry(),
      bell: bellGeometry(),
      blade: bladeGeometry(false),
      bladeM: bladeGeometry(true),
      leg: legGeometry(FRONT.pod - 0.7),
      foot: footGeometry(),
      lensRing: lensRingGeometry(),
      lensHood: lensHoodGeometry(),
      lensGlass: lensGlassGeometry(),
      glassFront: plateGeometry(3.04, 2.44, 0.42, 0.2, 0.03),
      belly: plateGeometry(5.0, 9.6, 0.6, 0.16),
      finBed: plateGeometry(3.9, 3.5, 0.3, 0.2),
      window: plateGeometry(1.7, 0.7, 0.3, 0.06, 0.012),
      door: plateGeometry(2.56, 1.02, 0.3, 0.1),
      doorGap: plateGeometry(2.68, 1.14, 0.36, 0.04, 0.01),
      button: plateGeometry(1.44, 0.94, 0.3, 0.16, 0.03).rotateX(-Math.PI / 2),
      buttonGap: plateGeometry(1.56, 1.06, 0.36, 0.1, 0.01).rotateX(-Math.PI / 2),
      latch: plateGeometry(1.74, 0.8, 0.26, 0.14, 0.03).rotateX(-Math.PI / 2),
      latchGap: plateGeometry(1.86, 0.92, 0.32, 0.08, 0.01).rotateX(-Math.PI / 2),
      lamp: plateGeometry(1.0, 0.34, 0.16, 0.12, 0.02),
      // the gimbal's two arms: down behind the camera, then round its side
      yawArm: strapGeometry([[GIMBAL.yawZ + 0.7, 4.5], [GIMBAL.rollZ - 0.1, 4.5], [GIMBAL.rollZ - 0.62, 4.0], [GIMBAL.rollZ - 0.7, 3.3], [GIMBAL.rollZ - 0.7, GIMBAL.y - 0.2]], 0.19, 1.9).rotateY(-Math.PI / 2),
      rollArm: strapGeometry([[-0.5, -1.72], [2.1, -1.72], [2.78, -1.3], [2.95, -0.6], [2.95, 0]], 0.16, 1.5).rotateX(Math.PI / 2),
    }
  }, [])
  useEffect(() => () => Object.values(geo).flat().forEach((g) => g.dispose()), [geo])

  // ---- textures and materials ----
  const tex = useMemo(() => {
    const carbon = carbonTextures()
    return { body: bodyTexture(), grain: grainTexture(), carbon, glow: glowTexture(), lensText: lensTextTexture(), power: markTexture('power'), latch: markTexture('latch'), camera: markTexture('camera'), battery: markTexture('battery'), disc: discTexture({ blades: 2, color: '#2c2e32', hub: 0.07 }) }
  }, [])
  const accentTex = useMemo(() => ({ bell: bellTexture(accentColor), winding: windingTexture(accentColor) }), [accentColor])
  const bladeTex = useMemo(() => bladeTexture(propColor, '#bfc2c6'), [propColor])
  useEffect(() => () => [tex.body, tex.grain, tex.carbon.map, tex.carbon.bump, tex.glow, tex.lensText, tex.power, tex.latch, tex.camera, tex.battery, tex.disc].forEach((t) => t.dispose()), [tex])
  useEffect(() => () => Object.values(accentTex).forEach((t) => t.dispose()), [accentTex])
  useEffect(() => () => bladeTex.dispose(), [bladeTex])

  const mat = useMemo(() => {
    const P = (o) => new THREE.MeshPhysicalMaterial(o)
    const S = (o) => new THREE.MeshStandardMaterial(o)
    const led = (color) => S({ color: '#1a1b1d', emissive: color, emissiveIntensity: 0, roughness: 0.3, toneMapped: false })
    return {
      body: P({ map: tex.body, bumpMap: tex.grain, bumpScale: 0.5, roughness: 0.62, clearcoat: 0.06, clearcoatRoughness: 0.5, side: THREE.DoubleSide }),
      trim: P({ bumpMap: tex.grain, bumpScale: 0.5, roughness: 0.56, clearcoat: 0.08, clearcoatRoughness: 0.5 }),
      dark: P({ color: '#1d1e21', bumpMap: tex.grain, bumpScale: 0.35, roughness: 0.55 }),
      black: S({ color: '#08090a', roughness: 0.7, side: THREE.DoubleSide }),
      rubber: P({ color: '#141517', roughness: 0.9, sheen: 0.5, sheenColor: new THREE.Color('#4a4d55'), sheenRoughness: 0.8 }),
      carbon: P({ color: '#c9ccd2', map: tex.carbon.map, bumpMap: tex.carbon.bump, bumpScale: 0.25, roughness: 0.42, metalness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.22 }),
      bell: P({ color: '#474a50', metalness: 0.9, roughness: 0.34, clearcoat: 0.2, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
      bellTop: S({ metalness: 0.55, roughness: 0.42 }),
      winding: S({ metalness: 0.75, roughness: 0.38 }),
      ring: P({ metalness: 0.85, roughness: 0.3, clearcoat: 0.4 }),
      steel: S({ color: '#b6b9be', metalness: 1, roughness: 0.3 }),
      plate: P({ color: '#787b81', metalness: 0.8, roughness: 0.42 }),
      blade: P({ roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4, transparent: true }),
      disc: new THREE.MeshBasicMaterial({ map: tex.disc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
      glass: P({ color: '#050608', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }),
      bezel: S({ color: '#26282c', metalness: 0.8, roughness: 0.35 }),
      iris: P({ color: '#0b0d14', roughness: 0.2, iridescence: 0.45, iridescenceIOR: 1.6, iridescenceThicknessRange: [380, 460] }),
      lens: P({ color: '#030406', roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0, iridescence: 0.3, iridescenceIOR: 1.5, iridescenceThicknessRange: [400, 470], envMapIntensity: 1.25 }),
      lensRing: P({ color: '#1b1c1f', metalness: 0.85, roughness: 0.28, clearcoat: 0.3 }),
      lensText: S({ map: tex.lensText, roughness: 0.6 }),
      gold: S({ color: '#d2a544', metalness: 1, roughness: 0.3 }),
      pcb: S({ color: '#123524', roughness: 0.5, metalness: 0.2 }),
      battery: P({ color: '#222326', bumpMap: tex.grain, bumpScale: 0.3, roughness: 0.5, clearcoat: 0.1 }),
      diffuser: S({ color: '#e9ebee', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4 }),
      red: led('#ff2a1c'),
      green: led('#2cff6a'),
      white: led('#eaf3ff'),
      guide: new THREE.MeshBasicMaterial({ color: '#70747a', transparent: true, opacity: 0, depthWrite: false }),
      glowRed: new THREE.SpriteMaterial({ map: tex.glow, color: '#ff3a26', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      glowGreen: new THREE.SpriteMaterial({ map: tex.glow, color: '#35ff78', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    }
  }, [tex])
  useEffect(() => () => Object.values(mat).forEach((m) => m.dispose()), [mat])
  useEffect(() => {
    mat.body.color.set(bodyColor)
    mat.trim.color.set(bodyColor).multiplyScalar(0.82)
    mat.ring.color.set(accentColor)
    mat.bellTop.map = accentTex.bell
    mat.winding.map = accentTex.winding
    mat.blade.map = bladeTex
    ;[mat.bellTop, mat.winding, mat.blade].forEach((m) => (m.needsUpdate = true))
  }, [mat, bodyColor, accentColor, accentTex, bladeTex])

  // ---- motion ----
  const craft = useRef()
  const rig = useRef()
  const lid = useRef()
  const battery = useRef()
  const inside = useRef()
  const gimbal = useRef()
  const roll = useRef()
  const pitch = useRef()
  const guides = useRef()
  const props = useRef([])
  const bells = useRef([])
  const discs = useRef([])
  const blades = useRef([])
  const live = useRef({})
  live.current = { motors, hover, lights, explode, tilt }
  const st = useRef({ rpm: motorsProp || hoverProp ? 1 : 0, alt: hoverProp ? HOVER : 0, vel: 0, light: lights ? 1 : 0, ex: explode, tilt })

  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const w = live.current
    const s = st.current
    const t = state.clock.elapsedTime

    // pulled apart, eased; nothing flies while it is in pieces
    s.ex += (w.explode - s.ex) * (1 - Math.exp(-dt * 4.5))
    const e = s.ex
    const apart = e > 0.02

    // the motors spool up quickly and run down a little slower
    const run = !apart && (w.motors || w.hover || s.alt > 0.05)
    s.rpm += ((run ? 1 : 0) - s.rpm) * (1 - Math.exp(-dt * (run ? 1.9 : 1.2)))
    const blur = smooth((s.rpm - 0.22) / 0.4)
    mat.blade.opacity = 1 - blur
    mat.disc.opacity = blur * 0.9
    const open = 1 - smooth(s.rpm / 0.25)
    MOTORS.forEach((m, i) => {
      const dir = m.mirror ? 1 : -1
      const p = props.current[i]
      if (p) {
        p.rotation.y += dir * s.rpm * OMEGA * dt
        p.position.y = 1.6 + LIFT.prop * e
      }
      if (bells.current[i]) bells.current[i].position.y = 0.3 + LIFT.bell * e
      const d = discs.current[i]
      if (d) {
        d.visible = blur > 0.005
        d.rotation.z += dt * 1.9 * dir
      }
      // the hinged blades hang where they were left until the spin throws them straight
      for (const k of [0, 1]) {
        const b = blades.current[i * 2 + k]
        if (!b) continue
        b.rotation.y = m.fold[k] * open
        b.visible = blur < 0.995
        b.children[0].castShadow = blur < 0.5
      }
    })

    // lift off once the props are up to speed; settle back onto the legs when asked to land
    const want = w.hover && !apart && s.rpm > 0.9 ? HOVER : 0
    s.vel += ((want - s.alt) * 2.2 - s.vel * 2.7) * dt
    s.alt = Math.max(0, s.alt + s.vel * dt)
    if (s.alt === 0 && s.vel < 0) s.vel = 0
    const air = smooth(s.alt / 5)
    const c = craft.current
    if (c) {
      c.position.set(Math.sin(t * 0.37) * 0.9 * air, s.alt + Math.sin(t * 1.1) * 0.35 * air, Math.sin(t * 0.29 + 1) * 0.7 * air)
      c.rotation.set(Math.sin(t * 0.83) * 0.035 * air, Math.sin(t * 0.21) * 0.05 * air, Math.sin(t * 0.67 + 2) * 0.04 * air)
    }
    if (rig.current) rig.current.position.y = LIFT.rig * e

    // the gimbal holds the camera level against the airframe and tips it to `tilt`
    s.tilt += (w.tilt - s.tilt) * (1 - Math.exp(-dt * 5))
    if (pitch.current && c) pitch.current.rotation.x = -THREE.MathUtils.degToRad(s.tilt) - c.rotation.x
    if (roll.current && c) roll.current.rotation.z = -c.rotation.z

    // the exploded view
    if (lid.current) lid.current.position.y = LIFT.lid * e
    if (battery.current) {
      battery.current.position.y = LIFT.battery * e
      battery.current.visible = inside.current.visible = e > 0.002
    }
    if (gimbal.current) gimbal.current.position.y = LIFT.gimbal * e
    if (guides.current) {
      guides.current.visible = e > 0.02
      guides.current.scale.y = Math.max(e, 1e-3)
      mat.guide.opacity = 0.55 * smooth((e - 0.15) / 0.5)
    }

    // lights: red on the front arms, green blinking at the back, the battery's four dots
    s.light += ((w.lights ? 1 : 0) - s.light) * (1 - Math.exp(-dt * 9))
    const blink = t % 1.6 < 0.9 ? 1 : 0.12
    mat.red.emissiveIntensity = 3.2 * s.light
    mat.green.emissiveIntensity = 3.0 * s.light * blink
    mat.white.emissiveIntensity = 2.4 * s.light
    mat.diffuser.emissiveIntensity = 0.5 * s.light * air
    mat.glowRed.opacity = 0.85 * s.light
    mat.glowGreen.opacity = 0.8 * s.light * blink
  })

  // click: start the motors, or bring it down and stop them
  const toggle = (ev) => {
    ev.stopPropagation()
    if (hover) {
      setHover(false)
      setMotors(false)
    } else setMotors(!motors)
  }

  const topAt = (s) => [0, topY(s), NOSE - s]

  return (
    <group ref={craft}>
      <group ref={rig} onClick={toggle} onPointerOver={(e) => (e.stopPropagation(), setPoint(true))} onPointerOut={() => setPoint(false)}>
        {/* ================= body: nose, tub and tail, cut from one hull ================= */}
        <mesh geometry={geo.nose} material={mat.body} castShadow receiveShadow />
        <mesh geometry={geo.tub} material={mat.body} castShadow receiveShadow />
        <mesh geometry={geo.tail} material={mat.body} castShadow receiveShadow />

        {/* the badge on the nose */}
        <group position={[0, topY(3.4) + 0.012, NOSE - 3.4]} rotation-x={-Math.PI / 2 + 0.06}>
          <mesh scale={[1, 0.46, 1]} material={mat.dark}>
            <circleGeometry args={[0.62, 40]} />
          </mesh>
          <mesh scale={[1, 0.46, 1]} position-z={0.004} material={mat.bezel}>
            <ringGeometry args={[0.56, 0.62, 40]} />
          </mesh>
        </group>

        {/* forward vision sensors in the corners of the brow, and the mic between them */}
        {[1, -1].map((sx) => (
          <Eye key={sx} mat={mat} r={0.36} position={[sx * 2.3, 7.1, NOSE - 0.03]} rotation-y={sx * 0.1} />
        ))}
        <mesh position={[0, 7.1, NOSE + 0.004]} material={mat.black}>
          <circleGeometry args={[0.07, 12]} />
        </mesh>

        {/* the tail: rear vision sensors, the battery's four lights, the charging door */}
        <group position={[0, 0, -NOSE]} rotation-y={Math.PI}>
          {[1, -1].map((sx) => (
            <Eye key={sx} mat={mat} r={0.32} position={[sx * 1.4, 6.95, 0.02]} />
          ))}
          {[-0.75, -0.25, 0.25, 0.75].map((x) => (
            <mesh key={x} position={[x, 5.95, 0.006]} material={mat.green}>
              <circleGeometry args={[0.085, 16]} />
            </mesh>
          ))}
          <mesh geometry={geo.doorGap} position={[0, 4.75, 0]} material={mat.black} />
          <mesh geometry={geo.door} position={[0, 4.75, 0]} material={mat.trim} />
          <mesh position={[0.95, 4.75, 0.052]} material={mat.black}>
            <planeGeometry args={[0.34, 0.07]} />
          </mesh>
        </group>

        {/* the hinges the arms fold on */}
        {[1, -1].map((sx) => (
          <group key={sx}>
            <mesh position={[sx * SHOULDER.x, SHOULDER.y, SHOULDER.z]} material={mat.trim} castShadow>
              <cylinderGeometry args={[1.12, 1.12, 1.62, 40]} />
            </mesh>
            <mesh position={[sx * SHOULDER.x, SHOULDER.y + 0.82, SHOULDER.z]} rotation-x={-Math.PI / 2} material={mat.dark}>
              <circleGeometry args={[0.5, 32]} />
            </mesh>
            <Screw mat={mat} r={0.16} position={[sx * SHOULDER.x, SHOULDER.y + 0.83, SHOULDER.z]} rotation-x={-Math.PI / 2} />
            <mesh position={[sx * HIP.x, HIP.y, HIP.z]} rotation-x={Math.PI / 2} material={mat.trim} castShadow>
              <capsuleGeometry args={[0.98, 1.4, 8, 28]} />
            </mesh>
          </group>
        ))}

        {/* ================= underside ================= */}
        <group position={[0, BELLY, -1.3]} rotation-x={Math.PI / 2}>
          <mesh geometry={geo.belly} material={mat.plate} receiveShadow />
          {/* heat-sink fins in a recess */}
          <mesh geometry={geo.finBed} position={[0, -2.1, 0]} material={mat.dark} />
          {Array.from({ length: 9 }, (_, k) => (
            <mesh key={k} position={[0, -3.62 + k * 0.38, 0.11]} material={mat.plate}>
              <boxGeometry args={[3.6, 0.13, 0.12]} />
            </mesh>
          ))}
          {/* downward vision, the ranging window and the landing light */}
          {[1, -1].map((sx) => (
            <group key={sx}>
              <Eye mat={mat} r={0.4} position={[sx * 1.3, 3.5, 0.085]} />
              <Eye mat={mat} r={0.3} position={[sx * 1.3, -4.3, 0.085]} />
            </group>
          ))}
          <mesh geometry={geo.window} position={[0, 2.3, 0.08]} material={mat.glass} />
          {[-0.42, 0.42].map((x) => (
            <mesh key={x} position={[x, 2.3, 0.112]} material={mat.iris}>
              <circleGeometry args={[0.17, 20]} />
            </mesh>
          ))}
          <mesh position={[0, 0.85, 0.082]} material={mat.bezel}>
            <ringGeometry args={[0.5, 0.6, 40]} />
          </mesh>
          <mesh position={[0, 0.85, 0.084]} material={mat.diffuser}>
            <circleGeometry args={[0.5, 40]} />
          </mesh>
          {[
            [2.15, 4.4],
            [-2.15, 4.4],
            [2.15, -4.4],
            [-2.15, -4.4],
            [2.15, 0],
            [-2.15, 0],
          ].map(([x, y]) => (
            <Screw key={`${x}${y}`} mat={mat} position={[x, y, 0.07]} />
          ))}
        </group>
        {/* the plate the gimbal hangs from, on four rubber dampers */}
        <RoundedBox args={[3.3, 0.2, 2.9]} radius={0.08} smoothness={3} position={[0, 5.92, GIMBAL.yawZ]} material={mat.dark} />
        {[
          [1.25, 1.05],
          [-1.25, 1.05],
          [1.25, -1.05],
          [-1.25, -1.05],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 5.78, GIMBAL.yawZ + z]} scale={[1, 0.8, 1]} material={mat.rubber}>
            <sphereGeometry args={[0.24, 16, 12]} />
          </mesh>
        ))}

        {/* ================= inside the battery bay (seen when pulled apart) ================= */}
        <group ref={inside} visible={false}>
          <RoundedBox args={[5.4, 0.3, 12.2]} radius={0.1} smoothness={2} position={[0, 4.05, -2.9]} material={mat.black} />
          <mesh position={[0, 4.24, -1.6]} material={mat.pcb}>
            <boxGeometry args={[4.6, 0.08, 6.4]} />
          </mesh>
          {Array.from({ length: 5 }, (_, k) => (
            <mesh key={k} position={[0, 4.4, -4.2 + k * 1.3]} material={mat.dark}>
              <boxGeometry args={[5.0, 0.24, 0.16]} />
            </mesh>
          ))}
          <mesh position={[0, 4.7, -8.75]} material={mat.dark}>
            <boxGeometry args={[3.0, 1.0, 0.5]} />
          </mesh>
          {Array.from({ length: 8 }, (_, k) => (
            <mesh key={k} position={[-1.05 + k * 0.3, 4.7, -8.48]} material={mat.gold}>
              <boxGeometry args={[0.14, 0.6, 0.06]} />
            </mesh>
          ))}
        </group>

        {/* ================= the battery ================= */}
        <group ref={battery} visible={false}>
          <RoundedBox args={[5.3, 3.3, 11.8]} radius={0.45} smoothness={4} position={[0, 5.9, -2.9]} material={mat.battery} castShadow />
          <mesh position={[0, 7.555, -2.4]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
            <planeGeometry args={[8.6, 4.3]} />
            <meshStandardMaterial map={tex.battery} roughness={0.55} />
          </mesh>
          {[-0.75, -0.25, 0.25, 0.75].map((x) => (
            <mesh key={x} position={[x, 7.556, -7.9]} rotation-x={-Math.PI / 2} material={mat.green}>
              <circleGeometry args={[0.09, 16]} />
            </mesh>
          ))}
          {Array.from({ length: 8 }, (_, k) => (
            <mesh key={k} position={[-1.05 + k * 0.3, 4.9, -8.8]} material={mat.gold}>
              <boxGeometry args={[0.16, 0.5, 0.05]} />
            </mesh>
          ))}
          {[1, -1].map((sx) => (
            <RoundedBox key={sx} args={[0.12, 0.9, 2.2]} radius={0.04} smoothness={2} position={[sx * 2.66, 6.3, -6.8]} material={mat.dark} />
          ))}
        </group>

        {/* ================= the cover over the battery, with the power button and the latch ================= */}
        <group ref={lid}>
          <mesh geometry={geo.lid} material={mat.body} castShadow receiveShadow />
          <group position={topAt(12.4)}>
            <mesh geometry={geo.buttonGap} position-y={-0.01} material={mat.black} />
            <mesh geometry={geo.button} material={mat.dark} />
            <mesh position-y={0.085} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.62, 0.62]} />
              <meshBasicMaterial map={tex.power} transparent opacity={0.9} depthWrite={false} />
            </mesh>
            {[-0.48, -0.16, 0.16, 0.48].map((x) => (
              <mesh key={x} position={[x, 0.02, -0.82]} rotation-x={-Math.PI / 2} material={mat.white}>
                <circleGeometry args={[0.07, 14]} />
              </mesh>
            ))}
          </group>
          <group position={topAt(18.7)} rotation-x={-0.1}>
            <mesh geometry={geo.latchGap} position-y={-0.012} material={mat.black} />
            <mesh geometry={geo.latch} material={mat.dark} />
            <mesh position-y={0.074} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.6, 0.6]} />
              <meshBasicMaterial map={tex.latch} transparent opacity={0.85} depthWrite={false} />
            </mesh>
          </group>
        </group>

        {/* leaders from the opening up to the lifted cover */}
        <group ref={guides} visible={false} position-y={LID.y}>
          {[
            [3.6, 3.4],
            [-3.6, 3.4],
            [2.7, -9.2],
            [-2.7, -9.2],
          ].map(([x, z]) => (
            <mesh key={`${x}${z}`} position={[x, LIFT.lid / 2, z]} material={mat.guide}>
              <cylinderGeometry args={[0.018, 0.018, LIFT.lid, 6]} />
            </mesh>
          ))}
        </group>

        {/* ================= arms, pods, legs and motors ================= */}
        {MOTORS.map((m, i) => (
          <group key={m.id}>
            <mesh geometry={geo.arms[i]} material={mat.carbon} castShadow receiveShadow />
            <group position={[m.x, m.pod, m.z]}>
              <mesh geometry={geo.pod} material={mat.trim} castShadow receiveShadow />
              {m.front ? (
                <group rotation-z={m.sx * 0.05}>
                  <mesh geometry={geo.leg} position-y={-0.7} material={mat.trim} castShadow />
                  <mesh geometry={geo.foot} position-y={-m.pod} material={mat.rubber} castShadow />
                </group>
              ) : (
                <>
                  <mesh position-y={-(0.78 + m.pod - 0.3) / 2} material={mat.trim} castShadow>
                    <cylinderGeometry args={[0.72, 0.5, m.pod - 0.78 - 0.3, 28]} />
                  </mesh>
                  <mesh position-y={-m.pod + 0.16} material={mat.rubber}>
                    <cylinderGeometry args={[0.5, 0.44, 0.32, 28]} />
                  </mesh>
                </>
              )}
              {/* the arm light: red ahead, green astern */}
              <group position={[0, -0.05, m.front ? 1.47 : -1.47]} rotation-y={m.front ? 0 : Math.PI}>
                <mesh geometry={geo.lamp} material={m.front ? mat.red : mat.green} />
                <sprite position-z={0.3} scale={[3.4, 3.4, 1]} material={m.front ? mat.glowRed : mat.glowGreen} />
              </group>
            </group>

            {/* motor: stator and windings, the accent ring, the bell, the prop */}
            <group position={[m.x, m.top, m.z]}>
              <mesh position-y={0.08} material={mat.ring}>
                <cylinderGeometry args={[1.38, 1.44, 0.16, 64]} />
              </mesh>
              <mesh position-y={0.72} material={mat.winding}>
                <cylinderGeometry args={[1.1, 1.1, 1.12, 48, 1, true]} />
              </mesh>
              <mesh position-y={1.285} rotation-x={-Math.PI / 2} material={mat.black}>
                <circleGeometry args={[1.1, 48]} />
              </mesh>
              <mesh position-y={0.95} material={mat.steel}>
                <cylinderGeometry args={[0.16, 0.16, 1.7, 16]} />
              </mesh>
              <group ref={(g) => (bells.current[i] = g)} position-y={0.3}>
                <mesh geometry={geo.bell} material={mat.bell} castShadow />
                <mesh position-y={1.176} rotation-x={-Math.PI / 2} material={mat.bellTop}>
                  <ringGeometry args={[0.57, 1.1, 64]} />
                </mesh>
              </group>
              <group ref={(g) => (props.current[i] = g)} position-y={1.6} rotation-y={m.rest}>
                <RoundedBox args={[0.98, 0.34, 2.9]} radius={0.15} smoothness={3} position-y={0.2} material={mat.dark} castShadow />
                <mesh position-y={0.3} material={mat.steel}>
                  <cylinderGeometry args={[0.36, 0.42, 0.34, 28]} />
                </mesh>
                {[0, 1].map((k) => (
                  <group key={k} rotation-y={k * Math.PI}>
                    <mesh position={[0, 0.2, HINGE]} material={mat.steel}>
                      <cylinderGeometry args={[0.17, 0.17, 0.46, 16]} />
                    </mesh>
                    <group ref={(g) => (blades.current[i * 2 + k] = g)} position={[0, 0.2, HINGE]}>
                      <mesh geometry={m.mirror ? geo.bladeM : geo.blade} material={mat.blade} castShadow />
                    </group>
                  </group>
                ))}
              </group>
              <mesh ref={(d) => (discs.current[i] = d)} position-y={1.84} rotation-x={-Math.PI / 2} material={mat.disc} visible={false} renderOrder={3}>
                <circleGeometry args={[PROP_R, 96]} />
              </mesh>
            </group>
          </group>
        ))}

        {/* ================= gimbal and camera ================= */}
        <group ref={gimbal}>
          {/* yaw motor, hung from the damper plate */}
          <mesh position={[0, 5.2, GIMBAL.yawZ]} material={mat.trim} castShadow>
            <cylinderGeometry args={[1.16, 1.16, 1.24, 48]} />
          </mesh>
          <mesh position={[0, 4.74, GIMBAL.yawZ]} material={mat.bezel}>
            <cylinderGeometry args={[1.2, 1.2, 0.07, 48]} />
          </mesh>
          <mesh geometry={geo.yawArm} material={mat.dark} castShadow />
          {/* roll motor, behind the camera */}
          <mesh position={[0, GIMBAL.y, GIMBAL.rollZ - 0.2]} rotation-x={Math.PI / 2} material={mat.trim} castShadow>
            <cylinderGeometry args={[1.12, 1.12, 0.9, 48]} />
          </mesh>
          <group ref={roll} position={[0, GIMBAL.y, GIMBAL.z]}>
            <mesh position-z={GIMBAL.rollZ - GIMBAL.z + 0.55} rotation-x={Math.PI / 2} material={mat.dark}>
              <cylinderGeometry args={[1.06, 1.06, 0.6, 48]} />
            </mesh>
            <mesh geometry={geo.rollArm} material={mat.dark} castShadow />
            {/* pitch motor, on the side of the camera */}
            <mesh position-x={2.25} rotation-z={Math.PI / 2} material={mat.trim} castShadow>
              <cylinderGeometry args={[1.02, 1.02, 1.1, 48]} />
            </mesh>
            <mesh position-x={3.12} rotation-z={Math.PI / 2} material={mat.dark}>
              <cylinderGeometry args={[0.96, 1.02, 0.14, 48]} />
            </mesh>
            <mesh position-x={3.2} rotation-y={Math.PI / 2} material={mat.bezel}>
              <ringGeometry args={[0.5, 0.58, 40]} />
            </mesh>

            <group ref={pitch}>
              <RoundedBox args={[3.4, 2.8, 2.6]} radius={0.5} smoothness={6} material={mat.trim} castShadow />
              {/* the glass front */}
              <mesh geometry={geo.glassFront} position-z={1.24} material={mat.glass} />
              <group position-z={1.34} rotation-x={Math.PI / 2}>
                <mesh geometry={geo.lensRing} material={mat.lensRing} />
                <mesh geometry={geo.lensHood} material={mat.black} />
              </group>
              {/* fine knurling round the ring */}
              <mesh position-z={1.5} rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[1.105, 1.105, 0.2, 120, 1, true]} />
                <meshStandardMaterial color="#141517" metalness={0.8} roughness={0.5} flatShading />
              </mesh>
              <mesh position-z={1.44} material={mat.lensText}>
                <ringGeometry args={[0.6, 0.87, 96]} />
              </mesh>
              <mesh position-z={1.2} material={mat.black}>
                <circleGeometry args={[0.6, 48]} />
              </mesh>
              <mesh position-z={1.21} material={mat.iris}>
                <ringGeometry args={[0.16, 0.4, 48]} />
              </mesh>
              <mesh geometry={geo.lensGlass} position-z={1.4} rotation-x={Math.PI / 2} scale={1.36} material={mat.lens} />
              {/* the label and the focus-assist window */}
              <mesh position={[-0.82, 0.98, 1.345]}>
                <planeGeometry args={[1.0, 0.25]} />
                <meshBasicMaterial map={tex.camera} transparent opacity={0.85} depthWrite={false} />
              </mesh>
              <mesh position={[1.18, 0.92, 1.345]} material={mat.iris}>
                <circleGeometry args={[0.1, 20]} />
              </mesh>
              {/* the heat vents on its back */}
              {[-0.5, 0, 0.5].map((y) => (
                <mesh key={y} position={[0, y, -1.302]} rotation-y={Math.PI} material={mat.black}>
                  <planeGeometry args={[1.6, 0.14]} />
                </mesh>
              ))}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
