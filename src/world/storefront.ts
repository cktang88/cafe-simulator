import type {OnPrint} from './liveSigns'
import * as T from 'three'
import type {Game} from '../sim'
import {ball,batch,box,cyl,group,mat,pbr,plane,rod,shade,type Point} from './build'
import type {Palette} from './interior'
import {StreetMesh} from './streetMesh'
import {printSigns} from './storefrontSigns'
import {upperStoreys} from './storefrontUpper'
import {plantings} from './storefrontGarden'

type Signs=ReturnType<typeof printSigns>
type Pigment=number|T.Color
const half=Math.PI/2,pi=Math.PI
const frontZ=-8.25,sideX=5.25,sideZ=-1.85

// The two local frames face out. A positive depth always projects
// toward the pedestrian, including on the return around the corner.
class Joinery {
  private paint=new StreetMesh()
  private wood=new StreetMesh(1.69)
  private metal=new StreetMesh()
  private stone=new StreetMesh(1.8)
  private canvas=new StreetMesh(.84)
  private glass=new StreetMesh()
  private dark:T.Color
  private timber:T.Color
  private trim:T.Color
  private gold:T.Color
  private iron:T.Color
  private panel:T.Color
  private lintel:T.Color

  constructor(private m:Palette) {
    const d=m.design
    this.dark=new T.Color(d.panels)
    this.iron=new T.Color(d.iron)
    this.gold=new T.Color(d.metal)
    this.timber=new T.Color(d.wood)
    this.trim=new T.Color(d.trim)
    this.panel=this.dark.clone().lerp(this.trim,.174)
    this.lintel=new T.Color(d.ceramic)
  }

  frame(x:number,z:number,yaw:number){
    for(const b of [this.paint,this.wood,this.metal,this.stone,this.canvas,this.glass])b.frame(x,z,yaw)
  }

  cornice(width:number){
    const b=this.paint
    // A dark fascia below a projecting cap. Narrow reveals cast real
    // shadows in the lettering and along the upper edge of the shop.
    b.box(this.dark,0,3.999,.065,width,.687,.13)
    b.box(this.panel,0,3.698,.117,width,.063,.122)
    b.box(this.panel,0,4.313,.117,width,.063,.122)
    for(const y of [3.742,4.265])this.metal.box(this.gold,0,y,.138,width,.012,.016)
    b.box(this.panel,0,4.374,.089,width+.075,.078,.269)
    this.stone.box(this.lintel,0,4.469,.114,width+.139,.114,.332)
    b.box(this.iron,0,4.535,.091,width+.16,.028,.366)
    for(const side of [-1,1]){
      const x=side*(width*.5-.18)
      b.box(this.panel,x,4.004,.153,.174,.53,.089)
      this.metal.box(this.gold,x,4.004,.205,.027,.29,.023)
    }
  }

  pier(x:number,w:number) {
    const b=this.paint
    b.box(this.dark,x,1.841,.042,w,3.683,.084)
    b.box(this.panel,x,1.96,.082,w-.082,3.142,.068)
    for(const side of [-1,1]){
      b.box(this.dark,x+side*(w*.5-.07),1.932,.116,.032,3.138,.029)
    }
    for(const [y,h,depth] of [[.29,.16,.162],[.403,.059,.178],[3.531,.088,.15],[3.616,.084,.178]])
      b.box(this.panel,x,y,depth*.5,w+.017,h,depth)
    this.stone.box(this.lintel,x,.097,.084,w+.084,.228,.168)
    this.metal.face(this.gold,x,.438,.15,w,.012)
  }

  private arch(x:number,r:number,base:number,rise:number) {
    const b=this.paint
    const arc=(t:number,k:number,z:number):Point=>[x+(r+k)*Math.cos(t),base+(rise+k)*Math.sin(t),z]
    const count=28
    for(let i=0;i<count;i++){
      const l=pi*i/count,n=pi*(i+1)/count
      // This profile follows the elliptical opening cut into the interior
      // plaster. Small offsets preserve the same aperture at every arc.
      const strip=(mesh:StreetMesh,color:Pigment,left:number,right:number,z:number)=>
        mesh.quad(color,arc(l,left,z),arc(l,right,z),arc(n,right,z),arc(n,left,z))
      strip(b,this.trim,-.012,.105,.093)
      strip(this.metal,this.gold,.062,.076,.096)
      b.quad(this.dark,arc(l,-.012,0),arc(l,-.012,.093),arc(n,-.012,.093),arc(n,-.012,0))
      b.quad(this.panel,arc(l,.105,.093),arc(l,.105,0),arc(n,.105,0),arc(n,.105,.093))
    }
  }

  opening(x:number,width:number,door=false) {
    const d=this.m.design
    const r=width*.5-.04,rise=(door?.734:r)*Math.max(.06,d.windowArc/100)
    const base=door ? 2.892 : 3.64-rise
    const low=door ? .013 : .678
    this.arch(x,r,base,rise)
    // The existing pane faces into the café. The outer face catches the
    // sky only when viewed from the sidewalk. Door leaves swing separately.
    const edge=(i:number):Point=>{
      const t=i*pi/20
      return [x-r*Math.cos(t),base+rise*Math.sin(t),.001]
    }
    for(let i=0;i<20;i++) {
      const a=edge(i),b=edge(i+1)
      const foot=base-.012
      this.glass.quad(0xdce9ed,[a[0],foot,.001],[b[0],foot,.001],b,a)
    }
    if(!door)this.glass.face(0xe0e9de,x,(base+low-.012)*.5,.001,r*2,base-low-.012,.41,1)
    for(const s of [-1,1]){
      const px=x+s*(r+.046)
      this.wood.box(this.trim,px,(base+low)*.5,.046,.117,base-low,.092)
      this.metal.face(this.gold,x+s*(r+.069),(base+low)*.5,.096,.013,base-low)
      this.paint.box(this.panel,px,base,.058,.151,.081,.116)
    }
    if(door){
      this.stone.box(this.lintel,x,-.002,.122,width+.151,.037,.244)
      this.metal.floor(this.gold,x,.018,.217,width-.067,.027)
      return
    }
    this.paint.box(this.dark,x,.329,.041,width+.069,.684,.082)
    const w=width/3
    for(let i=-1;i<=1;i++){
      const px=x+i*w
      this.paint.box(this.panel,px,.34,.093,w-.061,.391,.039)
      this.paint.face(this.dark,px,.34,.117,w-.106,.344)
    }
    this.stone.box(this.lintel,x,.054,.086,width+.097,.137,.172)
    this.wood.box(this.trim,x,.639,.095,width+.164,.118,.19)
    this.wood.box(this.timber,x,.716,.13,width+.211,.045,.26)
  }

  awning(x:number,w:number) {
    const d=this.m.design
    if(d.awning==='none')return
    const main=new T.Color(d.accent),light=new T.Color(d.paper)
    const n=15,fold=w/n
    const z0=.108,depth=.831,high=3.692,low=3.392
    const point=(u:number,t:number):Point=>[u,high+(low-high)*t-.052*Math.sin(pi*t),z0+(depth-z0)*t]
    for(let k=0;k<n;k++){
      const l=x-w*.5+fold*k
      const color=d.awning==='stripe' && k%2 ? light : main
      for(let i=0;i<3;i++){
        const a=i/3,b=(i+1)/3
        this.canvas.quad(color,point(l,b),point(l+fold,b),point(l+fold,a),point(l,a),1-.094*i,.93-.094*i)
      }
      const segments=d.awning==='stripe'?5:1
      const edge=(t:number):Point=>[l+t*fold,low-.094-.038*Math.sin(t*pi),depth]
      for(let j=0;j<segments;j++){
        const a=j/segments,b=(j+1)/segments
        this.canvas.quad(color,edge(a),edge(b),point(l+b*fold,1),point(l+a*fold,1),.72,1.05)
      }
    }
    this.metal.rod(this.iron,[x-w*.5,low-.012,depth-.029],[x+w*.5,low-.012,depth-.029],.017)
    for(const side of [-1,1]){
      const u=x+(w*.5-.048)*side
      this.metal.rod(this.iron,[u,2.733,.042],[u,low,depth-.05],.018)
      this.metal.rod(this.iron,[u,3.59,.109],[u,low,depth-.05],.014)
      this.metal.box(this.gold,u,2.733,.093,.066,.129,.061)
    }
  }

  finish(g:T.Group){
    const d=this.m.design
    this.paint.draw(g,'shop enamel',mat(0xffffff,.52))
    const metal=mat(0xffffff,this.m.brass.roughness,.61)
    this.metal.draw(g,'shop fittings',metal)
    const name=d.timber==='walnut'?'walnut':d.timber==='pine'?'timber':'oak'
    const wood=d.timber==='paint'?mat(0xffffff,.5):pbr(name,0xffffff,1,1,.23,.69)
    if(d.timber!=='paint')wood.color.setRGB(2.1,2.84,3.27)
    this.wood.draw(g,'window trim',wood)
    const stone=pbr('marble',0xffffff,1,1,.22,.69)
    stone.color.setRGB(1.77,2.29,3.51)
    this.stone.draw(g,'sills and lintels',stone)
    const pane=mat(0xffffff,.122,.34)
    pane.transparent=true
    pane.opacity=.099
    pane.depthWrite=false
    pane.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 view=normalize(vViewPosition);
        float fresnel=pow(1.-abs(dot(view,normal)),4.);
        vec3 reflected=inverseTransformDirection(reflect(-view,normal),viewMatrix);
        outgoingLight+=vec3(.57,.68,.74)*smoothstep(-.12,.49,reflected.y);
        diffuseColor.a*=1.+4.*fresnel;
        #include <opaque_fragment>
      `)
    }
    this.glass.draw(g,'exterior glass',pane)
    if(d.awning!=='none'){
      const linen=pbr('linen',0xffffff,1,1,.43,.92)
      linen.color.setRGB(3.11,2.31,1.61)
      linen.side=T.DoubleSide
      this.canvas.draw(g,'cloth canopies',linen,true)
    }
  }
}

function aBoard(parent:T.Group,m:Palette,signs:Signs) {
  const board=group(parent,2.063,0,.626,-.38)
  shade(board,0,-.013,0,1.22,.81,.55,.39)
  for(const side of [-1,1]){
    const leaf=group(board,0,.51,side*.124,side===1?0:pi)
    leaf.rotation.order='YXZ';leaf.rotation.x=-.219
    box(leaf,m.wood,0,.046,0,.61,.913,.034)
    for(const edge of [-1,1]){
      box(leaf,m.trim,.311*edge,0,0,.052,1.074,.061,.0025)
      box(leaf,m.brass,edge*.311,-.505,0,.053,.063,.067)
      for(const y of [-.389,.479])ball(leaf,m.brass,.31*edge,y,.03,.007,8)
    }
    for(const y of [-.39,.483])box(leaf,m.trim,0,y,0,.583,.049,.059,.002)
    plane(leaf,signs.board,0,.049,.019,.552,.824)
    rod(board,m.brass,[side*.319,.344,-.182],[side*.319,.344,.182],.008)
  }
  rod(board,m.brass,[-.346,1.027,0],[.346,1.027,0],.021,.021,12)
  for(const side of [-1,1]){
    rod(board,m.brass,[side*.148,1.027,0],[side*.262,1.027,0],.029,.029,12)
    ball(board,m.brass,side*.348,1.027,0,.022,10)
  }
}

function blade(parent:T.Group,m:Palette,signs:Signs) {
  const bracket=group(parent,-1.392,3.009,.515)
  box(bracket,m.iron,0,.302,-.378,.118,.429,.049)
  rod(bracket,m.iron,[0,.49,-.366],[0,.49,.374],.027,.027,8)
  rod(bracket,m.iron,[0,.158,-.368],[0,.488,-.129],.018)
  const plate=group(bracket,0,0,0,-.315)
  for(const z of [-.167,.167])rod(bracket,m.brass,[0,.48,z],[-.31*z,.269,z*.95],.013)
  cyl(plate,m.brass,0,0,0,.341,.083,.341,48).rotation.z=half
  cyl(plate,mat(signs.ground,.621),0,0,0,.312,.093,.312,48).rotation.z=half
  for(const side of [-1,1]){
    plane(plate,signs.blade,.05*side,0,0,.612,.612,0,half*side)
  }
}

function sconce(parent:T.Group,m:Palette,x:number) {
  const a=group(parent,x,2.276,.127)
  box(a,m.iron,0,0,0,.112,.289,.048)
  for(const y of [.101,-.101])ball(a,m.brass,0,y,.032,.013,8)
  rod(a,m.brass,[0,.033,.021],[0,.033,.247],.018)
  rod(a,m.iron,[0,-.095,.021],[0,.032,.18],.013)
  cyl(a,m.brass,0,.014,.244,.039,.085,.028,12)
  cyl(a,m.iron,0,-.041,.244,.093,.039,.035,18)
  ball(a,m.lamp,0,-.115,.244,.094,18).scale.y=1.31
  cyl(a,m.brass,0,-.23,.244,.027,.043,.052,12)
}

export function storefront(m:Palette,game:Game,watch?:OnPrint):T.Group {
  const g=new T.Group(),joinery=new Joinery(m)
  const signage=new T.Group(),signs=printSigns(game,m.design,watch)
  const front=group(signage,0,0,frontZ,pi)
  joinery.frame(0,frontZ,pi)
  joinery.cornice(10.54)
  joinery.opening(0,2.1,true)
  for(const side of [-1,1]){
    joinery.pier(side*1.38,.429)
    sconce(front,m,side*1.38)
    if(m.design.foliage!=='none')shade(front,side*1.378,-.013,.426,.82,.79,.61,.43)
    joinery.pier(side*4.714,1.058)
    joinery.opening(side*2.9,2.4)
    joinery.awning(side*2.9,2.689)
    plane(front,signs.decal,side*2.9,1.831,-.181,.511,.511)
  }
  plane(front,signs.fascia,0,4.007,.149,6.029,.565)
  aBoard(front,m,signs)
  blade(front,m,signs)

  const flank=group(signage,sideX,0,sideZ,half)
  joinery.frame(sideX,sideZ,half)
  joinery.cornice(12.84)
  for(let i=0;i<4;i++)joinery.opening(4.64-i*3.08,2.54)
  for(let i=0;i<5;i++)joinery.pier(6.178-i*3.08,.389)
  plane(flank,signs.fascia,0,4.007,.149,6.029,.565)
  joinery.finish(g)
  upperStoreys(g,m.design)
  plantings(g,m.design)
  g.add(batch(signage))
  g.traverse(o=>{
    o.userData.noBake=true
    if(o instanceof T.Mesh && (o.material.alphaTest>0||o.material===m.lamp))o.castShadow=false
  })
  return g
}
