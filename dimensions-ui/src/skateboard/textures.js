import * as THREE from 'three'
import { canvasTexture } from '../airliner/textures.js'

// Canvas textures for the skateboard: grip tape (colour plus a grit normal
// map), the printed graphic under the deck, the maple plies on the edge, and
// the printed face of a wheel.

const rnd = (() => {
  let s = 1234567
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
})()

// Grip tape seen from above, mapped over the deck's plan (80 x 20.3 cm).
export function gripTexture() {
  return canvasTexture(2048, 520, (g, W, H) => {
    g.fillStyle = '#18191c'
    g.fillRect(0, 0, W, H)
    const img = g.getImageData(0, 0, W, H)
    for (let i = 0; i < W * H; i++) {
      const n = (rnd() - 0.5) * 18 + (rnd() > 0.985 ? 38 : 0)
      img.data[i * 4] += n
      img.data[i * 4 + 1] += n
      img.data[i * 4 + 2] += n
    }
    g.putImageData(img, 0, 0)
    // the brand mark, cut into the tape near the tail
    const cx = W * (0.5 - 11 / 80)
    const cy = H / 2
    g.save()
    g.translate(cx, cy)
    g.rotate(-Math.PI / 2)
    g.strokeStyle = 'rgba(255,255,255,0.09)'
    g.lineWidth = 7
    g.beginPath()
    g.arc(0, 0, 56, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.09)'
    g.font = '800 70px "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('R', 2, 3)
    g.restore()
  })
}

// Grit: a random height field turned into a normal map, tiled over the tape.
export function gritNormal() {
  const N = 256
  const h = new Float32Array(N * N).map(() => rnd())
  const t = canvasTexture(N, N, (g) => {
    const img = g.createImageData(N, N)
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 1.6
        const dy = (at(x, y + 1) - at(x, y - 1)) * 1.6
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
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

const tri = (x) => Math.abs(((x % 2) + 2) % 2 - 1) * 2 - 1 // -1..1 triangle wave

// The graphic under the deck: patches of zig-zag stripes, each patch at its
// own angle, in two colours with black between, like a disruptive camo.
export function artTexture(colorA = '#ff7a1a', colorB = '#2a7bff') {
  const W = 2048
  const H = 520
  const seeds = Array.from({ length: 14 }, (_, k) => ({ x: ((k + 0.5) / 14) * W + (rnd() - 0.5) * 120, y: rnd() * H, a: rnd() * Math.PI, f: 0.8 + rnd() * 0.5, ph: rnd() * 4 }))
  // getHex() hands back sRGB, which is what the canvas wants
  const rgb = (hex) => {
    const h = new THREE.Color(hex).getHex()
    return [(h >> 16) & 255, (h >> 8) & 255, h & 255]
  }
  const A = rgb(colorA)
  const Bc = rgb(colorB)
  return canvasTexture(W, H, (g) => {
    const img = g.createImageData(W, H)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // nearest two seeds: the patch, and how close we are to its border
        let d1 = 1e9
        let d2 = 1e9
        let k1 = 0
        for (let k = 0; k < seeds.length; k++) {
          const s = seeds[k]
          const d = (s.x - x) ** 2 + (s.y - y) ** 2
          if (d < d1) {
            d2 = d1
            d1 = d
            k1 = k
          } else if (d < d2) d2 = d
        }
        const s = seeds[k1]
        const c = Math.cos(s.a)
        const sn = Math.sin(s.a)
        const along = x * c + y * sn
        const across = -x * sn + y * c
        const v = (across + 15 * s.f * Math.sin(along / 34 + s.ph * 3) + 5 * tri(along / 90)) / 40 + s.ph
        const band = ((v % 4) + 4) % 4
        let col = [12, 12, 14]
        if (band < 1.05) col = A
        else if (band >= 2 && band < 3.05) col = Bc
        // a thin black seam where two patches meet
        if (Math.sqrt(d2) - Math.sqrt(d1) < 5) col = [12, 12, 14]
        const i = (y * W + x) * 4
        const n = (rnd() - 0.5) * 6
        img.data[i] = col[0] + n
        img.data[i + 1] = col[1] + n
        img.data[i + 2] = col[2] + n
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
}

// Seven maple plies on the edge: v runs from the bottom of the deck (0) to the top (1).
export function edgeTexture() {
  const t = canvasTexture(512, 128, (g, W, H) => {
    const plies = ['#d9b47c', '#e3c18d', '#d2a96f', '#e6c896', '#d6af76', '#e2c08b', '#dbb680']
    const h = H / 7
    plies.forEach((c, i) => {
      g.fillStyle = c
      g.fillRect(0, i * h, W, h)
    })
    // the glue lines between plies
    g.fillStyle = 'rgba(92,60,28,0.55)'
    for (let i = 1; i < 7; i++) g.fillRect(0, i * h - 1.5, W, 3)
    // grain
    for (let k = 0; k < 900; k++) {
      g.fillStyle = `rgba(120,80,40,${rnd() * 0.12})`
      g.fillRect(rnd() * W, rnd() * H, 20 + rnd() * 80, 1)
    }
    // the grip tape's black line along the top and the printed layer along the bottom
    g.fillStyle = '#141416'
    g.fillRect(0, 0, W, 5)
    g.fillStyle = 'rgba(20,20,22,0.85)'
    g.fillRect(0, H - 3, W, 3)
  })
  t.wrapS = THREE.RepeatWrapping
  return t
}

// The printed face of a wheel: the brand ring, size and hardness.
export function wheelFaceTexture() {
  return canvasTexture(512, 512, (g, W) => {
    const c = W / 2
    g.fillStyle = '#ecebe6'
    g.fillRect(0, 0, W, W)
    g.strokeStyle = '#9a9a96'
    g.lineWidth = 3
    g.beginPath()
    g.arc(c, c, 150, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#4a4a48'
    g.font = '700 34px "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const text = 'REACT DIMENSIONS · 54MM · 99A · '
    for (let i = 0; i < text.length; i++) {
      const a = (i / text.length) * Math.PI * 2 - Math.PI / 2
      g.save()
      g.translate(c + Math.cos(a) * 190, c + Math.sin(a) * 190)
      g.rotate(a + Math.PI / 2)
      g.fillText(text[i], 0, 0)
      g.restore()
    }
  })
}
