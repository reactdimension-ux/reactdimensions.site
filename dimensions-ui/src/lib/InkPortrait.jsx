import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

// A flat ink portrait that acts as an agent's face: choppy fringe, wavy hair, a
// hooked nose and a spotted top. It blinks, breathes, turns towards the pointer
// and moves smoothly between moods, with hair that swings after the head.
// Show the bust alone or the full body, where every mood has its own gesture.
// Plain SVG, nothing to install. Click the portrait for a laugh.
export const PORTRAIT_MOODS = ['idle', 'happy', 'laugh', 'talk', 'think', 'listen', 'wink', 'love', 'surprised', 'confused', 'sad', 'sleepy']

// smile: mouth curve. open: mouth opening. w: mouth half-width. lidL/lidR: eye
// opening. arc: closed eyes curve up (1) or down (0). brow: lift. worry: inner
// brow ends up (+) or down (-). yaw/pitch/tilt: the head.
const REST = { smile: 4, open: 0, w: 14, lidL: 1, lidR: 1, arc: 0, brow: 0, browR: 0, worry: 0, yaw: 0, pitch: 0, tilt: 0, blush: 0.5 }
const MOODS = {
  idle: {},
  happy: { smile: 8, w: 17, brow: 2, tilt: 4, blush: 1 },
  laugh: { smile: 5, open: 17, w: 17, lidL: 0, lidR: 0, arc: 1, brow: 4, pitch: -3, blush: 1 },
  talk: { smile: 3, w: 12, brow: 1 },
  think: { smile: -1, w: 9, brow: 1, browR: 5, yaw: 7, pitch: -5, tilt: 5, blush: 0.2 },
  listen: { smile: 4, w: 12, brow: 3, yaw: 3, tilt: 9 },
  wink: { smile: 8, w: 16, lidR: 0, arc: 0.9, brow: 2, browR: -3, tilt: -6, blush: 1 },
  love: { smile: 5, open: 8, w: 14, lidL: 0, lidR: 0, arc: 1, brow: 3, worry: 2, tilt: 5, blush: 1.3 },
  surprised: { smile: 0, open: 15, w: 7, lidL: 1.35, lidR: 1.35, brow: 8, pitch: -3, blush: 0.2 },
  confused: { smile: -3, w: 10, brow: -1, browR: 6, worry: -1, tilt: -8, lidL: 0.8, blush: 0.2 },
  sad: { smile: -6, w: 11, brow: 1, worry: 5, pitch: 6, tilt: -4, lidL: 0.85, lidR: 0.85, blush: 0.2 },
  sleepy: { smile: 2, open: 2, w: 6, lidL: 0, lidR: 0, brow: 1, pitch: 8, tilt: 8, blush: 0.6 },
}
for (const k in MOODS) MOODS[k] = { ...REST, ...MOODS[k] }

// Hair: `back` is the mass behind the head, `fringe` the cut edge over the
// forehead (closed over the crown to make the front piece).
const CHOPPY = 'M -46,96 C -42,89 -37,85 -34,77 C -33,81 -31,83 -28,84 C -24,82 -22,79 -21,75 C -19,80 -15,83 -11,82 C -7,80 -5,77 -4,73 C -1,79 5,81 9,80 C 12,78 13,75 13,71 C 17,77 23,80 28,79 C 33,83 42,88 49,97'
const SWEPT = 'M -46,98 C -42,84 -22,80 -2,66 C 4,62 8,58 10,54 C 18,70 38,74 49,98'
const CROWN = ' C 54,64 42,36 8,36 C -32,36 -52,62 -46,96 Z'
const ring = (cx, cy, r, n, bump) => {
  const at = (a, R) => `${(cx + Math.cos(a) * R).toFixed(2)},${(cy + Math.sin(a) * R * 0.98).toFixed(2)}`
  let d = `M ${at(0, r)}`
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2
    d += ` C ${at(a - 0.06, r + bump)} ${at(b + 0.06, r + bump)} ${at(b, r)}`
  }
  return d + ' Z'
}
const HAIR = {
  wavy: { back: 'M -30,28 C -12,13 24,14 39,35 C 57,46 56,74 55,92 C 54,112 53,126 60,138 C 65,146 69,154 62,161 C 57,166 53,165 50,161 C 47,172 37,173 33,164 C 29,174 20,174 15,166 L -15,166 C -20,175 -30,174 -34,165 C -38,175 -50,174 -53,163 C -58,170 -72,165 -68,153 C -63,140 -67,118 -67,92 C -69,58 -54,31 -30,28 Z', fringe: CHOPPY },
  bob: { back: 'M -30,28 C -12,14 26,14 42,34 C 64,52 64,92 64,122 C 64,138 60,148 48,152 C 36,154 24,150 18,146 L -16,146 C -24,151 -38,155 -50,152 C -62,148 -67,138 -67,122 C -68,78 -62,36 -30,28 Z', fringe: 'M -46,97 C -42,90 -40,84 -38,79 C -22,83 22,83 40,79 C 43,84 46,90 49,97' },
  long: { back: 'M -30,28 C -12,14 24,14 40,34 C 62,52 58,92 62,122 C 66,152 78,180 70,214 C 58,220 44,214 34,206 L -36,206 C -48,216 -62,220 -74,212 C -80,180 -68,152 -66,122 C -64,78 -62,36 -30,28 Z', fringe: SWEPT },
  bun: { back: 'M -20,33 C -32,16 -20,-5 3,-5 C 27,-5 38,16 26,33 C 46,42 54,66 52,96 C 50,110 42,116 34,118 L -30,118 C -40,116 -48,110 -49,96 C -51,66 -42,42 -20,33 Z', fringe: SWEPT },
  crop: { back: 'M -38,44 C -30,24 -4,16 14,20 C 22,14 34,18 36,28 C 52,38 56,64 52,96 C 48,106 42,110 36,112 L -34,112 C -42,110 -48,104 -49,94 C -54,74 -50,54 -38,44 Z', fringe: 'M -46,96 C -44,86 -42,80 -38,74 C -30,78 -22,76 -14,70 C -8,76 4,76 12,68 C 18,74 30,76 38,72 C 43,80 46,88 49,97' },
  curls: { back: ring(1, 86, 64, 15, 17), fringe: 'M -46,97 C -48,82 -38,74 -31,79 C -28,68 -14,66 -10,75 C -6,65 10,65 13,75 C 17,66 31,68 33,79 C 42,74 51,84 49,97' },
}
export const PORTRAIT_HAIR = Object.keys(HAIR)
export const PORTRAIT_TOPS = ['dots', 'stripes', 'checks', 'plain']
export const PORTRAIT_BACKDROPS = ['none', 'circle', 'square']

// Move every point of a path: cheap enough per frame, and it lets hair bend.
const warp = (d, f) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => {
  const p = f(+x, +y)
  return p[0].toFixed(2) + ',' + p[1].toFixed(2)
})

const SPOTS = [[-58, 209], [-41, 203], [-49, 224], [-30, 217], [-65, 232], [-36, 237], [-15, 224], [-20, 241], [2, 221], [-2, 237], [17, 215], [15, 233], [34, 205], [33, 224], [51, 209], [50, 230], [63, 220], [65, 238]]
const HEART = 'M 0,7 C -12,-1 -7,-10 0,-4 C 7,-10 12,-1 0,7 Z'
const SHIRT = 'M -44,190 C -62,195 -71,214 -72,246 L 70,246 C 69,214 60,195 41,189 C 30,200 12,210 -3,212 C -20,208 -34,200 -44,190 Z'

// Full body. Hands are placed by target (x, y) and the elbow is solved; `b` is
// which way it bends (1 or -1, eased between). Left and right as seen on screen.
const ARMS_DOWN = { lx: -72, ly: 318, lb: 1, rx: 69, ry: 318, rb: 1 }
const POSES = {
  happy: { lx: -45, ly: 290, rx: 43, ry: 290 },
  laugh: { lx: -16, ly: 278, rx: 14, ry: 290 },
  talk: { lx: -90, ly: 258, lb: -1, rx: 94, ry: 236, rb: -1 },
  think: { lx: 8, ly: 258, rx: 15, ry: 178 },
  listen: { rx: 73, ry: 130, rb: -1 },
  wink: { lx: -45, ly: 290, rx: 96, ry: 142, rb: -1 },
  love: { lx: -15, ly: 244, rx: 12, ry: 248 },
  surprised: { lx: -93, ly: 172, lb: -1, rx: 90, ry: 172, rb: -1 },
  confused: { lx: -108, ly: 242, lb: -1, rx: 105, ry: 242, rb: -1 },
  sad: { lx: -14, ly: 304, rx: 11, ry: 308 },
}
const poseOf = (name) => ({ ...ARMS_DOWN, ...POSES[name] })
export const PORTRAIT_BODIES = ['bust', 'full']
export const PORTRAIT_BOTTOMS = ['trousers', 'shorts', 'skirt']
const TORSO = 'M -44,190 C -56,193 -62,202 -61,214 C -56,250 -50,274 -47,320 Q -1,330 45,320 C 48,274 54,250 59,214 C 60,202 54,193 41,189 C 30,200 12,210 -3,212 C -20,208 -34,200 -44,190 Z'
const TORSO_SPOTS = [...SPOTS.filter(([, y]) => y < 236), ...[0, 1, 2, 3, 4].flatMap((row) => [-44, -24, -3, 17, 37].map((x, i) => [x + (row % 2) * 10 - 4, 244 + row * 17 + ((i * 7 + row * 5) % 6)]))]
// all the dots as one path: far cheaper to repaint than an element each
const dots = (list) => list.map(([x, y], i) => {
  const a = ((i * 37) % 30) - 15, r = (a * Math.PI) / 180, dx = -Math.sin(r) * 4.1, dy = Math.cos(r) * 4.1
  return `M ${(x - dx).toFixed(2)},${(y - dy).toFixed(2)} A 2.5 4.1 ${a} 1 1 ${(x + dx).toFixed(2)},${(y + dy).toFixed(2)} A 2.5 4.1 ${a} 1 1 ${(x - dx).toFixed(2)},${(y - dy).toFixed(2)} Z`
}).join(' ')
const BUST_DOTS = dots(SPOTS)
const FULL_DOTS = dots(TORSO_SPOTS)
const at = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
const xy = (a) => a[0].toFixed(2) + ',' + a[1].toFixed(2)
// middle joint of a two-part limb reaching from `a` to `b`
const joint = (a, b, len, bend) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(1, Math.hypot(dx, dy))
  const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4)) * bend
  return [(a[0] + b[0]) / 2 - (dy / d) * h, (a[1] + b[1]) / 2 + (dx / d) * h]
}
// limb outline up to `u`: 1 is the middle joint, 2 the far end
const tube = (a, j, b, u) => (u <= 1 ? `M ${xy(a)} L ${xy(at(a, j, u))}` : `M ${xy(a)} L ${xy(at(a, j, 0.65))} Q ${xy(j)} ${xy(at(j, b, 0.35))} L ${xy(at(j, b, u - 1))}`)

// One arm or leg: skin, then a sleeve (or trouser leg) over it.
function Limb({ k, set, o, skin, width, cloth, pattern, end, rim }) {
  const line = { fill: 'none', strokeLinejoin: 'round' }
  return (
    <g>
      {/* a thin light edge, so a sleeve still shows over a top of the same ink */}
      {rim && <g clipPath={rim}><path ref={set(k + 'rim')} {...line} stroke={o.patternColor} strokeWidth={width + o.line + 3.6} /></g>}
      <path ref={set(k + 'skinO')} {...line} stroke={o.lineColor} strokeWidth={skin + o.line} />
      <path ref={set(k + 'skin')} {...line} stroke={o.skinColor} strokeWidth={skin - o.line} />
      <g ref={set(k + 'end')}>{end}</g>
      <g style={{ display: cloth ? '' : 'none' }}>
        <circle ref={set(k + 'capO')} r={(width + o.line) / 2} fill={o.lineColor} />
        <path ref={set(k + 'clothO')} {...line} stroke={o.lineColor} strokeWidth={width + o.line} />
        <circle ref={set(k + 'cap')} r={(width - o.line) / 2} fill={cloth || 'none'} />
        <path ref={set(k + 'cloth')} {...line} stroke={cloth || 'none'} strokeWidth={width - o.line} />
        <path
          ref={set(k + 'print')}
          {...line}
          style={{ display: pattern && pattern !== 'plain' ? '' : 'none' }}
          stroke={o.patternColor}
          strokeWidth={pattern === 'dots' ? 5 : width - o.line}
          strokeLinecap={pattern === 'dots' ? 'round' : 'butt'}
          strokeDasharray={pattern === 'dots' ? '3 14' : pattern === 'checks' ? '2 12' : '4.5 8.5'}
          strokeDashoffset="-14"
        />
        <path ref={set(k + 'seam')} {...line} style={{ display: pattern === 'checks' ? '' : 'none' }} stroke={o.patternColor} strokeWidth="2" />
      </g>
    </g>
  )
}

const MARKS = ['think', 'listen', 'sleepy', 'love', 'surprised', 'confused', 'sad']
const CLIPS = {
  none: 'M -40,-40 H 280 V 250 H -40 Z',
  circle: 'M 8,138 V -30 H 232 V 138 A 112 112 0 0 1 8,138 Z',
  square: 'M 8,-30 H 232 V 222 A 28 28 0 0 1 204,250 H 36 A 28 28 0 0 1 8,222 Z',
}

function Portrait({ mood, onClick, ...o }) {
  const id = useId().replace(/:/g, '')
  const root = useRef(null)
  const el = useRef({})
  const set = (k) => (n) => { el.current[k] = n }
  const live = useRef(null)
  live.current = { ...o, mood }
  const state = useRef(null)
  if (!state.current) state.current = { c: { ...(MOODS[mood] || REST) }, fx: {}, t: Math.random() * 9, blink: 1.5 + Math.random() * 3, gx: 0, gy: 0, px: 0, py: 0, pose: poseOf(mood), sway: 0, sv: 0, lastX: null, laugh: 0 }

  const draw = (dt, still) => {
    const s = state.current, p = live.current, e = el.current, c = s.c
    if (!e.head) return
    s.laugh = Math.max(0, s.laugh - dt)
    const name = s.laugh > 0 ? 'laugh' : MOODS[p.mood] ? p.mood : 'idle'
    s.t += dt * p.speed
    const t = s.t, k = still ? 1 : 1 - Math.exp(-dt * 9), m = still ? 0 : 1
    for (const key in REST) c[key] += (MOODS[name][key] - c[key]) * k
    for (const n of PORTRAIT_MOODS) s.fx[n] = (s.fx[n] || 0) + ((name === n ? 1 : 0) - (s.fx[n] || 0)) * k
    const f = s.fx
    const aware = p.follow && !still ? 1 - Math.max(f.sleepy, f.think) : 0
    s.gx += (s.px * aware - s.gx) * k
    s.gy += (s.py * aware - s.gy) * k

    s.blink -= dt
    if (s.blink < -0.16) s.blink = Math.random() < 0.2 ? 0.12 : 2 + Math.random() * 3.4
    const lid = s.blink < 0 && !still ? Math.abs(s.blink + 0.08) / 0.08 : 1

    const syllable = Math.abs(Math.sin(t * 8.3) * Math.sin(t * 3.1 + 1)) * (Math.sin(t * 1.3) > -0.75 ? 1 : 0)
    const yaw = c.yaw + s.gx * 8 + m * (Math.sin(t * 0.7) * 1.2 + f.talk * Math.sin(t * 2.1) * 2)
    const pitch = c.pitch + s.gy * 5 + m * (f.talk * Math.sin(t * 4.2) * 1.1 + f.sleepy * Math.sin(t * 1.4) * 2.4)
    const tilt = c.tilt + s.gx * 2 + m * (Math.sin(t * 0.9) + f.happy * Math.sin(t * 3) * 2.5 + f.love * Math.sin(t * 2.4) * 3 + f.talk * Math.sin(t * 1.7) * 2)
    const breath = m * Math.sin(t * 1.7) * 1.1
    const hop = m * f.laugh * Math.abs(Math.sin(t * 9)) * -3.2
    const lift = breath * 0.7 + hop + pitch * 0.25

    // hair tips: a damped spring pulled by how fast the head moves sideways
    const x = yaw * 0.8 + tilt * 1.6, step = still ? 0 : Math.min(dt, 0.04)
    if (step && s.lastX !== null) {
      s.sv += (-s.sway * 70 - s.sv * 7 - ((x - s.lastX) / step) * 3) * step
      s.sway = Math.max(-14, Math.min(14, s.sway + s.sv * step))
    }
    s.lastX = x
    const sway = s.sway + m * Math.sin(t * 1.3) * 0.8
    const turn = `rotate(${tilt} 0 165) translate(0 ${lift})`
    e.head.setAttribute('transform', turn)
    e.backG.setAttribute('transform', turn)
    const H = HAIR[p.hair] || HAIR.wavy
    e.back.setAttribute('d', warp(H.back, (a, b) => {
      const q = Math.max(0, (b - 85) / 80)
      return [a - yaw * 0.35 + sway * q * q * 0.9, b - hop * q * 0.9 + Math.sin(t * 1.6 + a * 0.06) * q * 0.7 * m]
    }))
    const front = (a, b) => {
      const q = Math.max(0, 1 - Math.abs(a - 1) / 48)
      return [a + yaw * 0.3 * q + sway * 0.07, b + pitch * 0.25 * q]
    }
    e.front.setAttribute('d', warp(H.fringe + CROWN, front))
    e.fringe.setAttribute('d', warp(H.fringe, front))
    e.ears.setAttribute('transform', `translate(${-yaw * 0.3} ${-pitch * 0.3})`)
    e.face.setAttribute('transform', `translate(${yaw} ${pitch})`)
    e.nose.setAttribute('transform', `translate(${yaw * 0.35} ${pitch * 0.25})`)
    e.specs.setAttribute('transform', `translate(${yaw} ${pitch})`)
    e.body.setAttribute('transform', `translate(0 ${breath * 0.9 + 1 + hop * 0.35})`)
    for (const g of [e.ringL, e.ringR]) g.setAttribute('transform', `rotate(${-tilt - sway * 2.2})`)

    const eye = (side, open) => {
      const v = open * lid, shut = v < 0.2
      e['eye' + side].setAttribute('ry', Math.max(0.1, 5.8 * v))
      e['eye' + side].style.display = shut ? 'none' : ''
      e['lid' + side].style.display = shut ? '' : 'none'
      const b = open < 0.5 ? 5 - c.arc * 13 : 2
      e['lid' + side].setAttribute('d', `M -7,${-b * 0.3} Q 0,${b} 7,${-b * 0.3}`)
    }
    eye('L', c.lidL)
    eye('R', c.lidR)
    e.browL.setAttribute('transform', `translate(-22 ${88 - c.brow}) rotate(${-c.worry * 4})`)
    e.browR.setAttribute('transform', `translate(24 ${87 - c.brow - c.browR}) rotate(${c.worry * 4})`)

    // the mouth is one closed shape: flat it reads as a line, open it fills
    const open = Math.max(0, c.open + f.talk * (m ? syllable * 11 : 5) + m * (f.laugh * Math.sin(t * 9) * 2 + f.sleepy * Math.sin(t * 1.4) * 1.5))
    const w = c.w - f.talk * syllable * 3 * m
    const up = c.smile * 1.3 * (1 - Math.min(1, open / 14) * 0.6) - f.surprised * open * 0.7
    const low = up + open * (1.25 + f.surprised * 0.4), y = 134 - c.smile * 0.35
    const d = `M ${-w},${y} C ${-w * 0.5},${y + up} ${w * 0.5},${y + up} ${w},${y} C ${w * 0.75},${y + low} ${-w * 0.75},${y + low} ${-w},${y} Z`
    e.mouth.setAttribute('d', d)
    e.mouth.style.fillOpacity = Math.min(1, open / 2)
    e.mouthClip.setAttribute('d', d)
    e.tongue.setAttribute('cy', y + low * 0.75 + 2)
    e.tongue.style.opacity = open > 5 ? 1 : 0
    e.blush.style.opacity = p.blush ? Math.min(1, c.blush * 0.75) : 0

    if (p.body === 'full') {
      const q = s.pose, goal = poseOf(name), sh = breath * 0.9 + 1 + hop * 0.35
      for (const key in ARMS_DOWN) q[key] += (goal[key] - q[key]) * (still ? 1 : 1 - Math.exp(-dt * 7))
      const shift = m * (Math.sin(t * 0.8) * 1.2 + f.happy * Math.sin(t * 3) * 4 + f.love * Math.sin(t * 2.4) * 5 + f.sleepy * Math.sin(t * 1.4) * 2)
      e.upper.setAttribute('transform', `translate(${shift} 0)`)
      e.hips.setAttribute('transform', `translate(${shift} ${sh})`)
      const limb = (k, a, b, len, bend, cut) => {
        const j = joint(a, b, len, bend)
        const all = tube(a, j, b, 2), cloth = tube(a, j, b, cut)
        e[k + 'skinO'].setAttribute('d', all)
        e[k + 'skin'].setAttribute('d', all)
        e[k + 'clothO'].setAttribute('d', tube(a, j, b, cut + p.line / 2 / len))
        e[k + 'cloth'].setAttribute('d', tube(a, j, b, cut - p.line / 2 / len))
        e[k + 'print'].setAttribute('d', cloth)
        e[k + 'rim']?.setAttribute('d', cloth)
        e[k + 'seam'].setAttribute('d', cloth)
        e[k + 'cap'].setAttribute('transform', `translate(${a[0]} ${a[1]})`)
        e[k + 'capO'].setAttribute('transform', `translate(${a[0]} ${a[1]})`)
        return j
      }
      const wave = m * Math.sin(t * 8), beat = m * f.talk
      const LH = [q.lx + beat * Math.sin(t * 2.6) * 7 + m * f.confused * Math.sin(t * 3) * 2, q.ly + beat * Math.sin(t * 3.4) * 9 + m * (f.confused * Math.sin(t * 3) * 4 + f.surprised * wave * 1.5 + f.laugh * wave)]
      const RH = [q.rx + beat * Math.sin(t * 2.9 + 1) * 8 + m * f.wink * Math.sin(t * 7) * 9, q.ry + beat * Math.sin(t * 3.9 + 2) * 11 + m * (f.confused * Math.sin(t * 3) * 4 - f.surprised * wave * 1.5 - f.laugh * wave) + f.think * pitch * 0.6]
      for (const [k, a, b, side, bend] of [['armL', [-49, 206 + sh], LH, 1, q.lb], ['armR', [47, 205 + sh], RH, -1, q.rb]]) {
        // never reach past the arm's length, or the sleeve would stretch
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]), end = d > 119 ? at(a, b, 119 / d) : b
        const j = limb(k, a, end, 60, side * bend, 1.78)
        const turnTo = (Math.atan2(end[1] - j[1], end[0] - j[0]) * 180) / Math.PI - 90
        e[k + 'end'].setAttribute('transform', `translate(${end[0]} ${end[1]}) rotate(${turnTo}) scale(${side * 1.2} 1.2)`)
      }
      const cut = p.bottoms === 'shorts' ? 0.82 : 1.94
      for (const [k, side] of [['legL', -1], ['legR', 1]]) {
        const a = [-1 + side * 22 + shift, 326 + sh], b = [-1 + side * (27 - f.sad * 5), 508]
        limb(k, a, b, 94, -side * 0.15, cut)
        e[k + 'end'].setAttribute('transform', `translate(${b[0]} ${b[1]}) scale(${-side} 1)`)
      }
      const flare = s.sway * 0.8 + shift * -0.8
      e.skirt.setAttribute('d', `M -46,312 C -50,340 ${-62 + flare * 0.5},376 ${-67 + flare},410 C ${-40 + flare},420 ${36 + flare},420 ${65 + flare},410 C ${60 + flare * 0.5},376 48,340 44,312 Z`)
      e.pleats.setAttribute('d', `M -18,346 L ${-25 + flare},404 M 17,346 L ${23 + flare},404`)
      e.listen.setAttribute('transform', 'translate(10 0)')
    } else {
      e.upper.removeAttribute('transform')
      e.listen.removeAttribute('transform')
    }

    // small marks that go with a mood
    for (const key of MARKS) e[key].style.opacity = f[key] < 0.02 ? 0 : f[key]
    const each = (key, fn) => { if (f[key] > 0.02) [...e[key].children].forEach(fn) }
    each('think', (q, i) => q.setAttribute('transform', `translate(${[66, 79, 98][i]} ${[44, 29, 10][i]}) scale(${0.9 + m * 0.16 * Math.sin(t * 4 - i * 0.9)})`))
    each('listen', (q, i) => { q.style.opacity = m ? 0.25 + 0.75 * Math.max(0, Math.sin(t * 4 - i * 0.9)) : 1 })
    each('sleepy', (q, i) => {
      const u = m ? (t * 0.35 + i / 3) % 1 : (i + 1) / 4
      q.setAttribute('transform', `translate(${70 + u * 34 + Math.sin(u * 7) * 3} ${46 - u * 42}) scale(${0.5 + u * 0.7})`)
      q.style.opacity = Math.sin(u * Math.PI)
    })
    each('love', (q, i) => {
      const u = m ? (t * 0.4 + i / 4) % 1 : 0.3 + i * 0.12
      q.setAttribute('transform', `translate(${[-84, 80, -98, 96][i] + Math.sin(u * 6 + i) * 4} ${110 - u * 90}) scale(${0.8 + u * 0.7})`)
      q.style.opacity = Math.sin(u * Math.PI)
    })
    each('surprised', (q, i) => q.setAttribute('transform', `rotate(${[-62, -50, -38, 38, 50, 62][i]} 0 98) translate(0 ${m * Math.sin(t * 7) * 1.5})`))
    each('confused', (q) => q.setAttribute('transform', `translate(82 34) rotate(${8 + m * Math.sin(t * 3) * 9})`))
    each('sad', (q) => {
      const u = m ? (t * 0.45) % 1 : 0.4
      q.setAttribute('transform', `translate(-24 ${115 + u * u * 26}) scale(${Math.min(1, u * 4)})`)
      q.style.opacity = u > 0.8 ? (1 - u) * 5 : 1
    })
  }

  // Redraw at once when a prop changes, so a still portrait stays correct too.
  useLayoutEffect(() => {
    draw(0, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  })

  useEffect(() => {
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0, last = 0, seen = true, frame = live.current.turn || 0
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      // in a grid the tiles take turns, so twelve cost about as much as a few
      if (live.current.turn !== undefined && frame++ % (live.current.body === 'full' ? 3 : 2)) return
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      draw(dt, false)
    }
    const sync = () => {
      cancelAnimationFrame(raf)
      if (quiet.matches) draw(0, true)
      else if (seen) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }
    const move = (ev) => {
      if (!seen) return
      const r = root.current.getBoundingClientRect(), s = state.current
      const dx = (ev.clientX - r.left - r.width / 2) / 320, dy = (ev.clientY - r.top - r.height * 0.45) / 320
      const l = Math.max(1, Math.hypot(dx, dy))
      s.px = dx / l
      s.py = dy / l
    }
    const rest = () => { state.current.px = state.current.py = 0 }
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      sync()
    })
    io.observe(root.current)
    quiet.addEventListener('change', sync)
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', rest)
    sync()
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      quiet.removeEventListener('change', sync)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', rest)
    }
    // draw reads everything through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const full = o.body === 'full'
  const cloth = full ? TORSO : SHIRT
  const ink = { stroke: o.lineColor, strokeWidth: o.line, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const pen = { ...ink, fill: 'none' }
  const mark = { fill: 'none', stroke: o.accentColor, strokeWidth: o.line * 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg
      ref={root}
      viewBox={full ? '-40 -4 320 552' : '0 0 240 250'}
      width="100%"
      role="img"
      aria-label={`Portrait, ${mood}`}
      onClick={() => {
        state.current.laugh = 1.5
        onClick?.()
      }}
      style={{ display: 'block', cursor: 'pointer', overflow: 'visible' }}
    >
      <defs>
        <clipPath id={id + 'f'}><path d={CLIPS[o.backdrop] || CLIPS.none} /></clipPath>
        <clipPath id={id + 's'}><path d={cloth} /></clipPath>
        <clipPath id={id + 'm'}><path ref={set('mouthClip')} /></clipPath>
      </defs>
      {o.backdrop === 'circle' && <circle cx="120" cy={full ? 262 : 138} r={full ? 156 : 112} fill={o.backdropColor} />}
      {o.backdrop === 'square' && <rect x={full ? -32 : 8} y={full ? 36 : 26} width={full ? 304 : 224} height={full ? 508 : 224} rx="28" fill={o.backdropColor} />}
      <g clipPath={full ? undefined : `url(#${id}f)`}>
        <g transform="translate(120 8)">
          {full && (
            <g>
              {['legL', 'legR'].map((k) => (
                <Limb
                  key={k}
                  k={k}
                  set={set}
                  o={o}
                  skin={24}
                  width={o.bottoms === 'shorts' ? 46 : 42}
                  cloth={o.bottoms === 'skirt' ? null : o.bottomColor}
                  end={<path d="M -11,-9 L 12,-9 C 15,0 15,9 13,14 L -27,14 C -32,4 -22,-2 -11,-9 Z M -28,9 H 13" fill={o.shoeColor} {...ink} />}
                />
              ))}
              <g ref={set('hips')}>
                {o.bottoms !== 'skirt' && <path d="M -22,316 H 20 V 342 Q -1,352 -22,342 Z" fill={o.bottomColor} />}
                {o.bottoms !== 'skirt' && <path d="M -1,347 V 360" {...pen} />}
                <g style={{ display: o.bottoms === 'skirt' ? '' : 'none' }}>
                  <path ref={set('skirt')} fill={o.bottomColor} {...ink} />
                  <path ref={set('pleats')} {...pen} strokeWidth={o.line * 0.75} />
                </g>
              </g>
            </g>
          )}
          <g ref={set('upper')}>
            <g ref={set('backG')}><path ref={set('back')} fill={o.hairColor} {...ink} /></g>
            <g ref={set('body')}>
              <path d="M -16,136 C -14,160 -13,174 -18,181 C -24,188 -34,189 -46,192 L -3,216 L 43,191 C 30,189 22,186 17,180 C 13,174 14,160 16,136 Z" fill={o.skinColor} {...ink} />
              <path d={cloth} fill={o.topColor} />
              <g clipPath={`url(#${id}s)`} fill={o.patternColor} stroke={o.patternColor}>
                {o.top === 'dots' && <path d={full ? FULL_DOTS : BUST_DOTS} stroke="none" />}
                {(o.top === 'stripes' || o.top === 'checks') && (full ? [196, 209, 222, 235, 248, 261, 274, 287, 300, 313] : [196, 209, 222, 235]).map((y) => <path key={y} d={`M -80,${y + 4} Q 0,${y + 12} 80,${y + 4}`} fill="none" strokeWidth={o.top === 'checks' ? 2 : 4.5} />)}
                {o.top === 'checks' && [-60, -44, -28, -12, 4, 20, 36, 52].map((x) => <path key={x} d={`M ${x * 0.9},185 L ${x},${full ? 335 : 250}`} fill="none" strokeWidth="2" />)}
              </g>
              <path d={cloth} {...pen} />
            </g>
            <g ref={set('head')}>
              <g ref={set('ears')}>
                <path d="M -41,92 C -50,86 -57,94 -55,103 C -53,112 -46,117 -40,113 Z" fill={o.skinColor} {...ink} />
                <path d="M 44,92 C 53,86 60,94 58,103 C 56,112 49,117 43,113 Z" fill={o.skinColor} {...ink} />
                <path d="M -50,98 C -46,98 -46,102 -48,106" {...pen} strokeWidth={o.line * 0.75} />
                <path d="M 53,98 C 49,98 49,102 51,106" {...pen} strokeWidth={o.line * 0.75} />
                <g style={{ display: o.earrings ? '' : 'none' }} fill="none" stroke={o.earringColor} strokeWidth="3">
                  <g transform="translate(-50 115)"><g ref={set('ringL')}><circle cy="6" r="5" /></g></g>
                  <g transform="translate(53 115)"><g ref={set('ringR')}><circle cy="6" r="5" /></g></g>
                </g>
              </g>
              <path d="M -43,88 C -43,58 -20,48 2,48 C 28,48 46,62 46,90 C 46,134 33,157 2,157 C -31,157 -43,132 -43,88 Z" fill={o.skinColor} {...ink} />
              <g ref={set('face')}>
                <g ref={set('blush')} fill={o.blushColor}>
                  <ellipse cx="-29" cy="120" rx="8" ry="5" />
                  <ellipse cx="32" cy="119" rx="8" ry="5" />
                </g>
                {[['L', -17, 103], ['R', 20, 102]].map(([side, x, y]) => (
                  <g key={side} transform={`translate(${x} ${y})`}>
                    <ellipse ref={set('eye' + side)} rx="3.7" ry="5.8" fill={o.lineColor} />
                    <path ref={set('lid' + side)} {...pen} />
                  </g>
                ))}
                <path ref={set('browL')} d="M -6,1.5 Q 0,-2.5 6,0" {...pen} />
                <path ref={set('browR')} d="M -6,0 Q 0,-2.5 6,1.5" {...pen} />
                <g ref={set('nose')}><path d="M 2,97 C 5,104 12,109 11,115 C 10,120 6,122 2,121" {...pen} strokeWidth={o.line * 1.15} /></g>
                <g transform="translate(1 2)">
                  <path ref={set('mouth')} fill={o.mouthColor} {...ink} />
                  <g clipPath={`url(#${id}m)`}><ellipse ref={set('tongue')} rx="9" ry="6" fill={o.tongueColor} /></g>
                </g>
                <g ref={set('sad')}><path d="M 0,-6 C 5,0 5,6 0,6 C -5,6 -5,0 0,-6 Z" fill={o.accentColor} /></g>
              </g>
              <path ref={set('front')} fill={o.hairColor} />
              <path ref={set('fringe')} {...pen} />
              <g ref={set('specs')}>
                {o.glasses && (
                  <g fill="none" stroke={o.glassesColor} strokeWidth={o.line * 1.05} strokeLinecap="round">
                    <circle cx="-17" cy="103" r="14" />
                    <circle cx="20" cy="102" r="14" />
                    <path d="M -3,101 Q 1.5,97 6,101 M -31,101 L -43,97 M 34,100 L 46,96" />
                  </g>
                )}
              </g>
            </g>
            {full && ['armL', 'armR'].map((k) => (
              <g key={k}>
                <Limb
                  k={k}
                  set={set}
                  o={o}
                  skin={16}
                  width={25}
                  cloth={o.topColor}
                  pattern={o.top}
                  rim={o.topColor === o.lineColor ? `url(#${id}s)` : null}
                  end={(
                    <g fill={o.skinColor} {...ink}>
                      <ellipse cx="7" cy="5" rx="3.6" ry="7" transform="rotate(-32 7 5)" />
                      <path d="M -6.5,-4 C -10,6 -7,18 0,18 C 7,18 9,6 6.5,-4" />
                    </g>
                  )}
                />
                {/* hides the seam where the sleeve meets the shoulder */}
                <circle cx={k === 'armL' ? -42 : 40} cy="212" r="10.5" fill={o.topColor} />
              </g>
            ))}
            <g ref={set('think')} fill={o.accentColor}>{[3.2, 5.2, 8.5].map((r) => <circle key={r} r={r} />)}</g>
            <g ref={set('listen')} {...mark}>{[0, 1, 2].map((i) => <path key={i} d={`M ${82 + i * 9},${92 - i * 6} Q ${88 + i * 11},103 ${82 + i * 9},${114 + i * 6}`} />)}</g>
            <g ref={set('sleepy')} {...mark}>{[0, 1, 2].map((i) => <path key={i} d="M -6,-7 H 6 L -6,7 H 6" />)}</g>
            <g ref={set('love')} fill={o.accentColor}>{[0, 1, 2, 3].map((i) => <path key={i} d={HEART} />)}</g>
            <g ref={set('surprised')} {...mark}>{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={i % 3 === 1 ? 'M 0,6 V -8' : 'M 0,6 V -2'} />)}</g>
            <g ref={set('confused')} {...mark} strokeWidth={o.line * 1.5}><path d="M -7,-8 C -6,-18 9,-17 8,-7 C 7,-1 0,0 0,7 M 0,15 V 15.2" /></g>
          </g>
        </g>
      </g>
    </svg>
  )
}

export default function InkPortrait({
  mood = 'auto', // 'auto' or one of PORTRAIT_MOODS
  layout = 'single', // 'single' | 'grid'
  body = 'bust', // 'bust' | 'full'
  hair = 'wavy', // see PORTRAIT_HAIR
  top = 'dots', // see PORTRAIT_TOPS
  bottoms = 'trousers', // full body only, see PORTRAIT_BOTTOMS
  glasses = false,
  earrings = false,
  blush = false,
  follow = true, // turn towards the pointer
  backdrop = 'none', // see PORTRAIT_BACKDROPS
  backdropColor = '#ffe3d3',
  hairColor = '#1d2730',
  skinColor = '#ffffff',
  topColor = '#1d2730',
  patternColor = '#ffffff',
  bottomColor = '#ffffff',
  shoeColor = '#1d2730',
  lineColor = '#1d2730',
  accentColor = '#1d2730',
  blushColor = '#ffb3a7',
  glassesColor = '#1d2730',
  earringColor = '#f2a93b',
  mouthColor = '#1d2730',
  tongueColor = '#ff8f8a',
  line = 2.6,
  speed = 1,
  size = 340, // bust width; a full body is drawn narrower so it stays a sensible height
  label = true,
  onClick,
  className,
  style,
}) {
  const [step, setStep] = useState(0)
  const auto = mood === 'auto' && layout !== 'grid'
  useEffect(() => {
    if (!auto) return
    const id = setInterval(() => setStep((s) => s + 1), 2800 / speed)
    return () => clearInterval(id)
  }, [auto, speed])
  const look = { body, hair, top, bottoms, bottomColor, shoeColor, glasses, earrings, blush, follow, backdrop, backdropColor, hairColor, skinColor, topColor, patternColor, lineColor, accentColor, blushColor, glassesColor, earringColor, mouthColor, tongueColor, line, speed, onClick }
  const tag = { textAlign: 'center', font: '600 13px/1.3 system-ui, sans-serif', color: '#7a7883', textTransform: 'capitalize', marginTop: 8 }
  if (layout === 'grid') {
    return (
      <div className={className} style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${body === 'full' ? 88 : 118}px, 1fr))`, gap: '20px 18px', width: '100%', maxWidth: body === 'full' ? 700 : 860, padding: 16, boxSizing: 'border-box', ...style }}>
        {PORTRAIT_MOODS.map((m, i) => (
          <div key={m}>
            <Portrait mood={m} {...look} turn={i} />
            {label && <div style={{ ...tag, fontSize: 12 }}>{m}</div>}
          </div>
        ))}
      </div>
    )
  }
  const now = auto ? PORTRAIT_MOODS[step % PORTRAIT_MOODS.length] : mood
  return (
    <div className={className} style={{ width: body === 'full' ? size * 0.75 : size, maxWidth: '100%', ...style }}>
      <Portrait mood={now} {...look} />
      {label && <div style={tag}>{now}</div>}
    </div>
  )
}
