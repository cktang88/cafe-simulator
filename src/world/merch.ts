import * as T from 'three'
import type {Brand, ProductDesign} from '../sim'
import type {PrintBrand} from '../identity/merchPrint'
import {productBrand} from '../sim/merchPrint'
import {ball, mat} from './build'
import {hat, shirt, tote} from './merchFabric'
import {decorate, finishGrain, panel, tau, type Sample} from './merchSurface'

type Section = [radius:number, y:number, light?:number]
type Print = [height:number, diameter:number, radius:number]
type Warp = (x:number, y:number, z:number) => number

// Curves include the undersides and interior walls, so the products can
// be inspected at any angle. The UV seam sits opposite the counter.
function spin(g:T.Group, m:T.MeshStandardMaterial, n:number, profile:Section[], print?:Print, lift?:Warp) {
  const [height, diameter, radius] = print ?? [0, 1, 1]
  const lengths = [0]
  for (let i = 1; i < profile.length; i++) {
    const [r, h] = profile[i], [r0, h0] = profile[i - 1]
    lengths.push(lengths[i - 1] + Math.hypot(r - r0, h - h0))
  }
  const repeat = Math.round(Math.max(...profile.map(([r]) => r)) * tau / 23)
  return panel(g, m, n, profile.length - 1, (u, v) => {
    const a = tau * (u - .5)
    const [r, h, tone] = profile[Math.round(v * (profile.length - 1))]
    const x = r * Math.sin(a), z = r * Math.cos(a)
    return [x, h + (lift?.(x, h, z) ?? 0), z, tone]
  }, {
    closed: true,
    print: print ? (u, _, p) => [.5 + (u - .5) * tau * radius / diameter, .5 + (p[1] - height) / diameter] : undefined,
    texture: (u, v) => [repeat * u, lengths[Math.round(v * (lengths.length - 1))] / 23],
  })
}

function mug(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
  const n = detail ? 112 : 32
  const glaze = mat(color, .208)
  decorate(glaze, color, brand, detail)
  spin(g, glaze, n, [
    [0,2,.5],[31,2,.58],[32,.4,.7],[33,0,.77],[36,0,.84],
    [37.4,.36],[38.8,1.5],[39.9,3.5],[40.3,6],[41.65,93],[41.6,94.4],[41.3,95.6],[40.7,96.4],[39.7,96.85],
  ], [51, 61, 41])
  const inner = mat(0xfff8eb, .205)
  spin(g, inner, n, [
    [39.7,96.85],[38.9,96.9],[38.1,96.54],[37.45,95.75],[37.1,94.3,.96],
    [36.8,82,.8],[36.45,58,.57],[36,26,.41],[35.9,20,.37],[34.7,14,.34],[32,10.7,.32],
    [28,8.2,.34],[24,7.6,.38],[0,7.5,.51],
  ])
  // A pulled handle flares at each clay joint and flattens at the thumb.
  const handle = new T.CatmullRomCurve3([
    [37,80],[47,82],[59,83],[71,78.5],[78,67],[80,54],
    [78,40],[72,28],[62,19],[52,15.7],[44.5,16],[36,18],
  ].map(([x, y]) => new T.Vector3(x, y, 0)))
  panel(g, mat(color,.21), detail ? 22 : 8, detail ? 49 : 16, (u, v):Sample => {
    const p = handle.getPoint(v), tangent = handle.getTangent(v)
    const angle = tau * u
    const joint = Math.exp(-Math.min(v, 1-v) * 27)
    const r = (5.6 + 2.5 * joint + .5 * (1-v)) * Math.sin(angle)
    return [p.x - tangent.y * r, p.y + tangent.x * r, (7.4 + 3.5 * joint) * Math.cos(angle), 1 - .52 * joint]
  }, {closed: true, flip:true})
  // Center the asymmetric silhouette without moving the print off the cup.
  g.position.x = -.022
}

function bottle(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
  const n = detail ? 112 : 32
  const paint = mat(color, .53, .065)
  decorate(paint, color, brand, detail)
  if (detail) finishGrain(paint, 'powder')
  spin(g, paint, n, [
    [0,.6,.52],[30,.6,.66],[30.6,0,.68],[32,0,.78],[34,.55],[35.7,2],[37.2,4.7],[38.1,9.6],
    [38.18,14.1],[38.07,14.46,.76],[37.92,14.59,.62],[38.02,14.75,.77],[38.2,14.95],
    [38.33,158],[38.26,176],[37.88,181],[37.22,185],[36.12,189],[34.12,193],
    [28.2,202],[26.8,204.4],[26.5,205.5],[26.55,206.5],[27.4,207.4],[28.5,208.5],
    [28.8,210],[28.6,211.1,.94],[28,211.7,.8],[25.55,211.9,.46],[25.55,216,.47],
  ], [111, 59, 38.3])
  spin(g, mat(0x201f1c, .51), n, [[25.5,211.75],[27.9,212],[28.15,213],[28.15,214.8],[27.95,215.35],[25,216]])
  const steel = mat(0xdedbd5, .255, .96)
  if (detail) finishGrain(steel, 'steel')
  spin(g, steel, n, [
    [24.8,215.3,.64],[28.2,215.3,.7],[28.9,215.55],[29.1,216.15],[29.08,217],
    [28.8,217.33,.71],[29,217.55],[29,224.7],[28.54,230],[27.54,234.5],[26.3,237.9],[24.3,241.4],
    [22.5,243.3],[20.2,244.4],[18.3,244.84],[15.3,245],[0,245],
  ])
}

function travel(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
  const n = detail ? 112 : 32
  const shell = mat(color, .52)
  decorate(shell, color, brand, detail)
  if (detail) finishGrain(shell, 'powder')
  spin(g, shell, n, [
    [0,2,.58],[27.6,2,.65],[28.3,.35,.8],[29.2,0,.8],[30.75,0,.9],[31.6,.7],[32.05,2.4],
    [32.07,4],[43.6,111],[44.7,121,.9],[45.6,128,.48],[45,131,.37],
  ], [65, 63, 38.7])
  const lid = mat(0x232123, .405)
  if (detail) finishGrain(lid, 'powder')
  // An asymmetric rise supports the drinker's lip above the lid center.
  const lift:Warp = (x, y, z) => T.MathUtils.smoothstep(y,134,149)
    * (.069 * z + 3.35 * Math.exp(-(x*x/220+(z-35)**2/196)))
  spin(g, lid, n, [
    [42.8,128,.55],[46.6,126,.62],[47.4,126.23,.86],[47.8,126.8],[47.83,130],[48.1,130.35],
    [48.4,131],[48.4,132.1],[48.1,132.8],[47.6,133.05],[47.2,133.6],[46.87,136],[46.36,136.7],
    [45.74,137.03],[42,137.2],[41.45,137.51,.77],[41.22,138.16,.85],[39.5,147.4],[39.23,148.5],
    [38.9,149.1],[38.42,149.5],[37.65,149.7],[33.45,149.7],[32.77,149.44],[32.4,148.9],
    [31.05,144.9,.84],[30.42,144.43,.72],[29.65,144.3,.75],[28.9,144.47,.9],[19,144.7],[0,144.75],
  ], undefined, lift)
  const recess = mat(0x090807,.84)
  const slot = ball(g, recess, 0, 149.78 + lift(0,149.78,35.6), 35.6, 1, detail ? 24 : 10)
  slot.scale.set(4.27,.29,1.35)
  slot.rotation.x = -.08
  if (detail) ball(g,recess,0,144.64 + lift(0,144.64,-22),-22,.76,12).scale.y = .26
}

export async function makeMerch(p:ProductDesign, brand:Brand, detail = true):Promise<T.Group> {
  const root = new T.Group(), g = new T.Group()
  root.name = 'merch-' + p.base
  g.scale.setScalar(.001)
  root.add(g)
  const color = p.color || '#efe4ce'
  const print={...productBrand(p,brand),edition:p.edition}
  switch (p.base) {
    case 'mug': mug(g, color, print, detail); break
    case 'bottle': bottle(g, color, print, detail); break
    case 'cup': travel(g, color, print, detail); break
    case 'hat': hat(g, color, print, detail); break
    case 'shirt': shirt(g, color, print, detail); break
    case 'tote': tote(g, color, print, detail); break
    default: throw new RangeError('Unknown merchandise base ' + p.base)
  }
  return root
}
