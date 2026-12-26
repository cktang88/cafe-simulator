import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {random, vec} from './build'
import {Details} from './drinkDetails'
import {hex, type Blend} from './drinkLiquid'
import type {Vessel} from './drinkware'

const tau = 2*Math.PI

export function iceMaterial() {
  const m = new T.MeshPhysicalMaterial({
    roughness:.142, clearcoat:.88, clearcoatRoughness:.079, ior:1.31,
    specularIntensity:1.55, envMapIntensity:1.27,
  })
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 icePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n icePoint = position;')
    shader.fragmentShader = 'varying vec3 icePoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 iceView = normalize(vViewPosition);
      float glancing = pow(1.0-abs(dot(iceView,normal)),2.8);
      vec3 reflection = reflect(-iceView,normal);
      float key = 1.0-smoothstep(.012,.16,abs(reflection.x-.54));
      float line = 1.0-smoothstep(.024,.09,abs(reflection.x+.76));
      vec3 q = icePoint*.46;
      vec3 q2 = q + .9*sin(q.yzx + .7*sin(q.zxy));
      float fracture = sin(2.5*q2.x+q2.z)*sin(q2.y*1.4+q2.z)+.37*sin(6.*q2.z);
      float cracks = 1. - smoothstep(.018,.091,abs(fracture));
      float tint = .51+.23*fracture + .12*sin(q2.x+q2.z+q2.y);
      vec3 middle = diffuseColor.rgb*(tint+.14)+vec3(.064,.077,.084)*(.3*tint+cracks*.47);
      vec3 keyColor = vec3(.91,.96,1.);
      outgoingLight = .36*outgoingLight + middle + totalSpecular
        + keyColor*(glancing*.78 + .29*key + .21*line + .09*cracks);

      #include <opaque_fragment>
    `)
  }
  return m
}

// Edges melt sooner than the faces. Deform in local space before rotating
// each crystal, preserving the shared boundaries between adjacent faces.
export function crystalShape(detail:boolean) {
  const g = new RoundedBoxGeometry(1,1,1,detail ? 2 : 1,.148)
  const pos = g.getAttribute('position')
  const colors:number[] = []
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const warp = .028*Math.sin(6*x+3*y)*Math.cos(7*z+8*y)
    pos.setXYZ(i,x+.032*Math.cos(4*z+2*y),y+warp,z+warp*.79+.02*Math.cos(9*x))
    const tone = .78 + .21*Math.cos(12*x+9*y)*Math.sin(17*z+2*x) + .14*y
    colors.push(tone,tone,tone)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  // Blend flat and curved normals for fractured highlights.
  const old = g.getAttribute('normal').clone()
  g.computeVertexNormals()
  const n = g.getAttribute('normal')
  const a = vec(0,0,0), b = a.clone()
  for (let i=0;i<n.count;i++) {
    a.fromBufferAttribute(n,i).lerp(b.fromBufferAttribute(old,i),.65).normalize()
    n.setXYZ(i,a.x,a.y,a.z)
  }
  return g
}

function crystals(body:T.Group, blend:Blend, cup:Vessel, detail:boolean, lemon:boolean, light:boolean) {
  const rng = random(413 + hex(blend.high))
  const phase = rng()*tau
  const ice = new Details(), block = crystalShape(detail)
  const base = new T.Color(hex(blend.high))
  const water = new T.Color(0xe0f1ed)
  const layers = detail ? 4 : 2
  for (let layer=0;layer<layers;layer++) {
    const count = layer===0 ? 7 : 5
    for (let i=0;i<count;i++) {
      if (light && (i+layer)%2) continue
      const a = phase + layer*.52 + i*tau/(layer ? 5 : 6) + rng()*.16
      // Keep the front edge free for the lemon wheel.
      if (lemon && i!==6 && layer<2 && Math.cos(a-.428)>.794) continue
      const distance = i===6 ? 2 : 22.3 + rng() - layer*.78
      const y = .65 - 21.2*layer - rng()*5.7 + (i===6 ? 3.9 : 0)
      const k = 17.65 + rng()*2.75
      const angle = new T.Euler((rng()-.5)*1.23,a+.19-rng()*.69,(rng()-.5)*1.16,'YXZ')
      const tint = base.clone().lerp(water,(layer ? .019 : .072) * (.7 + rng()*.7))
      ice.add(block,tint,vec(distance*Math.sin(a),y,distance*Math.cos(a)),
        vec(k,k*(.85+.16*rng()),k*.91),angle)
    }
  }
  block.dispose()
  const mesh = ice.mesh(body,iceMaterial())
  mesh.castShadow = false
  mesh.name = 'floating-ice'
  const depth = 24*layers
  return (fraction:number,time:number) => {
    const h = (cup.level-cup.floor)*fraction
    const size = T.MathUtils.smoothstep(h,1,22)
    mesh.visible = h > 1
    mesh.position.y = cup.floor+h
    const width = size*(.79 + .21*fraction)
    mesh.scale.set(width,Math.min(size,h/depth),width)
    mesh.rotation.set(.021*Math.sin(time*1.52),.027*Math.sin(time*.78),.016*Math.sin(time*1.91))
  }
}

function condensation(g:T.Group, cup:Vessel, detail:boolean, carbonated:boolean, seed:number) {
  const drops = new Details(), rng = random(seed)
  const sphere = new T.SphereGeometry(1,detail ? 7 : 5,detail ? 5 : 3)
  const pos = sphere.getAttribute('position')
  const colors:number[] = []
  for (let j=0;j<pos.count;j++) {
    const y = pos.getY(j)
    const shade = .13 + .92*Math.max(0,-y) + .56*Math.max(0,y-.67)
    colors.push(shade,shade,shade)
  }
  sphere.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const count = (detail ? 353 : 56) * (carbonated ? 2 : 1)
  for (let i=0;i<count;i++) {
    const a = tau*rng()
    const t = .06 + .835*rng()**.66
    const inside = carbonated && i%2===0
    const radius = cup.radius(t) + (inside ? -.8 : 2.01)
    const h = cup.floor+(cup.rim-cup.floor)*t
    const r = .18 + rng()**3*(detail ? .94 : .84)
    const aspect = inside ? 1 : 1.05+rng()**3*.83
    drops.add(sphere,0xf6f9ff,vec(Math.sin(a)*radius,h,Math.cos(a)*radius),
      vec(r,r*aspect,r*.67),new T.Euler(-.07,a,rng()*.29-.14,'YXZ'))
  }
  sphere.dispose()
  const water = new T.MeshPhysicalMaterial({
    roughness:.085,clearcoat:1,clearcoatRoughness:.063,ior:1.33,
    transparent:true,opacity:.58,depthWrite:false,specularIntensity:2,
  })
  const dropsMesh = drops.mesh(g,water)
  dropsMesh.name = 'condensation'
  dropsMesh.renderOrder = 7
  return dropsMesh
}

export function chilled(body:T.Group, blend:Blend, cup:Vessel, detail:boolean, tonic:boolean, lemon:boolean, light=false) {
  const move = blend.ice ? crystals(body,blend,cup,detail,lemon,light) : undefined
  const beads = condensation(body,cup,detail,tonic,hex(blend.low))
  return (fraction:number,time:number) => {
    move?.(fraction,time)
    beads.visible = fraction > .42
  }
}
