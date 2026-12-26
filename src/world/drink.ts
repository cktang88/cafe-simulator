import * as T from 'three'
import type {ProductDesign} from '../sim'
import {group, mat, shape} from './build'
import {surfaceMap} from './drinkFoam'
import {finishDrink} from './drinkFinish'
import {fruitAndSpice, hasLemon} from './drinkFruit'
import {chilled} from './drinkIce'
import {drinkBlend, hex, liquidMap, type Blend} from './drinkLiquid'
import {makeVessel, vessel, type Vessel} from './drinkware'

type State = {
  surface:number
  animate:(fraction:number,finish:boolean,time:number) => number
}
const drinks = new WeakMap<T.Group,State>()

function fillColumn(parent:T.Group, cup:Vessel, p:ProductDesign, blend:Blend, detail:boolean, tonic:boolean) {
  const m = mat(0xffffff,blend.blended ? .64 : .254)
  m.map = liquidMap(p,blend,detail)
  m.opacity = blend.opacity
  m.transparent = m.opacity < 1
  if(blend.tea&&blend.opacity<.6)m.depthWrite=false
  m.onBeforeCompile = shader => {
    shader.uniforms.tonic={value:tonic}
    shader.fragmentShader = 'uniform bool tonic;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
      float depth = abs(dot(normalize(vViewPosition),normal));
      float grazing = pow(1.-depth,1.3);
      vec3 absorb = pow(max(vec3(.001),diffuseColor.rgb),vec3(.76 + .38*depth));
      vec3 glow = absorb * (1.05 + .42*grazing) * (1.-.16*depth);
      outgoingLight = mix(outgoingLight,glow,.42);
      float deep = diffuseColor.a < .60 ? diffuseColor.a + .21 : .975;
      diffuseColor.a = mix(deep,diffuseColor.a,smoothstep(.40,.88,vMapUv.y));
      if(tonic){
        // Light passes through the soda. The suspended green powder
        // blocks it locally, leaving the lighter eddies translucent.
        float powder=1.-smoothstep(.12,.60,diffuseColor.r);
        float foot=1.-smoothstep(.0,.18,vMapUv.y);
        diffuseColor.a=mix(.32+.28*grazing+.11*foot,.87,powder);
      }
      #include <opaque_fragment>
    `)
  }
  const n = detail ? 88 : 36
  const count = cup.facets ? 14 : cup.handled ? 10 : 2
  const geometry = new T.CylinderGeometry(cup.radius(1),cup.radius(0),cup.level-cup.floor,n,count,true)
  const column = shape(parent,geometry,m)
  column.renderOrder = 2
  column.name = 'liquid-column'
  if(blend.tea&&blend.opacity<.6){
    // Color the light passing through the bottom of the infusion. A
    // transparent tube alone exposes a bare, gray disk at the foot.
    const base=mat(hex(blend.low),.48)
    base.transparent=true
    base.opacity=.73
    const disk=shape(parent,new T.CircleGeometry(cup.radius(0)-.16,n),base,0,cup.floor+.1,0)
    disk.rotation.x=-Math.PI/2
    disk.renderOrder=1
  }
  const positions = geometry.getAttribute('position')
  const angles = Float32Array.from({length:n+1},(_,i)=>i*2*Math.PI/n)
  const xs = angles.map(Math.sin), zs = angles.map(Math.cos)
  const ribs = angles.map(a=>Math.cos(a*cup.facets))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0,cup.level/2,0),cup.rim)
  return (height:number) => {
    for (let j=0;j<=count;j++) {
      const y = cup.floor + (height-cup.floor)*(1-j/count)
      const radius = cup.radius((y-cup.floor)/(cup.rim-cup.floor))-.21
      const flute = cup.facets ? .83*(1-T.MathUtils.smoothstep(y,50,65)) : 0
      for (let i=0;i<=n;i++) {
        const r = radius + flute*ribs[i]
        positions.setXYZ(j*(n+1)+i,r*xs[i],y,r*zs[i])
      }
    }
    positions.needsUpdate = true
    geometry.boundingBox = null
  }
}

function pool(parent:T.Group, p:ProductDesign, blend:Blend, detail:boolean,
              radius:number, finish:boolean, rise:number) {
  const profile:T.Vector2[] = []
  const segments = detail ? 26 : 10
  for (let i=0;i<=segments;i++) {
    const t = 1-i/segments
    const meniscus = .82 * Math.exp(-39*(1-t))
    const foam = rise * (1-t*t)**.63
    profile.push(new T.Vector2(t*radius,meniscus+foam))
  }
  const geom = new T.LatheGeometry(profile,detail ? 88 : 36)
  const uv = geom.getAttribute('uv'), pos = geom.getAttribute('position')
  for (let i=0;i<uv.count;i++) {
    uv.setXY(i,.5+.5*pos.getX(i)/radius,.5-.5*pos.getZ(i)/radius)
  }
  const top = mat(0xffffff, rise ? .72 : blend.ice || blend.tea ? .164 : blend.milk ? .52 : .32)
  top.map = surfaceMap(p,blend,detail,finish)
  if (!top.map) top.color.set(hex(blend.top))
  top.envMapIntensity = .59
  top.opacity = blend.tea&&blend.opacity<.6 ? .68 : blend.ice ? .78 : 1
  top.transparent = top.opacity < 1
  const mesh = shape(parent,geom,top)
  mesh.renderOrder = 3
  mesh.name = finish ? 'milk-surface' : 'liquid-surface'
  return mesh
}

/** A finished recipe at table height. Keep this root when animating a pour. */
export function makeDrink(p:ProductDesign, detail = true, serving?:{counter?:boolean;takeaway?:boolean;separateIce?:boolean}) {
  const root = new T.Group()
  root.name = 'drink-'+p.base+'-'+p.temp
  const inside = group(root)
  inside.scale.setScalar(.001)
  const cup = vessel(p,serving?.takeaway), blend = drinkBlend(p,serving?.counter)
  const shell=group(inside)
  shell.name='serving-vessel'
  makeVessel(shell,cup,detail)
  const body = group(inside)
  const column = cup.clear ? fillColumn(body,cup,p,blend,detail,!!serving?.counter&&p.base==='matcha-tonic') : undefined
  const ice = p.temp==='iced' ? chilled(body,blend,cup,detail,p.base==='matcha-tonic',hasLemon(p),serving?.separateIce) : undefined
  const surface = group(body)
  const maxRadius = cup.radius((cup.level-cup.floor)/(cup.rim-cup.floor))
  const rise = p.topping==='foam' ? 10 : p.base==='cappuccino' ? 19 : 0
  const plain = pool(surface,p,blend,detail,maxRadius,false,0)
  const decorated = rise || (p.temp==='hot' && blend.milk)
    ? pool(surface,p,blend,detail,maxRadius,true,rise) : undefined
  const garnish = finishDrink(surface,p,maxRadius,rise,detail)
  const accent = fruitAndSpice(inside,garnish,p,maxRadius,rise,detail)
  let previous = -1
  const animate = (fraction:number,finish:boolean,time:number) => {
    const height = cup.floor + (cup.level-cup.floor)*fraction
    body.visible = fraction > .001
    if (previous !== fraction) {
      previous = fraction
      if (body.visible) column?.(height)
      const radius = cup.radius((height-cup.floor)/(cup.rim-cup.floor)) + (cup.clear ? -.06 : .46)
      surface.scale.x = surface.scale.z = radius/maxRadius
    }
    ice?.(fraction,time)
    const motion = fraction * (finish ? .0017 : .0056)
    surface.rotation.x = Math.sin(time*2.43)*motion
    surface.rotation.z = Math.sin(time*2.13)*motion
    surface.position.y = height
    garnish.visible = finish
    if (accent) accent.visible = finish && body.visible
    plain.visible = !decorated || !finish
    if (decorated) decorated.visible = finish
    return (height + (finish && body.visible ? rise : 0))*.001
  }
  drinks.set(root,{animate,surface:animate(1,true,0)})
  return root
}

/** Animate in place. Fill is a fraction of the final drink depth, from 0 to 1. */
export function updateDrink(root:T.Group, fill:number, finish:boolean, timeSeconds:number) {
  const drink = drinks.get(root)
  if (!drink) return
  drink.surface = drink.animate(T.MathUtils.clamp(fill,0,1),finish,timeSeconds)
}

/** Local Y of the center of the liquid or foam, in meters. */
export function drinkSurface(root:T.Group) {
  return drinks.get(root)?.surface ?? 0
}
