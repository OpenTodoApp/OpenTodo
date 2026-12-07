#!/usr/bin/env node
// The kit gallery's contact sheet (native-kit 4.3): every photograph KitGalleryShots wrote, one
// row per state and one column per variant (device, side, text size), in one PNG, so a review
// opens one image per platform. No dependencies: Node's zlib reads and writes the PNGs.
//
//   node scripts/contact-sheet.mjs <gallery dir> <out.png> [cell width, default 270]
//
// Prints the states and variants as a Markdown table (for a job summary).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync, deflateSync } from 'node:zlib'

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const GAP = 8
const BACK = [0x88, 0x88, 0x88, 0xff]

/** `<state>-[iphone-|ipad-](light|dark)-<size>.png` → {state, variant}. */
export function parseName(file) {
  const m = /^(.+?)-((?:iphone|ipad)-)?(light|dark)-(.+)\.png$/.exec(file)
  return m ? { state: m[1], variant: `${m[2] ?? ''}${m[3]}-${m[4]}` } : null
}

/** An 8-bit, non-interlaced RGB or RGBA PNG as RGBA pixels. */
export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG')
  let off = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const kind = buf.toString('latin1', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4)
      depth = data[8]; type = data[9]; interlace = data[12]
    } else if (kind === 'IDAT') idat.push(data)
    else if (kind === 'IEND') break
    off += 12 + len
  }
  if (depth !== 8 || (type !== 2 && type !== 6) || interlace !== 0) throw new Error(`unsupported PNG (depth ${depth}, type ${type}, interlace ${interlace})`)
  const bpp = type === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * bpp
  const cur = Buffer.alloc(stride), prev = Buffer.alloc(stride)
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0
      let v = line[x]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[x] = v & 0xff
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      out[o] = cur[x * bpp]; out[o + 1] = cur[x * bpp + 1]; out[o + 2] = cur[x * bpp + 2]
      out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 0xff
    }
    cur.copy(prev)
  }
  return { width: w, height: h, pixels: out }
}

function crc32(buf) {
  let c = ~0
  for (const byte of buf) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(kind, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(kind, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])))
  return Buffer.concat([head, data, crc])
}

/** RGBA pixels as a PNG (filter 0 on every line). */
export function encodePng({ width, height, pixels }) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 6
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/** Scales [img] to [width] wide by averaging (box filter), never up. */
export function scaleTo(img, width) {
  if (img.width <= width) return img
  const k = img.width / width, height = Math.max(1, Math.round(img.height / k))
  const out = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.floor((y + 1) * k))
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.floor((x + 1) * k))
      const sum = [0, 0, 0, 0]
      let n = 0
      for (let sy = y0; sy < Math.min(y1, img.height); sy++) {
        for (let sx = x0; sx < Math.min(x1, img.width); sx++) {
          const o = (sy * img.width + sx) * 4
          for (let i = 0; i < 4; i++) sum[i] += img.pixels[o + i]
          n++
        }
      }
      const o = (y * width + x) * 4
      for (let i = 0; i < 4; i++) out[o + i] = Math.round(sum[i] / Math.max(n, 1))
    }
  }
  return { width, height, pixels: out }
}

/** The sheet of [shots] ({state, variant, img}): rows in the states' order, columns in the variants'. */
export function layout(shots, cell) {
  const states = [...new Set(shots.map((s) => s.state))]
  const variants = [...new Set(shots.map((s) => s.variant))].sort()
  const scaled = new Map(shots.map((s) => [`${s.state}|${s.variant}`, scaleTo(s.img, cell)]))
  const heights = states.map((st) => Math.max(1, ...variants.map((v) => scaled.get(`${st}|${v}`)?.height ?? 0)))
  const width = GAP + variants.length * (cell + GAP)
  const height = GAP + heights.reduce((a, h) => a + h + GAP, 0)
  const pixels = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i++) pixels.set(BACK, i * 4)
  let top = GAP
  states.forEach((st, r) => {
    variants.forEach((v, c) => {
      const img = scaled.get(`${st}|${v}`)
      if (!img) return
      const left = GAP + c * (cell + GAP)
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          const s = (y * img.width + x) * 4, d = ((top + y) * width + left + x) * 4
          // Composited over the grey, so a transparent corner reads as the sheet.
          const a = img.pixels[s + 3] / 255
          for (let i = 0; i < 3; i++) pixels[d + i] = Math.round(img.pixels[s + i] * a + BACK[i] * (1 - a))
          pixels[d + 3] = 0xff
        }
      }
    })
    top += heights[r] + GAP
  })
  return { states, variants, sheet: { width, height, pixels } }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out, cellArg] = process.argv.slice(2)
  if (!dir || !out) {
    console.error('usage: node scripts/contact-sheet.mjs <gallery dir> <out.png> [cell width]')
    process.exit(2)
  }
  const shots = []
  for (const file of readdirSync(dir).sort()) {
    const name = parseName(file)
    if (!name) continue
    try {
      shots.push({ ...name, img: decodePng(readFileSync(join(dir, file))) })
    } catch (e) {
      console.error(`contact-sheet: skipped ${file}: ${e.message}`)
    }
  }
  if (shots.length === 0) {
    console.error(`contact-sheet: no gallery photographs in ${dir}`)
    process.exit(1)
  }
  const { states, variants, sheet } = layout(shots, Number(cellArg) || 270)
  writeFileSync(out, encodePng(sheet))
  console.log(`| State | ${variants.join(' | ')} |\n| --- |${' --- |'.repeat(variants.length)}`)
  for (const st of states) console.log(`| ${st} |${variants.map((v) => (shots.some((s) => s.state === st && s.variant === v) ? ' ✓ |' : ' – |')).join('')}`)
}
