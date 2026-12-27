import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {preferenceRoll} from '../sim/common'

// Frame fronts sit just beyond the brow and curve back to the temple.
// Distances from the eye centre to the bridge in the original GLBs (mm).
const bridge=[21,27,26,27,27,23,30,31,28,28,28,24,28,28,24,27]
const ear=[76,71,73,71,80,84,81,82,75,74,79,80,74,79,74,79]

export function eyewear(root:T.Group,id:number,identity:string,member:number){
  const use=preferenceRoll(identity,749+member*313)
  // A few visitors keep the reading glasses from the source rig.
  const readers=root.getObjectByName('actor_glasses')
  if(readers)readers.visible=use>=.29&&use<.62
  if(use>=.29)return
  const eyes=root.getObjectByName('actor_eyes') as T.SkinnedMesh|undefined
  if(!eyes)return
  const anchor=eyes.skeleton.bones.findIndex(b=>b.name==='Head')
  const head=eyes.skeleton.bones[anchor]
  if(!head)return
  const centre=eyes.geometry.boundingBox!.getCenter(new T.Vector3())
  const wide=eyes.geometry.boundingBox!.max.x>.048,offset=wide?33:31
  const style=preferenceRoll(identity,751+member*313)
  const wire=style<.31,round=style<.57
  const radius=wire?.8:style>.83?1.79:1.31
  const dx=wide?24.5:23,dy=round?20:17.5
  const bow=(x:number)=>bridge[id]-.0022*(x*x-100)
  const p=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
  const parts:T.BufferGeometry[]=[]
  const panes:T.Vector3[]=[],indices:number[]=[]
  function tube(points:T.Vector3[],segments:number,size:number,loop=false){
    const arc=new T.CatmullRomCurve3(points,loop)
    parts.push(new T.TubeGeometry(arc,segments,size,5,loop))
  }
  for(const s of [-1,1]){
    const base=panes.length
    panes.push(p(s*offset,-2,bow(offset)+2.43))
    const outline=[]
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16
      const edge=(x:number)=>round?x:Math.sign(x)*Math.abs(x)**.675
      const x=s*(offset+dx*edge(Math.cos(a)))
      const y=dy*edge(Math.sin(a))-2
      outline.push(p(x,y,bow(x)+.094*y))
      panes.push(p(x,y,bow(x)+.094*y-.3))
      const j=base+i+1,k=base+(i+1)%32+1
      indices.push(base,s>0?j:k,s>0?k:j)
    }
    tube(outline,32,radius,true)
    const side=(x:number,y:number,z:number)=>p(s*x,y,z)
    const temple=ear[id]
    tube([side(offset+dx-1,5,bow(offset+dx)),side(offset+dx+5,5,bow(offset+dx+5)),
      side(temple-8,5,-8),side(temple,5,-51),side(temple,6,-76),
      side(temple-4,-4,-96),side(temple-6,-14,-101)],16,radius*.88)
    // Pad arms turn inwards to meet the sides of the nose.
    tube([side(offset-dx,0,bridge[id]),side(6,-2,bridge[id]-4),
      side(6,-7,bridge[id]-7)],4,radius*.86)
  }
  const x=offset-dx+.64
  tube([p(-x,3,bow(x)),p(0,5,bridge[id]+1.1),p(x,3,bow(x))],8,radius*.95)
  const geometry=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  geometry.scale(.001,.001,.001).translate(centre.x,centre.y,centre.z)
  geometry.applyMatrix4(eyes.skeleton.boneInverses[anchor])
  const material=new T.MeshStandardMaterial({
    color:wire?0xb49b7a:round?0x663d26:style>.83?0x272425:0x573825,
    metalness:wire?.74:.17,roughness:wire?.26:.268,
  })
  const frame=new T.Mesh(geometry,material)
  frame.name='spectacles'
  frame.receiveShadow=true
  head.add(frame)
  const glass=new T.BufferGeometry().setFromPoints(panes).setIndex(indices)
  glass.computeVertexNormals()
  glass.scale(.001,.001,.001).translate(centre.x,centre.y,centre.z)
  glass.applyMatrix4(eyes.skeleton.boneInverses[anchor])
  const pane=new T.MeshStandardMaterial({color:0xa3b7c6,roughness:.148,
    transparent:true,metalness:.46,opacity:.064,depthWrite:false})
  pane.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // The coating picks up a desaturated reflection across one side
      // as the lens turns. Leave the view through its centre clear.
      vec3 reflected=reflect(-normalize(vViewPosition),normal);
      float window=reflected.x-.22*reflected.y;
      float edge=max(.041,fwidth(window));
      float pane=1.-smoothstep(.067,.158+edge,abs(window-.36));
      pane+=.54*(1.-smoothstep(.014,.073+edge,abs(window-.59)));
      float coat=pane*smoothstep(.35,.72,reflected.z)*smoothstep(-.28,.32,reflected.y);
      outgoingLight+=vec3(.147,.226,.278)*coat;
      diffuseColor.a+=.116*coat;
      #include <opaque_fragment>
    `)
  }
  const lenses=new T.Mesh(glass,pane)
  frame.add(lenses)
}
