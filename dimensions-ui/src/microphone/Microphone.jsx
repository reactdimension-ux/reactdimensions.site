import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { BACK, BASE, BODY, COLLAR, FRONT, GRILLE, KNOB, PIVOT, YOKE, bandPath, baseProfile, bodyProfile, collarProfile, grilleProfile, knurledKnob, lathe, roundedDisc, sweepStrap, yokePath } from './geometry.js'
import { PATTERNS, PATTERN_ANGLES, UNDER, bodyTexture, collarTexture, foamTexture, pcbTexture, shade, underTexture } from './textures.js'
import { brushedSteel } from '../pickup/textures.js'

// A studio condenser microphone at real size (1 unit = 1 cm): an anodised
// metal body under a woven-wire grille, hung in a flat-strap yoke on a heavy
// round base. Drag the front knobs to set gain and headphone volume, click the
// top knob to mute (the status light turns red), click the back knob to step
// through the polar patterns. Underneath: USB-C, a headphone jack, a 3/8"
// thread and an XLR socket. `explode` lifts out the grille, foam, capsule,
// shock mount and circuit board.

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

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const rad = THREE.MathUtils.degToRad

// ---------------------------------------------------------------------------
// The woven wire mesh. The pattern is worked out per pixel from where the
// fragment sits on the grille: distance round (arc length on that latitude,
// measured from the front or the back so cells keep their size up the dome)
// and distance along the outline. Two families of diagonal wires cross over
// and under; each wire is rounded with a bump, and the holes are transparent
// with anti-aliased edges, fading to the mesh's average density far away.
// ---------------------------------------------------------------------------
const MESH_COMMON = /* glsl */ `
  uniform float uCell, uWire, uBump;
  varying vec3 vObj;
  varying float vArc;
  float gCov;
  float gH;
  vec3 wirePerturb(vec3 pos, vec3 n, float h) {
    vec3 dpx = dFdx(pos);
    vec3 dpy = dFdy(pos);
    vec3 r1 = cross(dpy, n);
    vec3 r2 = cross(n, dpx);
    float det = dot(dpx, r1);
    vec2 dh = vec2(dFdx(h), dFdy(h));
    vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
    return normalize(abs(det) * n - grad);
  }
`
const MESH_PATTERN = /* glsl */ `
  {
    float phi = atan(vObj.x, vObj.z);
    float ph = abs(phi) > 1.5707963 ? phi - sign(phi) * 3.1415926 : phi;
    float s = ph * length(vObj.xz);
    vec2 p = vec2(s + vArc, s - vArc) / uCell;
    vec2 d = abs(fract(p + 0.5) - 0.5);
    vec2 fw = fwidth(p);
    vec2 cov = 1.0 - smoothstep(vec2(uWire) - fw, vec2(uWire) + fw, d);
    vec2 q = clamp(d / uWire, 0.0, 1.0);
    vec2 h = sqrt(1.0 - q * q) * cov;
    // over and under: which family is on top swaps at every crossing
    float over = mod(floor(p.x + 0.5) + floor(p.y + 0.5), 2.0);
    h *= over > 0.5 ? vec2(1.0, 0.62) : vec2(0.62, 1.0);
    float far = smoothstep(0.22, 0.6, max(fw.x, fw.y));
    float avg = 1.0 - (1.0 - 2.0 * uWire) * (1.0 - 2.0 * uWire);
    gCov = mix(max(cov.x, cov.y), avg, far);
    gH = mix(max(h.x, h.y), 0.7, far);
  }
`
export function wireMeshMaterial({ color, cell = 0.3, wire = 0.17, roughness = 0.32, bump = 0.03 }) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, transparent: true, side: THREE.FrontSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCell = { value: cell }
    sh.uniforms.uWire = { value: wire }
    sh.uniforms.uBump = { value: bump }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float arc;\nvarying vec3 vObj;\nvarying float vArc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvArc = arc;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${MESH_COMMON}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${MESH_PATTERN}`)
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= gCov;\ndiffuseColor.rgb *= mix(0.45, 1.0, gH);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wirePerturb(-vViewPosition, normal, gH * uBump);')
  }
  m.customProgramCacheKey = () => 'wiremesh'
  return m
}

// lathe a profile whose points carry `s` (distance along it), and hand that
// to the wire shader as `arc`
function meshLathe(profile, segments = 160) {
  const g = lathe(profile, segments)
  const rows = profile.length
  const n = g.attributes.position.count
  const arc = new Float32Array(n)
  for (let i = 0; i < n; i++) arc[i] = profile[i % rows].s
  g.setAttribute('arc', new THREE.BufferAttribute(arc, 1))
  return g
}

// ---------------------------------------------------------------------------
// A knob that turns when dragged (up or right to raise) and can be clicked.
// ---------------------------------------------------------------------------
function useDial(value, set, onClick, sens = 0.005) {
  const controls = useThree((s) => s.controls)
  const drag = useRef(null)
  const [hover, setHover] = useState(false)
  useCursor(hover, set ? 'ns-resize' : 'pointer')
  return {
    onPointerOver: (e) => (e.stopPropagation(), setHover(true)),
    onPointerOut: () => setHover(false),
    onPointerDown: (e) => {
      e.stopPropagation()
      e.target.setPointerCapture?.(e.pointerId)
      drag.current = { x: e.clientX, y: e.clientY, v: value, moved: false }
      if (controls) controls.enabled = false
    },
    onPointerMove: (e) => {
      const d = drag.current
      if (!d || !set) return
      const delta = d.y - e.clientY + (e.clientX - d.x)
      if (Math.abs(delta) > 4) d.moved = true
      if (d.moved) set(Math.round(clamp01(d.v + delta * sens) * 100) / 100)
    },
    onPointerUp: (e) => {
      e.stopPropagation()
      const d = drag.current
      drag.current = null
      if (controls) controls.enabled = true
      e.target.releasePointerCapture?.(e.pointerId)
      if (d && !d.moved) onClick?.()
    },
    hover,
  }
}

// A front-panel knob: black, knurled, with a white pointer on its crown. It
// sits on the curved body; `angle` is the pointer's turn from 12 o'clock
// (clockwise, degrees). `press` sinks it briefly.
function PanelKnob({ geo, y, z, flip = false, angle, dial, pressRef }) {
  const { hover, ...handlers } = dial
  const g = useRef()
  const spin = useRef()
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y = THREE.MathUtils.damp(spin.current.rotation.y, rad(-angle), 14, dt)
    if (g.current && pressRef) {
      pressRef.current *= Math.exp(-dt * 10)
      g.current.position.y = -0.07 * pressRef.current
    }
  })
  return (
    <group position={[0, y, flip ? -z : z]} rotation={[Math.PI / 2, 0, flip ? Math.PI : 0]}>
      <group ref={g}>
        <group ref={spin} {...handlers}>
          <mesh geometry={geo} castShadow receiveShadow>
            <meshPhysicalMaterial color={hover ? '#202124' : '#141517'} roughness={0.5} clearcoat={0.18} clearcoatRoughness={0.45} />
          </mesh>
          {/* the pointer: a white line inlaid in the crown */}
          <mesh position={[0, KNOB.h + 0.003, -0.45]}>
            <boxGeometry args={[0.06, 0.012, 0.6]} />
            <meshStandardMaterial color="#f2f2ee" roughness={0.4} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// The status light over the knobs: a small dark button ringed by a light pipe.
function StatusLight({ muted, onClick }) {
  const ring = useRef()
  const [hover, setHover] = useState(false)
  useCursor(hover)
  const geo = useMemo(() => roundedDisc(0.26, 0.14, 0.05, 48), [])
  useFrame(({ clock }) => {
    if (!ring.current) return
    const m = ring.current.material
    m.emissive.set(muted ? '#ff2a1c' : '#21e06a')
    m.emissiveIntensity = muted ? 1.3 + Math.sin(clock.elapsedTime * 4) * 0.5 : 0.9
  })
  return (
    <group position={[0, FRONT.led, BODY.r - 0.05]} rotation-x={Math.PI / 2} onPointerOver={(e) => (e.stopPropagation(), setHover(true))} onPointerOut={() => setHover(false)} onClick={(e) => (e.stopPropagation(), onClick())}>
      <mesh geometry={geo}>
        <meshPhysicalMaterial color="#16171a" roughness={0.35} clearcoat={0.6} />
      </mesh>
      <mesh ref={ring} position-y={0.06} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.285, 0.016, 8, 64]} />
        <meshStandardMaterial color="#111" emissive="#21e06a" emissiveIntensity={1} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// The underside: plate with holes, and the ports behind them.
// ---------------------------------------------------------------------------
function Underside({ metal }) {
  const tex = useMemo(() => underTexture(), [])
  const threadTex = useMemo(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 256 })
    const g = c.getContext('2d')
    for (let y = 0; y < 256; y++) {
      const k = 0.5 + 0.5 * Math.sin((y / 256) * Math.PI * 2 * 14)
      g.fillStyle = `rgb(${60 + 140 * k},${42 + 100 * k},${14 + 40 * k})`
      g.fillRect(0, y, 32, 1)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  const plate = useMemo(() => {
    const s = new THREE.Shape()
    s.absarc(0, 0, UNDER.r, 0, Math.PI * 2, false)
    const hole = (x, z, r) => {
      const h = new THREE.Path()
      h.absarc(x, z, r, 0, Math.PI * 2, true)
      s.holes.push(h)
    }
    hole(UNDER.xlr[0], UNDER.xlr[1], 0.82)
    hole(UNDER.thread[0], UNDER.thread[1], 0.3)
    hole(UNDER.jack[0], UNDER.jack[1], 0.16)
    const u = new THREE.Path()
    const [ux, uz] = UNDER.usb
    u.absarc(ux + 0.31, uz, 0.13, Math.PI / 2, -Math.PI / 2, true)
    u.absarc(ux - 0.31, uz, 0.13, -Math.PI / 2, Math.PI / 2, true)
    s.holes.push(u)
    const g = new THREE.ShapeGeometry(s, 96)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) / UNDER.r + 1) / 2, (uv.getY(i) / UNDER.r + 1) / 2)
    return g
  }, [])
  const y0 = BODY.y0
  const brass = <meshStandardMaterial color="#c7a052" metalness={1} roughness={0.3} />
  const dark = <meshStandardMaterial color="#060607" roughness={0.9} />
  return (
    <group>
      {/* plate: local y of the shape runs toward the front (+z) */}
      <mesh geometry={plate} position-y={y0 + 0.001} rotation-x={Math.PI / 2} receiveShadow>
        <meshPhysicalMaterial map={tex} roughness={0.75} side={THREE.DoubleSide} />
      </mesh>

      {/* XLR socket: a metal lip, a deep dark well, and the insulator with three gold pins */}
      <group position={[UNDER.xlr[0], y0, UNDER.xlr[1]]}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.84, 0.045, 12, 64]} />
          {metal}
        </mesh>
        <mesh position-y={0.33}>
          <cylinderGeometry args={[0.82, 0.82, 0.66, 64, 1, true]} />
          <meshStandardMaterial color="#8e9299" metalness={1} roughness={0.35} side={THREE.BackSide} />
        </mesh>
        {/* the latch slot */}
        <mesh position={[0, 0.2, 0.8]}>
          <boxGeometry args={[0.2, 0.4, 0.1]} />
          {dark}
        </mesh>
        <mesh position-y={0.62}>
          <cylinderGeometry args={[0.8, 0.8, 0.1, 64]} />
          <meshStandardMaterial color="#121214" roughness={0.7} />
        </mesh>
        {[
          [-0.3, 0.16],
          [0.3, 0.16],
          [0, -0.3],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.35, z]}>
            <cylinderGeometry args={[0.085, 0.085, 0.5, 20]} />
            {brass}
          </mesh>
        ))}
      </group>

      {/* 3/8" thread: a brass insert with a cut thread inside */}
      <group position={[UNDER.thread[0], y0, UNDER.thread[1]]}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.34, 0.06, 12, 48]} />
          {brass}
        </mesh>
        <mesh position-y={0.3}>
          <cylinderGeometry args={[0.3, 0.3, 0.6, 48, 1, true]} />
          <meshStandardMaterial map={threadTex} metalness={1} roughness={0.35} side={THREE.BackSide} />
        </mesh>
        <mesh position-y={0.59} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.3, 32]} />
          {dark}
        </mesh>
      </group>

      {/* headphone jack */}
      <group position={[UNDER.jack[0], y0, UNDER.jack[1]]}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.19, 0.04, 10, 40]} />
          {metal}
        </mesh>
        <mesh position-y={0.25}>
          <cylinderGeometry args={[0.16, 0.16, 0.5, 32, 1, true]} />
          <meshStandardMaterial color="#1a1a1c" roughness={0.8} side={THREE.BackSide} />
        </mesh>
        <mesh position-y={0.49} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.16, 24]} />
          {dark}
        </mesh>
      </group>

      {/* USB-C: polished shell, dark mouth, the tongue */}
      <group position={[UNDER.usb[0], y0, UNDER.usb[1]]}>
        <RoundedBox args={[0.9, 0.06, 0.32]} radius={0.028} smoothness={3} position-y={-0.012}>
          <meshStandardMaterial color="#b4b8bf" metalness={1} roughness={0.25} />
        </RoundedBox>
        <RoundedBox args={[0.8, 0.08, 0.22]} radius={0.03} smoothness={3} position-y={-0.006}>
          {dark}
        </RoundedBox>
        <mesh position-y={-0.025}>
          <boxGeometry args={[0.54, 0.05, 0.06]} />
          <meshStandardMaterial color="#26272b" roughness={0.6} />
        </mesh>
      </group>

      {/* a cross-head screw */}
      <group position={[UNDER.screw[0], y0 - 0.02, UNDER.screw[1]]}>
        <mesh rotation-x={Math.PI}>
          <cylinderGeometry args={[0.13, 0.15, 0.03, 32]} />
          {metal}
        </mesh>
        {[0, Math.PI / 2].map((a) => (
          <mesh key={a} position-y={-0.012} rotation-y={a}>
            <boxGeometry args={[0.17, 0.02, 0.035]} />
            {dark}
          </mesh>
        ))}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Inside parts, only drawn when pulled apart.
// ---------------------------------------------------------------------------
function Capsule({ meshMat }) {
  const head = useMemo(() => {
    const pts = []
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * (Math.PI / 2)
      pts.push(new THREE.Vector2(1.22 * Math.cos(a) ** 0.85, 0.4 + 1.1 * Math.sin(a) ** 0.85))
    }
    pts.unshift(new THREE.Vector2(1.22, 0.1))
    pts[pts.length - 1].x = 0
    let s = 0
    pts.forEach((p, i) => {
      if (i) s += p.distanceTo(pts[i - 1])
      p.s = s
    })
    return meshLathe(pts, 96)
  }, [])
  const body = useMemo(() => lathe([new THREE.Vector2(0.4, -1.6), new THREE.Vector2(0.45, -1.3), new THREE.Vector2(1.18, -1.25), new THREE.Vector2(1.25, -1.15), new THREE.Vector2(1.25, 0.12), new THREE.Vector2(1.2, 0.16)], 96), [])
  return (
    <group>
      <mesh geometry={body} castShadow>
        <meshPhysicalMaterial color="#c9ccd1" metalness={1} roughness={0.22} clearcoat={0.3} />
      </mesh>
      <mesh position-y={-0.3}>
        <cylinderGeometry args={[1.262, 1.262, 0.16, 96]} />
        <meshStandardMaterial color="#1b1c1f" roughness={0.6} />
      </mesh>
      <mesh geometry={head} material={meshMat} castShadow />
      {/* the gold-sputtered diaphragm, standing edge-on to the front */}
      <mesh position-y={0.85} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.9, 0.9, 0.16, 64]} />
        <meshPhysicalMaterial color="#e2b65a" metalness={1} roughness={0.12} clearcoat={1} />
      </mesh>
    </group>
  )
}

function ShockMount() {
  const bars = 10
  return (
    <group>
      {[-0.95, 0.95].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2} castShadow>
          <torusGeometry args={[1.95, 0.13, 14, 96]} />
          <meshStandardMaterial color="#141517" roughness={0.55} />
        </mesh>
      ))}
      {Array.from({ length: bars }, (_, i) => {
        const a = (i / bars) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 1.95, 0, Math.sin(a) * 1.95]} rotation-y={-a}>
            <boxGeometry args={[0.12, 1.9, 0.32]} />
            <meshStandardMaterial color="#141517" roughness={0.55} />
          </mesh>
        )
      })}
      {/* elastic suspension cords, criss-crossing to the capsule */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        const p0 = new THREE.Vector3(Math.cos(a) * 1.9, i % 2 ? 0.9 : -0.9, Math.sin(a) * 1.9)
        const p1 = new THREE.Vector3(Math.cos(a + 0.7) * 0.5, i % 2 ? -0.2 : 0.2, Math.sin(a + 0.7) * 0.5)
        const mid = p0.clone().add(p1).multiplyScalar(0.5)
        const dir = p1.clone().sub(p0)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
        return (
          <mesh key={`c${i}`} position={mid} quaternion={q}>
            <cylinderGeometry args={[0.035, 0.035, dir.length(), 8]} />
            <meshStandardMaterial color="#2b2c30" roughness={0.8} />
          </mesh>
        )
      })}
      <mesh position-y={-1.2}>
        <cylinderGeometry args={[2.1, 2.1, 0.2, 96]} />
        <meshStandardMaterial color="#141517" roughness={0.55} />
      </mesh>
      <mesh position-y={-1.7}>
        <cylinderGeometry args={[0.5, 0.6, 0.9, 32]} />
        <meshStandardMaterial color="#1c1d20" roughness={0.5} />
      </mesh>
    </group>
  )
}

function Board() {
  const tex = useMemo(() => pcbTexture(), [])
  const parts = useMemo(() => {
    const r = (n) => {
      const s = Math.sin(n * 91.7) * 43758.5
      return s - Math.floor(s)
    }
    return Array.from({ length: 14 }, (_, i) => {
      const a = r(i) * Math.PI * 2
      const d = 0.6 + r(i + 40) * 1.7
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, w: 0.25 + r(i + 7) * 0.45, l: 0.2 + r(i + 9) * 0.35, cap: i % 4 === 0, rot: r(i + 3) * Math.PI }
    })
  }, [])
  return (
    <group>
      <mesh castShadow>
        <cylinderGeometry args={[2.85, 2.85, 0.12, 96]} />
        <meshStandardMaterial color="#0e3f24" roughness={0.45} />
      </mesh>
      <mesh position-y={0.061} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.85, 96]} />
        <meshPhysicalMaterial map={tex} roughness={0.38} clearcoat={0.5} />
      </mesh>
      {/* the main chip and the converter */}
      <RoundedBox args={[1.0, 0.14, 1.0]} radius={0.03} position={[0, 0.13, -0.3]}>
        <meshStandardMaterial color="#121214" roughness={0.45} />
      </RoundedBox>
      <RoundedBox args={[0.7, 0.12, 0.5]} radius={0.03} position={[0.9, 0.12, 0.8]}>
        <meshStandardMaterial color="#17181b" roughness={0.45} />
      </RoundedBox>
      {parts.map((p, i) =>
        p.cap ? (
          <mesh key={i} position={[p.x, 0.3, p.z]}>
            <cylinderGeometry args={[0.16, 0.16, 0.5, 20]} />
            <meshStandardMaterial color="#b9bcc2" metalness={0.9} roughness={0.3} />
          </mesh>
        ) : (
          <mesh key={i} position={[p.x, 0.1, p.z]} rotation-y={p.rot}>
            <boxGeometry args={[p.w, 0.08, p.l]} />
            <meshStandardMaterial color={i % 3 ? '#1a1b1e' : '#8a6a3a'} roughness={0.5} />
          </mesh>
        ),
      )}
    </group>
  )
}

// ---------------------------------------------------------------------------

export default function Microphone({
  bodyColor = '#4a4d53',
  grilleColor = '#a3a7ad',
  brand = 'AURA',
  explode = 0,
  tilt = 0,
  muted: mutedProp = false,
  gain: gainProp = 0.6,
  volume: volumeProp = 0.5,
  pattern: patternProp = 'cardioid',
  onChange,
}) {
  const [muted, setMuted] = useTwoWay(mutedProp, 'muted', onChange)
  const [gain, setGain] = useTwoWay(gainProp, 'gain', onChange)
  const [volume, setVolume] = useTwoWay(volumeProp, 'volume', onChange)
  const [pattern, setPattern] = useTwoWay(patternProp, 'pattern', onChange)
  const press = useRef(0)

  // ---- textures and materials ----
  const brushed = useMemo(() => brushedSteel(), [])
  const radial = useMemo(() => {
    const t = brushedSteel()
    t.repeat.set(1, 0.05)
    return t
  }, [])
  const printTex = useMemo(() => bodyTexture(bodyColor), [bodyColor])
  const collarCol = useMemo(() => `#${shade(bodyColor, 0.16).getHexString()}`, [bodyColor])
  const collarTex = useMemo(() => collarTexture(collarCol, brand), [collarCol, brand])
  const foamBump = useMemo(() => {
    const t = foamTexture()
    t.repeat.set(10, 4)
    return t
  }, [])

  const mats = useMemo(() => {
    const standColor = shade(bodyColor, -0.18)
    return {
      body: new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: printTex, metalness: 0.55, roughness: 1.25, roughnessMap: brushed, clearcoat: 0.45, clearcoatRoughness: 0.28 }),
      collar: new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: collarTex, metalness: 0.9, roughness: 0.26, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
      band: new THREE.MeshPhysicalMaterial({ color: shade(bodyColor, 0.05), metalness: 0.85, roughness: 0.34, clearcoat: 0.3 }),
      stand: new THREE.MeshPhysicalMaterial({ color: standColor, metalness: 0.75, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      base: new THREE.MeshPhysicalMaterial({ color: standColor, metalness: 0.8, roughness: 1.4, roughnessMap: radial, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
      grille: wireMeshMaterial({ color: grilleColor, cell: 0.28, wire: 0.2, roughness: 0.36 }),
      grilleInner: Object.assign(wireMeshMaterial({ color: shade(grilleColor, -0.35), cell: 0.28, wire: 0.2, roughness: 0.5 }), { side: THREE.BackSide }),
      capsuleMesh: wireMeshMaterial({ color: '#c9ccd1', cell: 0.11, wire: 0.2, roughness: 0.25, bump: 0.012 }),
      foam: new THREE.MeshStandardMaterial({ color: '#232427', roughness: 1, bumpMap: foamBump, bumpScale: 0.6 }),
      knob: new THREE.MeshPhysicalMaterial({ color: '#141517', roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.95 }),
    }
  }, [bodyColor, grilleColor, printTex, collarTex, brushed, radial, foamBump])

  const metal = <meshStandardMaterial color="#9ea2a9" metalness={1} roughness={0.28} />

  // ---- geometry: built once ----
  const geo = useMemo(() => {
    const prof = bodyProfile()
    prof[0].x = UNDER.r - 0.03 // leave the underside open for the plate and its ports
    const span = BODY.y1 - BODY.y0
    return {
      body: lathe(prof, 192, { v: (_, y) => clamp01((y - BODY.y0) / span) }),
      collar: lathe(collarProfile(), 192, { v: (_, y) => clamp01((y - COLLAR.y0) / (COLLAR.y1 - COLLAR.y0)) }),
      grille: meshLathe(grilleProfile(), 192),
      foam: lathe(grilleProfile(0.955), 96),
      band: sweepStrap(bandPath(), 0.72, 0.12, 0.05),
      rim: new THREE.CylinderGeometry(GRILLE.r + 0.025, GRILLE.r + 0.025, 0.24, 128, 1, true),
      yoke: sweepStrap(yokePath(), YOKE.w, YOKE.t, 0.16),
      cap: roundedDisc(YOKE.w / 2, YOKE.t, 0.12),
      hub: roundedDisc(0.72, YOKE.x - YOKE.t / 2 - BODY.r + 0.2, 0.06),
      thumb: knurledKnob({ r: 1.02, h: 1.2, ribs: 26, depth: 0.08, crown: 0.16 }),
      thumbCap: roundedDisc(0.62, 0.05, 0.02),
      panel: knurledKnob({ r: KNOB.r, h: KNOB.h, ribs: 40, depth: 0.04 }),
      base: lathe(baseProfile(), 160),
      swivel: roundedDisc(1.5, 0.3, 0.1),
    }
  }, [])

  // ---- motion: tilt in the yoke, explode ----
  const mic = useRef()
  const ex = useRef(explode)
  const parts = { pcb: useRef(), mount: useRef(), capsule: useRef(), foam: useRef(), grille: useRef() }
  const LIFT = { pcb: 4.6, mount: 7.6, capsule: 10.6, foam: 15.2, grille: 22.6 }
  useFrame((_, dt) => {
    ex.current += (explode - ex.current) * (1 - Math.exp(-dt * 4.5))
    const e = ex.current
    for (const k of Object.keys(parts)) if (parts[k].current) parts[k].current.position.y = LIFT[k] * e
    const show = e > 0.003
    for (const k of ['pcb', 'mount', 'capsule']) if (parts[k].current) parts[k].current.visible = show
    if (mic.current) mic.current.rotation.x = THREE.MathUtils.damp(mic.current.rotation.x, rad(-tilt), 5, dt)
  })

  const gainDial = useDial(gain, setGain, () => {
    press.current = 1
    setMuted(!muted)
  })
  const volDial = useDial(volume, setVolume)
  const patternIndex = Math.max(0, PATTERNS.indexOf(pattern))
  const patternDial = useDial(patternIndex, null, () => setPattern(PATTERNS[(patternIndex + 1) % PATTERNS.length]))

  return (
    <group>
      {/* ================= stand: base, swivel, yoke and its thumb knobs ================= */}
      <mesh geometry={geo.base} material={mats.base} castShadow receiveShadow />
      <mesh position-y={0.06} material={mats.rubber}>
        <cylinderGeometry args={[BASE.r - 0.25, BASE.r - 0.25, 0.12, 96]} />
      </mesh>
      <mesh geometry={geo.swivel} material={mats.stand} position-y={BASE.h - 0.06} castShadow />
      <RoundedBox args={[1.15, YOKE.bottom - BASE.h + 0.1, 1.9]} radius={0.18} smoothness={4} position-y={(YOKE.bottom + BASE.h) / 2 - 0.05} material={mats.stand} castShadow />
      <mesh geometry={geo.yoke} material={mats.stand} castShadow receiveShadow />
      {[1, -1].map((side) => (
        <group key={side} position={[side * YOKE.x, PIVOT, 0]} rotation-z={-side * (Math.PI / 2)}>
          {/* the strap's rounded end, then the thumb knob outside it */}
          <mesh geometry={geo.cap} material={mats.stand} position-y={-YOKE.t / 2} castShadow />
          <group position-y={YOKE.t / 2}>
            <mesh geometry={geo.thumb} material={mats.knob} castShadow />
            <mesh geometry={geo.thumbCap} position-y={1.18}>
              <meshPhysicalMaterial color="#26272b" roughness={0.3} metalness={0.6} clearcoat={0.6} />
            </mesh>
          </group>
        </group>
      ))}

      {/* ================= the microphone, tilting round the pivot ================= */}
      <group position-y={PIVOT}>
        <group ref={mic}>
          <group position-y={-PIVOT}>
            {/* pivot hubs between the body and the yoke */}
            {[1, -1].map((side) => (
              <mesh key={side} geometry={geo.hub} material={mats.stand} position={[side * (BODY.r - 0.2), PIVOT, 0]} rotation-z={-side * (Math.PI / 2)} castShadow />
            ))}

            <mesh geometry={geo.body} material={mats.body} castShadow receiveShadow />
            <Underside metal={metal} />
            <mesh geometry={geo.collar} material={mats.collar} castShadow />

            {/* front: status light, the gain knob (click to mute), headphone volume */}
            <StatusLight muted={muted} onClick={() => setMuted(!muted)} />
            <PanelKnob geo={geo.panel} y={FRONT.gain} z={BODY.r - 0.1} angle={-135 + 270 * gain} dial={gainDial} pressRef={press} />
            <PanelKnob geo={geo.panel} y={FRONT.vol} z={BODY.r - 0.1} angle={-135 + 270 * volume} dial={volDial} />

            {/* back: the polar-pattern selector and the headphone socket */}
            <PanelKnob geo={geo.panel} y={BACK.pattern} z={BODY.r - 0.1} flip angle={PATTERN_ANGLES[patternIndex]} dial={patternDial} />
            <group position={[0, BACK.jack, -BODY.r + 0.03]}>
              <mesh>
                <torusGeometry args={[0.2, 0.05, 12, 40]} />
                {metal}
              </mesh>
              <mesh position-z={-0.01} rotation-y={Math.PI}>
                <circleGeometry args={[0.18, 32]} />
                <meshStandardMaterial color="#030304" roughness={0.9} />
              </mesh>
            </group>

            {/* ---- inside, lifted out when exploded ---- */}
            <group ref={parts.pcb} visible={false}>
              <group position-y={COLLAR.y0 - 0.6}>
                <Board />
              </group>
            </group>
            <group ref={parts.mount} visible={false}>
              <group position-y={18.1}>
                <ShockMount />
              </group>
            </group>
            <group ref={parts.capsule} visible={false}>
              <group position-y={18.7}>
                <Capsule meshMat={mats.capsuleMesh} />
              </group>
            </group>

            {/* the foam windscreen behind the grille */}
            <group ref={parts.foam}>
              <mesh geometry={geo.foam} material={mats.foam} castShadow />
            </group>

            {/* the woven grille, its band over the top and the rim it sits in */}
            <group ref={parts.grille}>
              {/* the far wall first, so the near wall's holes show the mesh behind once the foam is out */}
              <mesh geometry={geo.grille} material={mats.grilleInner} renderOrder={1} />
              <mesh geometry={geo.grille} material={mats.grille} castShadow renderOrder={2} />
              <mesh geometry={geo.band} material={mats.band} castShadow />
              <mesh geometry={geo.rim} material={mats.band} position-y={GRILLE.y0 + 0.12} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
