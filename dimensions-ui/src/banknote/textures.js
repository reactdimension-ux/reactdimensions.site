import * as THREE from 'three'
import { canvasTexture } from '../airliner/textures.js'

// The print for a fictional banknote, drawn on canvases: no image files, and
// no real currency. Intaglio-style engraving (line width follows a shading
// function, cross-hatched in the shadows), guilloche lattice borders, numerals
// filled with fine line-work, seals with text on a circle, microprint, a
// security thread and watermark (seen when the note is held to the light),
// and an ink mask for the colour-shifting numeral.

export const NOTE = { w: 15.6, h: 6.63 } // cm
export const TW = 4096
export const TH = Math.round((TW * NOTE.h) / NOTE.w)

const SERIF = '"Times New Roman", Georgia, "Book Antiqua", serif'
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const SCRIPT = '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive'

export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const X = (f) => f * TW
const Y = (f) => f * TH

function offscreen(w = TW, h = TH) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  return [c, c.getContext('2d')]
}

// ---------------------------------------------------------------------------
// line-work primitives
// ---------------------------------------------------------------------------

// Engrave a region: parallel lines whose width follows `dark(u, v)` (0 white,
// 1 black, u and v across the box), then a second set crossing the first in
// the shadows and a third in the deepest ones. Each line is one filled
// polygon, so even a dense plate draws quickly.
export function engrave(g, dark, x0, y0, w, h, { spacing = 4.6, maxW = 0.92, angle = 0, passes = [0, 0.42, 0.72], step = 3 } = {}) {
  passes.forEach((threshold, pass) => {
    const a = angle + [0, Math.PI / 2.6, -Math.PI / 4][pass]
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const nx = -dy
    const ny = dx
    const diag = Math.hypot(w, h)
    const cx = x0 + w / 2
    const cy = y0 + h / 2
    const sp = spacing * (pass ? 1.25 : 1)
    for (let o = -diag / 2; o <= diag / 2; o += sp) {
      const top = []
      const bot = []
      const flush = () => {
        if (top.length > 1) {
          g.beginPath()
          top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
          for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1])
          g.closePath()
          g.fill()
        }
        top.length = 0
        bot.length = 0
      }
      for (let t = -diag / 2; t <= diag / 2; t += step) {
        const x = cx + dx * t + nx * o
        const y = cy + dy * t + ny * o
        const u = (x - x0) / w
        const v = (y - y0) / h
        if (u < 0 || u > 1 || v < 0 || v > 1) {
          flush()
          continue
        }
        const d = dark(u, v)
        const k = threshold ? Math.max(0, (d - threshold) / (1 - threshold)) : Math.pow(d, 0.55)
        const lw = (sp * maxW * Math.min(1, k)) / 2
        if (lw < 0.12) {
          flush()
          continue
        }
        top.push([x + nx * lw, y + ny * lw])
        bot.push([x - nx * lw, y - ny * lw])
      }
      flush()
    }
  })
}

// A guilloche rosette: an epitrochoid (a circle with a wheel rolling round
// it, so it closes after one turn), drawn several times, each slightly turned.
export function rosette(g, cx, cy, R, { r = 0.27, d = 0.62, lobes = 18, copies = 6, width = 1.2 } = {}) {
  g.lineWidth = width
  const B = r * d
  const A = 1 - B
  const n = Math.max(720, lobes * 48)
  for (let c = 0; c < copies; c++) {
    const rot = (c / copies) * ((Math.PI * 2) / lobes)
    g.beginPath()
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2
      const x = A * Math.cos(t) + B * Math.cos((lobes + 1) * t + rot * lobes)
      const y = A * Math.sin(t) + B * Math.sin((lobes + 1) * t + rot * lobes)
      i ? g.lineTo(cx + x * R, cy + y * R) : g.moveTo(cx + x * R, cy + y * R)
    }
    g.stroke()
  }
}

// A lattice band: interlaced sine waves filling a box.
export function lattice(g, x0, y0, w, h, { waves = 9, freq = 0.035, width = 1.1, amp = 0.5 } = {}) {
  g.lineWidth = width
  for (let k = 0; k < waves; k++) {
    for (const sgn of [1, -1]) {
      g.beginPath()
      for (let x = 0; x <= w; x += 3) {
        const y = y0 + h / 2 + sgn * Math.sin(x * freq + (k / waves) * Math.PI * 2) * h * amp * 0.5 * (0.55 + 0.45 * Math.cos(x * freq * 0.25 + k))
        x ? g.lineTo(x0 + x, y) : g.moveTo(x0 + x, y)
      }
      g.stroke()
    }
  }
}

// Text set round a circle (reading clockwise along the top, or along the bottom).
export function circleText(g, str, cx, cy, r, { font, start = -Math.PI / 2, bottom = false, spread = 1 } = {}) {
  g.save()
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const widths = [...str].map((ch) => g.measureText(ch).width)
  const total = (widths.reduce((a, b) => a + b, 0) / r) * spread
  let a = start - (bottom ? -total / 2 : total / 2)
  ;[...str].forEach((ch, i) => {
    const step = (widths[i] / r) * spread
    a += bottom ? -step / 2 : step / 2
    g.save()
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    g.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2))
    g.fillText(ch, 0, 0)
    g.restore()
    a += bottom ? -step / 2 : step / 2
  })
  g.restore()
}

// Big shaded lettering: an offset shadow, a dark outline, filled with fine
// horizontal engraving lines (the way large type is cut on a plate).
export function engravedText(g, str, x, y, { size, ink, align = 'left', weight = 900, family = SERIF, spacing = 0.02, shadow = 0.06, lineGap = 4, scaleX = 1 } = {}) {
  // an offscreen just big enough for the lettering (full-size ones run Chrome out of canvas memory)
  const font = `${weight} ${size}px ${family}`
  g.save()
  g.font = font
  if ('letterSpacing' in g) g.letterSpacing = `${size * spacing}px`
  const tw = g.measureText(str).width * scaleX
  g.restore()
  const bx = Math.floor(x - (align === 'center' ? tw / 2 : align === 'right' ? tw : 0) - size * 0.2)
  const by = Math.floor(y - size * 1.1)
  const [c, cg] = offscreen(Math.ceil(tw + size * 0.6), Math.ceil(size * 1.5))
  cg.translate(-bx, -by)
  cg.font = font
  cg.textAlign = align
  cg.textBaseline = 'alphabetic'
  if ('letterSpacing' in cg) cg.letterSpacing = `${size * spacing}px`
  const draw = (ctx, dx, dy, mode) => {
    ctx.save()
    ctx.translate(x + dx, y + dy)
    ctx.scale(scaleX, 1)
    ctx[mode](str, 0, 0)
    ctx.restore()
  }
  // shadow block
  g.save()
  g.fillStyle = ink
  g.font = cg.font
  g.textAlign = align
  if ('letterSpacing' in g) g.letterSpacing = cg.letterSpacing
  for (let i = 1; i <= 5; i++) draw(g, size * shadow * (i / 5), size * shadow * 0.7 * (i / 5), 'fillText')
  g.restore()
  // the face: paper first, then fine lines masked to the glyphs
  cg.fillStyle = '#fff'
  draw(cg, 0, 0, 'fillText')
  cg.globalCompositeOperation = 'source-in'
  cg.fillStyle = paperTone
  cg.fillRect(bx, by, c.width, c.height)
  cg.fillStyle = ink
  for (let yy = y - size; yy < y + size * 0.3; yy += lineGap) cg.fillRect(bx, yy, c.width, lineGap * 0.36)
  g.drawImage(c, bx, by)
  g.save()
  g.strokeStyle = ink
  g.lineWidth = Math.max(2, size * 0.022)
  g.font = cg.font
  g.textAlign = align
  if ('letterSpacing' in g) g.letterSpacing = cg.letterSpacing
  draw(g, 0, 0, 'strokeText')
  g.restore()
}

// Numerals filled with a guilloche lattice and a shaded inner outline.
export function latticeNumeral(g, str, x, y, { size, ink, align = 'left', weight = 900, scaleX = 1.15, fillInk } = {}) {
  const font = `${weight} ${size}px ${SERIF}`
  g.save()
  g.font = font
  const tw = g.measureText(str).width * scaleX
  g.restore()
  const bx = Math.floor(x - (align === 'center' ? tw / 2 : align === 'right' ? tw : 0) - size * 0.1)
  const by = Math.floor(y - size)
  const [c, cg] = offscreen(Math.ceil(tw + size * 0.3), Math.ceil(size * 1.3))
  cg.translate(-bx, -by)
  cg.font = font
  cg.textAlign = align
  cg.save()
  cg.translate(x, y)
  cg.scale(scaleX, 1)
  cg.fillStyle = '#fff'
  cg.fillText(str, 0, 0)
  cg.restore()
  cg.globalCompositeOperation = 'source-in'
  cg.fillStyle = paperTone
  cg.fillRect(bx, by, c.width, c.height)
  cg.strokeStyle = fillInk || ink
  // two lattices crossing
  for (let k = 0; k < 2; k++) {
    cg.lineWidth = 1.6
    for (let off = bx - c.height; off < bx + c.width + c.height; off += 7) {
      cg.beginPath()
      cg.moveTo(off, by)
      for (let yy = 0; yy <= c.height; yy += 12) cg.lineTo(off + (k ? -1 : 1) * yy * 0.55 + Math.sin(yy * 0.08) * 3, by + yy)
      cg.stroke()
    }
  }
  g.save()
  // the shadow side
  g.fillStyle = ink
  g.font = cg.font
  g.textAlign = align
  for (let i = 1; i <= 6; i++) {
    g.save()
    g.translate(x + size * 0.012 * i, y + size * 0.008 * i)
    g.scale(scaleX, 1)
    g.fillText(str, 0, 0)
    g.restore()
  }
  g.drawImage(c, bx, by)
  g.strokeStyle = ink
  g.lineWidth = Math.max(2.5, size * 0.018)
  g.translate(x, y)
  g.scale(scaleX, 1)
  g.strokeText(str, 0, 0)
  g.lineWidth = 1.2
  g.restore()
}

// Microprint: tiny repeated text along a line (only legible close up).
export function microLine(g, str, x0, y0, x1, y1, size = 9) {
  g.save()
  g.font = `600 ${size}px ${SANS}`
  const a = Math.atan2(y1 - y0, x1 - x0)
  const len = Math.hypot(x1 - x0, y1 - y0)
  g.translate(x0, y0)
  g.rotate(a)
  const unit = g.measureText(str + ' ').width
  for (let s = 0; s < len; s += unit) g.fillText(str, s, 0)
  g.restore()
}

// A made-up signature: loops and a long flourish.
export function signature(g, x, y, w, seed, ink) {
  const r = rng(seed)
  g.save()
  g.strokeStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  let px = x
  let py = y
  g.moveTo(px, py)
  const n = 9 + Math.floor(r() * 4)
  for (let i = 0; i < n; i++) {
    const nx = x + (w * (i + 1)) / n
    const loop = (r() - 0.3) * w * 0.09
    g.bezierCurveTo(px + w * 0.03, py - loop * 1.8, nx - w * 0.05, py + loop, nx, y + (r() - 0.5) * w * 0.05)
    px = nx
    py = y
  }
  g.lineWidth = w * 0.011
  g.stroke()
  // the underline flourish
  g.beginPath()
  g.moveTo(x + w * 0.05, y + w * 0.05)
  g.bezierCurveTo(x + w * 0.4, y + w * 0.1, x + w * 0.7, y + w * 0.0, x + w * 1.02, y + w * 0.035)
  g.lineWidth = w * 0.007
  g.stroke()
  g.restore()
}

// A seal: guilloche ring, beaded edge, lettering round it and an emblem.
export function seal(g, cx, cy, R, ink, { top, bottom, emblem, sawtooth = false }) {
  g.save()
  g.strokeStyle = ink
  g.fillStyle = ink
  if (sawtooth) {
    g.beginPath()
    const n = 64
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2
      const rr = i % 2 ? R : R * 0.93
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    }
    g.fill()
    g.fillStyle = paperTone
    g.beginPath()
    g.arc(cx, cy, R * 0.9, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = ink
  } else {
    g.lineWidth = R * 0.05
    g.beginPath()
    g.arc(cx, cy, R * 0.97, 0, Math.PI * 2)
    g.stroke()
  }
  // the band the lettering sits on
  g.lineWidth = R * 0.022
  for (const k of [0.86, 0.6]) {
    g.beginPath()
    g.arc(cx, cy, R * k, 0, Math.PI * 2)
    g.stroke()
  }
  // a bead ring
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2
    g.beginPath()
    g.arc(cx + Math.cos(a) * R * 0.565, cy + Math.sin(a) * R * 0.565, R * 0.012, 0, Math.PI * 2)
    g.fill()
  }
  const font = `700 ${R * 0.16}px ${SERIF}`
  if (top) circleText(g, top, cx, cy, R * 0.73, { font, spread: 1.15 })
  if (bottom) circleText(g, bottom, cx, cy, R * 0.73, { font, start: Math.PI / 2, bottom: true, spread: 1.15 })
  // fine guilloche behind the emblem
  g.save()
  g.beginPath()
  g.arc(cx, cy, R * 0.54, 0, Math.PI * 2)
  g.clip()
  g.globalAlpha = 0.8
  rosette(g, cx, cy, R * 0.54, { lobes: 24, copies: 4, width: R * 0.01 })
  g.globalAlpha = 1
  emblem?.(g, cx, cy, R * 0.5)
  g.restore()
  g.restore()
}

// The emblem: an engraved isometric cube, lit from the upper left.
export function cubeEmblem(g, cx, cy, s, ink) {
  g.save()
  g.fillStyle = ink
  const h = s * 0.62
  const faces = [
    { pts: [[0, -h], [h * 0.87, -h / 2], [0, 0], [-h * 0.87, -h / 2]], dark: 0.18 },
    { pts: [[-h * 0.87, -h / 2], [0, 0], [0, h], [-h * 0.87, h / 2]], dark: 0.45 },
    { pts: [[0, 0], [h * 0.87, -h / 2], [h * 0.87, h / 2], [0, h]], dark: 0.8 },
  ]
  for (const f of faces) {
    g.save()
    g.beginPath()
    f.pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x, cy + y) : g.moveTo(cx + x, cy + y)))
    g.closePath()
    g.fillStyle = paperTone
    g.fill()
    g.clip()
    g.fillStyle = ink
    engrave(g, () => f.dark, cx - h, cy - h, h * 2, h * 2, { spacing: Math.max(3, s * 0.045), passes: [0, 0.42] })
    g.restore()
    g.beginPath()
    f.pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x, cy + y) : g.moveTo(cx + x, cy + y)))
    g.closePath()
    g.lineWidth = s * 0.02
    g.strokeStyle = ink
    g.stroke()
  }
  g.restore()
}

let paperTone = '#eef0e2'

// ---------------------------------------------------------------------------
// the engraved scenes
// ---------------------------------------------------------------------------
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// A classical hall: pediment, entablature, six fluted columns, steps; the sky
// behind it raked with light.
export function hallShade(u, v) {
  // sky: light behind the building, darker toward the oval's rim
  const rr = Math.hypot((u - 0.5) * 1.3, v - 0.42)
  let d = 0.22 + 0.4 * sstep(0.2, 0.75, rr)
  const ray = 0.5 + 0.5 * Math.sin(Math.atan2(v - 0.42, u - 0.5) * 28)
  d += 0.05 * ray * sstep(0.3, 0.6, rr)
  // ground and trees either side
  if (v > 0.83) d = 0.5 + 0.15 * Math.sin(u * 90) * 0.3
  const tree = (cx) => {
    const dx = (u - cx) / 0.09
    const dy = (v - 0.66) / 0.22
    const r = dx * dx + dy * dy
    return r < 1 ? 0.62 + 0.25 * Math.sin(u * 300 + v * 210) * Math.sin(v * 260) : 0
  }
  d = Math.max(d, tree(0.06), tree(0.94))
  // steps
  if (v > 0.74 && v < 0.86 && u > 0.08 && u < 0.92) {
    const k = Math.floor((v - 0.74) / 0.04)
    const w = 0.84 - k * -0.04
    if (Math.abs(u - 0.5) < w / 2 + k * 0.02) d = (v - 0.74) % 0.04 < 0.008 ? 0.85 : 0.22 + k * 0.06
  }
  // the cella behind the columns
  if (v > 0.4 && v < 0.74 && u > 0.15 && u < 0.85) d = 0.78 + 0.1 * Math.sin(v * 80) * 0.2
  // columns
  const cols = 6
  for (let i = 0; i < cols; i++) {
    const cx = 0.19 + (i * 0.62) / (cols - 1)
    const hw = 0.038
    if (v > 0.4 && v < 0.74 && Math.abs(u - cx) < hw) {
      const t = (u - cx) / hw
      const nz = Math.sqrt(1 - t * t)
      const lit = Math.max(0, -0.55 * t + 0.83 * nz)
      d = 0.12 + 0.72 * (1 - lit) + 0.08 * Math.cos(t * Math.PI * 4)
      if (v > 0.715) d = 0.35 // base
      if (v < 0.43) d = 0.4 // capital
    }
  }
  // entablature with dentils
  if (v > 0.33 && v < 0.4 && u > 0.12 && u < 0.88) {
    d = 0.28
    if (v > 0.37 && Math.floor(u * 90) % 2 === 0) d = 0.75
    if (v < 0.345) d = 0.55
  }
  // pediment
  const half = 0.4 * (1 - (0.33 - v) / 0.2)
  if (v > 0.13 && v <= 0.33 && Math.abs(u - 0.5) < half) {
    const inner = 0.4 * (1 - (0.31 - v) / 0.16) - 0.04
    d = Math.abs(u - 0.5) < inner && v < 0.31 && v > 0.17 ? 0.62 + 0.15 * Math.sin(u * 140) * Math.sin(v * 70) : 0.25
  }
  return Math.min(1, Math.max(0, d))
}

// A mountain lake for the back: ridges, a lit sky, their reflection.
const fbm = (x) => Math.sin(x * 9.1) * 0.5 + Math.sin(x * 23.3 + 1.3) * 0.25 + Math.sin(x * 51.7 + 2.1) * 0.12 + Math.sin(x * 117 + 0.4) * 0.06
export function lakeShade(u, v) {
  const ridge1 = 0.42 - 0.12 * Math.exp(-((u - 0.62) ** 2) / 0.02) - 0.04 * fbm(u)
  const ridge2 = 0.5 - 0.05 * fbm(u * 1.7 + 3) - 0.06 * Math.exp(-((u - 0.25) ** 2) / 0.015)
  const shore = 0.62
  let vv = v
  let mirror = 1
  if (v > shore) {
    vv = shore - (v - shore) * 1.3
    mirror = 0.8
  }
  let d = 0.3 + 0.32 * sstep(0.05, 0.4, Math.abs(vv - 0.28)) // sky, lightest near the horizon glow
  if (vv > ridge1) {
    const lit = 0.5 + 0.5 * Math.sin((u - vv) * 40 + fbm(u * 3) * 3)
    d = 0.55 + 0.32 * lit
    // snow on the high peak, fading down its flanks
    if (vv < ridge1 + 0.05) d = d + (0.12 - d) * Math.exp(-((u - 0.62) ** 2) / 0.003) * (1 - (vv - ridge1) / 0.05)
  }
  if (vv > ridge2) d = 0.72 + 0.15 * Math.sin(u * 220) * Math.sin(vv * 160)
  if (v > shore) d = d * mirror + 0.12 * Math.sin(v * 420) * 0.5 + 0.05
  if (v > 0.6 && v < 0.625) d = 0.85
  return Math.min(1, Math.max(0, d))
}

// ---------------------------------------------------------------------------
// the two faces
// ---------------------------------------------------------------------------
function paper(g, seed, tone) {
  g.fillStyle = tone
  g.fillRect(0, 0, TW, TH)
  const r = rng(seed)
  // a soft cloudiness in the cotton
  for (let i = 0; i < 260; i++) {
    const x = r() * TW
    const y = r() * TH
    const gr = g.createRadialGradient(x, y, 0, x, y, 60 + r() * 220)
    const a = 0.025 * r()
    gr.addColorStop(0, r() > 0.5 ? `rgba(255,255,250,${a})` : `rgba(90,96,70,${a})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(x - 300, y - 300, 600, 600)
  }
  // red and blue security fibres
  g.lineCap = 'round'
  for (let i = 0; i < 520; i++) {
    const x = r() * TW
    const y = r() * TH
    const a = r() * Math.PI * 2
    const l = 8 + r() * 26
    g.strokeStyle = r() > 0.5 ? `rgba(200,40,50,${0.35 + r() * 0.4})` : `rgba(40,70,190,${0.35 + r() * 0.4})`
    g.lineWidth = 1 + r() * 0.8
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.6, y + Math.sin(a + 0.6) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
}

export const BAND = 104
const FX0 = 0.034
const FY0 = 0.05

// A fine background tint over the whole face: wavy lines whose phase drifts,
// so they beat into a soft moire (hard to copy, easy on the eye).
function field(g, tint, seed) {
  const r = rng(seed)
  const p1 = r() * 6
  g.save()
  g.strokeStyle = tint
  g.globalAlpha = 0.5
  g.lineWidth = 1.6
  for (let y = -40; y < TH + 40; y += 8) {
    g.beginPath()
    for (let x = 0; x <= TW; x += 8) {
      const yy = y + 9 * Math.sin(x * 0.006 + y * 0.011 + p1) + 4 * Math.sin(x * 0.021 - y * 0.004)
      x ? g.lineTo(x, yy) : g.moveTo(x, yy)
    }
    g.stroke()
  }
  g.restore()
}

function frame(g, ink, tint) {
  const x0 = X(FX0)
  const y0 = Y(FY0)
  const x1 = X(1 - FX0)
  const y1 = Y(1 - FY0)
  const B = BAND
  g.save()
  g.beginPath()
  g.rect(x0, y0, x1 - x0, y1 - y0)
  g.roundRect(x0 + B, y0 + B, x1 - x0 - 2 * B, y1 - y0 - 2 * B, 80)
  g.clip('evenodd')
  // the band: paper, crossing lattices, then a chain of small rosettes
  g.fillStyle = paperTone
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  g.strokeStyle = tint
  const bandLattice = (bx, by, bw, bh) => {
    for (let k = 0; k < 3; k++) lattice(g, bx, by, bw, bh, { waves: 6, freq: 0.045 + k * 0.011, width: 1.9 })
  }
  bandLattice(x0, y0, x1 - x0, B)
  bandLattice(x0, y1 - B, x1 - x0, B)
  g.save()
  g.translate(x0, y0)
  g.rotate(Math.PI / 2)
  bandLattice(0, -B, y1 - y0, B)
  bandLattice(0, -(x1 - x0), y1 - y0, B)
  g.restore()
  g.strokeStyle = ink
  const chain = (ax, ay, bx, by) => {
    const n = Math.round(Math.hypot(bx - ax, by - ay) / (B * 0.92))
    for (let i = 0; i <= n; i++) rosette(g, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, B * 0.36, { lobes: 9, copies: 3, r: 0.32, d: 0.8, width: 1.9 })
  }
  chain(x0 + B / 2, y0 + B / 2, x1 - B / 2, y0 + B / 2)
  chain(x0 + B / 2, y1 - B / 2, x1 - B / 2, y1 - B / 2)
  chain(x0 + B / 2, y0 + B / 2, x0 + B / 2, y1 - B / 2)
  chain(x1 - B / 2, y0 + B / 2, x1 - B / 2, y1 - B / 2)
  g.restore()
  // rules
  g.strokeStyle = ink
  g.lineWidth = 4
  g.strokeRect(x0, y0, x1 - x0, y1 - y0)
  g.lineWidth = 1.5
  g.strokeRect(x0 + 8, y0 + 8, x1 - x0 - 16, y1 - y0 - 16)
  g.lineWidth = 3
  g.beginPath()
  g.roundRect(x0 + B, y0 + B, x1 - x0 - 2 * B, y1 - y0 - 2 * B, 80)
  g.stroke()
  g.lineWidth = 1.2
  g.beginPath()
  g.roundRect(x0 + B + 9, y0 + B + 9, x1 - x0 - 2 * B - 18, y1 - y0 - 2 * B - 18, 72)
  g.stroke()
  // microprint just inside the border
  g.fillStyle = ink
  microLine(g, 'COMMONWEALTH OF DIMENSIA ', x0 + 160, y0 + B + 26, x1 - 160, y0 + B + 26, 9)
  microLine(g, 'ONE HUNDRED CROWNS ', x0 + 160, y1 - B - 18, x1 - 160, y1 - B - 18, 9)
}

// a cartouche: a paper panel set into the border for a numeral
function cartouche(g, x, y, w, h, ink) {
  g.save()
  g.fillStyle = paperTone
  g.strokeStyle = ink
  g.lineWidth = 3
  g.beginPath()
  g.roundRect(x, y, w, h, h * 0.45)
  g.fill()
  g.stroke()
  g.lineWidth = 1.2
  g.beginPath()
  g.roundRect(x + 8, y + 8, w - 16, h - 16, h * 0.4)
  g.stroke()
  g.restore()
}

// the oval with its engraved scene, bead ring and frame
function vignette(g, cx, cy, rx, ry, shade, ink, tint) {
  g.save()
  g.beginPath()
  g.ellipse(cx, cy, rx + 50, ry + 50, 0, 0, Math.PI * 2)
  g.fillStyle = paperTone
  g.fill()
  g.clip()
  g.strokeStyle = tint
  g.globalAlpha = 0.7
  rosette(g, cx, cy, ry + 50, { lobes: 60, copies: 3, r: 0.12, d: 0.9, width: 1.1 })
  g.globalAlpha = 1
  g.restore()
  g.save()
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  g.fillStyle = paperTone
  g.fill()
  g.clip()
  g.fillStyle = ink
  engrave(g, shade, cx - rx, cy - ry, rx * 2, ry * 2)
  g.restore()
  // frame: rules and beads
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineWidth = 4
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.ellipse(cx, cy, rx + 40, ry + 40, 0, 0, Math.PI * 2)
  g.stroke()
  const n = 300
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    g.beginPath()
    g.ellipse(cx + Math.cos(a) * (rx + 20), cy + Math.sin(a) * (ry + 20), 5, 9, a, 0, Math.PI * 2)
    g.fill()
  }
}

// What the front texture needs to know: inks, serial, signatures.
export function frontTexture({ ink = '#1d2420', accent = '#1f7a4f', tint = '#5b6b5c', paperColor = '#eef0e2', series = '2026', seed = 7 } = {}) {
  paperTone = paperColor
  return canvasTexture(TW, TH, (g) => {
    paper(g, seed, paperColor)
    field(g, tint, seed)
    frame(g, ink, tint)

    // ---- corner numerals, set into the border ----
    cartouche(g, X(0.062), Y(0.035), X(0.2), Y(0.135), ink)
    latticeNumeral(g, '100', X(0.074), Y(0.152), { size: 200, ink })
    cartouche(g, X(0.738), Y(0.035), X(0.2), Y(0.135), ink)
    latticeNumeral(g, '100', X(0.926), Y(0.152), { size: 200, ink, align: 'right' })
    cartouche(g, X(0.052), Y(0.79), X(0.24), Y(0.185), ink)
    latticeNumeral(g, '100', X(0.066), Y(0.955), { size: 290, ink })

    // ---- left: the reserve line, the black seal, legal text, signature ----
    g.fillStyle = ink
    g.font = `900 ${50}px ${SERIF}`
    if ('letterSpacing' in g) g.letterSpacing = '5px'
    g.fillText('COMMONWEALTH RESERVE NOTE', X(0.064), Y(0.2))
    if ('letterSpacing' in g) g.letterSpacing = '0px'
    seal(g, X(0.162), Y(0.5), 215, ink, {
      top: 'RESERVE BANK OF',
      bottom: 'DIMENSIA · MMXXVI',
      emblem: (gg, cx, cy, r) => cubeEmblem(gg, cx, cy, r * 0.9, ink),
    })
    g.fillStyle = ink
    g.font = `700 ${40}px ${SANS}`
    g.textAlign = 'center'
    g.fillText('THIS NOTE IS ISSUED IN GOOD FAITH', X(0.165), Y(0.665))
    g.fillText('AND REDEEMABLE ACROSS ALL DIMENSIONS', X(0.165), Y(0.695))
    signature(g, X(0.1), Y(0.735), X(0.13), seed * 3 + 1, ink)
    g.font = `italic 400 ${38}px ${SERIF}`
    g.fillText('Keeper of the Mint', X(0.165), Y(0.775))
    g.font = `700 ${32}px ${SANS}`
    g.fillText('SERIES', X(0.278), Y(0.755))
    g.fillText(series, X(0.278), Y(0.778))
    g.fillText('B', X(0.278), Y(0.801))
    g.textAlign = 'left'
    g.font = `400 ${44}px ${SERIF}`
    g.fillText('F 4', X(0.058), Y(0.77))

    // ---- the vignette ----
    vignette(g, X(0.443), Y(0.5), X(0.15), Y(0.39), hallShade, ink, tint)
    // name scroll under the oval
    g.save()
    g.fillStyle = paperTone
    g.strokeStyle = ink
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(X(0.385), Y(0.905))
    g.quadraticCurveTo(X(0.443), Y(0.935), X(0.501), Y(0.905))
    g.lineTo(X(0.497), Y(0.94))
    g.quadraticCurveTo(X(0.443), Y(0.97), X(0.389), Y(0.94))
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = ink
    g.font = `700 ${34}px ${SANS}`
    g.textAlign = 'center'
    if ('letterSpacing' in g) g.letterSpacing = '5px'
    g.fillText('HALL OF DIMENSIONS', X(0.443), Y(0.935))
    if ('letterSpacing' in g) g.letterSpacing = '0px'
    g.restore()
    // microprint round the oval
    g.fillStyle = ink
    circleTextEllipse(g, 'ONE HUNDRED CROWNS · ', X(0.443), Y(0.5), X(0.15) + 31, Y(0.39) + 31)

    // ---- right: the country's name, the outline numeral and the green seal ----
    engravedText(g, 'THE', X(0.745), Y(0.2), { size: 56, ink, align: 'center', spacing: 0.12, shadow: 0.05 })
    engravedText(g, 'COMMONWEALTH', X(0.745), Y(0.295), { size: 138, ink, align: 'center', scaleX: 0.86, shadow: 0.07 })
    engravedText(g, 'OF DIMENSIA', X(0.745), Y(0.38), { size: 112, ink, align: 'center', scaleX: 0.9, shadow: 0.07 })
    // the big outline 100: drawn as fine engraved strokes only
    g.save()
    g.font = `400 ${470}px ${SERIF}`
    g.textAlign = 'center'
    g.strokeStyle = ink
    g.globalAlpha = 0.8
    for (let i = 0; i < 5; i++) {
      g.lineWidth = 2
      g.strokeText('100', X(0.745) + i * 2.6, Y(0.665) + i * 1.8)
    }
    g.globalAlpha = 1
    g.restore()
    seal(g, X(0.745), Y(0.53), 150, accent, {
      top: 'TREASURY OF DIMENSIA',
      bottom: 'FOUNDED MMXXVI',
      sawtooth: true,
      emblem: (gg, cx, cy, r) => {
        // scales and a key, simplified
        gg.save()
        gg.strokeStyle = accent
        gg.fillStyle = accent
        gg.lineWidth = r * 0.06
        gg.beginPath()
        gg.moveTo(cx - r * 0.6, cy - r * 0.25)
        gg.lineTo(cx + r * 0.6, cy - r * 0.25)
        gg.moveTo(cx, cy - r * 0.55)
        gg.lineTo(cx, cy + r * 0.55)
        gg.stroke()
        for (const s of [-1, 1]) {
          gg.beginPath()
          gg.arc(cx + s * r * 0.48, cy + r * 0.05, r * 0.2, 0, Math.PI)
          gg.fill()
        }
        gg.beginPath()
        gg.arc(cx, cy + r * 0.55, r * 0.14, 0, Math.PI * 2)
        gg.fill()
        gg.restore()
      },
    })
    g.fillStyle = ink
    signature(g, X(0.6), Y(0.8), X(0.13), seed * 5 + 3, ink)
    g.font = `italic 400 ${38}px ${SERIF}`
    g.textAlign = 'center'
    g.fillText('Chancellor of the Treasury', X(0.665), Y(0.845))
    g.font = `400 ${44}px ${SERIF}`
    g.fillText('F 217', X(0.565), Y(0.8))

    // ---- bottom band: the denomination in engraved capitals ----
    cartouche(g, X(0.535), Y(0.875), X(0.41), Y(0.1), ink)
    engravedText(g, 'ONE HUNDRED CROWNS', X(0.74), Y(0.955), { size: 104, ink, align: 'center', scaleX: 0.95, shadow: 0.06 })

    // the thread shows faintly from the front too
    g.fillStyle = 'rgba(40,60,50,0.06)'
    g.fillRect(X(0.305), 0, 26, TH)
  })
}

// text set round an ellipse, for microprint
function circleTextEllipse(g, str, cx, cy, rx, ry) {
  g.save()
  g.font = `600 ${10}px ${SANS}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const per = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))
  const text = str.repeat(Math.ceil(per / g.measureText(str).width))
  const n = text.length
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    g.save()
    g.translate(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
    g.rotate(Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx))
    g.fillText(text[i], 0, 0)
    g.restore()
  }
  g.restore()
}

// Where the serial numbers go (fractions of the face, y down): drawn per note.
export const SERIAL_RECTS = [
  [0.064, 0.215, 0.344, 0.305],
  [0.6, 0.66, 0.875, 0.75],
]
export const BLOCK_RECT = [0.064, 0.305, 0.126, 0.395]

// A per-note strip: the serial number in white on transparent, used as a mask.
export function serialTexture(serial, block = 'D4') {
  const W = 1024
  const H = 128
  const t = canvasTexture(W, H * 2, (g) => {
    g.fillStyle = '#fff'
    g.font = `500 ${96}px "Consolas", "Lucida Console", "Courier New", monospace`
    g.textBaseline = 'middle'
    if ('letterSpacing' in g) g.letterSpacing = '6px'
    g.fillText(serial, 8, H / 2)
    g.font = `500 ${96}px "Consolas", "Lucida Console", "Courier New", monospace`
    g.fillText(block, 8, H + H / 2)
  })
  t.colorSpace = THREE.NoColorSpace
  return t
}

// The back: green line-work, the lake engraving and a large numeral.
export function backTexture({ ink = '#2d5e3c', tint = '#6f8f74', paperColor = '#eef0e2', seed = 11 } = {}) {
  paperTone = paperColor
  return canvasTexture(TW, TH, (g) => {
    paper(g, seed, paperColor)
    field(g, tint, seed)
    frame(g, ink, tint)
    latticeNumeral(g, '100', X(0.075), Y(0.2), { size: 270, ink })
    latticeNumeral(g, '100', X(0.925), Y(0.2), { size: 270, ink, align: 'right' })
    latticeNumeral(g, '100', X(0.075), Y(0.9), { size: 270, ink })
    latticeNumeral(g, '100', X(0.925), Y(0.9), { size: 270, ink, align: 'right' })
    engravedText(g, 'THE COMMONWEALTH OF DIMENSIA', X(0.5), Y(0.2), { size: 104, ink, align: 'center', scaleX: 0.9, shadow: 0.06 })
    g.fillStyle = ink
    g.font = `700 ${50}px ${SERIF}`
    g.textAlign = 'center'
    if ('letterSpacing' in g) g.letterSpacing = '14px'
    g.fillText('UNITY · MEASURE · MOTION', X(0.5), Y(0.29))
    if ('letterSpacing' in g) g.letterSpacing = '0px'
    // the engraved lake in a wide cartouche
    const x0 = X(0.27)
    const y0 = Y(0.33)
    const w = X(0.46)
    const h = Y(0.47)
    g.save()
    g.beginPath()
    g.roundRect(x0, y0, w, h, 40)
    g.clip()
    g.fillStyle = paperTone
    g.fillRect(x0, y0, w, h)
    g.fillStyle = ink
    engrave(g, lakeShade, x0, y0, w, h, { spacing: 4.4 })
    g.restore()
    g.strokeStyle = ink
    g.lineWidth = 5
    g.beginPath()
    g.roundRect(x0, y0, w, h, 40)
    g.stroke()
    g.lineWidth = 2
    g.beginPath()
    g.roundRect(x0 - 18, y0 - 18, w + 36, h + 36, 52)
    g.stroke()
    g.font = `700 ${36}px ${SANS}`
    if ('letterSpacing' in g) g.letterSpacing = '6px'
    g.fillText('LAKE MERIDIAN', X(0.5), Y(0.86))
    if ('letterSpacing' in g) g.letterSpacing = '0px'
    engravedText(g, 'ONE HUNDRED CROWNS', X(0.5), Y(0.935), { size: 96, ink, align: 'center', scaleX: 0.95, shadow: 0.06 })
    // rosettes either side
    g.strokeStyle = tint
    rosette(g, X(0.155), Y(0.55), 200, { lobes: 22, copies: 7, width: 2 })
    rosette(g, X(0.845), Y(0.55), 200, { lobes: 22, copies: 7, width: 2 })
    g.strokeStyle = ink
    rosette(g, X(0.155), Y(0.55), 130, { lobes: 14, copies: 5, r: 0.33, width: 2.2 })
    rosette(g, X(0.845), Y(0.55), 130, { lobes: 14, copies: 5, r: 0.33, width: 2.2 })
  })
}

// How much light gets through, seen from the front (u as the front): 0.5 is
// plain paper; the watermark is thicker and thinner paper, the thread an
// opaque strip with clear lettering.
export const WATERMARK = { cx: 0.885, cy: 0.5, rx: 0.075, ry: 0.36 }
export function lightTexture() {
  const W = 2048
  const H = Math.round((W * NOTE.h) / NOTE.w)
  const t = canvasTexture(W, H, (g) => {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, W, H)
    // the watermark: the cube emblem in soft relief (thicker paper is darker,
    // thinner lighter), with a lighter halo round it
    const { cx, cy, rx, ry } = WATERMARK
    const X0 = cx * W
    const Y0 = cy * H
    const halo = g.createRadialGradient(X0, Y0, 0, X0, Y0, ry * H)
    halo.addColorStop(0, 'rgba(255,255,255,0.22)')
    halo.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = halo
    g.fillRect(X0 - ry * H, Y0 - ry * H, ry * H * 2, ry * H * 2)
    const h = ry * H * 0.62
    const faces = [
      [[[0, -h], [h * 0.87, -h / 2], [0, 0], [-h * 0.87, -h / 2]], '#e6e6e6'],
      [[[-h * 0.87, -h / 2], [0, 0], [0, h], [-h * 0.87, h / 2]], '#a8a8a8'],
      [[[0, 0], [h * 0.87, -h / 2], [h * 0.87, h / 2], [0, h]], '#4a4a4a'],
    ]
    g.filter = 'blur(5px)'
    for (const [pts, col] of faces) {
      g.fillStyle = col
      g.beginPath()
      pts.forEach(([x, y], k) => (k ? g.lineTo(X0 + x, Y0 + y) : g.moveTo(X0 + x, Y0 + y)))
      g.closePath()
      g.fill()
    }
    g.filter = 'blur(3px)'
    g.fillStyle = '#d8d8d8'
    g.font = `700 ${h * 0.5}px ${SERIF}`
    g.textAlign = 'center'
    g.fillText('100', X0, Y0 + h * 1.75)
    g.filter = 'none'
    g.textAlign = 'left'
    // the security thread: opaque, with clear lettering
    const tx = 0.305 * W
    g.fillStyle = '#262626'
    g.fillRect(tx, 0, 12, H)
    g.fillStyle = '#9a9a9a'
    g.save()
    g.translate(tx + 9, 0)
    g.rotate(Math.PI / 2)
    g.font = `700 ${10}px ${SANS}`
    for (let y = 10; y < H; y += 70) g.fillText('DIM 100', y, 0)
    g.restore()
  })
  t.colorSpace = THREE.NoColorSpace
  return t
}

// The colour-shifting numeral: white where its ink goes.
export const OVI = { x: 0.795, y: 0.84, size: 190 }
export function oviMask() {
  const W = 2048
  const H = Math.round((W * NOTE.h) / NOTE.w)
  const t = canvasTexture(W, H, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#fff'
    g.font = `900 ${OVI.size}px ${SERIF}`
    g.save()
    g.translate(OVI.x * W, OVI.y * H)
    g.scale(1.15, 1)
    g.fillText('100', 0, 0)
    g.restore()
    // fine lines cut into it, as the real ink is screened
    g.fillStyle = '#000'
    for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 1.4)
  })
  t.colorSpace = THREE.NoColorSpace
  return t
}

// A height map for the raised intaglio ink and the paper's tooth: darker
// print is higher, plus fibre noise.
export function reliefTexture(printCanvas) {
  const W = 2048
  const H = Math.round((W * NOTE.h) / NOTE.w)
  const t = canvasTexture(W, H, (g) => {
    g.filter = 'grayscale(1) invert(1) contrast(1.6)'
    g.drawImage(printCanvas, 0, 0, W, H)
    g.filter = 'none'
    const r = rng(3)
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},0,0,0.06)`
      const x = r() * W
      const y = r() * H
      g.fillRect(x, y, 1 + r() * 5, 1)
    }
  })
  t.colorSpace = THREE.NoColorSpace
  return t
}
