import { glazeColor } from './backDesign'
import { Shop, half, pi, surfaceGrid, type V, type Surface } from './backKit'

export const porcelain:Surface=['pottery',0xf6ded0]
export const clay:Surface=['crumb',0xc17d52]
export const bolt:Surface=['chrome',0x9d968c]
export const walnut:Surface=['beech',0xcb8f5b]

export function shelf(b:Shop, width:number, depth:number, bracket:Surface) {
  b.box([0,-.024,depth/2],[width,.048,depth],'beech',.004,0,[width*.63,depth*1.5])
  b.deck([0,.0005,depth/2],[width,depth],'beech',[width*.63,depth*1.5],[Math.ceil(width*15),5])
  for(const x of width>1.85?[-width*.44,0,width*.44]:[-width*.424,width*.424]) {
    b.box([x,-.15,.016],[.036,.274,.024],bracket,.005)
    b.box([x,-.059,depth*.443],[.034,.022,depth*.83],bracket)
    b.curve([[x,-.245,.027],[x,-.146,depth*.22],[x,-.091,depth*.49],[x,-.068,depth*.8]],.009,bracket,6,8)
    for(const y of [-.266,-.105]) b.cyl([x,y,.029],.008,.008,'iron',.008,8,[half,0,0])
  }
}

function glaze(b:Shop,mat:Surface):Surface{
  return Array.isArray(mat)&&mat[0]==='pottery'?['pottery',glazeColor(b.design,mat[1])]:mat
}

export function bowl(b:Shop, p:V, radius:number, mat:Surface, depth=.85, n=18) {
  // A rolled lip with enough wall thickness to catch light on the inside.
  b.turned(p,[[.435,.004],[.464,.053],[.6,.117],[.79,.318],[.94,.61],
    [1,.956],[1.027,.975],[1.023,1],[.951,.997],[.867,.61],[.721,.352],[.526,.188],[0,.148]],
    glaze(b,mat),n,0,[radius,radius*depth,radius])
}
export function plate(b:Shop,p:V,radius:number,mat:Surface,n=16) {
  b.turned(p,[[.55,.012],[.69,.035],[.964,.153],[1,.209],[.923,.212],[.63,.083],[0,.083]],glaze(b,mat),n,0,[radius,radius,radius])
}

export function jar(b:Shop,p:V,r:number,h:number,inside:number,full=.76, n=13, lid:Surface='chrome') {
  b.at(p,0,()=>{
    b.turned([0,0,0],[[.84,.002],[.983,.034],[1,.078],[1,.786],[.956,.826],[.842,.853],[.84,.93]],
      'glass',n,0,[r,h,r])
    b.cyl([0,.026*h+h*full*.5,0],r*.93,h*full,['crumb',inside],r*.937,n)
    b.ring([0,h*.043,0],.94*r,r*.047,['chrome',0xadaaa0],n,undefined,4)
    b.turned([0,0,0],[[.826,.835],[.851,.875],[.909,.88],[.91,.919],[.866,.925],
      [.903,.938],[.899,.98],[.847,1],[0,1]],lid,n,0,[r,h,r])
    if (r>.07) {
      b.ring([0,h*.806,0],r*.953,.002,'chrome',n,undefined,4)
      b.box([0,.823*h,r*.968],[.021,.036,.009],bolt)
    }
  })
}

export function canister(b:Shop,p:V,r:number,h:number,mat:Surface='steel',n=14) {
  b.turned(p,[[.9,0],[1,.016],[1,.804],[1.017,.811],[1.017,.856],[.966,.87],
    [.966,.892],[1.03,.901],[1.026,.955],[.903,.986],[0,.986]],mat,n,0,[r,h,r])
  b.cyl([p[0],p[1]+h,p[2]],r*.214,h*.043,bolt,r*.211,10)
}

export function bottle(b:Shop,p:V,r:number,h:number,body:Surface,pump=false,n=12) {
  b.turned(p,[[.89,.002],[.996,.033],[1,.56],[.973,.644],[.83,.702],[.43,.744],
    [.347,.81],[.333,.958],[.418,.962],[.413,.995],[.254,1]],body,n,0,[r,h,r])
  b.cyl([p[0],p[1]+h,p[2]],r*.462,.067*h,pump?'rubber':'brass',r*.462,n)
  if (pump) {
    b.cyl([p[0],p[1]+1.076*h,p[2]],r*.145,.122*h,'iron',r*.133,9)
    b.box([p[0]-.014,p[1]+1.143*h,p[2]+.014],[r*1.48,.014,.021],'rubber',0,.72)
  }
}

function leaf(b:Shop,p:V,length:number,heading:number,pitch:number) {
  // Heart-shaped pothos. The two lobes dish forward from a folded midrib.
  const shape=surfaceGrid(4,5,(u,t)=>{
    const side=2*u-1
    const width=.363*Math.pow(Math.sin(t*pi),.62)*(1.4-.83*t)+.008
    const d=Math.abs(side)
    return [width*side,.267*Math.sin(t*pi)+.119*d-.027*side,.964*t-.14*d*(1-t)]
  },(_,t)=>[.69+.43*t,.68+.38*t,.58+.35*t])
  const color=b.pick([0x709030,0x698527,0x3c6f28,0x81a742,0x68894c,0x9aa744,0x518639])
  b.add(shape,['leaf',color],p,[pitch,heading,(b.rand()-.5)*1.65],[length,length,length])
}

export function pothos(b:Shop,p:V,scale=1,drop=0,pot:Surface=clay) {
  b.plant(()=>b.at(p,0,()=>{
    b.turned([0,0,0],[[.094,0],[.097,.016],[.129,.169],[.138,.171],[.14,.204],[.13,.214],[.118,.209],[.113,.159]],
      pot,18)
    b.cyl([0,.19,0],.117,.01,['crumb',0x352315],.116,16)
    const stem:Surface=['matte',0x53752b]
    for(let i=0;i<18;i++) {
      const theta=2*i*pi/6.85+b.rand()*.47
      const r=.034+.105*b.rand()
      const end:V=[r*Math.sin(theta),.252+b.rand()*.116,r*Math.cos(theta)]
      b.rod([end[0]*.47,.185,end[2]*.47],end,.0043,stem,.003,4,true)
      leaf(b,end,.121+b.rand()*.102,theta,(b.rand()-.41)*1.51)
    }
    if (!drop) return
    for(const side of [-1,1]) {
      const length=drop*(side===1?1:.7)/scale
      const n=Math.ceil(length/.084)
      let last:V=[side*.024,.236,.046]
      const phase=b.rand()*pi
      for(let i=0;i<=n;i++) {
        const end:V=[side*(.126+.049*Math.sin(i*.83+phase)),.292-i*length/n,.194+.035*Math.cos(i*.74+phase)]
        b.rod(last,end,.004,stem,.003,4,true)
        leaf(b,end,.118+b.rand()*.082,(i%2===0?1:-1)*(.33+b.rand()*1.22),.654+.76*b.rand())
        last=end
      }
    }
  },[scale,scale,scale]))
}

export function spoon(b:Shop,p:V,rotation:V,material:Surface='beech',type='spoon') {
  b.at(p,rotation,()=>{
    b.rod([0,0,0],[0,.266,0],.009,material,.007,9)
    if (type==='spoon') {
      b.ball([0,.28,0],[.029,.064,.011],material,10)
    } else if (type==='whisk') {
      for(let i=0;i<4;i++) b.at([0,0,0],i*pi/4,()=>{
        b.curve([[0,.21,0],[-.032,.279,0],[-.028,.332,0],[0,.353,0],[.028,.332,0],[.032,.279,0],[0,.21,0]],.0018,'chrome',4,10)
      })
    } else {
      b.box([0,.273,0],[.071,.108,.019],material,.008,[0,0,.069])
    }
  })
}

export function toolPot(b:Shop,p:V,mat:Surface='steel') {
  b.at(p,0,()=>{
    b.turned([0,0,0],[[.065,0],[.074,.007],[.078,.183],[.082,.191],[.082,.2],[.073,.2],[.069,.069]],
      mat,20)
    b.cyl([0,.08,0],.068,.012,'iron',.068,14)
    spoon(b,[-.009,.041,.014],[-.135,.226,.33],walnut)
    spoon(b,[.027,.034,-.02],[.122,.5,-.3],porcelain,'spatula')
    spoon(b,[-.008,.066,-.02],[-.096,-.41,.085],'beech')
  })
}

export function towel(b:Shop,p:V,width:number,length:number) {
  // The final rows wrap around the deck's bullnose and hang vertically.
  const fabric=surfaceGrid(30,26,(u,v)=>{
    const w=2*u-1, theta=2*pi*(u*3.34+.067*Math.sin(v*5.78))
    const fold=Math.sin(theta)*.007+Math.cos(2*theta)*.004+.009
    const x=width*(.5*w+.051*Math.cos(v*4.17))*(1+.115*Math.sin(v*pi))
    const edge=length*.446
    const offset=(v-.439-.034*Math.sin(u*5.3))*length
    const a=8.1, bend=Math.min(1,Math.max(0,offset*a/length))*half
    const d=Math.max(0,-offset)
    const y=bend===half?.005+fold:.008-d+((.012+fold)*Math.sin(bend))
    const z=bend===0?.018+fold:Math.cos(bend)*(.02+fold)-Math.max(0,offset-length/a)
    return [x,y-.032*w*d,z+.016*Math.sin(v*5.7)*Math.min(d,edge)]
  })
  b.add(fabric,'towel',p)
}
