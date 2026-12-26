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
