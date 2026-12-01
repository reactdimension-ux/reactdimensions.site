import * as THREE from 'three'
import { canvasTexture } from '../airliner/textures.js'
import { LENGTH, shell } from './geometry.js'

// Canvas textures for the drone: the body's shut lines and vents unwrapped
// round its skin (length across, keel to crown and back down the far side),
// the grain of its moulded plastic, the carbon weave of the arms, and the
// small printed parts.

const TAU = Math.PI * 2
const data = (t) => {
  t.colorSpace = THREE.NoColorSpace
  return t
}
const tile = (t, x = 1, y = 1) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(x, y)
  return t
}
const rnd = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

// The body is tinted by the material, so this is drawn in greys: white where
// the plastic is bare, darker in the grooves and the vent slots.
export function bodyTexture() {
  const t = canvasTexture(2048, 1024, (g, W, H) => {
    const X = (s) => (s / LENGTH) * W
    // a height on the side of the body, as a row of the texture, on both sides
    const rows = (s, y) => {
      const v = shell.thetaAt(s, y) / TAU
      return [(1 - v) * H, v * H]
    }
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, W, H)
    // the shut line round the nose cone, forward of the arms
    g.strokeStyle = 'rgba(0,0,0,0.6)'
    g.lineWidth = 2.4
    g.beginPath()
    g.moveTo(X(2.1), 0)
    g.lineTo(X(2.1), H)
    g.stroke()
    // the tail cap
    g.beginPath()
    g.moveTo(X(21.2), 0)
    g.lineTo(X(21.2), H)
    g.stroke()
    // cooling slots on each flank, raked back
    for (const side of [0, 1])
      for (let k = 0; k < 7; k++) {
        const s = 10.2 + k * 0.62
        const a = rows(s + 0.35, 4.72)[side]
        const b = rows(s, 3.72)[side]
        g.strokeStyle = 'rgba(0,0,0,0.92)'
        g.lineCap = 'round'
        g.lineWidth = 15
        g.beginPath()
        g.moveTo(X(s + 0.35), a)
        g.lineTo(X(s), b)
        g.stroke()
        g.strokeStyle = 'rgba(255,255,255,0.16)'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(X(s + 0.35) + 9, a)
        g.lineTo(X(s) + 9, b)
        g.stroke()
      }
    // the intake under the tail on each side
    for (const side of [0, 1])
      for (let k = 0; k < 4; k++) {
        const s = 17.4 + k * 0.5
        g.strokeStyle = 'rgba(0,0,0,0.9)'
        g.lineWidth = 11
        g.beginPath()
        g.moveTo(X(s), rows(s, 4.5)[side])
        g.lineTo(X(s), rows(s, 3.75)[side])
        g.stroke()
      }
    g.lineCap = 'butt'
  })
  t.wrapT = THREE.RepeatWrapping
  return t
}

// the fine spark-eroded grain of moulded plastic, as a bump map
export function grainTexture() {
  const r = rnd(7)
  return tile(
    data(
      canvasTexture(256, 256, (g, W, H) => {
        const img = g.createImageData(W, H)
        for (let i = 0; i < W * H; i++) {
          const v = 128 + (r() - 0.5) * 150
          img.data.set([v, v, v, 255], i * 4)
        }
        g.putImageData(img, 0, 0)
      }),
    ),
    10,
    10,
  )
}

// 2x2 twill carbon fibre: tows that catch the light one way, then the other
export function carbonTextures() {
  const N = 8 // tows across the tile
  const draw = (bump) => (g, W) => {
    const c = W / N
    g.fillStyle = bump ? '#808080' : '#0c0d0e'
    g.fillRect(0, 0, W, W)
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const warp = (((i - j) % 4) + 4) % 4 < 2 // over two, under two
        const x = i * c
        const y = j * c
        const gr = warp ? g.createLinearGradient(x, 0, x + c, 0) : g.createLinearGradient(0, y, 0, y + c)
        if (bump) {
          gr.addColorStop(0, '#4a4a4a')
          gr.addColorStop(0.5, '#d8d8d8')
          gr.addColorStop(1, '#4a4a4a')
        } else {
          const hi = warp ? '#3e4146' : '#25272a'
          gr.addColorStop(0, '#111214')
          gr.addColorStop(0.5, hi)
          gr.addColorStop(1, '#111214')
        }
        g.fillStyle = gr
        g.fillRect(x + 0.5, y + 0.5, c - 1, c - 1)
        // the filaments in each tow
        g.strokeStyle = bump ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.22)'
        g.lineWidth = 1
        g.beginPath()
        for (let k = 1; k < 5; k++) {
          const o = (k / 5) * c
          if (warp) {
            g.moveTo(x, y + o)
            g.lineTo(x + c, y + o)
          } else {
            g.moveTo(x + o, y)
            g.lineTo(x + o, y + c)
          }
        }
        g.stroke()
      }
  }
  return { map: tile(canvasTexture(256, 256, draw(false))), bump: tile(data(canvasTexture(256, 256, draw(true)))) }
}

// a propeller blade: span across, pale at the tip
export function bladeTexture(color, tip) {
  return canvasTexture(512, 32, (g, W, H) => {
    g.fillStyle = color
    g.fillRect(0, 0, W, H)
    const gr = g.createLinearGradient(W * 0.8, 0, W * 0.875, 0)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, tip)
    g.fillStyle = gr
    g.globalAlpha = 0.92
    g.fillRect(W * 0.8, 0, W * 0.2, H)
    g.globalAlpha = 1
    // moulded size marking near the root
    g.fillStyle = 'rgba(255,255,255,0.1)'
    g.fillRect(W * 0.2, H * 0.3, W * 0.05, 2)
  })
}

// the top of a motor: the bell's spokes, with the copper windings showing between them
export function bellTexture(accent) {
  return canvasTexture(512, 512, (g, W) => {
    const c = W / 2
    g.fillStyle = '#2d2f33'
    g.fillRect(0, 0, W, W)
    // brushed, turned metal: faint rings
    for (let r = 4; r < c; r += 3) {
      g.strokeStyle = `rgba(255,255,255,${0.02 + 0.03 * Math.abs(Math.sin(r * 1.7))})`
      g.lineWidth = 1
      g.beginPath()
      g.arc(c, c, r, 0, TAU)
      g.stroke()
    }
    // the openings, six of them
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      g.save()
      g.translate(c, c)
      g.rotate(a)
      g.beginPath()
      g.arc(0, 0, c * 0.8, -0.36, 0.36)
      g.arc(0, 0, c * 0.36, 0.3, -0.3, true)
      g.closePath()
      g.fillStyle = '#0a0a0b'
      g.fill()
      g.clip()
      // windings: bundles of copper wire
      for (let w = 0; w < 9; w++) {
        const r = c * (0.38 + (w / 9) * 0.42)
        g.strokeStyle = w % 2 ? accent : '#7a3d0c'
        g.globalAlpha = 0.95
        g.lineWidth = c * 0.034
        g.beginPath()
        g.arc(0, 0, r, -0.5, 0.5)
        g.stroke()
      }
      g.globalAlpha = 1
      g.restore()
    }
    // the shaft boss and its screws
    g.fillStyle = '#3a3c41'
    g.beginPath()
    g.arc(c, c, c * 0.3, 0, TAU)
    g.fill()
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.5
      g.fillStyle = '#0d0d0e'
      g.beginPath()
      g.arc(c + Math.cos(a) * c * 0.19, c + Math.sin(a) * c * 0.19, c * 0.045, 0, TAU)
      g.fill()
    }
  })
}

// the windings seen from the side, in the gap under the bell
export function windingTexture(accent) {
  return tile(
    canvasTexture(256, 32, (g, W, H) => {
      g.fillStyle = '#160b04'
      g.fillRect(0, 0, W, H)
      for (let k = 0; k < 12; k++) {
        const x = (k / 12) * W
        const gr = g.createLinearGradient(x, 0, x + W / 12, 0)
        gr.addColorStop(0.08, '#3b1c06')
        gr.addColorStop(0.5, accent)
        gr.addColorStop(0.92, '#3b1c06')
        g.fillStyle = gr
        g.fillRect(x + 1.5, 0, W / 12 - 3, H)
        g.strokeStyle = 'rgba(0,0,0,0.28)'
        g.lineWidth = 1
        for (let y = 3; y < H; y += 4) {
          g.beginPath()
          g.moveTo(x + 1.5, y)
          g.lineTo(x + W / 12 - 1.5, y)
          g.stroke()
        }
      }
    }),
  )
}

// the engraving round the front of the lens
export function lensTextTexture() {
  return canvasTexture(512, 512, (g, W) => {
    const c = W / 2
    g.fillStyle = '#060607'
    g.fillRect(0, 0, W, W)
    g.fillStyle = '#c9ccd1'
    g.font = '600 30px "Helvetica Neue", Helvetica, Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const ring = (text, start, r) => {
      const step = 0.118
      ;[...text].forEach((ch, i) => {
        g.save()
        g.translate(c, c)
        g.rotate(start + i * step)
        g.fillText(ch, 0, -r)
        g.restore()
      })
    }
    ring('24mm  1:2.8', -0.62, c * 0.8)
    ring('4K HDR · 1" CMOS', Math.PI - 0.9, c * 0.8)
    g.fillStyle = '#e0452b'
    g.beginPath()
    g.arc(c + c * 0.8, c, 6, 0, TAU)
    g.fill()
  })
}

// small printed marks: the power symbol, the label on the camera, the battery's label
export function markTexture(kind) {
  const [w, h] = kind === 'battery' ? [1024, 512] : kind === 'camera' ? [256, 64] : [128, 128]
  return canvasTexture(w, h, (g, W, H) => {
    g.clearRect(0, 0, W, H)
    g.textBaseline = 'middle'
    if (kind === 'power') {
      g.strokeStyle = '#d5d8dc'
      g.lineWidth = 9
      g.lineCap = 'round'
      g.beginPath()
      g.arc(W / 2, H / 2 + 4, 30, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + TAU)
      g.moveTo(W / 2, H / 2 - 36)
      g.lineTo(W / 2, H / 2 - 2)
      g.stroke()
    } else if (kind === 'latch') {
      g.strokeStyle = '#aeb1b6'
      g.lineWidth = 8
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(W * 0.3, H * 0.42)
      g.lineTo(W * 0.5, H * 0.62)
      g.lineTo(W * 0.7, H * 0.42)
      g.stroke()
    } else if (kind === 'camera') {
      g.fillStyle = '#b9bcc1'
      g.font = '700 34px "Helvetica Neue", Helvetica, Arial, sans-serif'
      g.fillText('4K', 6, H / 2)
      g.font = '500 22px "Helvetica Neue", Helvetica, Arial, sans-serif'
      g.fillStyle = '#8b8e94'
      g.fillText('HDR · 60', 70, H / 2 + 2)
    } else {
      g.fillStyle = '#17181a'
      g.fillRect(0, 0, W, H)
      g.fillStyle = '#c7cacf'
      g.font = '700 54px "Helvetica Neue", Helvetica, Arial, sans-serif'
      g.fillText('INTELLIGENT FLIGHT BATTERY', 44, 78)
      g.fillStyle = '#8d9096'
      g.font = '500 34px "Helvetica Neue", Helvetica, Arial, sans-serif'
      g.fillText('LiPo 4S   5000 mAh   15.4 V   77 Wh', 44, 148)
      g.fillText('Max charge voltage 17.6 V   ·   5 to 40 °C', 44, 198)
      g.font = '400 24px "Helvetica Neue", Helvetica, Arial, sans-serif'
      g.fillStyle = '#6c6f75'
      const lines = ['Do not disassemble, crush, puncture or expose to fire.', 'Charge only with the supplied charger. Keep dry.', 'Never leave charging unattended. Recycle responsibly.']
      lines.forEach((l, i) => g.fillText(l, 44, 280 + i * 38))
      // pictograms
      g.strokeStyle = '#8d9096'
      g.lineWidth = 4
      for (let k = 0; k < 4; k++) g.strokeRect(44 + k * 86, 404, 62, 62)
      g.beginPath()
      g.arc(75, 435, 18, 0, TAU)
      g.moveTo(147, 420)
      g.lineTo(175, 450)
      g.moveTo(175, 420)
      g.lineTo(147, 450)
      g.moveTo(233, 418)
      g.lineTo(249, 452)
      g.lineTo(265, 418)
      g.moveTo(322, 450)
      g.lineTo(336, 418)
      g.lineTo(350, 450)
      g.stroke()
      g.fillStyle = '#56595e'
      g.font = '500 22px ui-monospace, Menlo, monospace'
      g.fillText('S/N RD5K-2611-00417', 660, 436)
    }
  })
}
