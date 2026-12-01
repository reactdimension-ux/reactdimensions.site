import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { smooth } from '../airliner/geometry.js'
import {
  BACK, C, F, FRONT_X, N, Q, REAR_LEN, REAR_X, SEAT, TILT, TUBE_R, U,
  backrestGeometry, capsule, glideGeometry, grainMap, longTubeGeometry, mechanism, onTube,
  linkGeometry, linkRibGeometry, perforationMaps, rearLegGeometry, rearLegTipGeometry, rivetGeometry, seatGeometry,
} from './geometry.js'

// the side link: from the pivot down and forward to the seat's side boss
const LINK_LEN = 0.072
const LINK_ANGLE = 0.24
const LINK_END = { y: -Math.sin(LINK_ANGLE) * LINK_LEN, z: Math.cos(LINK_ANGLE) * LINK_LEN }

// A steel-frame folding chair with a moulded plastic seat and backrest: two
// crossed tubes a side, black rubber glides, a perforated backrest riveted to
// the long tubes and a seat that pivots on them, carried at the front by the
// rear legs. `fold` swings the seat up and the rear legs in until the chair
// stands folded flat (click it to fold or open it); `explode` pulls it apart
// to show how it goes together.

// A prop that can also be changed from inside the scene; `onChange` lets the
// host keep its controls in step.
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

const FINISH = { matte: { r: 0.8, cc: 0, env: 0.3 }, satin: { r: 0.62, cc: 0.04, env: 0.32 }, gloss: { r: 0.32, cc: 0.4, env: 0.6 } }
const SIDES = [-1, 1]
const v3 = (p, x = 0) => new THREE.Vector3(x, p.y, p.x) // a (z, y) point at x
const UP = new THREE.Vector3(0, 1, 0)
const U3 = new THREE.Vector3(0, U.y, U.x)
const N3 = new THREE.Vector3(0, N.y, N.x)
const alongTube = new THREE.Quaternion().setFromUnitVectors(UP, U3)
const BACK_TILT = Math.atan2(N.x, N.y) // turns the backrest's own frame onto the long tubes
const backHeight = (x, v) => 0.036 * (x / BACK.A) ** 2 - 0.006 * (v / BACK.half) ** 2 - BACK.t

// the rivets on the back of the backrest: three across the top, one each side low down
const BACK_RIVETS = [
  [-0.205, -0.072],
  [0, -0.078],
  [0.205, -0.072],
  [-0.205, 0.07],
  [0.205, 0.07],
]

// Everything that does not change with the props, built once.
function useParts() {
  return useMemo(() => {
    const seat = seatGeometry()
    const back = backrestGeometry()
    const front = onTube(0.075)
    return {
      seat,
      back,
      longTube: longTubeGeometry(),
      rearLeg: rearLegGeometry(),
      tip: rearLegTipGeometry(),
      glide: glideGeometry(),
      rivet: rivetGeometry(),
      bigRivet: rivetGeometry(0.0055),
      link: linkGeometry(LINK_LEN),
      linkRib: linkRibGeometry(LINK_LEN),
      frontBar: capsule(new THREE.Vector3(-FRONT_X, front.y, front.x), new THREE.Vector3(FRONT_X, front.y, front.x), 0.0085),
      rearBar: capsule(new THREE.Vector3(-REAR_X, 0.1, 0), new THREE.Vector3(REAR_X, 0.1, 0), 0.0085),
      seatMaps: perforationMaps({ cols: 58, rows: 62, margin: 0.1, band: 0.12, aspect: (SEAT.A * 2) / (SEAT.front - SEAT.back) }),
      backMaps: perforationMaps({ cols: 66, rows: 32, margin: 0.07, band: 0.12, aspect: (BACK.A * 2) / (BACK.half * 2) }),
      grain: grainMap(),
    }
  }, [])
}

// a dashed guide from where a part sits to where the exploded view puts it
function Guide({ a, b, guideRef }) {
  return <Line ref={guideRef} points={[a, b]} color="#3d4046" lineWidth={1.4} dashed dashSize={0.008} gapSize={0.006} transparent opacity={0} />
}

export default function FoldingChair({ color = '#55585d', backColor, frameColor = '#1c1d1f', finish = 'satin', fold: foldProp = 0, explode: explodeProp = 0, onChange }) {
  const parts = useParts()
  const [fold, setFold] = useTwoWay(foldProp, 'fold', onChange)
  const foldRef = useRef(fold)
  const explodeRef = useRef(explodeProp)
  const stand = useRef()
  const seat = useRef()
  const rear = useRef()
  const backrest = useRef()
  const backRivets = useRef()
  const brackets = useRef([])
  const pivots = useRef([])
  const glides = useRef([])
  const rails = useRef()
  const frontBar = useRef()
  const guides = useRef([])
  const [hot, setHot] = useState(false)
  useEffect(() => {
    document.body.style.cursor = hot ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hot])

  const S = new THREE.Vector2()
  const D = new THREE.Vector3()
  const q = new THREE.Quaternion()
  useFrame((_, dt) => {
    const step = Math.min(dt, 1 / 30)
    foldRef.current = THREE.MathUtils.damp(foldRef.current, fold, 3.2, step)
    explodeRef.current = THREE.MathUtils.damp(explodeRef.current, explodeProp, 4, step)
    const k = foldRef.current
    const e = explodeRef.current
    const ex = (a, b) => THREE.MathUtils.smoothstep(e, a, b)
    const { phi, R, foot } = mechanism(k)
    // folded flat, the chair rights itself to stand on its front feet
    stand.current.rotation.x = TILT * smooth(k)
    // the seat on its pivot, lifted clear when exploded
    seat.current.position.set(0, Q.y + 0.17 * ex(0.1, 0.8), Q.x + 0.03 * ex(0.1, 0.8))
    seat.current.rotation.x = -phi
    // the rear legs hang from their pin under the seat through the slot in the long tubes
    D.set(0, R.y - foot.y, R.x - foot.x).normalize()
    q.setFromUnitVectors(UP, D)
    rear.current.quaternion.copy(q)
    rear.current.position.set(0, foot.y, foot.x - 0.12 * ex(0, 0.6))
    // the backrest backs off the tubes, and its rivets off it
    S.copy(onTube(BACK.centre)).addScaledVector(N, BACK.sink - 0.16 * ex(0.2, 0.9))
    backrest.current.position.set(0, S.y + 0.05 * ex(0.2, 0.9), S.x)
    backRivets.current.position.y = -0.07 * ex(0, 0.5)
    brackets.current.forEach((b, i) => b && (b.position.x = SIDES[i] * 0.07 * ex(0, 0.6)))
    pivots.current.forEach((p, i) => p && (p.position.x = SIDES[i] * 0.15 * ex(0, 0.5)))
    glides.current.forEach((g) => g && (g.position.y = -0.06 * ex(0.2, 0.8)))
    rails.current.position.y = -0.06 * ex(0.3, 1)
    frontBar.current.position.z = 0.07 * ex(0.2, 0.8)
    guides.current.forEach((g) => g && (g.material.opacity = 0.85 * ex(0.3, 0.7)))
  })

  const f = FINISH[finish] || FINISH.satin
  const mats = useMemo(() => {
    const base = new THREE.Color(color)
    const back = backColor ? new THREE.Color(backColor) : base.clone().lerp(new THREE.Color('#111214'), 0.55)
    const plastic = { roughness: Math.min(1, f.r / 0.78), clearcoat: f.cc, clearcoatRoughness: 0.4, envMapIntensity: f.env, side: THREE.DoubleSide }
    return {
      seatTop: new THREE.MeshPhysicalMaterial({ ...plastic, color: base, bumpMap: parts.seatMaps.bump, bumpScale: 1.6, roughnessMap: parts.seatMaps.rough }),
      backFront: new THREE.MeshPhysicalMaterial({ ...plastic, color: base, bumpMap: parts.backMaps.bump, bumpScale: 1.1, roughnessMap: parts.backMaps.rough }),
      under: new THREE.MeshPhysicalMaterial({ ...plastic, color: base.clone().multiplyScalar(0.82), roughness: Math.min(1, f.r + 0.15), bumpMap: parts.grain, bumpScale: 0.6 }),
      backRear: new THREE.MeshPhysicalMaterial({ ...plastic, color: back, roughness: Math.min(1, f.r + 0.08), bumpMap: parts.grain, bumpScale: 0.6 }),
      // fine-textured black powder coat over steel
      frame: new THREE.MeshPhysicalMaterial({ color: frameColor, roughness: 0.42, metalness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.5, bumpMap: parts.grain, bumpScale: 0.25 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.88 }),
      // dark zinc, so the channels read as steel underneath without catching the eye past the seat edge
      galv: new THREE.MeshStandardMaterial({ color: '#55595e', roughness: 0.5, metalness: 0.9 }),
      rivet: new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.28, metalness: 1, side: THREE.DoubleSide }),
      darkRivet: new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.35, metalness: 0.9, side: THREE.DoubleSide }),
    }
  }, [color, backColor, frameColor, f, parts])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  const toggle = (ev) => {
    ev.stopPropagation()
    setFold(fold > 0.5 ? 0 : 1)
  }
  const tip = (x) => ({ position: [x, REAR_LEN - 0.03, 0] })
  const sideOut = (s) => [0, 0, -s * (Math.PI / 2)] // turns +y to face out on side s

  return (
    // the stand group pivots about the front feet
    <group position-z={F.x}>
      <group ref={stand}>
        <group
          position-z={-F.x}
          onClick={toggle}
          onPointerOver={(ev) => {
            ev.stopPropagation()
            setHot(true)
          }}
          onPointerOut={() => setHot(false)}
        >
          {/* the long tubes: front legs that run on up into the backrest */}
          {SIDES.map((s, i) => (
            <group key={s} position-x={s * FRONT_X}>
              <mesh geometry={parts.longTube} material={mats.frame} castShadow receiveShadow />
              <group position={v3(F).toArray()} quaternion={alongTube}>
                <mesh ref={(m) => (glides.current[i] = m)} geometry={parts.glide} material={mats.rubber} castShadow receiveShadow />
              </group>
              {/* the rivet at the slot where the rear leg crosses */}
              <mesh geometry={parts.rivet} material={mats.rivet} position={[s * TUBE_R, C.y, C.x]} rotation={sideOut(s)} castShadow />
            </group>
          ))}
          <mesh ref={frontBar} geometry={parts.frontBar} material={mats.frame} castShadow receiveShadow />

          {/* the seat, on its pivot at Q */}
          <group ref={seat}>
            <mesh geometry={parts.seat.top} material={mats.seatTop} castShadow receiveShadow />
            <mesh geometry={parts.seat.rest} material={mats.under} castShadow receiveShadow />
            {/* galvanised channels under the seat, and the cross rail the rear legs pin to */}
            <group ref={rails}>
              {[-0.12, 0.12].map((x) => (
                // tucked up against the underside and stopped short of its edges, so they never show from above
                <RoundedBox key={x} args={[0.03, 0.009, 0.29]} radius={0.002} smoothness={2} position={[x, -SEAT.t - 0.0025, 0.02]} material={mats.galv} castShadow receiveShadow />
              ))}
              <RoundedBox args={[0.4, 0.014, 0.034]} radius={0.003} smoothness={2} position={[0, -SEAT.t - 0.006, 0.2]} material={mats.frame} castShadow receiveShadow />
            </group>
            {SIDES.map((s, i) => (
              <group key={s}>
                {/* the stamped link outside each long tube: from the pivot down and
                    forward to a boss on the side of the seat, riveted at each end */}
                <group ref={(g) => (brackets.current[i] = g)}>
                  <group position-x={s * (FRONT_X + TUBE_R + 0.0028)} rotation-x={LINK_ANGLE}>
                    <mesh geometry={parts.link} material={mats.frame} castShadow receiveShadow />
                    <mesh geometry={parts.linkRib} material={mats.frame} position-x={s * 0.0022} castShadow />
                    <mesh geometry={parts.rivet} material={mats.rivet} position={[s * 0.002, 0, LINK_LEN]} rotation={sideOut(s)} castShadow />
                  </group>
                  {/* the moulded boss the link's front rivet goes into */}
                  <mesh material={mats.under} position={[s * 0.217, LINK_END.y, LINK_END.z]} rotation-z={Math.PI / 2} castShadow receiveShadow>
                    <cylinderGeometry args={[0.0085, 0.0105, 0.034, 24]} />
                  </mesh>
                </group>
                {/* the pivot rivet through bracket, tube and seat */}
                <group ref={(g) => (pivots.current[i] = g)}>
                  <mesh geometry={parts.bigRivet} material={mats.rivet} position={[s * (FRONT_X + TUBE_R + 0.005), 0, 0]} rotation={sideOut(s)} castShadow />
                </group>
                <Guide a={[s * (FRONT_X + TUBE_R + 0.005), 0, 0]} b={[s * (FRONT_X + 0.17), 0, 0]} guideRef={(l) => (guides.current[i] = l)} />
              </group>
            ))}
          </group>

          {/* the rear legs, from their feet up to the pin under the seat */}
          <group ref={rear}>
            {SIDES.map((s, i) => (
              <group key={s} position-x={s * REAR_X}>
                <mesh geometry={parts.rearLeg} material={mats.frame} castShadow receiveShadow />
                <mesh geometry={parts.tip} material={mats.frame} {...tip(0)} castShadow receiveShadow />
                <mesh geometry={parts.rivet} material={mats.darkRivet} position={[s * 0.0045, REAR_LEN, 0]} rotation={sideOut(s)} castShadow />
                <mesh ref={(m) => (glides.current[2 + i] = m)} geometry={parts.glide} material={mats.rubber} castShadow receiveShadow />
              </group>
            ))}
            <mesh geometry={parts.rearBar} material={mats.frame} castShadow receiveShadow />
          </group>

          {/* the backrest, curved round the sitter, perforated at the front */}
          <group ref={backrest} rotation-x={BACK_TILT}>
            <mesh geometry={parts.back.top} material={mats.backFront} castShadow receiveShadow />
            <mesh geometry={parts.back.rest} material={mats.backRear} castShadow receiveShadow />
            <group ref={backRivets}>
              {BACK_RIVETS.map(([x, v]) => (
                <mesh key={`${x}${v}`} geometry={parts.rivet} material={mats.rivet} position={[x, backHeight(x, v) - 0.0004, v]} rotation-x={Math.PI} castShadow />
              ))}
            </group>
            {BACK_RIVETS.map(([x, v], i) => (
              <Guide key={`${x}${v}`} a={[x, backHeight(x, v), v]} b={[x, backHeight(x, v) - 0.075, v]} guideRef={(l) => (guides.current[2 + i] = l)} />
            ))}
          </group>
        </group>
      </group>
    </group>
  )
}
