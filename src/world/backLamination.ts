import * as T from 'three'
import { Dough, grain, smooth, tau, tint } from './pastryKit'
import { patch } from './barGeometry'

// The dough is a 4.7 mm sheet. Integrating the strip area gives the outer
// radius of the spiral as the baker rolls it up. Only the dough under the
// hand curls. The remainder lies flat on the work surface.
export function lamination(k:Dough,spiral:boolean) {
  const length=spiral?185:176, thickness=spiral?6.1:4.7
  const core=spiral?4.1:3.8
  const tracks:{geometry:T.BufferGeometry; initial:Float32Array}[]=[]
  const flour=k.bake(spiral?0xe0b66e:0xffdd9d,.41)
  function sheet(
    a:number,b:number,
    coordinates:(u:number,v:number)=>[number,number,number],
    shade:number,
  ) {
    const geometry=patch(a,b,(u,v)=>{
      const [across,layer,t]=coordinates(u,v)
      const width=spiral?28:73-69*t
      return [across*width,layer*thickness,t*length]
    })
    k.add('sponge',geometry,(x,y,z)=>{
      const crumb=grain(x/3,z/4,9)
      const edge=spiral?smooth(Math.abs(x),26,28):smooth(Math.abs(x),71-69*z/length,73-69*z/length)
      const cinnamon=spiral && y>.1 ? .48+.13*Math.cos(z*.51)+.21*crumb:1
      const seam=spiral&&y>2.5?.31:1
      const cut=.77+.073*crumb
      return tint(flour,shade*(cinnamon+(cut*seam-cinnamon)*edge)*(1+.095*grain(x/7,y,z/12)))
    })
    tracks.push({geometry,initial:Float32Array.from(geometry.attributes.position.array)})
  }
  // Broad faces, two cut sides and the ends have separate edge normals.
  sheet(14,64,(u,v)=>[u*2-1,.5,v],1)
  sheet(14,64,(u,v)=>[1-u*2,-.5,v],.85)
  for(const sign of [-1,1]){
    sheet(64,spiral?4:2,(u,v)=>[sign,sign*(v-.5),u],.91)
    sheet(14,2,(u,v)=>[(1-2*u)*sign,v-.5,sign>0?1:0],.87)
  }

  function roll(progress:number) {
    // Finish a bun on its cut face. Make the last part of the gesture a
    // turn with a slight press, preserving dough volume as the spiral opens.
    const finish=spiral?smooth(progress,.76,1):0
    const angleZ=finish*Math.PI*.5
    const c=Math.cos(angleZ),s=Math.sin(angleZ)
    const squeeze=1-.41*finish,spread=1/Math.sqrt(squeeze)
    const travel=length*Math.min(1,progress/(spiral?.76:1))
    const outer=Math.sqrt(core*core+thickness*travel/Math.PI)
    const centre=outer+thickness*.5
    for(const {geometry,initial} of tracks){
      const p=geometry.attributes.position
      for(let i=0;i<p.count;i++){
        const x=initial[3*i],y=initial[3*i+1],d=initial[3*i+2]
        const arclength=Math.max(0,travel-d)
        const r=Math.sqrt(Math.max(0,outer*outer-thickness*arclength/Math.PI))
        const angle=tau*(outer-r)/thickness
        const tip=spiral?0:x*x*.00078*progress
        const wrinkle=grain(x/18,d/17,2)
        const z=length*.5-Math.max(travel,d)+(r-y)*Math.sin(angle)+travel*.5+tip
        // Away from a croissant's centre fewer wraps support the core.
        // Lower the tapered ends until their outer layer touches the bench.
        const wraps=spiral?outer:Math.sqrt(core*core+thickness*Math.min(travel,length*(73-Math.abs(x))/69)/Math.PI)
        const h=wraps-(r-y)*Math.cos(angle)+thickness*.5
        const bend=spiral?0:Math.sin(d*.037)*.74
        const across=x+wrinkle*.43+bend
        const up=Math.max(0,h+wrinkle*.65)
        if(finish>0){
          const seam=Math.max(0,1-4*y*y/(thickness*thickness))
          const crest=2.3*seam+1.39*grain(d/7,y/6,4)+3.9*(1-d/length)
          const u=across*squeeze+finish*crest*smooth(across,18,28)
          const bulge=1+finish*(.084*Math.cos(x*.121)+.052*wrinkle)
          const v=(up-centre)*spread*bulge
          const lift=28.5*squeeze*s+centre*spread*c
          p.setXYZ(i,u*c-v*s,Math.max(0,lift+u*s+v*c),z*spread*bulge)
        }else p.setXYZ(i,across,up,z)
      }
      p.needsUpdate=true
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    }
  }
  roll(0)
  return {roll,tracks}
}
