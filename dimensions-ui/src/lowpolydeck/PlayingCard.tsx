/**
 * One low-poly playing card: a thin chamfered slab with its face on +z and
 * the shared back on -z, 1 x 1.4 scene units. Use it inside an R3F <Canvas>.
 *
 * ```tsx
 * <PlayingCard suit="hearts" rank="Q" faceUp={up} onClick={() => setUp(!up)} />
 * <PlayingCard joker="red" position={[1.2, 0, 0]} />
 * ```
 *
 * Changing `faceUp` flips the card about its long side (instantly when the
 * user prefers reduced motion).
 */
import { useEffect, useRef } from 'react'
import { useFrame, useThree, type ThreeElements, type ThreeEvent } from '@react-three/fiber'
import type * as THREE from 'three'
import { useCardAssets } from './assets'
import { CARD_W, cardId, type CardIdentity } from './cards'
import { easeInOut, step, useReducedMotion } from './motion'

type GroupProps = ThreeElements['group']

export type PlayingCardProps = CardIdentity & {
  faceUp?: boolean
  position?: GroupProps['position']
  rotation?: GroupProps['rotation']
  scale?: GroupProps['scale']
  onClick?: (event: ThreeEvent<MouseEvent>) => void
}

const FLIP_SECONDS = 0.5

export function PlayingCard({ faceUp = true, position, rotation, scale, onClick, ...identity }: PlayingCardProps) {
  const assets = useCardAssets()
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const flipper = useRef<THREE.Group>(null)
  // 0 = face up, 1 = face down
  const turn = useRef(faceUp ? 0 : 1)
  const tween = useRef({ from: turn.current, to: turn.current, t: 1 })
  const id = cardId(identity as CardIdentity)

  useEffect(() => {
    const to = faceUp ? 0 : 1
    if (to !== tween.current.to) tween.current = { from: turn.current, to, t: 0 }
    invalidate()
  }, [faceUp, invalidate])

  useFrame((_, delta) => {
    const g = flipper.current
    if (!g) return
    const w = tween.current
    if (w.t < 1) {
      w.t = reduced ? 1 : Math.min(1, w.t + step(delta) / FLIP_SECONDS)
      turn.current = w.from + (w.to - w.from) * easeInOut(w.t)
      invalidate()
    }
    g.rotation.y = turn.current * Math.PI
    // rise while turning, so a card lying flat clears what is under it
    g.position.z = Math.sin(turn.current * Math.PI) * CARD_W * 0.55
  })

  return (
    <group position={position} rotation={rotation} scale={scale} onClick={onClick}>
      <group ref={flipper} rotation-y={turn.current * Math.PI}>
        {assets && <mesh geometry={assets.geometry(id)} material={assets.material} castShadow receiveShadow dispose={null} />}
      </group>
    </group>
  )
}
