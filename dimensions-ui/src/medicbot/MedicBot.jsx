import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls, useCursor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import * as THREE from 'three'

// A little medic robot in glossy plastic: a capsule of a body on two domed
// feet, a black glass visor with an LED matrix behind it, flipper arms, a
// springy antenna and a printed cross on its chest. The LEDs draw its face and
// fade between expressions; it blinks, breathes, sways, turns to follow the
// pointer and glances with its eyes. Tap it for a hop, a wave and heart eyes.
// The shell takes a flat colour or one of the Agent Figure gradients, laid
// over the whole robot. It faces +z and stands on y = 0.

// ---------------------------------------------------------------- the body
const H = 1.5 // body height
const R = 0.445 // body radius
const RB = 0.37 // how far up the rounded bottom goes
const RT = 0.45 // how far down the domed top goes
const SQ = 2.2 // squareness of the two ends (2 = a true ellipse)
const FOOT_H = 0.17 // the body sits this high, on its feet
const TOP = 1.92 // the antenna tip, where a gradient starts
const CROSS_Y = 0.506 // the chest cross, in body space

// the body's radius at height y: a capsule with soft, slightly squared ends
function radiusAt(y) {
  let k = 1
  if (y < RB) k = Math.pow(Math.max(0, 1 - Math.pow((RB - y) / RB, SQ)), 1 / SQ)
  else if (y > H - RT) k = Math.pow(Math.max(0, 1 - Math.pow((y - (H - RT)) / RT, SQ)), 1 / SQ)
  return R * k * (1 - (0.025 * y) / H)
}

function bodyGeometry() {
  const pts = []
  const N = 180
  for (let i = 0; i <= N; i++) {
    const y = H * (0.5 - 0.5 * Math.cos((Math.PI * i) / N))
    pts.push(new THREE.Vector2(i === 0 || i === N ? 0 : radiusAt(y), y))
  }
  return new THREE.LatheGeometry(pts, 128)
}

// ---------------------------------------------------------------- the visor
// The visor is an ellipse on the front of the body, laid onto its curve and
// domed out like a lens. u and v run -1..1 across its width and height.
const VIS = { cy: 1.14, hw: 0.335, hh: 0.168, lift: 0.003, dome: 0.026 }

// a point on the body surface under (x, y) seen from the front, pushed out along its normal
function onBody(x, y, off) {
  const r = radiusAt(y)
  const z = Math.sqrt(Math.max(0, r * r - x * x))
  const dr = (radiusAt(y + 0.001) - radiusAt(y - 0.001)) / 0.002
  const n = new THREE.Vector3(x / r, -dr, z / r).normalize()
  return new THREE.Vector3(x, y, z).addScaledVector(n, off)
}
const lensOff = (rho, lift, dome) => lift + dome * Math.sqrt(Math.max(0, 1 - rho ** 4))

function lensGeometry({ hw, hh, cy, lift, dome }) {
  const rings = 30
  const segs = 128
  const pos = [...onBody(0, cy, lift + dome).toArray()]
  const idx = []
  for (let i = 1; i <= rings; i++) {
    const rho = Math.sin(((i / rings) * Math.PI) / 2) // rings bunch up at the rim, where the lens curves over
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2
      pos.push(...onBody(rho * Math.cos(a) * hw, cy + rho * Math.sin(a) * hh, lensOff(rho, lift, dome)).toArray())
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segs))
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = 1 + i * segs + j
      const b = 1 + i * segs + ((j + 1) % segs)
      const c = a + segs
      const d = b + segs
      idx.push(a, c, d, a, d, b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------- the LED face
const PITCH = 0.036
const COLS = 9
const ROWS = 7
const EYE_X = 0.152
const GLYPHS = {
  happy: ['.##.', '#..#'],
  open: ['.##.', '####', '####', '.##.'],
  blink: ['####'],
  small: ['##', '##'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  ring: ['.###.', '#...#', '#...#', '#...#', '.###.'],
}
// eyes: [viewer's left, viewer's right]
const MOODS = {
  happy: { eyes: ['happy', 'happy'] },
  idle: { eyes: ['open', 'open'], blink: true },
  wink: { eyes: ['open', 'happy'] },
  love: { eyes: ['heart', 'heart'], pulse: true },
  surprised: { eyes: ['ring', 'ring'], blink: true },
  thinking: { eyes: ['small', 'small'], gaze: [2, 2], blink: true, tilt: 0.07 },
  loading: { eyes: ['ring', 'ring'], spin: true, gaze: [0, 0] },
  sleepy: { eyes: ['blink', 'blink'], gaze: [0, -1], dim: 0.45, tilt: -0.05 },
}
export const MEDIC_MOODS = ['auto', ...Object.keys(MOODS)]
const AUTO = ['happy', 'idle', 'wink', 'thinking', 'loading', 'love', 'surprised', 'sleepy']

// every LED in both eyes, placed on the lens and facing out of it
function ledCells() {
  const cells = []
  const at = (u, v) => onBody(u * VIS.hw, VIS.cy + v * VIS.hh, lensOff(Math.hypot(u, v), VIS.lift, VIS.dome) + 0.0004)
  for (let e = 0; e < 2; e++) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = (e ? EYE_X : -EYE_X) + (c - (COLS - 1) / 2) * PITCH
        const y = VIS.cy + ((ROWS - 1) / 2 - r) * PITCH
        const u = x / VIS.hw
        const v = (y - VIS.cy) / VIS.hh
        if (u * u + v * v > 0.8) continue
        const p = at(u, v)
        const e1 = 0.01
        const n = new THREE.Vector3()
          .subVectors(at(u + e1, v), at(u - e1, v))
          .cross(new THREE.Vector3().subVectors(at(u, v + e1), at(u, v - e1)))
          .normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
        cells.push({ e, c, r, m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)) })
      }
    }
  }
  return cells
}

// ---------------------------------------------------------------- the shell paint
export const MEDIC_COLOR_MODES = ['solid', 'gradient', 'flow', 'diagonal', 'radial']
const FINISH = {
  gloss: { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 },
  satin: { roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.22 },
  matte: { roughness: 0.68, clearcoat: 0, clearcoatRoughness: 0.5 },
}
const hexToVec = (hex, v = new THREE.Vector3()) => {
  const c = new THREE.Color(hex).convertLinearToSRGB()
  return v.set(c.r, c.g, c.b)
}

const SHELL_VERT_HEAD = /* glsl */ `
uniform mat4 uInv;
varying vec3 vRig;
varying vec3 vObj;
`
const SHELL_FRAG_HEAD = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform vec3 uCross;
uniform int uMode;
uniform float uTime;
varying vec3 vRig;
varying vec3 vObj;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 three(float t) { t = clamp(t, 0.0, 1.0); return t < 0.5 ? mix(uA, uB, t * 2.0) : mix(uB, uC, t * 2.0 - 1.0); }
vec3 cycle3(float x) {
  x = mod(x, 3.0); float j = floor(x); float f = x - j;
  vec3 a = j < 0.5 ? uA : (j < 1.5 ? uB : uC);
  vec3 b = j < 0.5 ? uB : (j < 1.5 ? uC : uA);
  return mix(a, b, f);
}
`
// colours are mixed in sRGB, like the 2D figures' canvas gradients, then made linear
const SHELL_COLOR = /* glsl */ `
#include <color_fragment>
float vert = clamp((${TOP.toFixed(2)} - vRig.y) / ${TOP.toFixed(2)}, 0.0, 1.0);
vec3 paint = uA;
if (uMode == 1) paint = three(vert);
else if (uMode == 2) paint = cycle3(vert * 2.0 - uTime * 0.84);
else if (uMode == 3) {
  vec2 p0 = vec2(-0.62, ${TOP.toFixed(2)}); vec2 d = vec2(1.24, -${TOP.toFixed(2)});
  paint = three(dot(vRig.xy - p0, d) / dot(d, d));
} else if (uMode == 4) paint = three(length(vec2(vRig.x, vRig.y - 0.95)) / 1.0);
float cmask = 0.0;
#ifdef CROSS
if (vObj.z > 0.0) {
  vec2 q = abs(vec2(atan(vObj.x, vObj.z) * ${R}, vObj.y - ${CROSS_Y}));
  float dc = min(max(q.x - 0.1235, q.y - 0.0425), max(q.x - 0.0425, q.y - 0.1235));
  float fw = max(fwidth(dc), 1e-5);
  cmask = 1.0 - smoothstep(-fw, fw, dc);
}
#endif
diffuseColor.rgb = pow(mix(paint, uCross, cmask), vec3(2.2));
`
const SHELL_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
// a faint orange peel in the moulded plastic, and the printed cross a touch duller
roughnessFactor = clamp(roughnessFactor * (0.82 + 0.36 * vnoise(vObj * 55.0)), 0.04, 1.0);
roughnessFactor = mix(roughnessFactor, 0.46, cmask);
`

function makeShell(u, cross) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff' })
  if (cross) m.defines = { CROSS: '' }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SHELL_VERT_HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = transformed;\nvRig = (uInv * modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHELL_FRAG_HEAD}`)
      .replace('#include <color_fragment>', SHELL_COLOR)
      .replace('#include <roughnessmap_fragment>', SHELL_ROUGH)
  }
  m.customProgramCacheKey = () => (cross ? 'medic-shell-cross' : 'medic-shell')
  return m
}

function useParts() {
  const parts = useMemo(() => {
    const footPts = []
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * (Math.PI / 2)
      const c = Math.cos(a)
      const s = Math.sin(a)
      // a dome, squared off a little, with a small round-over where it meets the floor
      const r = 0.18 * Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.5)
      const y = 0.012 + 0.2 * Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.5)
      footPts.push(new THREE.Vector2(i === 40 ? 0 : r, y))
    }
    footPts.unshift(new THREE.Vector2(0.168, 0), new THREE.Vector2(0.177, 0.004))
    footPts.unshift(new THREE.Vector2(0, 0))
    const antenna = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(0.004, 0.05, 0),
      new THREE.Vector3(0.03, 0.13, 0),
      new THREE.Vector3(0.075, 0.19, 0),
      new THREE.Vector3(0.125, 0.228, 0),
    ])
    return {
      body: bodyGeometry(),
      lens: lensGeometry(VIS),
      bezel: lensGeometry({ ...VIS, hw: VIS.hw * 1.035, hh: VIS.hh * 1.065, lift: 0.0015, dome: 0.004 }),
      foot: new THREE.LatheGeometry(footPts, 72),
      arm: new THREE.CapsuleGeometry(0.074, 0.31, 16, 32).translate(0, -0.19, 0),
      antenna: new THREE.TubeGeometry(antenna, 64, 0.025, 24, false),
      tipAt: antenna.getPoint(1),
      ball: new THREE.SphereGeometry(1, 40, 24),
      led: new RoundedBoxGeometry(0.029, 0.029, 0.004, 2, 0.008),
      cells: ledCells(),
    }
  }, [])
  useEffect(
    () => () => Object.values(parts).forEach((g) => g && g.isBufferGeometry && g.dispose()),
    [parts],
  )
  return parts
}

export function MedicBot({
  mood = 'auto',
  colorMode = 'solid',
  colorA = '#f7f7f4',
  colorB = '#e6eaed',
  colorC = '#cfd6dc',
  crossColor = '#7cc3c7',
  eyeColor = '#19f2f2',
  visorColor = '#1a1b1e',
  finish = 'gloss',
  follow = true,
  speed = 1,
}) {
  const geo = useParts()
  const [hover, setHover] = useState(false)
  useCursor(hover)

  const uniforms = useMemo(
    () => ({
      uA: { value: new THREE.Vector3(1, 1, 1) },
      uB: { value: new THREE.Vector3(1, 1, 1) },
      uC: { value: new THREE.Vector3(1, 1, 1) },
      uCross: { value: new THREE.Vector3(0.5, 0.8, 0.8) },
      uMode: { value: 0 },
      uTime: { value: 0 },
      uInv: { value: new THREE.Matrix4() },
    }),
    [],
  )
  const shell = useMemo(() => makeShell(uniforms, false), [uniforms])
  const shellCross = useMemo(() => makeShell(uniforms, true), [uniforms])
  useEffect(
    () => () => {
      shell.dispose()
      shellCross.dispose()
    },
    [shell, shellCross],
  )
  useEffect(() => {
    hexToVec(colorA, uniforms.uA.value)
    hexToVec(colorMode === 'solid' ? colorA : colorB, uniforms.uB.value)
    hexToVec(colorMode === 'solid' ? colorA : colorC, uniforms.uC.value)
    hexToVec(crossColor, uniforms.uCross.value)
    uniforms.uMode.value = Math.max(0, MEDIC_COLOR_MODES.indexOf(colorMode))
    const f = FINISH[finish] || FINISH.gloss
    for (const m of [shell, shellCross]) Object.assign(m, f)
  }, [colorA, colorB, colorC, colorMode, crossColor, finish, uniforms, shell, shellCross])

  const ledMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), [])
  useEffect(() => () => ledMat.dispose(), [ledMat])
  const eye = useMemo(() => new THREE.Color(), [])
  useEffect(() => void eye.set(eyeColor), [eye, eyeColor])

  const rig = useRef()
  const squash = useRef()
  const breath = useRef()
  const arms = useRef([])
  const antenna = useRef()
  const leds = useRef()
  const st = useRef({ t: 0, tapAt: -99, yaw: 0, pitch: 0, tilt: 0, gx: 0, gy: 0, level: null, ant: { z: 0, vz: 0, x: 0, vx: 0 }, prevYaw: 0, prevY: 0, prevVy: 0 })
  const tmp = useMemo(() => new THREE.Color(), [])

  // place the LEDs once
  useEffect(() => {
    const m = leds.current
    geo.cells.forEach((cell, i) => {
      m.setMatrixAt(i, cell.m)
      m.setColorAt(i, tmp.setRGB(0, 0, 0))
    })
    m.instanceMatrix.needsUpdate = true
    m.instanceColor.needsUpdate = true
    st.current.level = new Float32Array(geo.cells.length)
  }, [geo, tmp])

  useFrame(({ pointer }, delta) => {
    const S = st.current
    const dt = Math.min(Math.max(delta, 1e-3), 1 / 20) // never zero: the antenna spring divides by it
    S.t += dt * speed
    const t = S.t
    const s = (t - S.tapAt) / speed // seconds since the tap, in real time
    uniforms.uTime.value = t

    // which face: the chosen mood, the auto cycle, or heart eyes after a tap
    let name = mood === 'auto' ? AUTO[Math.floor(t / 3.4) % AUTO.length] : mood
    if (s >= 0 && s < 2.6) name = 'love'
    const M = MOODS[name] || MOODS.happy

    // the tap: a crouch, a hop, a wobbling landing
    let y = 0
    let k = 0
    let air = 0
    if (s >= 0 && s < 0.18) k = 0.09 * Math.sin((s / 0.18) * Math.PI * 0.5)
    else if (s >= 0.18 && s < 0.62) {
      const q = (s - 0.18) / 0.44
      y = 4 * q * (1 - q) * 0.24
      k = q < 0.5 ? -0.06 * (1 - q * 2) : -0.015
      air = Math.sin(q * Math.PI)
    } else if (s >= 0.62 && s < 1.6) k = 0.1 * Math.exp(-6 * (s - 0.62)) * Math.cos((s - 0.62) * 15)

    // turning to the pointer, or looking about on its own
    const look = follow && !M.gaze
    const tYaw = look ? pointer.x * 0.5 : 0.16 * Math.sin(t * 0.31)
    const tPitch = look ? -pointer.y * 0.1 : 0.02 * Math.sin(t * 0.43)
    const ease = 1 - Math.exp(-dt * 4)
    S.yaw += (tYaw - S.yaw) * ease
    S.pitch += (tPitch - S.pitch) * ease
    S.tilt += ((M.tilt || 0) - S.tilt) * ease
    rig.current.position.y = y
    rig.current.rotation.set(S.pitch + 0.015 * Math.sin(t * 1.1), S.yaw, S.tilt + 0.028 * Math.sin(t * 0.9))
    squash.current.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5)
    const b = 1 + Math.sin(t * (name === 'sleepy' ? 1.1 : 1.8)) * 0.006
    breath.current.scale.set(1 / Math.sqrt(b), b, 1 / Math.sqrt(b))

    // the gradient is laid over the robot, so it rides along with it
    rig.current.updateWorldMatrix(true, false)
    uniforms.uInv.value.copy(rig.current.matrixWorld).invert()

    // arms: an idle swing, a flap in the air, then a wave
    arms.current.forEach((a, i) => {
      if (!a) return
      const side = i ? 1 : -1
      let open = 0.56 + 0.05 * Math.sin(t * 1.3 + i * 2) + air * 0.9
      if (i === 1 && s >= 0.7 && s < 2.6) {
        const w = Math.min(1, (s - 0.7) / 0.25) * Math.min(1, (2.6 - s) / 0.3)
        open += w * (1.85 + 0.3 * Math.sin((s - 0.7) * 13))
      }
      if (name === 'sleepy') open -= 0.18
      a.rotation.set(0.06 * Math.sin(t * 1.3 + i * 2), 0, side * open)
    })

    // the antenna is a spring: it lags behind turns and bounces on landings
    const A = S.ant
    const vy = (y - S.prevY) / dt
    const ay = (vy - S.prevVy) / dt
    const yawV = (S.yaw - S.prevYaw) / dt
    S.prevY = y
    S.prevVy = vy
    S.prevYaw = S.yaw
    A.vz += (-90 * A.z - 5 * A.vz - ay * 0.035 + Math.sin(t * 2.1) * 0.6) * dt
    A.vx += (-90 * A.x - 5 * A.vx + yawV * 1.6) * dt
    A.z = THREE.MathUtils.clamp(A.z + A.vz * dt, -0.5, 0.5)
    A.x = THREE.MathUtils.clamp(A.x + A.vx * dt, -0.5, 0.5)
    antenna.current.rotation.set(A.x, 0, A.z)

    // the eyes glance towards the pointer in whole LED steps
    const gaze = M.gaze || (follow ? [Math.round(pointer.x * 2.2), Math.round(pointer.y * 1.6)] : [Math.round(Math.sin(t * 0.37) * 1.4), 0])
    S.gx = THREE.MathUtils.clamp(gaze[0], -2, 2)
    S.gy = THREE.MathUtils.clamp(gaze[1], -1, 2)

    const blink = M.blink && (t + 1.1) % 3.9 < 0.13
    const beat = M.pulse ? 0.72 + 0.28 * Math.pow(Math.max(Math.sin(t * 6.2), Math.sin(t * 6.2 - 1.1) * 0.7), 2) : 1
    const lv = S.level
    const fade = 1 - Math.exp(-dt * 24)
    const mesh = leds.current
    geo.cells.forEach((cell, i) => {
      const g = GLYPHS[blink ? 'blink' : M.eyes[cell.e]]
      const w = Math.max(...g.map((row) => row.length))
      const h = g.length
      const c0 = Math.floor((COLS - w) / 2) + S.gx
      const r0 = Math.floor((ROWS - h) / 2) - S.gy + (blink && !M.gaze ? 1 : 0)
      let on = g[cell.r - r0]?.[cell.c - c0] === '#' ? 1 : 0
      if (on && M.spin) {
        // a light chasing round the ring, with a fading tail
        const a = Math.atan2(cell.r - r0 - (h - 1) / 2, cell.c - c0 - (w - 1) / 2) * (cell.e ? 1 : -1)
        const d = (((t * 5.5 - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        on = 0.12 + 0.88 * Math.pow(1 - d / (Math.PI * 2), 2.2)
      }
      on *= beat * (M.dim || 1)
      lv[i] += (on - lv[i]) * fade
      // the LEDs add their light onto the glass: lit ones glow past white so the bloom catches them, unlit ones vanish
      const v = lv[i] * 2.4
      mesh.setColorAt(i, tmp.copy(eye).multiplyScalar(v))
    })
    mesh.instanceColor.needsUpdate = true
  })

  return (
    <group
      onClick={(e) => {
        e.stopPropagation()
        const S = st.current
        if ((S.t - S.tapAt) / speed > 1.6) S.tapAt = S.t
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
      }}
      onPointerOut={() => setHover(false)}
    >
      <group ref={rig}>
        {/* feet: two domes the body rests on */}
        {[-1, 1].map((x) => (
          <mesh key={x} geometry={geo.foot} material={shell} position={[x * 0.215, 0, 0.05]} scale={[1, 1, 1.18]} castShadow receiveShadow />
        ))}

        <group ref={squash} position-y={FOOT_H}>
          <group ref={breath}>
            <mesh geometry={geo.body} material={shellCross} castShadow receiveShadow />

            {/* the visor: a dark rim, the glass lens, and the LED matrix on it */}
            <mesh geometry={geo.bezel}>
              <meshPhysicalMaterial color="#0a0a0b" roughness={0.55} />
            </mesh>
            <mesh geometry={geo.lens} receiveShadow>
              <meshPhysicalMaterial color={visorColor} roughness={0.18} metalness={0} clearcoat={1} clearcoatRoughness={0.02} envMapIntensity={1.4} />
            </mesh>
            <instancedMesh ref={leds} args={[geo.led, ledMat, geo.cells.length]} frustumCulled={false} />

            {/* flipper arms, pivoting at the shoulders */}
            {[-1, 1].map((x, i) => (
              <group key={x} ref={(el) => (arms.current[i] = el)} position={[x * 0.385, 0.83, -0.03]}>
                <mesh geometry={geo.arm} material={shell} scale={[1, 1, 0.68]} castShadow receiveShadow />
              </group>
            ))}

            {/* the antenna: a curved stalk on a little collar, with a rounded tip */}
            <mesh geometry={geo.ball} material={shell} position={[0.02, H - 0.012, 0]} scale={[0.045, 0.02, 0.045]} />
            <group ref={antenna} position={[0.02, H - 0.012, 0]}>
              <mesh geometry={geo.antenna} material={shell} castShadow />
              <mesh geometry={geo.ball} material={shell} position={geo.tipAt} scale={0.025} castShadow />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

// The robot springs in from nothing, overshoots a touch and settles.
function PopIn({ children }) {
  const g = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    g.current.scale.setScalar(Math.max(0.001, 1 - Math.exp(-5.5 * t) * Math.cos(8 * t)))
  })
  return <group ref={g}>{children}</group>
}

// The usage tips sit behind a small "i" button in the corner.
function InfoHint({ children }) {
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hover || pinned
  return (
    <div
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(false)}
      style={{ position: 'absolute', right: 12, bottom: 12, zIndex: 5, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, maxWidth: 'calc(100% - 24px)' }}
    >
      {open && (
        <div role="tooltip" style={{ maxWidth: 340, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.94)', boxShadow: '0 8px 24px rgba(0,0,0,.14), inset 0 0 0 1px rgba(0,0,0,.06)', font: '500 11px/1.6 ui-monospace, Menlo, monospace', letterSpacing: '0.03em', color: '#2a2925', textAlign: 'left' }}>
          {children}
        </div>
      )}
      <button
        type="button"
        aria-label="How to use"
        aria-expanded={open}
        onClick={() => setPinned((p) => !p)}
        style={{ width: 30, height: 30, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center', background: open ? '#1c1a16' : 'rgba(255,255,255,0.88)', color: open ? '#f4f1ea' : '#2a2925', font: 'italic 700 15px/1 Georgia, "Times New Roman", serif', boxShadow: '0 2px 8px rgba(0,0,0,.14), inset 0 0 0 1px rgba(0,0,0,.08)' }}
      >
        i
      </button>
    </div>
  )
}

export default function MedicBotScene({ background = '#e4e4e4', autoRotate = false, ...props }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none', background }}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0.35, 1.3, 4.4], fov: 30, near: 0.05, far: 60 }}>
        <color attach="background" args={[background]} />
        {/* a studio made of soft boxes, for the reflections in the plastic and the glass */}
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.4} position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[7, 5, 1]} />
          <Lightformer form="rect" intensity={1.8} position={[-5, 1.6, 2.5]} rotation-y={Math.PI / 2} scale={[3, 4, 1]} />
          <Lightformer form="rect" intensity={1} position={[5, 1.2, 1]} rotation-y={-Math.PI / 2} scale={[3, 4, 1]} color="#e2ebff" />
          <Lightformer form="ring" intensity={1.6} position={[1.8, 2.4, 5]} scale={0.9} />
          <Lightformer form="rect" intensity={0.7} position={[0, 2, -5]} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={0.5} position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} color={background} />
        </Environment>
        <hemisphereLight args={['#ffffff', '#d8d8dc', 0.5]} />
        <directionalLight position={[-2.6, 5.5, 4]} intensity={1.5} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.025} shadow-radius={6}>
          <orthographicCamera attach="shadow-camera" args={[-1.6, 1.6, 2.4, -0.4, 0.5, 16]} />
        </directionalLight>
        <directionalLight position={[2, 2.5, -4]} intensity={0.6} color="#fff3e2" />
        <PopIn>
          <MedicBot {...props} />
        </PopIn>
        <ContactShadows position={[0, 0.001, 0]} opacity={0.42} scale={4} blur={2.6} far={1.6} resolution={1024} color="#1c1c20" />
        <OrbitControls makeDefault enablePan={false} target={[0, 0.98, 0]} autoRotate={autoRotate} autoRotateSpeed={0.7} minDistance={2.6} maxDistance={10} maxPolarAngle={1.55} />
        <EffectComposer multisampling={4} disableNormalPass>
          <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.15} intensity={0.85} radius={0.6} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      </Canvas>
      <InfoHint>It breathes, sways and blinks, turns to follow the pointer and glances with its LED eyes · tap it for a hop, a wave and heart eyes · Mood picks a face, or auto cycles them · Palette paints the shell flat or with an Agent Figure gradient · drag to orbit</InfoHint>
    </div>
  )
}
