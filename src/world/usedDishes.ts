import {canPaint} from '../paint'
import * as T from 'three'
import type {Game,TableReset} from '../sim'
import {designForPiece,resolveDesign} from '../sim/design'
import {ball,batch,box,cyl,dispose,glass,group,lathe,line,mat,random,rod,shade,shape} from './build'
import {tablePlace} from './tableware'
import {platePlace,waterPlace} from './placeSetting'
import type {Seat} from './seating'

// Leave a finished setting at the vacated place, never across a neighbour's
// part of the table. Its lifetime belongs to the reset, independent of the
// departing person, who may already be outside or absent after a reload.
export function usedSetting(g:Game,seat:Seat,r:TableReset,member:number){
  const root=new T.Group()
  root.name='clear-'+seat.id
  const item=g.decor.layout[seat.slot]!
  const seed=random(Math.floor(1073*r.from)+seat.slot*1024+member*3)
  const surface=(p:ReturnType<typeof tablePlace>,size:number)=>{
    const part=group(root,p.x,p.y+.0005,p.z,seat.yaw+(seed()-.52)*1.93)
    if(size&&canPaint())shade(part,0,0,0,size,size,.61)
    return part
  }
  const dish=tablePlace(item,seat)
  const temperature=member?r.others?.[member-1]??r.cups:r.cups
  const hasPlate=member<r.plates
  const crumbs=(object:T.Group,height:number)=>{
    const toast=mat(0xb77032,.8)
    for(let i=0;i<9;i++){
      const angle=seed()*Math.PI*2,rad=.016+seed()*.031
      const crumb=box(object,toast,Math.sin(angle)*rad,height+.0016,Math.cos(angle)*rad,.003+seed()*.005,.003,.002+seed()*.002)
      crumb.rotation.set(seed()*.23,angle,seed()*.35)
    }
  }
  if(r.returned){
    if(hasPlate)crumbs(surface(r.cups?platePlace(item,seat):dish,0),0)
    if(r.cups||r.water){
      const ring=mat(0x84653a,.31)
      Object.assign(ring,{transparent:true,opacity:.45,depthWrite:false})
      const damp=surface(r.cups?dish:waterPlace(item,seat),0)
      shape(damp,new T.RingGeometry(.029,.032,25,1,.37,5.32),ring,0,.0004).rotation.x=-Math.PI/2
    }
    return batch(root)
  }

  const style=designForPiece(resolveDesign(g.decor.theme,g.decor.design),g.decor.pieces?.[seat.slot])
  const glaze=mat(style.ceramic,.2)
  const pool=mat(0x75401d,.23)
  if(temperature==='hot'){
    const cup=surface(dish,.185)
    lathe(cup,glaze,[[0,0],[.038,0],[.077,.013],[.075,.016],[.038,.006],[0,.006]],24)
    lathe(cup,glaze,[[0,.006],[.027,.006],[.036,.016],[.044,.039],[.046,.073],[.045,.075],
      [.043,.075],[.041,.07],[.04,.04],[.034,.022],[.024,.016],[0,.016]],24)
    line(cup,glaze,[[-.044,.062,0],[-.063,.066,0],[-.072,.047,0],[-.062,.032,0],[-.04,.031,0]],.005,6,9)
    cyl(cup,pool,.002,.017,-.003,.021,.002,.024,19)
    // A broken crema line just inside the bowl, and a teaspoon left
    // balanced across the lip of the saucer.
    shape(cup,new T.LatheGeometry([new T.Vector2(.0401,.051),new T.Vector2(.0399,.046)],18,1.32,3.91),pool)
    const silver=mat(0xddd9c9,.23,.81)
    rod(cup,silver,[.055,.017,-.036],[.048,.018,.064],.002,.0037,8)
    ball(cup,silver,.057,.016,-.034,.011,10).scale.set(1,.28,1.43)
  }else if(temperature==='iced'){
    const cup=surface(dish,.133)
    lathe(cup,glass(.34),[[0,0],[.031,0],[.034,.006],[.042,.149],[.039,.149],[.03,.01],[0,.01]],20)
    cyl(cup,pool,0,.013,0,.03,.005,.03,19)
    const ice=mat(0xe7e2d6,.16)
    for(const s of [-1,1])box(cup,ice,.012*s,.024,s*.006,.019,.016,.018,.003).rotation.set(.08,s*.76,.07)
  }
  if(hasPlate){
    const plate=surface(r.cups?platePlace(item,seat):dish,.19)
    lathe(plate,glaze,[[0,0],[.049,0],[.077,.009],[.077,.013],[.061,.009],[.048,.006],[0,.006]],26)
    crumbs(plate,.006)
    const paper=mat(0xf5ead6,.9)
    // Crumpled corner of the pastry paper, tucked under one folded edge.
    const fold=group(plate,.014,.01,-.02,seed())
    for(const side of [-1,1])box(fold,paper,.011*side,.004,0,.026,.003,.043).rotation.set(.11,.08*side,-side*.44)
    box(fold,paper,-.004,.009,.019,.03,.003,.011).rotation.set(-.67,.11,.05)
  }
  if(r.water){
    const tumbler=surface(waterPlace(item,seat),.132)
    lathe(tumbler,glass(.34),[[0,0],[.027,0],[.03,.004],[.034,.11],[.0315,.11],[.026,.011],[0,.011]],18)
  }
  return batch(root)
}

export function dirtyTables(parent:T.Group,g:Game,seats:Seat[]){
  const places=new Map(seats.map(seat=>[seat.id,seat]))
  const visible=new Map<TableReset,T.Group>()
  function sync(){
    let changed=false
    for(const [reset,obj] of visible)if(!g.clearing?.includes(reset)){
      dispose(obj)
      visible.delete(reset)
      changed=true
    }
    for(const reset of g.clearing??[]){
      if(visible.has(reset))continue
      const obj=group(parent)
      reset.chairs.forEach((id,i)=>{
        const seat=places.get(id)
        if(seat)obj.add(usedSetting(g,seat,reset,i))
      })
      visible.set(reset,obj)
      changed=true
    }
    return changed
  }
  return {sync,dispose(){
    visible.forEach(obj=>dispose(obj))
    visible.clear()
  }}
}
