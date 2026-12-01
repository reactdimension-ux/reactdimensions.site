import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { BUTTONS, NOTCH, R_BASE, TOP, Y0, Y1, buttonProfile, fabricProfile, plinthProfile, rimProfile } from './geometry.js'
import { iconTexture, plateTexture, underTexture, weaveTextures } from './textures.js'

// A fabric-wrapped smart speaker at real size (1 unit = 1 cm). The sleeve is a
// woven cloth with its own normal map and sheen, over a rubber plinth, under a
// control plate with four real buttons and a ring of light. Click + and - for
// volume (the ring shows the level), the dot to listen, the mic to mute. The
// back has a recess with USB-C, a 3.5 mm jack and a switch. `explode` pulls it
// apart into plate, light board, chassis, drivers, sleeve and base.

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

// The ring of light on the plate: a soft line round the rim, drawn additively.
const RING_VERT = /* glsl */ `
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const RING_FRAG = /* glsl */ `
  uniform float uTime, uMode, uLevel, uInner, uOuter, uWidth, uGain, uOn;
  uniform vec3 uColor;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float t = (r - uInner) / (uOuter - uInner);
    float prof = exp(-pow((t - 0.5) / uWidth, 2.0));
    float ang = atan(vP.y, vP.x) / 6.2831853 + 0.5;
    vec3 col = uColor;
    float k = 1.0;
    if (uMode < 0.5) {
      // resting: a steady ring, a little brighter toward the front
      k = 0.78 + 0.22 * cos((ang - 0.25) * 6.2831853);
    } else if (uMode < 1.5) {
      // listening: a bright head chasing round with a fading tail
      float w = fract(ang - uTime * 0.55);
      k = 0.3 + 0.7 * pow(w, 3.0);
      col = mix(uColor, vec3(0.62, 0.9, 1.0), pow(w, 7.0));
    } else if (uMode < 2.5) {
      col = vec3(1.0, 0.1, 0.08);
      k = 0.95;
    } else {
      // volume: the arc up to the level is lit, the rest left dim
      float lit = smoothstep(uLevel + 0.004, uLevel - 0.004, fract(ang + 0.5));
      k = mix(0.06, 1.0, lit);
    }
    col = mix(col, vec3(1.0), pow(prof, 5.0) * 0.45);
    float a = prof * k * uGain * uOn;
    gl_FragColor = vec4(col * a, a);
  }
`

function RingLight({ inner, outer, width, gain, y, uniforms }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        uniforms: { ...uniforms, uInner: { value: inner }, uOuter: { value: outer }, uWidth: { value: width }, uGain: { value: gain } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [uniforms, inner, outer, width, gain],
  )
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} material={mat} renderOrder={4}>
      <ringGeometry args={[inner, outer, 128, 1]} />
    </mesh>
  )
}

function Button({ kind, pos, icon, onPress, pressRef, name }) {
  const [hover, setHover] = useState(false)
  const g = useRef()
  const cap = useMemo(() => new THREE.LatheGeometry(buttonProfile(), 48), [])
  useCursor(hover, 'pointer')
  useFrame((_, dt) => {
    const p = (pressRef.current[name] = pressRef.current[name] * Math.exp(-dt * 12))
    if (g.current) g.current.position.y = TOP - 0.05 * p
  })
  return (
    <group
      ref={g}
      position={[pos[0], TOP, pos[1]]}
      onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressRef.current[name] = 1
      }}
      onClick={(e) => {
        e.stopPropagation()
        onPress()
      }}
    >
      <mesh geometry={cap} castShadow>
        <meshPhysicalMaterial color={hover ? '#2d3036' : '#25272c'} roughness={0.5} clearcoat={0.25} clearcoatRoughness={0.5} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.112}>
        <circleGeometry args={[0.46, 40]} />
        <meshBasicMaterial map={icon} transparent opacity={0.92} depthWrite={false} />
      </mesh>
    </group>
  )
}

function Driver({ ang }) {
  return (
    <group rotation-y={ang}>
      <group position={[0, 0, 2.15]}>
        <RoundedBox args={[3.1, 3.1, 0.9]} radius={0.14} smoothness={3} castShadow>
          <meshStandardMaterial color="#17181b" roughness={0.5} />
        </RoundedBox>
        {[
          [-1.3, -1.3],
          [1.3, -1.3],
          [-1.3, 1.3],
          [1.3, 1.3],
        ].map(([x, y]) => (
          <mesh key={`${x}${y}`} position={[x, y, 0.46]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.1, 0.1, 0.06, 12]} />
            <meshStandardMaterial color="#8a8d93" metalness={1} roughness={0.35} />
          </mesh>
        ))}
        <mesh position-z={0.5} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[1.05, 0.55, 0.5, 48, 1, true]} />
          <meshStandardMaterial color="#25272b" roughness={0.75} side={THREE.DoubleSide} />
        </mesh>
        <mesh position-z={0.74}>
          <torusGeometry args={[1.12, 0.1, 12, 48]} />
          <meshStandardMaterial color="#3a3c41" roughness={0.8} />
        </mesh>
        <mesh position-z={0.58} scale={[1, 1, 0.55]}>
          <sphereGeometry args={[0.52, 32, 16]} />
          <meshStandardMaterial color="#2c2e33" roughness={0.6} />
        </mesh>
      </group>
    </group>
  )
}

export default function Speaker({
  bodyColor = '#3b3d42',
  ringColor = '#2f7bff',
  explode = 0,
  muted: mutedProp = false,
  listening: listeningProp = false,
  volume: volumeProp = 0.5,
  onChange,
}) {
  const [muted, setMuted] = useTwoWay(mutedProp, 'muted', onChange)
  const [listening, setListening] = useTwoWay(listeningProp, 'listening', onChange)
  const [volume, setVolume] = useTwoWay(volumeProp, 'volume', onChange)
  const showVol = useRef(0)
  const clock = useRef(0)
  const pressRef = useRef({ plus: 0, minus: 0, action: 0, mic: 0 })
  const ex = useRef(explode)
  const parts = { top: useRef(), pcb: useRef(), chassis: useRef(), drivers: useRef(), fabric: useRef(), base: useRef() }
  const listenTimer = useRef()
  useEffect(() => () => clearTimeout(listenTimer.current), [])

  // ---- materials and geometry: built once ----
  const tex = useMemo(() => {
    const w = weaveTextures()
    w.map.repeat.set(7, 3)
    w.normal.repeat.set(7, 3)
    return { ...w, plate: plateTexture(), under: underTexture(), plus: iconTexture('plus'), minus: iconTexture('minus'), dot: iconTexture('dot'), mic: iconTexture('mic'), micOff: iconTexture('mic', '#ff6a5e') }
  }, [])

  const fabricMat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      map: tex.map,
      normalMap: tex.normal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.94,
      metalness: 0,
      sheen: 1,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#79808c'),
      side: THREE.DoubleSide,
    })
    // the recess in the back: cut a rounded box out of the sleeve, down at the plinth
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLoc;\nfloat sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{ float d = sdBox(vec2(vLoc.x, vLoc.y - ${((NOTCH.y0 + NOTCH.y1) / 2).toFixed(3)}), vec2(${NOTCH.w.toFixed(3)}, ${((NOTCH.y1 - NOTCH.y0) / 2).toFixed(3)}), ${NOTCH.r.toFixed(3)}); if (vLoc.z < 0.0 && d < 0.0) discard; }`)
    }
    return m
  }, [tex, bodyColor])

  const geo = useMemo(
    () => ({
      fabric: new THREE.LatheGeometry(fabricProfile(), 160),
      plinth: new THREE.LatheGeometry(plinthProfile(), 128),
      rim: new THREE.LatheGeometry(rimProfile(), 128),
      seam: new THREE.LatheGeometry(
        fabricProfile().map((p) => new THREE.Vector2(p.x + 0.012, p.y)),
        2,
        Math.PI / 2 - 0.007,
        0.014,
      ),
      chassis: new THREE.LatheGeometry(
        [
          [3.4, 0],
          [3.4, 0.25],
          [3.85, 0.25],
          [3.85, 1.6],
          [3.72, 1.6],
          [3.72, 0.4],
          [3.28, 0.4],
          [3.28, 0],
          [3.4, 0],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        96,
      ),
      pcb: (() => {
        const s = new THREE.Shape()
        s.absarc(0, 0, 3.85, 0, Math.PI * 2, false)
        const h = new THREE.Path()
        h.absarc(0, 0, 2.7, 0, Math.PI * 2, true)
        s.holes.push(h)
        return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 96 })
      })(),
    }),
    [],
  )

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uMode: { value: 0 }, uLevel: { value: 0.5 }, uColor: { value: new THREE.Color(ringColor) }, uOn: { value: 1 } }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )
  useEffect(() => {
    uniforms.uColor.value.set(ringColor)
  }, [ringColor, uniforms])

  // explode targets: how far each part rises when pulled apart
  const LIFT = { base: 0, fabric: 5, drivers: 16, chassis: 18.5, pcb: 22, top: 26 }

  useFrame((state, dt) => {
    // ring of light
    const now = (clock.current = state.clock.elapsedTime)
    uniforms.uTime.value = now
    uniforms.uMode.value = muted ? 2 : now < showVol.current ? 3 : listening ? 1 : 0
    uniforms.uLevel.value = volume
    // explode, eased
    ex.current += (explode - ex.current) * (1 - Math.exp(-dt * 4.5))
    const e = ex.current
    for (const k of Object.keys(parts)) if (parts[k].current) parts[k].current.position.y = LIFT[k] * e
    const v = e > 0.002
    parts.drivers.current.visible = v
    parts.chassis.current.visible = v
    parts.pcb.current.visible = v
  })

  const press = (kind) => {
    if (kind === 'plus' || kind === 'minus') {
      const next = Math.min(1, Math.max(0, Math.round((volume + (kind === 'plus' ? 0.1 : -0.1)) * 10) / 10))
      setVolume(next)
      showVol.current = clock.current + 1.6
    } else if (kind === 'action') {
      const next = !listening
      setListening(next)
      clearTimeout(listenTimer.current)
      if (next) listenTimer.current = setTimeout(() => setListening(false), 6000)
    } else {
      setMuted(!muted)
    }
  }

  const pcbLeds = useMemo(() => Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2), [])

  return (
    <group>
      {/* ---------------- base: rubber plinth, the back recess and its ports ---------------- */}
      <group ref={parts.base}>
        <mesh geometry={geo.plinth} castShadow receiveShadow>
          <meshPhysicalMaterial color="#1e1f23" roughness={0.8} sheen={0.4} sheenColor="#4a4d55" sheenRoughness={0.8} />
        </mesh>
        {/* underside pad */}
        <mesh rotation-x={Math.PI / 2} position-y={-0.003}>
          <circleGeometry args={[4.6, 64]} />
          <meshStandardMaterial map={tex.under} roughness={0.8} />
        </mesh>
        {/* recess liner: back wall, side walls and ceiling, a little darker than the cloth */}
        <group>
          {[
            [[0, (NOTCH.y0 + NOTCH.y1) / 2 + 0.15, -3.95], [NOTCH.w * 2 - 0.04, NOTCH.y1 - NOTCH.y0 - 0.2, 0.12]],
            [[-(NOTCH.w - 0.03), (NOTCH.y0 + NOTCH.y1) / 2 + 0.15, -4.35], [0.1, NOTCH.y1 - NOTCH.y0 - 0.2, 0.84]],
            [[NOTCH.w - 0.03, (NOTCH.y0 + NOTCH.y1) / 2 + 0.15, -4.35], [0.1, NOTCH.y1 - NOTCH.y0 - 0.2, 0.84]],
            [[0, NOTCH.y1 - 0.08, -4.35], [NOTCH.w * 2 - 0.04, 0.1, 0.84]],
          ].map(([p, s], i) => (
            <mesh key={i} position={p} scale={s}>
              <boxGeometry />
              <meshStandardMaterial color="#2a2c30" roughness={0.55} />
            </mesh>
          ))}
        </group>
        <pointLight position={[0, 2.7, -6.2]} intensity={5} distance={5} decay={2} color="#fff4e6" />
        {/* ports, facing the back */}
        <group position={[0, 0, -4.03]} rotation-y={Math.PI}>
          <group position={[-0.78, 2.65, 0]}>
            <RoundedBox args={[1.02, 0.4, 0.2]} radius={0.18} smoothness={4}>
              <meshStandardMaterial color="#9ea2a9" metalness={1} roughness={0.28} />
            </RoundedBox>
            <RoundedBox args={[0.82, 0.22, 0.24]} radius={0.1} smoothness={3} position-z={0.02}>
              <meshStandardMaterial color="#050506" roughness={0.9} />
            </RoundedBox>
            <mesh position-z={0.06}>
              <boxGeometry args={[0.6, 0.06, 0.12]} />
              <meshStandardMaterial color="#b9bcc2" metalness={1} roughness={0.3} />
            </mesh>
          </group>
          <group position={[0.82, 2.65, 0]}>
            <mesh>
              <torusGeometry args={[0.3, 0.07, 14, 40]} />
              <meshStandardMaterial color="#a4a8ae" metalness={1} roughness={0.25} />
            </mesh>
            <mesh position-z={0.01}>
              <circleGeometry args={[0.27, 32]} />
              <meshStandardMaterial color="#030304" roughness={0.9} />
            </mesh>
          </group>
          <group position={[0.8, 1.95, 0.08]}>
            <RoundedBox args={[0.74, 0.26, 0.1]} radius={0.12} smoothness={4}>
              <meshStandardMaterial color="#0a0b0c" roughness={0.6} />
            </RoundedBox>
            <RoundedBox args={[0.3, 0.18, 0.14]} radius={0.08} smoothness={4} position={[0.17, 0, 0.03]}>
              <meshStandardMaterial color="#5b5e65" roughness={0.45} />
            </RoundedBox>
          </group>
        </group>
      </group>

      {/* ---------------- sleeve: the woven fabric and the seam ---------------- */}
      <group ref={parts.fabric}>
        <mesh geometry={geo.fabric} material={fabricMat} castShadow receiveShadow />
        <mesh geometry={geo.seam}>
          <meshStandardMaterial color="#101114" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* ---------------- drivers: three on a metal hub (only drawn when pulled apart) ---------------- */}
      <group ref={parts.drivers} visible={false}>
        <group position-y={9.4}>
          <mesh castShadow>
            <cylinderGeometry args={[1.25, 1.25, 4.6, 40]} />
            <meshStandardMaterial color="#6e7178" metalness={1} roughness={0.38} />
          </mesh>
          {[0, 1, 2].map((k) => (
            <Driver key={k} ang={(k * Math.PI * 2) / 3 + Math.PI / 2} />
          ))}
        </group>
      </group>

      {/* ---------------- chassis ring and its clips ---------------- */}
      <group ref={parts.chassis} visible={false}>
        <group position-y={13.4}>
          <mesh geometry={geo.chassis} castShadow>
            <meshStandardMaterial color="#1b1c1f" roughness={0.55} side={THREE.DoubleSide} />
          </mesh>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} position={[Math.cos((k * Math.PI) / 2 + 0.4) * 3.95, 1.3, Math.sin((k * Math.PI) / 2 + 0.4) * 3.95]} rotation-y={-((k * Math.PI) / 2 + 0.4)}>
              <boxGeometry args={[0.28, 0.6, 0.7]} />
              <meshStandardMaterial color="#222327" roughness={0.55} />
            </mesh>
          ))}
        </group>
      </group>

      {/* ---------------- light board: the PCB with its LEDs ---------------- */}
      <group ref={parts.pcb} visible={false}>
        <group position-y={14.85}>
          <mesh geometry={geo.pcb} rotation-x={-Math.PI / 2} castShadow>
            <meshStandardMaterial color="#0f1114" roughness={0.4} metalness={0.3} />
          </mesh>
          {pcbLeds.map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 3.3, 0.12, Math.sin(a) * 3.3]}>
              <boxGeometry args={[0.16, 0.05, 0.16]} />
              <meshStandardMaterial color="#ffffff" emissive={ringColor} emissiveIntensity={2.4} toneMapped={false} />
            </mesh>
          ))}
          <mesh position-y={0.1} rotation-x={Math.PI / 2}>
            <torusGeometry args={[3.0, 0.07, 10, 128]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
          {Array.from({ length: 40 }, (_, i) => (
            <mesh key={`p${i}`} position={[Math.cos(i * 0.157 + 0.3) * 3.6, 0.108, Math.sin(i * 0.157 + 0.3) * 3.6]}>
              <boxGeometry args={[0.07, 0.01, 0.07]} />
              <meshStandardMaterial color="#c9a04a" metalness={1} roughness={0.3} />
            </mesh>
          ))}
        </group>
      </group>

      {/* ---------------- top: rim, plate, buttons and the ring of light ---------------- */}
      <group ref={parts.top}>
        <mesh geometry={geo.rim} castShadow>
          <meshPhysicalMaterial color="#59616d" metalness={0.85} roughness={0.3} clearcoat={0.4} side={THREE.DoubleSide} />
        </mesh>
        <mesh position-y={TOP - 0.28} castShadow receiveShadow>
          <cylinderGeometry args={[4.05, 4.05, 0.56, 96]} />
          <meshPhysicalMaterial color="#202227" roughness={0.5} clearcoat={0.15} clearcoatRoughness={0.6} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={TOP + 0.001}>
          <circleGeometry args={[4.03, 96]} />
          <meshPhysicalMaterial map={tex.plate} roughness={0.52} clearcoat={0.12} clearcoatRoughness={0.6} />
        </mesh>
        <RingLight inner={2.78} outer={4.04} width={0.5} gain={0.55} y={TOP + 0.004} uniforms={uniforms} />
        <RingLight inner={3.42} outer={3.86} width={0.22} gain={1.5} y={TOP + 0.006} uniforms={uniforms} />
        <Button name="plus" kind="plus" pos={BUTTONS.plus} icon={tex.plus} pressRef={pressRef} onPress={() => press('plus')} />
        <Button name="minus" kind="minus" pos={BUTTONS.minus} icon={tex.minus} pressRef={pressRef} onPress={() => press('minus')} />
        <Button name="action" kind="action" pos={BUTTONS.action} icon={tex.dot} pressRef={pressRef} onPress={() => press('action')} />
        <Button name="mic" kind="mic" pos={BUTTONS.mic} icon={muted ? tex.micOff : tex.mic} pressRef={pressRef} onPress={() => press('mic')} />
      </group>
    </group>
  )
}
