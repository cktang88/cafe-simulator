import * as T from 'three'
import type {Game} from '../sim'
import {printColors} from '../design/contrast'
import {stamp} from './brand'
import {counterMaterial} from './finishes'
import type {Palette} from './interior'
import {sign,type OnPrint} from './liveSigns'
import {waterPoint} from './places'
import {lettering} from './retailCards'
import {batch,box,cyl,glass,group,lathe,line,mat,plane,rod,shade} from './build'

// A separate landing beyond the pastry case. No cups are returned across
// the handoff, over clean glasses or into the cashier's work area.
export function waterStand(m:Palette,g:Game,watch?:OnPrint){
  const root=new T.Group()
  root.name='Water and dishes'
  root.position.set(...waterPoint)
  root.rotation.y=Math.PI
  const d=m.design
  box(root,m.iron,0,-.866,0,.831,.108,.49)
  box(root,m.panels,0,-.44,0,.894,.788,.58,.012)
  for(const side of [-1,1]){
    box(root,m.trim,.218*side,-.442,.293,.427,.757,.024,.006)
    box(root,m.wood,.218*side,-.442,.307,.366,.692,.011,.004)
    box(root,m.brass,.046*side,-.211,.32,.021,.081,.026,.005)
  }
  box(root,counterMaterial(d,.97,.66),0,-.024,0,.945,.048,.653,Math.min(.02,d.edge*.001))
  box(root,m.brass,0,-.056,.3,.89,.008,.012)
  shade(root,0,-.919,0,1.3,.79,.9,.75)

  // A lidded earthenware crock on a timber riser, with enough clearance
  // between spout and drip grate for the tall glass.
  const water=group(root,.271,0,-.042)
  const rim=m.brass
  for(const x of [-.104,.104])for(const z of [-.091,.091])box(water,m.wood,x,.073,z,.027,.146,.027,.004)
  box(water,m.trim,0,.145,0,.271,.023,.258,.009)
  const jar=lathe(water,m.ceramic,[[0,.157],[.108,.157],[.118,.165],[.126,.2],
    [.128,.358],[.123,.388],[.099,.418],[.093,.434],[.096,.444],[0,.444]],36)
  jar.name='Water crock'
  for(const [h,r] of [[.211,.1265],[.219,.1266],[.365,.1273],[.371,.1264]])
    lathe(water,m.accent,[[r,h],[r,h+.003]],36)
  lathe(water,m.wood,[[0,.444],[.103,.444],[.103,.452],[.096,.459],[.024,.466],[0,.466]],32)
  cyl(water,rim,0,.476,0,.016,.022,.019,17)
  rod(water,rim,[0,.201,.112],[0,.201,.136],.019,.018)
  rod(water,rim,[0,.201,.136],[0,.201,.18],.009,.009)
  cyl(water,rim,0,.195,.18,.011,.037,.012,14)
  cyl(water,m.iron,0,.22,.18,.006,.021,.006,12)
  box(water,m.iron,0,.231,.184,.042,.01,.022,.004)
  box(water,rim,0,.007,.197,.14,.014,.116,.006)
  for(let i=-4;i<=4;i++)box(water,m.iron,i*.014,.0145,.197,.009,.001,.09)
  shade(water,0,.0001,.074,.446,.641,.64)
  const clear=glass(.19)
  // Store clean tumblers upside down on a sanitary mat.
  box(root,m.accent,.069,.005,.042,.106,.009,.412,.004)
  for(let i=0;i<5;i++){
    const cup=group(root,.068,.01,.198-i*.079)
    lathe(cup,clear,[[0,.11],[.026,.11],[.029,.107],[.035,.002],
      [.034,0],[.032,0],[.026,.097],[.024,.1],[0,.1]].reverse(),20)
  }

  // The inlaid drainboard separates returned dishes from the clean side.
  const tray=group(root,-.231,0,.052)
  box(tray,m.iron,0,.013,0,.405,.025,.421,.008)
  for(const side of [-1,1]){
    box(tray,rim,side*.198,.035,0,.009,.047,.418,.004)
    box(tray,rim,0,.035,side*.205,.389,.047,.009,.004)
    line(tray,rim,[[.061,.052,side*.205],[.053,.079,side*.205],[-.053,.079,side*.205],[-.061,.052,side*.205]],.004,6,12)
  }
  const grate=mat(0xafa99d,.29,.65)
  for(let i=-10;i<=10;i++)box(tray,grate,0,.026,i*.019,.38,.005,.014)
  shade(tray,0,.0002,0,.59,.612,.77,.669)

  const card=sign(768,342,c=>{
    const self=g.house?.clearing==='return'
    const {ground,ink,accent}=printColors(d)
    c.fillStyle=ground;c.fillRect(0,0,768,342)
    c.strokeStyle=accent;c.lineWidth=3;c.strokeRect(12,12,744,318)
    stamp(c,g.brand,384,82,54,ground)
    c.textAlign='center'
    c.fillStyle=ink
    c.font='bold 76px '+lettering(d)
    c.fillText(self?'Return dishes':'Fresh water',384,216,688)
    c.font='500 36px "DM Sans Variable", sans-serif'
    c.fillText(self?'Please use the tray. Thank you!':'We’ll clear your table.',384,286,679)
  },watch)
  const notice=group(root,-.207,0,-.229)
  box(notice,m.trim,0,.012,0,.345,.024,.076,.005)
  box(notice,m.brass,0,.175,0,.382,.176,.012,.004)
  for(const dz of [-1,1])rod(notice,rim,[.135*dz,.019,0],[.135*dz,.11,0],.006)
  plane(notice,new T.MeshStandardMaterial({map:card,roughness:.84}),0,.175,.0063,.372,.166)
  batch(root)
  root.traverse(o=>o.userData.noBake=true)
  return root
}
