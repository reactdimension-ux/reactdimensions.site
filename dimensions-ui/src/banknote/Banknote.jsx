import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { BLOCK_RECT, NOTE, SERIAL_RECTS, TH, TW, backTexture, frontTexture, lightTexture, oviMask, reliefTexture, rng, serialTexture } from './textures.js'

// A banknote of a made-up country, at real size (1 unit = 1 cm): cotton paper
// with fibres and a little tooth, raised intaglio print, per-note serial
// numbers, a numeral in colour-shifting ink, and a watermark and security
// thread that show when it is held to the light (the print from both sides
// shows through as well). The sheet bends for real: a soft centre fold, a
// curl, wear creases, a breeze. Click a note to turn it over.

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

const SEG_X = 200
const SEG_Y = 86
const W = NOTE.w
const H = NOTE.h

// ---------------------------------------------------------------------------
// The sheet: rest positions in xy, bent into z.
// ---------------------------------------------------------------------------
function makeCreases(seed) {
  const r = rng(seed)
  // [x0, y0, angle, height, width]: a centre fold, a long one, two corners
  return [
    [(r() - 0.5) * 0.6, 0, Math.PI / 2 + (r() - 0.5) * 0.05, 0.06, 0.5],
    [(r() - 0.5) * 2, (r() - 0.5) * 1.2, (r() - 0.5) * 0.15, -0.035, 0.7],
    [-W / 2 + 1.1 + r(), H / 2 - 0.8, -Math.PI / 4 + (r() - 0.5) * 0.4, 0.05, 0.25],
    [W / 2 - 1.3 - r(), -H / 2 + 0.9, Math.PI / 4 + (r() - 0.5) * 0.4, -0.04, 0.3],
    [(r() - 0.5) * 8, (r() - 0.5) * 3, r() * Math.PI, 0.025, 0.4],
  ]
}

function bend(rest, out, { fold, curl, wear, breeze, time, creases, phase, sgn = 1 }) {
  const th = fold * Math.PI * 0.42 // each half lifts this far
  const rc = 0.22 // radius of the soft crease
  const R = curl > 0.001 ? 14 / curl : 0
  let minZ = Infinity
  for (let i = 0; i < rest.length; i += 3) {
    const x = rest[i]
    const y = rest[i + 1]
    // centre fold: an arc of radius rc, then straight
    const s = Math.abs(x)
    let X = s
    let Z = 0
    if (th > 0.0001) {
      if (s < rc * th) {
        X = rc * Math.sin(s / rc)
        Z = rc * (1 - Math.cos(s / rc))
      } else {
        X = rc * Math.sin(th) + (s - rc * th) * Math.cos(th)
        Z = rc * (1 - Math.cos(th)) + (s - rc * th) * Math.sin(th)
      }
    }
    X *= Math.sign(x) || 1
    // curl along the short side: the long edges lift
    let Y = y
    if (R) {
      Y = R * Math.sin(y / R)
      Z += R * (1 - Math.cos(y / R))
    }
    // wear: soft undulation plus crease ridges
    if (wear > 0) {
      Z += wear * 0.07 * Math.sin(x * 0.55 + 1.3) * Math.sin(y * 0.8 + 0.4)
      Z += wear * 0.03 * Math.sin(x * 1.7 + y * 1.1 + 2)
      for (const [cx, cy, a, h, w] of creases) {
        const d = (x - cx) * -Math.sin(a) + (y - cy) * Math.cos(a)
        Z += wear * h * Math.max(0, 1 - Math.abs(d) / w) ** 1.6
      }
    }
    // the breeze: a travelling ripple growing toward the free end
    if (breeze) {
      const k = (x + W / 2) / W
      Z += breeze * k * k * 0.35 * Math.sin(x * 0.75 - time * 3.2 + phase) + breeze * 0.08 * Math.sin(y * 0.9 + time * 2.1 + phase)
    }
    // turned over, the sheet's bends face the other way (eased through the turn)
    Z *= sgn
    out[i] = X
    out[i + 1] = Y
    out[i + 2] = Z
    if (Z < minZ) minZ = Z
  }
  // rest on the lowest point
  for (let i = 2; i < out.length; i += 3) out[i] -= minZ
}

// ---------------------------------------------------------------------------
// The paper's shader additions: serials, colour-shifting ink, edge grime and
// the light coming through when held up.
// ---------------------------------------------------------------------------
function patchPaper(m, { serial, ovi, light, other, otherMirror, serialInk, paper, front }) {
  m.userData.uniforms = {
    uBacklit: { value: 0 },
    uWear: { value: 0 },
    uLightTex: { value: light },
    uOther: { value: other },
    uPaper: { value: new THREE.Color(paper) },
    uSerial: { value: serial },
    uSerialInk: { value: new THREE.Color(serialInk) },
    uOvi: { value: ovi },
  }
  const rect = (r) => `vec4(${r.map((n) => n.toFixed(4)).join(',')})`
  // keep the serial lettering in proportion whatever the rectangle's shape
  const texAspect = 1024 / 170
  const sx = (r) => (((r[2] - r[0]) * TW) / ((r[3] - r[1]) * TH) / texAspect).toFixed(4)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.uniforms)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBacklit, uWear;
        uniform sampler2D uLightTex, uOther, uSerial, uOvi;
        uniform vec3 uPaper, uSerialInk;
        float serialAt(vec2 p, vec4 r, float half_, float sx) {
          vec2 l = (p - r.xy) / (r.zw - r.xy);
          if (l.x < 0.0 || l.x > 1.0 || l.y < 0.0 || l.y > 1.0) return 0.0;
          vec2 t = vec2(l.x * sx, half_ - 0.5 * l.y);
          if (t.x > 1.0) return 0.0;
          return texture2D(uSerial, t).r;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 nuv = vMapUv;
        ${front ? '' : 'nuv.x = 1.0 - nuv.x;'}
        vec2 pdown = vec2(nuv.x, 1.0 - nuv.y);
        ${
          front
            ? `float sa = max(max(serialAt(pdown, ${rect(SERIAL_RECTS[0])}, 1.0, ${sx(SERIAL_RECTS[0])}), serialAt(pdown, ${rect(SERIAL_RECTS[1])}, 1.0, ${sx(SERIAL_RECTS[1])})), serialAt(pdown, ${rect(BLOCK_RECT)}, 0.5, ${sx(BLOCK_RECT)}));
        diffuseColor.rgb = mix(diffuseColor.rgb, uSerialInk, sa * 0.94);
        float oviK = texture2D(uOvi, nuv).r;`
            : 'float oviK = 0.0;'
        }
        // handled money: grime at the edges and corners
        float edge = min(min(nuv.x, 1.0 - nuv.x) * 2.35, min(nuv.y, 1.0 - nuv.y));
        diffuseColor.rgb *= 1.0 - uWear * 0.16 * (1.0 - smoothstep(0.0, 0.05, edge));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // optically variable ink: copper face-on, green at a slant
          float ndv = abs(dot(normal, normalize(vViewPosition)));
          vec3 ovi = mix(vec3(0.08, 0.36, 0.2), vec3(0.55, 0.3, 0.12), smoothstep(0.45, 0.95, ndv));
          diffuseColor.rgb = mix(diffuseColor.rgb, ovi, oviK * 0.95);
          roughnessFactor = mix(roughnessFactor, 0.38, oviK);
          metalnessFactor = mix(metalnessFactor, 0.45, oviK);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uBacklit > 0.001) {
          float T = texture2D(uLightTex, nuv).r * 2.0;
          vec3 otherInk = texture2D(uOther, ${otherMirror ? 'vec2(1.0 - vMapUv.x, vMapUv.y)' : 'vMapUv'}).rgb;
          // the far side's print shows softer, having been through the paper
          vec3 far_ = mix(vec3(1.0), otherInk / max(uPaper, vec3(0.2)), 0.55);
          vec3 through = diffuseColor.rgb * far_ * T;
          outgoingLight = mix(outgoingLight, through * vec3(1.0, 0.97, 0.88) * 0.72, uBacklit);
        }
        #include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => `banknote-${front ? 'f' : 'b'}`
  return m
}

// ---------------------------------------------------------------------------
// One note.
// ---------------------------------------------------------------------------
function Note({ mats, serial, fold, curl, wear, breeze, seed, onFlip, backlit, turn }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(W, H, SEG_X, SEG_Y), [])
  const rest = useMemo(() => geo.attributes.position.array.slice(), [geo])
  const creases = useMemo(() => makeCreases(seed), [seed])
  const serialTex = useMemo(() => serialTexture(serial.main, serial.block), [serial.main, serial.block])
  const front = useMemo(() => {
    const m = patchPaper(mats.front.clone(), { ...mats.frontOpts, serial: serialTex })
    return m
  }, [mats, serialTex])
  const [hover, setHover] = useState(false)
  useCursor(hover)

  const lastSgn = useRef(null)
  const reshape = (time, sgn) => {
    lastSgn.current = sgn
    bend(rest, geo.attributes.position.array, { fold, curl, wear, breeze, time, creases, phase: seed * 1.7, sgn })
    geo.attributes.position.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  useEffect(() => {
    reshape(0, Math.cos(turn.current.flip * Math.PI))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fold, curl, wear, breeze, creases])
  useFrame(({ clock }) => {
    const sgn = Math.cos(turn.current.flip * Math.PI)
    if (breeze || Math.abs(sgn - lastSgn.current) > 0.002) reshape(clock.elapsedTime, sgn)
    for (const m of [front, mats.back]) {
      m.userData.uniforms.uBacklit.value = backlit.current
      m.userData.uniforms.uWear.value = wear
    }
  })
  useEffect(() => () => geo.dispose(), [geo])

  return (
    <group
      onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onClick={(e) => {
        e.stopPropagation()
        onFlip()
      }}
    >
      <mesh geometry={geo} material={front} castShadow receiveShadow />
      <mesh geometry={geo} material={mats.back} castShadow receiveShadow />
    </group>
  )
}

// where each note sits in a fan or a loose stack (local, before the pose)
function placements(layout, count, seed) {
  const r = rng(seed * 13 + 5)
  return Array.from({ length: count }, (_, i) => {
    if (layout === 'fan') {
      const a = (i - (count - 1) / 2) * 0.17
      // turn about a point near the lower left corner, the way notes are held
      const px = -W / 2 + 1.6
      const py = -H / 2 + 0.8
      return { x: px - (px * Math.cos(a) - py * Math.sin(a)), y: py - (px * Math.sin(a) + py * Math.cos(a)), z: i * 0.03, rot: a }
    }
    if (layout === 'stack') return { x: (r() - 0.5) * 0.9, y: (r() - 0.5) * 0.6, z: i * 0.014, rot: (r() - 0.5) * 0.1 }
    return { x: 0, y: 0, z: 0, rot: 0 }
  })
}

const pad = (n, k) => String(n).padStart(k, '0')

export default function Banknote({
  inkColor = '#1d2420',
  sealColor = '#1f7a4f',
  backColor = '#2d5e3c',
  paperColor = '#eef0e2',
  serialColor = '#1f7a4f',
  serial = 'DM 04281937 A',
  layout = 'single',
  count = 5,
  fold = 0,
  curl = 0.15,
  wear = 0.25,
  breeze = false,
  side: sideProp = 'front',
  held = false,
  backlight = false,
  onChange,
}) {
  const [side, setSide] = useTwoWay(sideProp, 'side', onChange)

  // ---- textures: the faces are expensive, so they are only redrawn when inks change ----
  const front = useMemo(() => frontTexture({ ink: inkColor, accent: sealColor, paperColor, tint: '#' + new THREE.Color(inkColor).lerp(new THREE.Color(paperColor), 0.4).getHexString() }), [inkColor, sealColor, paperColor])
  const back = useMemo(() => backTexture({ ink: backColor, paperColor, tint: '#' + new THREE.Color(backColor).lerp(new THREE.Color(paperColor), 0.35).getHexString() }), [backColor, paperColor])
  const relief = useMemo(() => ({ front: reliefTexture(front.image), back: reliefTexture(back.image) }), [front, back])
  const light = useMemo(() => lightTexture(), [])
  const ovi = useMemo(() => oviMask(), [])

  const mats = useMemo(() => {
    // the back is seen from behind, so its print (and relief) is mirrored across
    for (const t of [back, relief.back]) {
      t.wrapS = THREE.RepeatWrapping
      t.repeat.x = -1
      t.offset.x = 1
    }
    const paperMat = (map, bump, side) =>
      new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.86, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'), side })
    const frontOpts = { ovi, light, other: back, otherMirror: true, serialInk: serialColor, paper: paperColor, front: true }
    return {
      front: paperMat(front, relief.front, THREE.FrontSide),
      frontOpts,
      back: patchPaper(paperMat(back, relief.back, THREE.BackSide), { ovi, light, other: front, otherMirror: true, serialInk: serialColor, paper: paperColor, front: false }),
    }
  }, [front, back, relief, ovi, light, serialColor, paperColor])

  // ---- serial numbers: each note in a fan or stack gets the next one ----
  const n = layout === 'single' ? 1 : Math.max(2, Math.min(10, count))
  const serials = useMemo(() => {
    const m = serial.match(/^(.*?)(\d+)(\D*)$/)
    return Array.from({ length: n }, (_, i) => {
      if (!m) return { main: serial, block: 'D4' }
      return { main: `${m[1]}${pad(Number(m[2]) + i, m[2].length)}${m[3]}`, block: 'D4' }
    })
  }, [serial, n])
  const place = useMemo(() => placements(layout, n, 3), [layout, n])

  // ---- pose: on the table or held up; turning over; the backlight ----
  const pose = useRef()
  const flipper = useRef()
  const k = useRef({ held: held ? 1 : 0, flip: side === 'back' ? 1 : 0 })
  const backlit = useRef(0)
  useFrame((_, dt) => {
    const s = k.current
    s.held = THREE.MathUtils.damp(s.held, held ? 1 : 0, 3.2, dt)
    s.flip = THREE.MathUtils.damp(s.flip, side === 'back' ? 1 : 0, 4, dt)
    backlit.current = THREE.MathUtils.damp(backlit.current, backlight ? 1 : 0, 4, dt)
    if (pose.current) {
      const h = s.held
      pose.current.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, -0.06, h)
      pose.current.position.y = THREE.MathUtils.lerp(0.001, H / 2 + 3.2, h) + Math.sin(h * Math.PI) * 2
      pose.current.position.z = THREE.MathUtils.lerp(0, -1, h)
    }
    if (flipper.current) {
      // turn over about the short axis, lifting clear of the table while it goes
      flipper.current.rotation.y = s.flip * Math.PI
      flipper.current.position.z = Math.sin(s.flip * Math.PI) * 3.5
    }
  })

  return (
    <group ref={pose}>
      <group ref={flipper}>
        {place.map((p, i) => (
          <group key={i} position={[p.x, p.y, side === 'back' ? -p.z : p.z]} rotation-z={p.rot}>
            <Note turn={k} mats={mats} serial={serials[i]} fold={fold} curl={curl} wear={wear} breeze={breeze} seed={i + 1} backlit={backlit} onFlip={() => setSide(side === 'back' ? 'front' : 'back')} />
          </group>
        ))}
      </group>
    </group>
  )
}
