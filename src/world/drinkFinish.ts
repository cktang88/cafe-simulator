import * as T from 'three'
import type {ProductDesign} from '../sim'
import {group, lathe, mat, random, vec, type Point} from './build'
import {Details} from './drinkDetails'
import {panel, tau} from './merchSurface'

type Height = (x:number,z:number) => number

// The nozzle moves up in an inward spiral. Eight flutes rotate as the
// cream leaves the tip. Keep samples of this same path so toppings can
// follow the peaks and valleys without hovering above the cream.
function whip(g:T.Group, r:number, detail:boolean, color:number):Height {
  const m = mat(color,.649)
  const points:Point[] = []
  const widths:number[] = []
  const n = detail ? 164 : 74
  const twist = (t:number) => tau*(.46+3.17*t+.027*Math.sin(13*t))
  for (let i=0;i<=n;i++) {
    const t = i/n, angle = twist(t)
    const d = r*(.697*(1-t)**.87 + .045*Math.sin(t*13) + .012*Math.cos(t*31))
    const height = r*(.072+.816*t+.179*t**15+.035*Math.sin(13*t)+.024*Math.cos(24*t))
    points.push([d*Math.sin(angle)+r*(.048*Math.sin(t*9)+.12*t**10),height,d*Math.cos(angle)])
    widths.push(r*(.243-.098*t)*(1-t**13))
  }
  panel(g,m,detail ? 40 : 16,n,(u,v)=>{
    const i = Math.round(n*v), [x,y,z] = points[i]
    const a = tau*u, turn = twist(v)
    const flute = Math.cos(8*a+v*139+3*Math.cos(12*v))
    const d = widths[i]*(1+.139*flute+.018*Math.sin(a*16+v*18))
    const radial = Math.cos(a)*d
    const ao = .806+.116*flute+.085*Math.sin(a)
    return [x+radial*Math.sin(turn),y+d*Math.sin(a),z+radial*Math.cos(turn),ao]
  },{closed:true,flip:true})
  lathe(g,mat(color,.72),[[0,-1],[.8*r,-1],[.78*r,.1*r],[.53*r,.36*r],[.33*r,.54*r],[0,.85*r]],detail ? 48 : 18)
  return (x,z) => {
    const radius = Math.hypot(x,z)
    let best = Math.max(0,r*.88-radius*1.02)
    for (let i=0;i<n;i++) {
      const [px,py,pz] = points[i]
      const k = widths[i]**2-(x-px)**2-(z-pz)**2
      if (k>0) best = Math.max(best,py+Math.sqrt(k))
    }
    return best
  }
}

function drizzle(g:T.Group, r:number, height:Height, color:number, detail:boolean) {
  const rows = new Details()
  for (let i=-2;i<=2;i++) {
    const nodes:T.Vector3[] = []
    const z0 = i*r*.261+1.42*Math.sin(3.57*i)
    const reach = Math.sqrt((r*.84)**2-z0**2)
    const n = detail ? 36 : 14
    for (let j=0;j<=n;j++) {
      const u = reach*(2*j/n-1)
      const v = z0 + 1.37*Math.sin(.16*u+i) + u*.09*Math.sin(i*1.87)
      const x = u*.853-v*.522, z = u*.522+v*.853
      nodes.push(vec(x,height(x,z)+.139,z))
    }
    const path = new T.CatmullRomCurve3(nodes)
    const syrup = new T.TubeGeometry(path,n,1.13+.31*Math.cos(i*1.9),detail ? 8 : 5,false)
    rows.add(syrup,color,vec(0,0,0),vec(1,1,1),new T.Euler())
    syrup.dispose()
  }
  rows.mesh(g,mat(0xffffff,.265))
}

function crumbs(g:T.Group,r:number,height:Height,kind:'chips'|'nuts'|'dust',detail:boolean) {
  const bits = new Details(), rng = random(427)
  const geo = kind==='chips' ? new T.CylinderGeometry(.28,1,1.55,7) : new T.DodecahedronGeometry(1)
  const dust = kind==='dust', nuts = kind==='nuts'
  const n = (dust ? 132 : nuts ? 46 : 24) * (detail ? 1 : .58)
  for (let i=0;i<n;i++) {
    const phi = rng()*tau
    const length = Math.sqrt(rng())*r*(dust ? .61 : .75)
    const x = length*Math.sin(phi), z = length*Math.cos(phi)
    const a = dust ? .23+.98*rng()**2 : nuts ? .8+1.77*rng() : 1.56+1.73*rng()
    const color = nuts ? [0xe3b576,0xb9702f,0x99531d] : [0x341409,0x602919,0x4f1a09]
    const size = vec(a*(.8+rng()*.44),a*(dust ? .48 : .87),a*(.52+rng()*.57))
    const position = vec(x,height(x,z)+a*.37,z)
    bits.add(geo,color[i%3],position,size,new T.Euler(rng(),rng()*5,rng()*.93))
  }
  geo.dispose()
  bits.mesh(g,mat(0xffffff,nuts ? .67 : .44))
}

/** Syrups, whipped cream and loose toppings use the moving surface as their origin. */
export function finishDrink(surface:T.Group, p:ProductDesign, r:number, rise:number, detail:boolean) {
  const finish = group(surface)
  finish.name = 'recipe-finish'
  const top = p.topping
  const ice = p.temp==='iced' && !['smoothie','frappe'].includes(p.base)
  const cream = top==='cream'
  const whippedMilk = !top && (p.base==='cocoa' || p.base==='frappe')
  const cocoa = ['mocha','cocoa'].includes(p.base) || p.flavor==='chocolate'
  let height:Height = (x,z) => rise * Math.max(0,1-(x*x+z*z)/(r*r))**.63
  if (ice && top) {
    // Toppings rest on the floating top row of cubes.
    finish.position.y = top==='foam' ? 0 : cream ? 3.2 : 7.3
  }
  if (cream || whippedMilk) {
    height = whip(finish,r*(cream ? .938 : .81),detail,cream ? 0xfff8e7 : 0xffecd3)
  }
  if (top==='drizzle' || top==='glaze' || cocoa && cream || p.base==='frappe' && whippedMilk) {
    const color = top==='glaze' ? 0xfff8ef : top==='drizzle' ? 0xa64507 : cocoa ? 0x421706 : 0xac5816
    drizzle(finish,r*(whippedMilk ? .81 : .96),height,color,detail)
  }
  if (top==='chips' || top==='nuts') crumbs(finish,r,height,top,detail)
  else if ((cream || whippedMilk) && (cocoa || p.base==='frappe')) crumbs(finish,r,height,'dust',detail)
  return finish
}
