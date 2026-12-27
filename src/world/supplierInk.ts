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
export const keys=Object.keys(series)
export const cell=256

export function supplier(c:CanvasRenderingContext2D,id:string){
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
