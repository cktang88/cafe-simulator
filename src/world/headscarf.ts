import * as T from 'three'

// The scarf and face share one mesh and atlas. Mark the pieces that run
// over the crown or down across the shoulders, then follow each connected
// triangle to include the folds in front of the ears and under the chin.
export function wrapPanel(geometry:T.BufferGeometry){
  const position=geometry.getAttribute('position'),triangles=geometry.index?.array
  if(!triangles||!position)return
  const mask=new Uint8Array(position.count)
  for(let i=0;i<mask.length;i++){
    const y=position.getY(i)
    if(y<1.469||y>1.685||Math.abs(position.getX(i))>.074)mask[i]=255
  }
  let growth=true
  while(growth){
    growth=false
    for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
      const sum=mask[a]+mask[b]+mask[c]
      if(sum===0||sum===3*255)continue
      mask[a]=mask[b]=mask[c]=255
      growth=true
    }
  }
  geometry.setAttribute('clothPanel',new T.Uint8BufferAttribute(mask,1,true))
}

export function colorWrap(material:T.MeshStandardMaterial,color:T.Color){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-headscarf'
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.uniforms.wrapDye={value:color}
    shader.fragmentShader='uniform vec3 wrapDye;\n'+shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        diffuseColor.rgb*=mix(vec3(1.), wrapDye, panel);
      `)
  }
}

// Let the low corner fall closer to the spine. It originally stood up
// to five centimetres behind the torso in a seated, forward-leaning pose.
// Move both layers and the cloth fringe together in the rest pose.
export function drapeBack(g:T.BufferGeometry){
  const p=g.getAttribute('position'),smooth=T.MathUtils.smoothstep
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const low=1-smooth(y,1.045,1.242)
    const edge=smooth(-z,.08,.123)*(1-smooth(Math.abs(x),.238,.31))
    const shoulder=smooth(x,.077,.135)*(1-smooth(x,.143,.235))
    const sleeve=shoulder*(1-smooth(y,1.236,1.356))
    p.setZ(i,z+edge*(.014*low+.01*(1-smooth(y,1.22,1.314))+.035*sleeve))
  }
}

// On this source character the translucent strips around the shoulders
// are tassels woven into the shawl. A long strip inherited from the
// standing pose can extend 13 cm past the cloth as the sitter leans
// forward. Bind a short fringe to the hem instead. The separate face cards
// (including their eyelid shape keys) stay at the source positions.
export function trimFringe(cards:T.SkinnedMesh){
  const g=cards.geometry
  const {position:p,uv,skinIndex,skinWeight}=g.attributes
  const triangles=g.index!
  const anchor=(i:number)=>uv.getY(i)<.1||Math.abs(uv.getY(i)-.465)<.06
  const roots=new Map<number,number>()
  const length=new T.Vector3(),start=new T.Vector3()
  for(let i=0;i<triangles.count;i++){
    const a=triangles.getX(i),b=triangles.getX(i%3===2?i-2:i+1)
    if(p.getY(a)>1.48||p.getY(b)>1.48||anchor(a)===anchor(b))continue
    const root=anchor(a)?a:b,tip=root===b?a:b
    const other=roots.get(tip)
    const dist=(j:number)=>Math.abs(uv.getX(j)-uv.getX(tip))
    if(other===undefined||dist(root)<dist(other))roots.set(tip,root)
  }
  for(const [tip,root] of roots){
    start.fromBufferAttribute(p,root)
    length.fromBufferAttribute(p,tip).sub(start)
    length.setLength(.021).add(start)
    p.setXYZ(tip,length.x,length.y,length.z)
    for(const layer of [skinIndex,skinWeight]){
      layer.setXYZW(tip,layer.getX(root),layer.getY(root),layer.getZ(root),layer.getW(root))
    }
  }
}
