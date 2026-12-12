/**
 * The whole deck on a low-poly table, with its own canvas. Fills its parent,
 * so give the parent a height.
 *
 * ```tsx
 * const deck = useRef<PlayingCardDeckHandle>(null)
 *
 * <div style={{ height: 560 }}>
 *   <PlayingCardDeck ref={deck} layout="fan" includeJokers />
 * </div>
 * <button onClick={() => deck.current?.shuffle()}>Shuffle</button>
 * ```
 *
 * Hover lifts and outlines a card. Click brings it up to the camera; click
 * it again to turn it over; click elsewhere or press Escape to put it back.
 * Drag to orbit, scroll to zoom.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type ElementRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { PlayingCard } from './PlayingCard'
import { useCardAssets, type CardAssets } from './assets'
import { CARD_H, CARD_W, cardId, createDeck, type CardId, type CardIdentity } from './cards'
import { frameFor, poseFor, type DeckLayout, type Frame, type Pose } from './layouts'
import { easeInOut, step, useReducedMotion } from './motion'

export interface PlayingCardDeckProps {
  layout?: DeckLayout
  faceUp?: boolean
  includeJokers?: boolean
  background?: string
  tableColor?: string
  autoRotate?: boolean
  onFocusChange?: (card: CardIdentity | null) => void
  className?: string
  style?: CSSProperties
}

export interface PlayingCardDeckHandle {
  /** Puts the pile into a random order. The grid stays sorted by suit. */
  shuffle: () => void
}

const FOV = 35
const FOCUS_FILL = 0.68 // share of the view height a focused card takes

// ---- one card in the deck: tweens to its pose, lifts on hover ----

interface DeckCardProps {
  card: CardIdentity
  assets: CardAssets
  pose: Pose
  order: number
  faceUp: boolean
  focused: boolean
  hovered: boolean
  reduced: boolean
  shuffleId: number
  onHover: (id: CardId, over: boolean) => void
  onSelect: (id: CardId) => void
}

const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
const up = new THREE.Vector3(0, 1, 0)

function DeckCard({ card, assets, pose, order, faceUp, focused, hovered, reduced, shuffleId, onHover, onSelect }: DeckCardProps) {
  const id = cardId(card)
  const outer = useRef<THREE.Group>(null)
  const lifter = useRef<THREE.Group>(null)
  const rim = useRef<THREE.Mesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const tween = useRef({ t: 1, duration: 0.7, arc: 0, side: 0, from: new THREE.Vector3(), fromQ: new THREE.Quaternion() })
  const target = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const mounted = useRef(false)
  const shuffled = useRef(shuffleId)

  const [px, py, pz] = pose.position
  useEffect(() => {
    const g = outer.current
    if (!g) return
    const w = tween.current
    const scatter = shuffled.current !== shuffleId
    shuffled.current = shuffleId
    w.from.copy(g.position)
    w.fromQ.copy(g.quaternion)
    // cards set off one after another; the first placement is immediate
    w.t = mounted.current && !reduced ? -(order % 54) * 0.006 : 1
    w.duration = scatter ? 0.9 : 0.7
    w.arc = scatter ? 0.5 + Math.random() * 1.4 : 0.6
    w.side = scatter ? (Math.random() - 0.5) * 3 : 0
    mounted.current = true
    invalidate()
  }, [px, py, pz, pose.yaw, order, focused, reduced, shuffleId, invalidate])

  useEffect(() => invalidate(), [hovered, invalidate])

  useFrame((state, delta) => {
    const g = outer.current
    const l = lifter.current
    if (!g || !l) return
    const { camera, size } = state
    if (focused) {
      // straight in front of the camera, square to it
      const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
      const aspect = size.width / size.height
      const d = Math.max(CARD_H / FOCUS_FILL, CARD_W / (0.82 * aspect)) / (2 * tan)
      camera.getWorldDirection(target.p)
      target.p.multiplyScalar(d).add(camera.position)
      target.q.copy(camera.quaternion)
    } else {
      target.p.set(px, py, pz)
      target.q.setFromAxisAngle(up, pose.yaw).multiply(flat)
    }
    const w = tween.current
    if (w.t < 1) {
      w.t = Math.min(1, w.t + step(delta) / w.duration)
      const k = easeInOut(Math.max(0, w.t))
      const bulge = Math.sin(Math.PI * k)
      g.position.lerpVectors(w.from, target.p, k)
      g.position.y += bulge * w.arc * (focused ? 0 : 1)
      g.position.x += bulge * w.side
      g.quaternion.slerpQuaternions(w.fromQ, target.q, k)
      invalidate()
    } else {
      g.position.copy(target.p)
      g.quaternion.copy(target.q)
    }
    const lift = hovered && !focused ? 1 : 0
    const now = l.userData.lift ?? 0
    const next = reduced || Math.abs(lift - now) < 0.002 ? lift : THREE.MathUtils.damp(now, lift, 16, step(delta))
    l.userData.lift = next
    l.position.z = next * 0.22 // local z is the card's own normal
    l.scale.setScalar(1 + next * 0.05)
    if (rim.current) rim.current.visible = next > 0.05
    if (next !== lift) invalidate()
  })

  // the hit box stays put while the card lifts, so hovering never flickers
  return (
    <group ref={outer}>
      <mesh
        geometry={assets.hit}
        material={assets.hitMaterial}
        dispose={null}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => (e.stopPropagation(), onHover(id, true))}
        onPointerOut={() => onHover(id, false)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          if (e.delta < 6) onSelect(id) // not the end of an orbit drag
        }}
      />
      <group ref={lifter}>
        <mesh ref={rim} geometry={assets.rim} material={assets.rimMaterial} visible={false} dispose={null} />
        <PlayingCard {...card} faceUp={faceUp} />
      </group>
    </group>
  )
}

// ---- camera: frames the layout, then leaves it to the orbit controls ----

function Rig({ frame, reduced, autoRotate }: { frame: Frame; reduced: boolean; autoRotate: boolean }) {
  const controls = useRef<ElementRef<typeof OrbitControls>>(null)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const goal = useRef({ position: new THREE.Vector3(), target: new THREE.Vector3(), active: false, first: true })
  const { width, depth, centreZ, height, elevation } = frame

  useEffect(() => {
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const aspect = size.width / size.height
    // what the layout spans up the screen: its depth and its height, foreshortened
    const tall = depth * Math.sin(elevation) + height * Math.cos(elevation)
    const d = Math.max(width / (2 * tan * aspect), tall / (2 * tan)) * 1.07 + (depth / 2) * Math.cos(elevation)
    const g = goal.current
    g.target.set(0, height / 2, centreZ)
    g.position.set(0, height / 2 + Math.sin(elevation) * d, centreZ + Math.cos(elevation) * d)
    g.active = true
    invalidate()
  }, [width, depth, centreZ, height, elevation, size.width, size.height, invalidate])

  useFrame((state, delta) => {
    const g = goal.current
    const c = controls.current
    if (!g.active || !c) return
    const k = g.first || reduced ? 1 : 1 - Math.exp(-6 * step(delta))
    g.first = false
    state.camera.position.lerp(g.position, k)
    c.target.lerp(g.target, k)
    c.update()
    if (state.camera.position.distanceTo(g.position) < 0.01) g.active = false
    else invalidate()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping={!reduced}
      autoRotate={autoRotate && !reduced}
      autoRotateSpeed={0.6}
      minDistance={2.5}
      maxDistance={60}
      maxPolarAngle={1.45}
      onStart={() => (goal.current.active = false)}
    />
  )
}

// a faceted disc of cloth: each wedge a slightly different tone
function Table({ color }: { color: string }) {
  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(0, 17, 14, 4).toNonIndexed()
    const colors: number[] = []
    for (let i = 0; i < g.attributes.position.count; i += 3) {
      const s = Math.sin(i * 91.7) * 4375.85
      const tone = 0.9 + (s - Math.floor(s)) * 0.2
      colors.push(tone, tone, tone, tone, tone, tone, tone, tone, tone)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return g
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
      <meshStandardMaterial color={color} vertexColors flatShading roughness={0.95} />
    </mesh>
  )
}

// ---- the cards themselves ----

interface CardsProps {
  cards: CardIdentity[]
  order: CardId[]
  layout: DeckLayout
  faceUp: boolean
  focus: CardId | null
  turned: boolean
  shuffleId: number
  reduced: boolean
  onSelect: (id: CardId) => void
}

function Cards({ cards, order, layout, faceUp, focus, turned, shuffleId, reduced, onSelect }: CardsProps) {
  const assets = useCardAssets()
  const [hover, setHover] = useState<CardId | null>(null)
  useCursor(hover !== null)

  // in a pile, every card stands for the top one
  const top = order[order.length - 1]
  const pick = useCallback((id: CardId) => (layout === 'stack' && id !== focus ? top : id), [layout, focus, top])
  const onHover = useCallback((id: CardId, over: boolean) => setHover((h) => (over ? pick(id) : h === pick(id) ? null : h)), [pick])
  const select = useCallback((id: CardId) => onSelect(pick(id)), [onSelect, pick])

  if (!assets) return null
  return cards.map((card) => {
    const id = cardId(card)
    const at = order.indexOf(id)
    const focused = focus === id
    return (
      <DeckCard
        key={id}
        card={card}
        assets={assets}
        pose={poseFor(layout, card, at, cards)}
        order={at}
        faceUp={focused ? !turned : faceUp}
        focused={focused}
        hovered={hover === id}
        reduced={reduced}
        shuffleId={shuffleId}
        onHover={onHover}
        onSelect={select}
      />
    )
  })
}

const button: CSSProperties = {
  font: '600 11px/1 ui-monospace, Menlo, monospace',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  padding: '11px 18px',
  borderRadius: 999,
  border: 'none',
  cursor: 'pointer',
  background: '#f7f2e4',
  color: '#1d2a4f',
  boxShadow: '0 4px 14px rgba(0,0,0,.28)',
}

export const PlayingCardDeck = forwardRef<PlayingCardDeckHandle, PlayingCardDeckProps>(function PlayingCardDeck(
  { layout = 'grid', faceUp = true, includeJokers = false, background = '#10231f', tableColor = '#1f6150', autoRotate = false, onFocusChange, className, style },
  ref,
) {
  const reduced = useReducedMotion()
  const cards = useMemo(() => createDeck(includeJokers), [includeJokers])
  const [shuffled, setShuffled] = useState<{ order: CardId[] | null; id: number }>({ order: null, id: 0 })
  const [focus, setFocus] = useState<CardId | null>(null)
  const [turned, setTurned] = useState(false)

  // the shuffled order, unless the set of cards has changed since
  const order = useMemo(() => {
    const ids = cards.map(cardId)
    return shuffled.order?.length === ids.length ? shuffled.order : ids
  }, [cards, shuffled.order])

  const close = useCallback(() => {
    setFocus(null)
    setTurned(false)
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      shuffle() {
        const next = cards.map(cardId)
        for (let i = next.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[next[i], next[j]] = [next[j], next[i]]
        }
        close()
        setShuffled((s) => ({ order: next, id: s.id + 1 }))
      },
    }),
    [cards, close],
  )

  useEffect(close, [layout, includeJokers, close])

  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, close])

  const notify = useRef(onFocusChange)
  notify.current = onFocusChange
  useEffect(() => {
    notify.current?.(cards.find((c) => cardId(c) === focus) ?? null)
  }, [focus, cards])

  const select = useCallback(
    (id: CardId) => {
      if (id === focus) setTurned((t) => !t)
      else {
        setFocus(id)
        setTurned(false)
      }
    },
    [focus],
  )

  const frame = useMemo(() => frameFor(layout, cards), [layout, cards])

  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none', background, ...style }}>
      <Canvas flat shadows frameloop="demand" dpr={[1, 2]} camera={{ position: [0, 14, 4], fov: FOV, near: 0.1, far: 200 }} onPointerMissed={close}>
        <color attach="background" args={[background]} />
        <hemisphereLight args={['#fffaf0', '#8592a8', 2.2]} />
        <directionalLight
          position={[-5, 11, 6]}
          intensity={1.25}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0002}
          shadow-normalBias={0.012}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={8}
          shadow-camera-bottom={-8}
        />
        <Table color={tableColor} />
        <Cards cards={cards} order={order} layout={layout} faceUp={faceUp} focus={focus} turned={turned} shuffleId={shuffled.id} reduced={reduced} onSelect={select} />
        <Rig frame={frame} reduced={reduced} autoRotate={autoRotate && !focus} />
      </Canvas>
      {focus && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
          <button type="button" style={{ ...button, pointerEvents: 'auto' }} onClick={() => setTurned((t) => !t)}>
            Flip
          </button>
          <button type="button" style={{ ...button, pointerEvents: 'auto' }} onClick={close}>
            Close
          </button>
        </div>
      )}
    </div>
  )
})
