import * as T from 'three'
import {box,ball,cyl,group,mat,plane,rod,canvasTex,shade} from './build'
import type {Palette} from './interior'

// Front of the raised-panel door shared by the two rooms off the service
// passage. Keep the kickplate above the tile and the closer clear of shelves.
export const serviceDoorPosition=[-4.814,1.35,2.661] as const

export function serviceDoor(parent:T.Group,m:Palette){
 const [x,,z]=serviceDoorPosition
 const door=group(parent,x,0,z,Math.PI/2)
 const panel=mat(0x32433b,.41),raised=mat(0x41554c,.45)
 const brass=m.brass, hinge=.512
 const screw=(x:number,y:number,z:number)=>cyl(door,m.silver,x,y,z,.004,.003,.004,8).rotation.x=Math.PI/2
 const closer=m.iron
 // The reveal returns through both the plaster and projecting wainscot.
 for(const side of [-1,1]){
   box(door,m.wood,side*.552,1.151,-.079,.089,2.298,.242,.004)
   box(door,m.trim,side*.542,1.14,.038,.116,2.276,.021,.005)
   box(door,m.wood,side*.575,1.145,.047,.016,2.293,.017,.005)
   box(door,brass,side*.506,1.112,.044,.009,2.218,.012)
   box(door,m.wood,side*.562,.084,.038,.12,.167,.052,.004)
 }
 box(door,m.wood,0,2.271,-.075,1.201,.101,.248,.008)
 box(door,m.trim,0,2.323,-.069,1.25,.034,.293,.005)
 box(door,m.wood,0,2.284,.048,1.15,.017,.017,.005)
 box(door,brass,0,.01,.017,1.01,.02,.165,.005)
 box(door,m.black,0,1.114,-.037,1.055,2.224,.091)
 box(door,panel,0,1.111,.005,.998,2.18,.036,.003)
 for(const sx of [-.206,.206])for(const y of [.562,1.622]){
   box(door,raised,sx,y,.024,.372,.827,.029,.013)
   box(door,panel,sx,y,.037,.329,.788,.014,.004)
   box(door,raised,sx,y,.042,.289,.753,.022,.01)
 }
 for(const y of [.248,1.18,2]){
   box(door,brass,-hinge+.035,y,.03,.063,.096,.006)
   cyl(door,brass,-hinge+.019,y,.048,.012,.113,.012,12)
 }
 box(door,brass,0,.115,.046,.952,.16,.022,.004)
 for(const x of [-.452,-.21,.21,.452])for(const y of [.058,.173])screw(x,y,.057)
 box(door,brass,.432,1.021,.032,.087,.31,.023,.007)
 for(const y of [.9,1.15])screw(.432,y,.044)
 cyl(door,m.black,.432,.966,.043,.012,.007,.012,14).rotation.x=Math.PI/2
 rod(door,brass,[.432,1.053,.039],[.432,1.053,.112],.03,.015,18)
 ball(door,brass,.432,1.053,.124,.046,24).scale.z=.76
 box(door,closer,-.278,2.094,.054,.312,.079,.059,.009)
 rod(door,closer,[-.278,2.098,.085],[-.057,2.203,.183],.01)
 rod(door,closer,[-.057,2.203,.183],[.041,2.244,.042],.011)
 const label=mat(0xffffff,.67)
 label.map=canvasTex(768,352,c=>{
    c.fillStyle='#162620';c.fillRect(0,0,768,352)
    c.strokeStyle='#b7a37d';c.lineWidth=3;c.strokeRect(16,16,736,320)
    c.textAlign='center';c.fillStyle='#f9ecd2';c.font='bold 80px Georgia, serif'
    c.fillText('Kitchen',384,120)
    c.fillText('& Stockroom',384,208)
    c.font='bold 34px sans-serif';c.fillStyle='#ecd4a3'
    c.fillText('S T A F F    O N L Y',384,287)
 })
 box(door,brass,0,1.523,.063,.43,.202,.026,.01)
 plane(door,label,0,1.523,.077,.418,.191)
 for(const sx of [-.186,.186])screw(sx,1.523,.078)
 shade(door,0,.002,.012,1.87,.493,.68,.55)
}
