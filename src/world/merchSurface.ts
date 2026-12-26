// Model dimensions are millimeters. The parent group converts to room units.
// uv follows the print. uv1 retains physical texture scale around curves.
import * as T from 'three'
import type {Brand} from '../sim'
import {canvasTex, random, shape} from './build'
import {stamp} from './brand'

export const tau = Math.PI * 2
// Pad every print edge to prevent the lowest mip levels from bleeding a
// narrow cross onto the continuous glaze and fabric outside its UV bounds.
const printScale = .67
export type Sample = [x:number, y:number, z:number, shade?:number]
export type Surface = (u:number, v:number) => Sample
type Coords = (u:number, v:number, point:Sample) => [number, number]
interface Options {
  print?: Coords
  texture?: Coords
  closed?: boolean
  flip?: boolean
}

// Periodic edges share a normal but have two UVs so the printing seam
// can sit out of sight at the rear of the product.
export function panel(parent:T.Group, finish:T.Material, nx:number, ny:number,
                      surface:Surface, options:Options = {}) {
  const count = (nx + 1) * (ny + 1)
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const colors = new T.BufferAttribute(new Uint8Array(count * 3), 3, true)
  const print = new T.BufferAttribute(new Float32Array(count * 2), 2)
  const texture = new T.BufferAttribute(new Float32Array(count * 2), 2)
  const faces:number[] = []
  for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) {
    const i = y * (nx + 1) + x
    const u = x / nx, v = y / ny
    const p = surface(u, v), shade = T.MathUtils.clamp(p[3] ?? 1, 0, 1)
    positions.setXYZ(i, p[0], p[1], p[2])
    colors.setXYZ(i, shade, shade, shade)
    if (options.print) {
      const [s, t] = options.print(u, v, p)
      print.setXY(i, .5 + (s - .5) * printScale, .5 + (t - .5) * printScale)
    } else print.setXY(i, 0, 0)
    texture.setXY(i, ...options.texture?.(u, v, p) ?? [u, v] as const)
    if (x < nx && y < ny) {
      const a = i + 1, b = i + nx + 1
      if (options.flip) faces.push(i, b, a, a, b, b + 1)
      else faces.push(i, a, b, a, b + 1, b)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', positions)
  g.setAttribute('uv', print)
  g.setAttribute('uv1', texture)
  g.setAttribute('color', colors)
  g.setIndex(faces)
  g.computeVertexNormals()
  if (options.closed) {
    const n = g.getAttribute('normal')
    const a = new T.Vector3(), b = new T.Vector3()
    for (let j = 0; j <= ny; j++) {
      const i = j * (nx + 1)
      a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, i + nx)).normalize()
      n.setXYZ(i, a.x, a.y, a.z)
      n.setXYZ(i + nx, a.x, a.y, a.z)
    }
  }
  finish.vertexColors = true
  return shape(parent, g, finish)
}

function brightness(color:string) {
  const c = new T.Color(color)
  return .2126 * c.r + .7152 * c.g + .0722 * c.b
}

export function decorate(m:T.MeshStandardMaterial, color:string, brand:Brand, detail:boolean) {
  m.color.set(color)
  if (!brand.name.trim() || typeof document === 'undefined') return
  const size = detail ? 512 : 192
  const half = size * .5
  m.map = canvasTex(size, size, c => {
    c.fillStyle = color
    c.fillRect(0, 0, size, size)
    // An underprint keeps a dark logo legible on dark fabric, preserving
    // the chosen ink color. Light-on-light combinations use dark backing.
    const ink = brightness(brand.color) + .05, base = brightness(color) + .05
    if (Math.max(ink, base) / Math.min(ink, base) < 2.5) {
      c.fillStyle = ink < .23 ? '#fff5de' : '#28231e'
      c.beginPath()
      c.arc(half, half, half * printScale * .975, 0, tau)
      c.fill()
    }
    stamp(c, brand, half, half, half * printScale * .933)
  })
  m.color.set(0xffffff)
}

// Directional fibers and spun steel have different highlights as the
// merchandise turns. Build in tangent space and filter through mip levels.
export function finishGrain(m:T.MeshStandardMaterial, kind:'cotton'|'powder'|'steel') {
  const n = 128, rng = random(908)
  const pixels = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    const edge = (rng() - .5) * .22
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      let dx = (rng() - .5) * .12, dy = (rng() - .5) * .12
      if (kind === 'steel') {
        dx *= .23
        dy += edge
      } else if (kind === 'cotton') {
        const a = (x + .34 * Math.cos(y * tau / 8)) * tau / 8
        const b = y * tau / 8
        dx += .39 * Math.sin(a) * (.57 + .43 * Math.cos(b))
        dy += .39 * Math.sin(b) * (.57 - .43 * Math.cos(a))
      }
      const k = 127 / Math.hypot(dx, dy, 1)
      pixels[i] = 128 + dx * k
      pixels[i + 1] = 128 + dy * k
      pixels[i + 2] = 128 + k
      pixels[i + 3] = 255
    }
  }
  const t = new T.DataTexture(pixels, n, n)
  t.channel = 1
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  m.normalMap = t
}
