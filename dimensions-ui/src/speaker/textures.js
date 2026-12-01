import * as THREE from 'three'
import { canvasTexture } from '../airliner/textures.js'

// Canvas textures for the speaker: the woven fabric (colour and normal map from
// one height field), the control plate, the button icons and the underside.

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// A plain weave: warp and weft threads going over and under, each thread a
// little different in tone, with the odd lighter fleck and a faint diamond
// drift across the sheet. 64 x 64 weave cells; the sheet tiles seamlessly.
export function weaveTextures() {
  const N = 1024
  const CELL = 16
  const CELLS = N / CELL
  const h = new Float32Array(N * N)
  const tone = new Float32Array(N * N)
  const warp = Array.from({ length: CELLS }, (_, i) => 0.8 + hash(i + 1) * 0.1 + (hash(i * 3.7) > 0.88 ? 0.14 : 0))
  const weft = Array.from({ length: CELLS }, (_, i) => 0.8 + hash(i + 91) * 0.1 + (hash(i * 5.3 + 7) > 0.88 ? 0.14 : 0))
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const cx = Math.floor(x / CELL)
      const cy = Math.floor(y / CELL)
      const u = (x % CELL) / CELL
      const v = (y % CELL) / CELL
      const warpOver = (cx + cy) % 2 === 0
      const su = Math.sin(Math.PI * u)
      const sv = Math.sin(Math.PI * v)
      // the thread on top is full height and humps where it crosses; the one underneath sits lower
      const top = warpOver ? Math.pow(su, 0.55) * (0.55 + 0.45 * sv) : Math.pow(sv, 0.55) * (0.55 + 0.45 * su)
      const i = y * N + x
      h[i] = warpOver ? top : top * 0.48
      const diamond = 1 + 0.045 * Math.sin((2 * Math.PI * 2 * (cx + cy)) / CELLS) * Math.sin((2 * Math.PI * 2 * (cx - cy)) / CELLS)
      const base = warpOver ? warp[cx] : weft[cy]
      tone[i] = base * diamond * (0.97 + 0.06 * hash(i * 0.37))
    }
  }
  const map = canvasTexture(N, N, (g) => {
    const img = g.createImageData(N, N)
    for (let i = 0; i < N * N; i++) {
      // thread tone, shaded by how high that part of the thread sits (the gaps are dark)
      const k = Math.min(1, tone[i] * (0.5 + 0.62 * h[i]))
      img.data[i * 4] = 255 * k
      img.data[i * 4 + 1] = 255 * k
      img.data[i * 4 + 2] = 255 * k
      img.data[i * 4 + 3] = 255
    }
    g.putImageData(img, 0, 0)
  })
  const normal = canvasTexture(N, N, (g) => {
    const img = g.createImageData(N, N)
    const S = 5
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * S
        const dy = (at(x, y + 1) - at(x, y - 1)) * S
        const l = Math.hypot(dx, dy, 1)
        const i = (y * N + x) * 4
        img.data[i] = 255 * (0.5 - dx / l / 2)
        img.data[i + 1] = 255 * (0.5 + dy / l / 2)
        img.data[i + 2] = 255 * (0.5 + 1 / l / 2)
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
  normal.colorSpace = THREE.NoColorSpace
  for (const t of [map, normal]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
  }
  return { map, normal }
}

// The control plate: matte dark plastic with the microphone pin-holes.
export function plateTexture() {
  return canvasTexture(1024, 1024, (g, W) => {
    g.fillStyle = '#202227'
    g.fillRect(0, 0, W, W)
    // faint moulded grain
    for (let i = 0; i < 26000; i++) {
      const a = Math.random() * 0.05
      g.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 2})`
      g.fillRect(Math.random() * W, Math.random() * W, 2, 2)
    }
    const c = W / 2
    const holes = [[0, 0]]
    for (let k = 0; k < 6; k++) holes.push([Math.cos((k * Math.PI) / 3 + 0.5) * 0.8, Math.sin((k * Math.PI) / 3 + 0.5) * 0.8])
    const px = W / 8.1 // pixels per cm: the plate is 8.1 cm across
    holes.forEach(([x, y], i) => {
      const r = i === 0 ? 0.075 : 0.06
      const gx = c + x * px * 1.65
      const gy = c + y * px * 1.65
      g.fillStyle = '#050607'
      g.beginPath()
      g.arc(gx, gy, r * px, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(255,255,255,0.1)'
      g.lineWidth = 1.2
      g.stroke()
    })
  })
}

// One white-grey icon for a control: plus, minus, dot (action) or mic (muted slash).
export function iconTexture(kind, color = '#bfc3cb') {
  return canvasTexture(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256)
    g.strokeStyle = color
    g.fillStyle = color
    g.lineWidth = 16
    g.lineCap = 'round'
    if (kind === 'plus') {
      g.beginPath()
      g.moveTo(70, 128)
      g.lineTo(186, 128)
      g.moveTo(128, 70)
      g.lineTo(128, 186)
      g.stroke()
    } else if (kind === 'minus') {
      g.beginPath()
      g.moveTo(70, 128)
      g.lineTo(186, 128)
      g.stroke()
    } else if (kind === 'dot') {
      g.beginPath()
      g.arc(128, 128, 38, 0, Math.PI * 2)
      g.fill()
    } else {
      g.lineWidth = 12
      g.beginPath()
      g.roundRect(102, 50, 52, 88, 26)
      g.stroke()
      g.beginPath()
      g.arc(128, 116, 50, 0.1 * Math.PI, 0.9 * Math.PI)
      g.moveTo(128, 166)
      g.lineTo(128, 196)
      g.moveTo(102, 196)
      g.lineTo(154, 196)
      g.stroke()
      // the slash: cut a gap beside it first so it reads cleanly over the mic
      g.globalCompositeOperation = 'destination-out'
      g.lineWidth = 20
      g.beginPath()
      g.moveTo(70, 64)
      g.lineTo(186, 196)
      g.stroke()
      g.globalCompositeOperation = 'source-over'
      g.lineWidth = 11
      g.beginPath()
      g.moveTo(70, 64)
      g.lineTo(186, 196)
      g.stroke()
    }
  })
}

// The underside: a rubber pad with a recessed ring, the regulatory marks and a mic port.
export function underTexture() {
  return canvasTexture(1024, 1024, (g, W) => {
    const c = W / 2
    g.fillStyle = '#3a3d42'
    g.fillRect(0, 0, W, W)
    for (let i = 0; i < 22000; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`
      g.fillRect(Math.random() * W, Math.random() * W, 2, 2)
    }
    g.strokeStyle = 'rgba(255,255,255,0.22)'
    g.lineWidth = 3
    g.beginPath()
    g.arc(c, c, 330, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = 'rgba(0,0,0,0.5)'
    g.beginPath()
    g.arc(c, c, 336, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#0a0b0c'
    g.beginPath()
    g.arc(c, c - 150, 9, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(c + 5, c + 250, 14, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.5)'
    g.fillStyle = 'rgba(255,255,255,0.5)'
    g.lineWidth = 4
    g.font = '700 64px "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'
    g.fillText('CE', c - 55, c + 100)
    // crossed-out wheelie bin
    g.strokeRect(c + 35, c + 50, 46, 54)
    g.beginPath()
    g.moveTo(c + 25, c + 108)
    g.lineTo(c + 92, c + 38)
    g.moveTo(c + 25, c + 38)
    g.lineTo(c + 92, c + 108)
    g.stroke()
    g.font = '400 20px "Helvetica Neue", Arial, sans-serif'
    g.fillStyle = 'rgba(255,255,255,0.3)'
    g.fillText('MODEL RD-SPK1   5V  1.5A   S/N 00000001', c, c + 170)
  })
}
