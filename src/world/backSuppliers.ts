import {canPaint} from '../paint'
import * as T from 'three'
import { canvasTex } from './build'
import { surfaceGrid, type Shop, type V } from './backKit'

// Original wholesaler graphics. Keep each family consistent across the
// refrigerator, tins and dry goods with an independent colour per recipe.
const series:Record<string,[supplier:string,product:string,ink:string,paper:string,caption:string]>={
  milk:['Low Meadow','Whole','#274269','#fff6e8','FARM  MILK'],
  oat:['Field Days','Oat','#205247','#e7c880','BARISTA'],
  cream:['Low Meadow','Cream','#7e2c30','#fff3d7','HEAVY  CREAM'],
  cold:['Daybreak','Cold Brew','#fcebc8','#343731','CONCENTRATE'],
  chai:['Atelier Tea','Chai','#763118','#ffda86','MASALA'],
  tonic:['High Fell','Tonic','#204d4f','#eeeeda','SPARKLING'],
  syrup:['Orchard','Syrup','#4d2911','#ecd297','PURE  CANE'],
  beans:['Daybreak','House','#4f2b19','#f9dfae','ESPRESSO'],
  decaf:['Daybreak','Decaf','#fcedca','#694339','ESPRESSO'],
  tea:['Atelier Tea','Reserve','#284631','#eee3b0','WHOLE  LEAF'],
  matcha:['Atelier Tea','Matcha','#efebca','#324c2e','STONE  GROUND'],
}
const keys=Object.keys(series)
const cell=256,columns=4,rows=Math.ceil(keys.length/columns)

function supplier(c:CanvasRenderingContext2D,id:string){
  const [house,name,ink,paper,detail]=series[id]
  c.fillStyle=paper
  c.fillRect(0,0,cell,cell)
  c.fillStyle=c.strokeStyle=ink
  c.fillRect(0,0,cell,11)
  c.fillRect(0,245,cell,11)
  c.lineWidth=2.5
  c.strokeRect(8,17,240,222)
  c.textAlign='center'
  c.font='bold 21px "DM Sans Variable",sans-serif'
  c.fillText(house.toUpperCase(),128,51,186)
  // Pressed botanical sprigs on tea, low hills on farm and roast labels.
  c.save()
  c.translate(128,94)
  if(house==='Atelier Tea'||id==='syrup'){
    for(const side of [1,-1]){
      c.beginPath()
      c.ellipse(-side*21,1,21,7,side*.48,0,2*Math.PI)
      c.fill()
    }
    c.beginPath()
    c.ellipse(0,-8,8,17,.18,0,2*Math.PI)
    c.fill()
  }else{
    c.beginPath()
    c.arc(-3,-5,14,-Math.PI,.08)
    c.fill()
    for(let i=0;i<3;i++){
      c.beginPath()
      c.moveTo(-55,i*5+1)
      c.bezierCurveTo(-24,-11+i*4,10,10+i*6,55,i*4-2)
      c.stroke()
    }
  }
  c.restore()
  c.font='bold 53px Georgia,serif'
  c.fillText(name,128,168,193)
  c.font='bold 20px "DM Sans Variable",sans-serif'
  c.fillText(detail,128,208,181)
}

export function supplierSheet(){
  const map=!canPaint()?new T.Texture():
    canvasTex(columns*cell,rows*cell,c=>keys.forEach((id,i)=>{
      c.save()
      c.translate(i%columns*cell,Math.floor(i/columns)*cell)
      supplier(c,id)
      c.restore()
    }))
  const material=new T.MeshStandardMaterial({name:'supplier',map,roughness:.82,vertexColors:true})
  return material
}

/** Put the paper directly onto its package, inside the same counter that
 * hides empty facings. A missing bottle cannot leave its label floating. */
export function wrap(b:Shop,id:string,p:V,r:number,h:number,angle=0){
  const index=keys.indexOf(id)
  if(index<0)return
  const flat=id==='beans'
  const half=flat?0:1.16
  const shape=surfaceGrid(flat?6:12,flat?4:1,(u,v)=>{
    if(flat){
      const t=.211+.471*v
      const a=(u-.5)*1.245
      // Follow the creased gusset on a paper sack, including its pinch
      // below the folded top. The ink remains outside the front face.
      return [(u-.5)*.149+.008*t,(v-.5)*h,.066+.0035*t*Math.sin(7*a+33*t)-.0025*a*a]
    }
    const a=(u*2-1)*half
    return [r*Math.sin(a),(v-.5)*h,r*Math.cos(a)]
  },(u,v)=>{
    const shade=flat?.95+.04*Math.sin(21*u+5*v):.97
    return [shade,shade,shade]
  })
  const uv=shape.attributes.uv
  for(let i=0;i<uv.count;i++){
    const u=(index%columns+.007+.986*uv.getX(i))/columns
    const v=(rows-1-Math.floor(index/columns)+.007+.986*uv.getY(i))/rows
    uv.setXY(i,u,v)
  }
  b.add(shape,'supplier',p,angle)
}
