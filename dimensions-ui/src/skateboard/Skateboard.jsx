import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { AXLE_HALF, AXLE_Y, DECK_Y, HOLES, T, TRUCK_X, deckGeometry, hangerGeometry, topY, wheelProfile } from './geometry.js'
import { artTexture, edgeTexture, gripTexture, gritNormal, wheelFaceTexture } from './textures.js'

// A complete skateboard at real size (1 unit = 1 cm): a seven-ply maple deck
// with concave and kicktails, grip tape on top and a printed graphic under it,
// two cast trucks with kingpins and bushings, and four 54 mm urethane wheels on
// bearings. `lean` tilts the deck and the trucks steer the way a real one does;
// `rolling` spins the wheels. Click a wheel to flick it, click the deck to ollie.
// `explode` pulls the hardware apart.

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

const BETA = Math.PI / 4 // the pivot axis runs 45 degrees down toward the middle of the board
const DECK_BOTTOM = DECK_Y - T

// Where a truck's parts sit, in the deck's frame, for the truck at end s (+1 nose, -1 tail).
function truckLayout(s) {
  const x0 = s * TRUCK_X
  const boss = new THREE.Vector3(x0 - s * 1.0, DECK_BOTTOM - 0.5, 0)
  const d = new THREE.Vector3(-s * Math.cos(0.7), -Math.sin(0.7), 0) // kingpin, pointing in and down
  const yoke = boss.clone().addScaledVector(d, 1.9)
  const cup = new THREE.Vector3(x0 + s * 2.1, DECK_BOTTOM - 0.55, 0)
  const axis = new THREE.Vector3(-s * Math.cos(BETA), -Math.sin(BETA), 0)
  return { x0, boss, d, yoke, cup, axis, axle: new THREE.Vector3(x0, AXLE_Y, 0) }
}

// a rod from a to b, for the cast arms and pins
function Rod({ a, b, r, children, ...props }) {
  const mid = a.clone().add(b).multiplyScalar(0.5)
  const len = a.distanceTo(b)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return (
    <mesh position={mid} quaternion={q} castShadow {...props}>
      <cylinderGeometry args={[r, r, len, 24]} />
      {children}
    </mesh>
  )
}

function Wheel({ side, geo, faceTex, color, spin, onFlick }) {
  const [hover, setHover] = useState(false)
  useCursor(hover, 'pointer')
  return (
    <group
      ref={spin}
      onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onClick={(e) => {
        e.stopPropagation()
        onFlick()
      }}
    >
      <mesh geometry={geo} rotation-x={Math.PI / 2} castShadow receiveShadow>
        <meshPhysicalMaterial color={color} roughness={0.42} clearcoat={0.2} clearcoatRoughness={0.6} sheen={0.3} sheenColor="#ffffff" />
      </mesh>
      {/* the printed outer face and the plain inner one */}
      <mesh position-z={side * 1.29} rotation-y={side > 0 ? 0 : Math.PI}>
        <ringGeometry args={[0.72, 1.86, 64]} />
        <meshPhysicalMaterial map={faceTex} color={color} roughness={0.5} />
      </mesh>
      <mesh position-z={-side * 1.29} rotation-y={side > 0 ? Math.PI : 0}>
        <ringGeometry args={[0.72, 1.86, 64]} />
        <meshPhysicalMaterial color={color} roughness={0.5} />
      </mesh>
      {/* bearings: a black shield in a chrome race, one each side */}
      {[1, -1].map((f) => (
        <group key={f} position-z={f * 1.2} rotation-x={Math.PI / 2}>
          <mesh>
            <cylinderGeometry args={[0.76, 0.76, 0.22, 40]} />
            <meshStandardMaterial color="#c9ccd1" metalness={1} roughness={0.18} />
          </mesh>
          <mesh position-y={f * 0.02 * side}>
            <cylinderGeometry args={[0.6, 0.6, 0.24, 40]} />
            <meshStandardMaterial color="#1b1c1f" roughness={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Truck({ s, color, wheelColor, geo, tex, refs }) {
  const L = useMemo(() => truckLayout(s), [s])
  const metal = <meshPhysicalMaterial color={color} metalness={1} roughness={0.32} clearcoat={0.2} />
  const steel = <meshStandardMaterial color="#d6d9de" metalness={1} roughness={0.2} />
  const rel = (v) => v.clone().sub(L.cup) // hanger parts are placed relative to the pivot cup
  return (
    <>
      {/* ---------- baseplate, kingpin and bushings: fixed to the deck ---------- */}
      <group ref={refs.base}>
        <RoundedBox args={[6.6, 0.55, 5.4]} radius={0.22} smoothness={4} position={[L.x0, DECK_BOTTOM - 0.28, 0]} castShadow>
          {metal}
        </RoundedBox>
        {/* bolt nuts under the plate */}
        {HOLES.map(([hx, hz]) => (
          <mesh key={`${hx}${hz}`} position={[L.x0 + hx, DECK_BOTTOM - 0.72, hz]}>
            <cylinderGeometry args={[0.36, 0.36, 0.3, 6]} />
            <meshStandardMaterial color="#b9bcc2" metalness={1} roughness={0.3} />
          </mesh>
        ))}
        {/* the boss the kingpin comes out of, and the pivot cup */}
        <Rod a={L.boss.clone().add(new THREE.Vector3(0, 0.45, 0))} b={L.boss.clone().addScaledVector(L.d, 0.4)} r={0.95}>
          {metal}
        </Rod>
        <Rod a={L.cup.clone().add(new THREE.Vector3(0, 0.3, 0))} b={L.cup.clone().addScaledVector(L.axis, 0.7)} r={0.8}>
          {metal}
        </Rod>
        {/* kingpin, top bushing, cupped washers, bottom bushing and nut */}
        <Rod a={L.boss} b={L.boss.clone().addScaledVector(L.d, 3.6)} r={0.3}>
          {steel}
        </Rod>
        <Rod a={L.boss.clone().addScaledVector(L.d, 0.4)} b={L.boss.clone().addScaledVector(L.d, 1.45)} r={0.95}>
          <meshPhysicalMaterial color="#efebe2" roughness={0.6} sheen={0.4} sheenColor="#ffffff" />
        </Rod>
        <Rod a={L.boss.clone().addScaledVector(L.d, 2.3)} b={L.boss.clone().addScaledVector(L.d, 3.0)} r={0.82}>
          <meshPhysicalMaterial color="#efebe2" roughness={0.6} sheen={0.4} sheenColor="#ffffff" />
        </Rod>
        <Rod a={L.boss.clone().addScaledVector(L.d, 3.0)} b={L.boss.clone().addScaledVector(L.d, 3.12)} r={0.95}>
          {steel}
        </Rod>
        <Rod a={L.boss.clone().addScaledVector(L.d, 3.12)} b={L.boss.clone().addScaledVector(L.d, 3.5)} r={0.5}>
          <meshStandardMaterial color="#b9bcc2" metalness={1} roughness={0.3} />
        </Rod>
      </group>

      {/* ---------- hanger, axle and wheels: turn about the pivot axis ---------- */}
      <group ref={refs.hanger} position={L.cup}>
        <mesh geometry={geo.hanger} position={rel(L.axle)} castShadow receiveShadow>
          {metal}
        </mesh>
        {/* the cast body from the axle up to the kingpin yoke, and the pivot pin into the cup */}
        <Rod a={rel(L.axle)} b={rel(L.yoke)} r={1.15}>
          {metal}
        </Rod>
        <Rod a={rel(L.yoke).addScaledVector(L.d, -0.35)} b={rel(L.yoke).addScaledVector(L.d, 0.35)} r={1.3}>
          {metal}
        </Rod>
        <Rod a={rel(L.axle).add(new THREE.Vector3(s * 0.4, 0.5, 0))} b={new THREE.Vector3(0, 0, 0)} r={0.55}>
          {metal}
        </Rod>
        {/* axle */}
        <mesh position={rel(L.axle)} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.4, 0.4, AXLE_HALF * 2 + 3.2, 24]} />
          {steel}
        </mesh>
        {[1, -1].map((side) => (
          <group key={side}>
            <group ref={refs.wheel[side]} position={[L.axle.x - L.cup.x, L.axle.y - L.cup.y, side * AXLE_HALF]}>
              <Wheel side={side} geo={geo.wheel} faceTex={tex.face} color={wheelColor} spin={refs.spin[side]} onFlick={() => refs.flick(side)} />
            </group>
            {/* speed washer and axle nut */}
            <group ref={refs.nut[side]} position={[L.axle.x - L.cup.x, L.axle.y - L.cup.y, side * (AXLE_HALF + 1.7)]}>
              <mesh rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.62, 0.62, 0.38, 6]} />
                <meshStandardMaterial color="#c4c7cc" metalness={1} roughness={0.25} />
              </mesh>
              <mesh rotation-x={Math.PI / 2} position-z={-side * 0.24}>
                <cylinderGeometry args={[0.7, 0.7, 0.08, 24]} />
                {steel}
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </>
  )
}

export default function Skateboard({
  artA = '#ff7a1a',
  artB = '#2a7bff',
  wheelColor = '#ecebe6',
  truckColor = '#c3c7cd',
  lean = 0,
  rolling: rollingProp = false,
  explode = 0,
  onChange,
}) {
  const [rolling] = useTwoWay(rollingProp, 'rolling', onChange)
  const [hoverDeck, setHoverDeck] = useState(false)
  useCursor(hoverDeck, 'pointer')

  const geo = useMemo(() => ({ ...deckGeometry(), hanger: hangerGeometry(), wheel: new THREE.LatheGeometry(wheelProfile(), 72) }), [])
  const tex = useMemo(() => {
    const grit = gritNormal()
    grit.repeat.set(56, 14)
    const edge = edgeTexture()
    return { grip: gripTexture(), grit, edge, face: wheelFaceTexture() }
  }, [])
  const art = useMemo(() => artTexture(artA, artB), [artA, artB])
  useEffect(() => () => art.dispose(), [art])

  // ---- refs for everything that moves ----
  const root = useRef()
  const leanG = useRef()
  const deckG = useRef()
  const boltG = useRef()
  const mk = () => ({ base: { current: null }, hanger: { current: null }, wheel: { 1: { current: null }, '-1': { current: null } }, nut: { 1: { current: null }, '-1': { current: null } }, spin: { 1: { current: null }, '-1': { current: null } } })
  const trucks = useRef({ 1: mk(), '-1': mk() }).current
  const vel = useRef({ '1:1': 0, '1:-1': 0, '-1:1': 0, '-1:-1': 0 })
  const ang = useRef({ '1:1': 0, '1:-1': 0, '-1:1': 0, '-1:-1': 0 })
  const leanCur = useRef(0)
  const ex = useRef(explode)
  const ollie = useRef(-1)
  const layouts = useMemo(() => ({ 1: truckLayout(1), '-1': truckLayout(-1) }), [])
  const q = useMemo(() => new THREE.Quaternion(), [])

  for (const s of [1, -1]) trucks[s].flick = (side) => (vel.current[`${s}:${side}`] += 28)

  useFrame((state, dt) => {
    dt = Math.min(dt, 1 / 20)
    // lean: roll the deck about the axle line; the hangers turn about their pivot axes to keep the axles level
    leanCur.current += (lean - leanCur.current) * (1 - Math.exp(-dt * 6))
    const th = leanCur.current * 0.2
    leanG.current.rotation.x = th
    for (const s of [1, -1]) {
      const L = layouts[s]
      const phi = Math.atan(Math.tan(th) / (s * Math.cos(BETA)))
      trucks[s].hanger.current?.quaternion.copy(q.setFromAxisAngle(L.axis, phi))
    }
    // wheels: roll toward the nose, then coast down on the bearings
    for (const k of Object.keys(vel.current)) {
      const v = vel.current[k]
      vel.current[k] = rolling ? v + (14 - v) * (1 - Math.exp(-dt * 1.5)) : v * Math.exp(-dt * 0.5)
      ang.current[k] -= vel.current[k] * dt
      const [s, side] = k.split(':')
      const w = trucks[s].spin[side].current
      if (w) w.rotation.z = ang.current[k]
    }
    // explode, eased
    ex.current += (explode - ex.current) * (1 - Math.exp(-dt * 4))
    const e = ex.current
    deckG.current.position.y = 16 * e
    boltG.current.position.y = 26 * e
    for (const s of [1, -1]) {
      const t = trucks[s]
      if (t.base.current) t.base.current.position.y = 8 * e
      for (const side of [1, -1]) {
        if (t.wheel[side].current) t.wheel[side].current.position.z = side * (AXLE_HALF + 7 * e)
        if (t.nut[side].current) t.nut[side].current.position.z = side * (AXLE_HALF + 1.7 + 11 * e)
      }
    }
    // ollie: pop the tail, rise, level out, land
    if (ollie.current >= 0) {
      ollie.current += dt / 0.9
      const t = ollie.current
      if (t >= 1) {
        ollie.current = -1
        root.current.position.y = 0
        root.current.rotation.z = 0
      } else {
        root.current.position.y = 13 * Math.sin(Math.PI * t) ** 1.3
        root.current.rotation.z = 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.8)) * (1 - t)
      }
    }
  })

  const bolts = useMemo(
    () =>
      [1, -1].flatMap((s) =>
        HOLES.map(([hx, hz]) => {
          const x = s * TRUCK_X + hx
          return { x, z: hz, y: topY(x, hz) }
        }),
      ),
    [],
  )

  return (
    <group ref={root}>
      <group ref={leanG} position-y={AXLE_Y}>
        <group position-y={-AXLE_Y}>
          {/* ---------- deck ---------- */}
          <group
            ref={deckG}
            onPointerOver={(e) => (e.stopPropagation(), setHoverDeck(true))}
            onPointerOut={() => setHoverDeck(false)}
            onClick={(e) => {
              e.stopPropagation()
              if (ollie.current < 0 && ex.current < 0.05) ollie.current = 0
            }}
          >
            <mesh geometry={geo.top} castShadow receiveShadow>
              <meshStandardMaterial map={tex.grip} normalMap={tex.grit} normalScale={[0.9, 0.9]} roughness={0.96} side={THREE.DoubleSide} />
            </mesh>
            <mesh geometry={geo.bottom} castShadow receiveShadow>
              <meshPhysicalMaterial map={art} roughness={0.32} clearcoat={1} clearcoatRoughness={0.14} side={THREE.DoubleSide} />
            </mesh>
            <mesh geometry={geo.edge} castShadow>
              <meshPhysicalMaterial map={tex.edge} roughness={0.55} clearcoat={0.35} clearcoatRoughness={0.4} side={THREE.DoubleSide} />
            </mesh>
          </group>

          {/* ---------- mounting bolts: flush Phillips heads in the grip ---------- */}
          <group ref={boltG}>
            {bolts.map((b, i) => (
              <group key={i} position={[b.x, b.y, b.z]}>
                <mesh position-y={0.01}>
                  <cylinderGeometry args={[0.36, 0.3, 0.12, 24]} />
                  <meshStandardMaterial color="#3a3b3f" metalness={0.9} roughness={0.35} />
                </mesh>
                <mesh position-y={0.075}>
                  <boxGeometry args={[0.42, 0.02, 0.07]} />
                  <meshStandardMaterial color="#0c0c0d" />
                </mesh>
                <mesh position-y={0.075}>
                  <boxGeometry args={[0.07, 0.02, 0.42]} />
                  <meshStandardMaterial color="#0c0c0d" />
                </mesh>
                <mesh position-y={-1.0}>
                  <cylinderGeometry args={[0.19, 0.19, 2.0, 12]} />
                  <meshStandardMaterial color="#9a9da3" metalness={1} roughness={0.3} />
                </mesh>
              </group>
            ))}
          </group>

          {/* ---------- trucks ---------- */}
          {[1, -1].map((s) => (
            <Truck key={s} s={s} color={truckColor} wheelColor={wheelColor} geo={geo} tex={tex} refs={trucks[s]} />
          ))}
        </group>
      </group>
    </group>
  )
}
