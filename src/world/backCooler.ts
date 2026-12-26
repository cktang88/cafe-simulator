import { Shop, half, pi, surfaceGrid, type V, type Surface } from './backKit'
import type { Game } from '../sim/types'
import { dairy } from './backDairy'
import { wrap } from './backSuppliers'
import { facing } from './backLevels'
import { chilledSide } from './backView'
import { wheels } from './backAppliances'
import { canister, pothos } from './backProps'

const stainless:Surface=['steel',0xc8c4b9]
const gasket:Surface=['iron',0x615954]

const beverage:Record<string,number>={milk:0xffffff,oat:0xe5d3ba,cream:0xffffff,cold:0x45241b,chai:0xbf773f,tonic:0xf3ffff}
const caps:Record<string,number>={milk:0xffffff,oat:0x6ea5ce,cream:0xa85351,cold:0x604632,chai:0xd1864e,tonic:0x6fba99}
function milk(b:Shop,p:V,id:string,tag:boolean) {
  b.at(p,0,()=>{
    if(tag)wrap(b,id,[0,.098,0],.0502,.093,.16*Math.sin(45*p[0]+37*p[2]))
    b.turned([0,0,0],[[.036,.006],[.046,.016],[.046,.186],[.043,.203],[.029,.234],[.023,.254],[.023,.267],[0,.267]],
      ['milk',beverage[id]],11)
    b.turned([0,0,0],[[.04,.001],[.049,.012],[.049,.184],[.046,.204],[.026,.255],[.025,.293],[.03,.297]],
      'glass',11)
    b.turned([0,0,0],[[.024,.27],[.028,.274],[.026,.279],[.029,.282],[.029,.297],[.024,.299],[0,.299]],
      ['brass',caps[id]],11)
  })
}

function greens(b:Shop,p:V,scale:number) {
  b.at(p,0,()=>{
    for(let i=0;i<9;i++) {
      const height=.119+b.rand()*.116
      const leaf=surfaceGrid(6,6,(u,v)=>{
        const x=u*2-1
        const wave=.014*Math.sin(14*u+21*v)*v
        const side=.011+(1-.117*x*x)*.069*Math.sin(pi*v*.785)
        return [x*side,v*height+wave*v-.028*x*x*v,.093*v*v+.029*x*x*v+wave]
      })
      b.add(leaf,['leaf',b.pick([0x69ab3c,0x96c345,0x68bd32,0x6d9929])],[0,0,0],[b.rand()*.55-.127,2.399*i,0])
    }
  },[scale,scale,scale])
}

function fruit(b:Shop,p:V,lemon:boolean) {
  const mat:Surface=lemon?['glaze',b.pick([0xffd335,0xeac726,0xffbb36])]:['glaze',b.pick([0xb51f15,0xdb2615,0xdb3b0b])]
  b.ball(p,lemon?[.046,.042,.061]:[.051,.054,.052],mat,11,[b.rand()*.57,b.rand()*pi,.2])
  if(!lemon) b.rod([p[0],p[1]+.045,p[2]],[p[0]+.009,p[1]+.066,p[2]],.0031,'wood',.0028,4,true)
}

type Produce='greens'|'lemon'|'apple'|'berries'|'carrots'
function produce(b:Shop,p:V,food:Produce,g:Game|undefined,column:number) {
  b.at(p,0,()=>{
    const w=.355,d=.339,h=food==='berries'?.106:.154
    b.box([0,h*.5,0],[w,h,d],'glass',.018)
    b.box([0,.002,0],[w,.011,d],['pottery',0xb4beae],.004)
    b.box([0,h,.164],[w,.01,.017],'chrome',.003)
    b.box([0,.017,.164],[w,.01,.014],['steel',0xc3d0ba])
    for(const side of [-1,1]) {
      b.box([side*(w*.5-.004),h,0],[.008,.009,d],'chrome')
      b.box([side*(w*.5-.004),h*.5,.161],[.008,h,.008],stainless)
    }
    if(food==='greens') {
      for(let k=0;k<4;k++) greens(b,[(k%2-.5)*.174,.011,k<2?.07:-.065],.909)
    } else if(food==='berries') {
      for(let layer=0;layer<2;layer++) {
        const y=layer*.127
        for(let j=0;j<2;j++) for(let i=0;i<6;i++) {
          const x=(i-2.5)*.053
          facing(b,g,'berries',500/48,layer*24+j*12+i*2+column,()=>{
            b.ball([x+.019*b.rand(),y+.04+j*.052,.12-j*.014],[.029,.038,.029],
              ['glaze',b.pick([0xe34a32,0xae132a,0xc9281b])],7,[.421,.572,.615])
            b.ball([x+.016,y+.074+j*.049,.13-j*.014],[.026,.007,.021],['leaf',0x7da633],5)
          })
        }
        b.box([0,y+.123,0],[w,.009,d],['pottery',0x98a69c],.004)
        if(layer===1) {
          b.box([0,y+.061,0],[w,.121,d],'glass',.012)
          b.box([0,y+.118,.164],[w,.01,.014],'steel')
        }
      }
    } else if(food==='carrots') {
      for(let i=0;i<10;i++) {
        const x=(i%5-2)*.057, z=i<5?.054:-.081
        b.rod([x,.011,z+.06],[x-.019,.204,z-.041],.011,['glaze',0xe56922],.032,9)
        b.rod([x-.019,.196,z-.041],[x-.023,.262,z-.034],.014,['leaf',0x7c9a43],.009,6)
      }
    } else {
      for(let j=0;j<2;j++) for(let i=0;i<3;i++) {
        const x=(i-1)*.109
        const h=food==='lemon'?.046:.057
        const drop=food==='lemon'?.081:.097
        const dx=.008*Math.sin(5*i+2*j)
        const index=j*12+i*2+column
        facing(b,food==='lemon'?g:undefined,'lemon',500/26,index,()=>fruit(b,[x+dx,h+j*drop,.097-.028*j],food==='lemon'))
        facing(b,food==='lemon'?g:undefined,'lemon',500/26,index+6,()=>fruit(b,[x+.008,h+j*drop,-.034+.017*j],food==='lemon'))
      }
      facing(b,food==='lemon'?g:undefined,'lemon',500/26,24+column,()=>fruit(b,[.051,food==='lemon'?.187:.224,.008],food==='lemon'))
    }
  })
}

function shelf(b:Shop) {
  b.box([0,.011,0],[1.709,.019,.632],stainless,.005)
  for(let i=0;i<46;i++) {
    const x=(i-22.5)*.0367
    b.box([x,.028,0],[.005,.008,.616],'chrome')
    b.rod([x,i%2?.026:.006,.316],[x+.035,i%2?.006:.026,.316],.002,'chrome',.002,4,true)
  }
  b.rod([-.837,.028,.312],[.837,.028,.312],.005,'chrome')
}

function fridge(b:Shop,g?:Game) {
  b.solid([0,1.221,.071],[1.901,2.44,.997])
  wheels(b,1.731,.587)
  b.box([0,.211,0],[1.871,.222,.793],'steel',.008)
  b.box([0,1.247,-.371],[1.829,2.14,.061],['steel',0x767974])
  for(const side of [-1,1]) {
    b.box([.443*side,.221,.399],[.839,.181,.027],'iron')
    for(let k=0;k<4;k++) b.box([.443*side,.154+.043*k,.411],[.811,.021,.037],stainless,.004,[.436,0,0])
    b.box([.881*side,1.337,0],[.096,2.096,.801],'steel',.009)
    b.box([.828*side,1.313,.294],[.016,1.952,.03],'cool')
    const open=b.transition(()=>{
      const bay=b.focus?.bay
      return (bay==='dairy' || bay==='produce') && chilledSide(b.focus?.item??'milk')===side
    })
    b.hinge(.882*side,.431,side*1.62,open,()=>{
      for (const height of [.351,2.247]) b.box([.445*side,height,.431],[.883,.093,.062],stainless,.009)
      for(const x of [.048*side,.86*side]) {
        b.box([x,1.306,.434],[.086,1.827,.062],'steel',.009)
        const inside=x+(.45*side-x)*.131
        b.box([inside,1.306,.432],[.022,1.807,.066],gasket,.005)
        b.box([inside,1.305,.471],[.008,1.792,.012],'chrome')
      }
      for(const y of [.391,2.204]) b.box([.456*side,y,.431],[.728,.028,.079],gasket,.005)
      b.plane([.454*side,1.294,.431],[.711,1.803],'glass')
      for (const y of [.996,1.618]) {
        b.rod([.057*side,y,.458],[.057*side,y,.559],.023,'chrome',.019,12)
        b.cyl([.057*side,y,.553],.024,.074,'steel',.024,10)
      }
      b.cyl([.057*side,1.304,.553],.021,.659,'chrome',.021,14)
    })
    b.box([.429*side,2.201,.261],[.739,.021,.017],'cool')
  }
  b.box([0,2.36,0],[1.876,.144,.808],'steel',.009)
  b.box([-.611,2.358,.415],[.265,.089,.029],'iron',.009)
  for(let i=0;i<3;i++) b.box([-.702+i*.026,2.374,.431],[.014,.027,.004],'cool')
  b.box([-.529,2.354,.433],[.034,.034,.011],'rubber',.004)
  for(let i=0;i<5;i++) {
    const y=.324+i*.368
    b.at([0,y,0],0,()=>shelf(b))
    if(i>=3) {
      for(let row=0;row<2;row++) for(let j=0;j<(i===4?14:7);j++) {
        // A carton of eggs and wrapped butter occupy the lower dairy bay in
        // play. Keep the canonical bottle topology for saved room lighting.
        const slot:[string,number,number]=j<4 ? ['milk',1500,j+row*4] :
          j<6 ? ['oat',1000,j-4+row*2] : j===6 ? ['cream',500,row] :
          j<10 ? ['cold',1000/3,j-7+row*3] : j<12 ? ['chai',500,j-10+row*2] : ['tonic',500,j-12+row*2]
        const draw=()=>milk(b,[(j-6.5)*.113,y+.035,.225-row*.154],g?slot[0]:'milk',!!g&&i===4)
        if(i===3)b.reveal(()=>!g,draw)
        else facing(b,g,...slot,draw)
      }
    }
    if(i===0) {
      for(let j=0;j<4;j++) canister(b,[-.725+.19*j,y+.034,.184],.083,.214,'steel',11)
    }
    const baskets:Produce[][]=[['greens','carrots'],['greens','greens','berries','berries'],
      ['lemon','lemon','apple','apple'],['greens','greens'],[]]
    baskets[i].forEach((food,j,items)=>{
      const x=(j+(items.length===4?-1.5:.5))*.395
      produce(b,[x,y+.037,.123],food,g,j%2)
    })
  }
  b.light([.013,1.485,.301],0xc8ebff,.473,1.313)
}

function trolley(b:Shop) {
  b.solid([0,.488,0],[.643,.976,.529])
  wheels(b,.542,.381)
  b.box([0,.497,0],[.624,.776,.49],'steel',.006)
  for(let i=0;i<3;i++) {
    const y=.259+i*.232
    b.box([0,y,.258],[.586,.223,.033],stainless,.004)
    b.box([0,y+.048,.277],[.18,.044,.021],'iron',.004)
    b.box([0,y+.067,.292],[.197,.021,.035],'chrome',.007)
  }
  b.box([0,.925,0],[.682,.08,.548],'steel',.012)
  canister(b,[.194,.966,.064],.098,.18,'steel',14)
  pothos(b,[-.117,.966,-.051],.85)
}

export function coldRoom(b:Shop,g?:Game) {
  b.at([2.066,0,-.167],-half,()=>fridge(b,g))
  if(g)dairy(b,g)
  b.at([2.214,0,-1.531],-half,()=>trolley(b))
}
