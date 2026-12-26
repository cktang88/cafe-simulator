import * as T from 'three'
import {group,random,shape} from './build'
import {scoredLoaf} from './shelfBread'
import type {Stationery} from './shelfStationery'

// The bag is a folded sheet, open at the top. Creases converge on the cuff
// and the flat registration panel stays wide enough to show the shop stamp.
export function wrappedLoaves(g:T.Group,seed:number,crust:T.MeshStandardMaterial,kraft:T.Material,labels:Stationery){
  const r=random(seed*158)
  for(let j=-2;j<=2;j++){
    const t=group(g,j*.121,0,(r()-.5)*.092,(r()-.5)*.35)
    const loaf=scoredLoaf((seed+3+j)%3,true,.309+r()*.052,.05,seed+j,11)
    loaf.rotateY((r()-.5)*.47)
    loaf.computeBoundingBox()
    shape(t,loaf,crust,0,.004-loaf.boundingBox!.min.y)
    const panel=new T.PlaneGeometry(1,1,16,6)
    const p=panel.attributes.position
    const height=.173+.021*r()
    const square=(t:number)=>Math.sign(t)*Math.abs(t)**.47
    for(let i=0;i<p.count;i++){
      const angle=(p.getX(i)+.5)*Math.PI*2
      const row=Math.round((p.getY(i)+.5)*6)
      const y=[0,.021,.119,height-.028,height-.012,height,height-.014][row]
      const fold=[.88,.98,1,.97,1.03,1.05,1.11][row]
      const wrinkle=Math.sin(angle*7+row*1.3)*.0016
      const lip=row>3?.003*Math.sin(angle*3):0
      p.setXYZ(i,square(Math.sin(angle))*(.054*fold+wrinkle),y+lip,
        square(Math.cos(angle))*(.051*fold+wrinkle))
    }
    panel.computeVertexNormals()
    shape(t,panel,kraft)
    labels.print(t,'wheat',.079,true).position.set(0,.091,.053)
  }
}
