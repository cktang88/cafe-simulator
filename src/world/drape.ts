import * as T from 'three'

// Close the two deep vents of the long tunic. Find the two vertical seam
// edges in the neutral pose and copy their exact skin bindings. Use a
// narrow, uninterrupted piece from the front fabric island for each inset.
export function sidePanels(body:T.SkinnedMesh){
  const g=body.geometry,{position:p,normal:n}=g.attributes
  const panels:number[]=[]
  for(const side of [-1,1]){
    const edge=(y:number,z:number)=>{
      for(let i=0;i<p.count;i++){
        if(p.getX(i)*side<.19||n.getX(i)*side>-.5)continue
        if(Math.abs(p.getY(i)*1000-y)<1&&Math.abs(p.getZ(i)*1000-z)<1)return i
      }
      return -1
    }
    panels.push(edge(699,-17),edge(594,9),edge(619,-24),edge(489,27),edge(480,-33),
      edge(371,23),edge(359,-46))
  }
  if(panels.includes(-1))return
  for(const [key,source] of Object.entries(g.attributes)){
    const size=source.itemSize
    const Storage=source.array.constructor as new(length:number)=>T.TypedArray
    const out=new T.BufferAttribute(new Storage((p.count+panels.length)*size),size,source.normalized)
    out.array.set(source.array)
    for(let i=0;i<panels.length;i++){
      const j=p.count+i,slot=i%7,side=i<7?-1:1
      if(key==='uv'){
        const offset=slot===0?.12:slot%2?.106:.133
        out.setXY(j,.5+side*offset,.875+.33*(.699-p.getY(panels[i])))
      }else if(key==='normal')out.setXYZ(j,side,0,0)
      else if(key==='tangent')out.setXYZW(j,0,0,-side,-1)
      else for(let k=0;k<size;k++)out.setComponent(j,k,source.getComponent(panels[i],k))
    }
    g.setAttribute(key,out)
  }
  const faces=Array.from(g.index!.array)
  for(let side=0;side<2;side++){
    const first=p.count+side*7
    for(let i=0;i<5;i++){
      const a=first+i,reverse=i%2===side
      faces.push(a,a+(reverse?2:1),a+(reverse?1:2))
    }
  }
  g.setIndex(faces)
}
