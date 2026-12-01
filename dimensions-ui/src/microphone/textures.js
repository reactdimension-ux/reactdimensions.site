import * as THREE from 'three'
import { canvasTexture } from '../airliner/textures.js'
import { BACK, BODY, COLLAR, FRONT } from './geometry.js'

// Canvas textures for the microphone: the print round the body (knob scales,
// MUTE / VOLUME, the polar-pattern icons, the headphone slot), the logo on the
// collar, the underside plate, the circuit board and the foam.

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const LOGO = '"Futura", "Century Gothic", "Avenir Next", "Montserrat", "Trebuchet MS", Arial, sans-serif'

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// Lighten (k > 0) or darken (k < 0) a hex colour.
export function shade(hex, k) {
  const c = new THREE.Color(hex)
  return k > 0 ? c.lerp(new THREE.Color('#ffffff'), k) : c.lerp(new THREE.Color('#000000'), -k)
}
const css = (c) => `#${c.getHexString()}`

// Inks that read on the body: light grey on a dark finish, dark on a light one.
export function inkFor(hex) {
  const c = new THREE.Color(hex)
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  return l > 0.35 ? '#2b2d31' : '#c9ccd1'
}

// Polar-pattern icons, centred on (0, 0) and about 2s across.
function patternIcon(g, kind, s) {
  g.beginPath()
  const polar = (f, rot = 0) => {
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      const r = f(a) * s
      const x = Math.cos(a + rot) * r
      const y = -Math.sin(a + rot) * r
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
  }
  if (kind === 'cardioid') polar((a) => (1 + Math.sin(a)) / 2 * 1.9, 0)
  if (kind === 'omni') g.arc(0, 0, s * 0.95, 0, Math.PI * 2)
  if (kind === 'figure-8') {
    g.arc(0, -s * 0.5, s * 0.48, 0, Math.PI * 2)
    g.moveTo(s * 0.48, s * 0.5)
    g.arc(0, s * 0.5, s * 0.48, 0, Math.PI * 2)
  }
  if (kind === 'stereo') {
    g.arc(-s * 0.36, -s * 0.2, s * 0.62, 0, Math.PI * 2)
    g.moveTo(s * 0.36 + s * 0.62, -s * 0.2)
    g.arc(s * 0.36, -s * 0.2, s * 0.62, 0, Math.PI * 2)
  }
  g.stroke()
}
export const PATTERNS = ['cardioid', 'omni', 'figure-8', 'stereo']
// where each pattern's icon sits round the back knob (degrees from straight up)
export const PATTERN_ANGLES = [-66, -22, 22, 66]

function headphoneIcon(g, s) {
  g.beginPath()
  g.arc(0, 0, s, Math.PI, 0)
  g.stroke()
  g.fillRect(-s - s * 0.28, -s * 0.05, s * 0.48, s * 0.8)
  g.fillRect(s - s * 0.2, -s * 0.05, s * 0.48, s * 0.8)
}

// The body, unwrapped: u runs round from the back (seam) through the front at
// u = 0.5; v runs from the bottom of the can to the collar.
export function bodyTexture(color) {
  const W = 4096
  const H = 2048
  const C = 2 * Math.PI * BODY.r
  const PX = W / C
  const PY = H / (BODY.y1 - BODY.y0)
  const ink = inkFor(color)
  return canvasTexture(W, H, (g) => {
    const base = new THREE.Color(color)
    g.fillStyle = css(base)
    g.fillRect(0, 0, W, H)
    // a faint mottling in the anodising so the colour is not a flat fill
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '0,0,0'},${0.012 + hash(i * 3.1) * 0.02})`
      g.fillRect(hash(i * 1.7) * W, hash(i * 2.3) * H, 2 + hash(i * 5.1) * 40, 1 + hash(i * 7.9) * 3)
    }
    // draw at (s cm round from the front, y cm up), in cm units with the aspect corrected
    const at = (s, y, fn) => {
      for (const wrap of [-W, 0, W]) {
        g.save()
        g.translate(W / 2 + s * PX + wrap, (1 - (y - BODY.y0) / (BODY.y1 - BODY.y0)) * H)
        g.scale(PX, PY)
        fn()
        g.restore()
      }
    }
    const text = (str, size, weight = 500, spacing = 0.18) => {
      g.save()
      g.scale(1 / PX, 1 / PX)
      g.font = `${weight} ${size * PX}px ${SANS}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if ('letterSpacing' in g) g.letterSpacing = `${size * PX * spacing}px`
      g.fillText(str, size * PX * spacing * 0.5, 0)
      g.restore()
    }
    g.fillStyle = ink
    g.strokeStyle = ink
    // a knob's scale: ticks from -135 to +135 degrees, the ends a little longer
    const scale = (n, r0, r1, major = []) => {
      g.lineCap = 'round'
      for (let i = 0; i < n; i++) {
        const a = THREE.MathUtils.degToRad(-135 + (270 * i) / (n - 1)) - Math.PI / 2
        const long = major.includes(i)
        g.lineWidth = long ? 0.045 : 0.032
        g.beginPath()
        g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
        g.lineTo(Math.cos(a) * (long ? r1 + 0.08 : r1), Math.sin(a) * (long ? r1 + 0.08 : r1))
        g.stroke()
      }
    }
    // ---- front ----
    // a fine machined ring round the status light
    at(0, FRONT.led, () => {
      g.globalAlpha = 0.35
      g.lineWidth = 0.025
      g.beginPath()
      g.arc(0, 0, 0.42, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
    })
    at(0, FRONT.gain, () => scale(11, 1.1, 1.2, [0, 10]))
    at(0, FRONT.gainLabel, () => text('MUTE', 0.2))
    at(0, FRONT.vol, () => {
      scale(21, 1.1, 1.18, [0, 10, 20])
      g.save()
      g.translate(-1.05, 1.0)
      text('MIN', 0.13, 500, 0.12)
      g.restore()
      g.save()
      g.translate(1.05, 1.0)
      text('MAX', 0.13, 500, 0.12)
      g.restore()
    })
    at(0, FRONT.volLabel, () => text('VOLUME', 0.2))

    // ---- back: the polar-pattern icons over the knob, the headphone slot below ----
    const back = C / 2
    at(back, BACK.pattern, () => {
      g.lineWidth = 0.035
      PATTERNS.forEach((p, i) => {
        const a = THREE.MathUtils.degToRad(PATTERN_ANGLES[i]) - Math.PI / 2
        g.save()
        g.translate(Math.cos(a) * 1.5, Math.sin(a) * 1.5)
        patternIcon(g, p, 0.17)
        g.restore()
        g.beginPath()
        g.arc(Math.cos(a) * 1.13, Math.sin(a) * 1.13, 0.035, 0, Math.PI * 2)
        g.fill()
      })
    })
    at(back, BACK.jack, () => {
      // the recess: a dark pill with a soft inner shadow and a lit lower lip
      const pill = (w, h) => {
        g.beginPath()
        g.roundRect(-w / 2, -h / 2, w, h, w / 2)
      }
      g.fillStyle = css(shade(color, -0.72))
      pill(0.78, 1.7)
      g.fill()
      const gr = g.createLinearGradient(0, -0.85, 0, 0.85)
      gr.addColorStop(0, 'rgba(0,0,0,0.55)')
      gr.addColorStop(0.35, 'rgba(0,0,0,0)')
      gr.addColorStop(0.92, 'rgba(255,255,255,0.0)')
      gr.addColorStop(1, 'rgba(255,255,255,0.16)')
      g.fillStyle = gr
      pill(0.78, 1.7)
      g.fill()
      g.strokeStyle = css(shade(color, 0.18))
      g.lineWidth = 0.02
      pill(0.8, 1.72)
      g.stroke()
      g.fillStyle = ink
      g.strokeStyle = ink
      g.lineWidth = 0.035
      g.save()
      g.translate(0, 1.18)
      headphoneIcon(g, 0.13)
      g.restore()
    })
  })
}

// The collar: a brighter band with the logo on the front.
export function collarTexture(color, brand = 'AURA') {
  const W = 4096
  const H = 512
  const PX = W / (2 * Math.PI * COLLAR.r)
  const PY = H / (COLLAR.y1 - COLLAR.y0)
  return canvasTexture(W, H, (g) => {
    g.fillStyle = color
    g.fillRect(0, 0, W, H)
    // faint turned rings from the lathe
    for (let y = 0; y < H; y += 2) {
      g.fillStyle = `rgba(${hash(y) > 0.5 ? '255,255,255' : '0,0,0'},${hash(y * 1.3) * 0.035})`
      g.fillRect(0, y, W, 1)
    }
    if (!brand) return
    g.save()
    g.translate(W / 2, H * 0.53)
    g.scale(1, PY / PX)
    const size = 0.5 * PX
    g.font = `400 ${size}px ${LOGO}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    if ('letterSpacing' in g) g.letterSpacing = `${size * 0.16}px`
    // engraved: a dark lower edge, a light upper edge, then the fill
    const str = brand.toUpperCase()
    const dx = size * 0.08
    g.fillStyle = 'rgba(0,0,0,0.45)'
    g.fillText(str, dx, 3)
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.fillText(str, dx, -2)
    g.fillStyle = '#e3e5e8'
    g.fillText(str, dx, 0)
    g.restore()
  })
}

// The underside plate, seen from below with the front at the top: USB-C,
// headphone jack, the 3/8" thread, the XLR socket and the regulatory print.
export const UNDER = { r: BODY.r - BODY.fillet + 0.02, usb: [0, 1.62], jack: [1.38, 1.38], thread: [0, 0.42], xlr: [0, -1.2], screw: [1.42, -0.62] }
export function underTexture() {
  const N = 1024
  const R = UNDER.r
  const X = (x) => ((x / R + 1) / 2) * N
  const Y = (z) => (1 - (z / R + 1) / 2) * N
  const S = N / (2 * R)
  return canvasTexture(N, N, (g) => {
    g.fillStyle = '#131416'
    g.fillRect(0, 0, N, N)
    // soft-touch speckle
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = `rgba(255,255,255,${0.012 + hash(i) * 0.025})`
      g.fillRect(hash(i * 1.3) * N, hash(i * 2.9) * N, 1.5, 1.5)
    }
    g.fillStyle = '#9a9ea5'
    g.strokeStyle = '#9a9ea5'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `500 ${0.24 * S}px ${SANS}`
    g.fillText('3/8"', X(-1.45), Y(1.08))
    g.lineWidth = 0.035 * S
    g.save()
    g.translate(X(UNDER.jack[0]), Y(UNDER.jack[1] + 0.48))
    headphoneIcon(g, 0.11 * S)
    g.restore()
    g.font = `500 ${0.12 * S}px ${SANS}`
    g.fillText('USB-C', X(UNDER.usb[0]), Y(UNDER.usb[1] + 0.36))
    g.fillText('XLR OUT', X(-1.42), Y(-1.2))
    const lines = ['Studio Condenser Microphone  ·  Model AU-1', 'Designed in California  ·  48V Phantom / 5V ⎓ 500mA', 'This device complies with part 15 of the FCC Rules.']
    g.font = `400 ${0.085 * S}px ${SANS}`
    lines.forEach((l, i) => g.fillText(l, X(0), Y(-2.2 - i * 0.14)))
    // a thin machined ring at the plate's edge
    g.beginPath()
    g.arc(N / 2, N / 2, N / 2 - 3, 0, Math.PI * 2)
    g.lineWidth = 3
    g.strokeStyle = 'rgba(255,255,255,0.12)'
    g.stroke()
  })
}

// The circuit board: solder mask, copper traces, pads and silkscreen.
export function pcbTexture() {
  const N = 1024
  return canvasTexture(N, N, (g) => {
    g.fillStyle = '#0f4a2a'
    g.fillRect(0, 0, N, N)
    g.strokeStyle = 'rgba(120,200,140,0.35)'
    g.lineCap = 'round'
    for (let i = 0; i < 90; i++) {
      g.lineWidth = 2 + hash(i) * 4
      g.beginPath()
      let x = hash(i * 3.3) * N
      let y = hash(i * 7.1) * N
      g.moveTo(x, y)
      for (let k = 0; k < 4; k++) {
        if ((k + i) % 2) x += (hash(i * 11 + k) - 0.5) * 300
        else y += (hash(i * 13 + k) - 0.5) * 300
        g.lineTo(x, y)
      }
      g.stroke()
    }
    g.fillStyle = '#d7b46a'
    for (let i = 0; i < 160; i++) g.fillRect(hash(i * 5.5) * N, hash(i * 9.2) * N, 8, 12)
    g.fillStyle = 'rgba(255,255,255,0.75)'
    g.font = `600 22px ${SANS}`
    g.fillText('AU-1  REV C', N * 0.38, N * 0.8)
    g.fillText('U1', N * 0.48, N * 0.36)
    g.fillText('C12', N * 0.62, N * 0.58)
  })
}

// Open-cell foam: a bump map of tiny pits.
export function foamTexture() {
  const N = 512
  const t = canvasTexture(N, N, (g) => {
    g.fillStyle = '#9a9a9a'
    g.fillRect(0, 0, N, N)
    for (let i = 0; i < 14000; i++) {
      const v = hash(i) > 0.5 ? 255 : 0
      g.fillStyle = `rgba(${v},${v},${v},${0.15 + hash(i * 1.9) * 0.35})`
      g.beginPath()
      g.arc(hash(i * 2.7) * N, hash(i * 4.1) * N, 0.8 + hash(i * 6.3) * 2.6, 0, Math.PI * 2)
      g.fill()
    }
  })
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
