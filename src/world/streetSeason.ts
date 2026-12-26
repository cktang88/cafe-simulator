import * as T from 'three'
import {season} from '../sim/seasons'
import {random} from './build'
import {curbTrees,distant} from './streetTrees'

type Name=ReturnType<typeof season>['name']
const trees=[...curbTrees,...distant]
const shades=(...tints:number[])=>tints.map(tint=>new T.Color(tint))
const foliage={
  Spring:[
    shades(0xa7bb63,0x829849,0x6a8945,0xb1ba63),
    shades(0xa09951,0xb6ad5d,0x83a64d,0xd0ae65),
    shades(0x6b934e,0x658546,0x93aa54,0x89a64f),
  ],
  Summer:[
    shades(0x728649,0x536e37,0x809147,0x586934),
    shades(0x608049,0x3f6839,0x4d7935,0x93a751),
    shades(0x376738,0x375e3b,0x58804b,0x6d8b44),
  ],
}
const blossom=shades(0xeec0bc,0xba746b,0xfbdfd5,0xd89e94)
const litter={
  Spring:shades(0xd2a390,0xdeaea7,0xe2c0b5,0xaaa457),
  Summer:shades(0x6e743d,0x747f41,0x8c8446,0x8f864d),
  Winter:shades(0x79604a,0xad8750,0x634739,0x654f40),
}
type Geometry=T.BufferGeometry
const variants=new WeakMap<Geometry,Partial<Record<Name,Geometry>>>()

// One little group of four vertices per leaf. Reuse trunks, normals,
// texture coordinates and almost all positions. These variants are shared
// across rooms, never written into the studio or another running café.
function version(base:Geometry,name:Name,ground:boolean):Geometry {
  if(name==='Autumn')return base
  let choices=variants.get(base)
  if(!choices)variants.set(base,choices={Autumn:base})
  if(choices[name])return choices[name]!
  const mesh=new T.BufferGeometry()
  mesh.attributes={...base.attributes}
  const p=base.attributes.position,c=base.attributes.color as T.BufferAttribute
  const tint=new T.BufferAttribute(new Float32Array(c.count*3),3)
  const moved=name==='Spring'||ground?p.clone():undefined
  const indices:number[]=[]
  const rng=random(ground?187:743)
  let tree=0
  for(let i=0;i<p.count;i+=4){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const pavement=ground&&y<.025
    if(ground&&!pavement){
      for(let k=i;k<i+4;k++)tint.copyAt(k,c,k)
    }else{
      let best=Infinity
      if(!ground)for(let j=0;j<trees.length;j++){
        const [u,,v]=trees[j],dist=(x-u)**2+(z-v)**2
        if(dist<best){tree=j;best=dist}
      }
      // A few flowering cherries are mixed into the block. Group the
      // petals into sprays, with leaves left visible in the shade.
      const cherry=name==='Spring'&&[1,4,6,9].includes(tree)
      const bloom=cherry&&Math.sin(4.8*x-1.3*y+3.1*z)+.63*Math.cos(6.3*y+4*z)>-.36
      if(pavement&&rng()>(name==='Spring'?.42:name==='Winter'?.29:.14))continue
      if(!ground&&name==='Spring'&&!bloom&&rng()<.085)continue
      const palette=pavement?litter[name]:bloom?blossom:name==='Winter'?litter.Winter:
        foliage[name][tree%3]
      const pigment=palette[Math.floor(rng()*palette.length)]
      const scale=pavement?name==='Spring'?.61:.86:bloom?.63:.939
      // Preserve the original light gradient along the fold of each leaf.
      const light=(.71+.54*rng())*(.84+.22*Math.min(1,y/4))*(bloom?1.21:1)
      for(let k=i;k<i+4;k++){
        const value=light*c.getX(k)/Math.max(.012,c.getX(i+1))
        tint.setXYZ(k,pigment.r*value,pigment.g*value,pigment.b*value)
        if(moved)moved.setXYZ(k,x+(p.getX(k)-x)*scale,y+(p.getY(k)-y)*scale,z+(p.getZ(k)-z)*scale)
      }
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  if(moved)mesh.setAttribute('position',moved)
  mesh.setAttribute('color',tint)
  if(indices.length===base.index!.count)mesh.setIndex(base.index)
  else mesh.setIndex(indices)
  choices[name]=mesh
  return mesh
}

// Three seasons of leaves and the bare crowns all share the same twig
// structure. Winter does not submit any leaf triangles or cast their shadows.
const original=new WeakMap<T.Mesh,Geometry>()
export function streetSeason(block:T.Group,day:number){
  const name=season(day).name
  if(block.userData.season===name)return false
  block.userData.season=name
  for(const node of block.children){
    if(!(node instanceof T.Mesh))continue
    const ground=node.name==='pavement foliage'
    if(!ground&&node.name!=='street canopy')continue
    if(!original.has(node))original.set(node,node.geometry)
    if(!ground)node.visible=name!=='Winter'
    if(node.visible)node.geometry=version(original.get(node)!,name,ground)
  }
  return true
}
