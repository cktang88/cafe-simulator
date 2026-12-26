import type { Game } from '../sim'
import { shapeBatch } from './backWork'
import {trayMotion} from './backTrays'
import {bakeryRack,chinaShelf,ovens} from './backAppliances'
import {berryVase,pastryBench} from './backPastry'
import { Shop, half, pi, surfaceGrid, type V, type Surface } from './backKit'
import { bolt, bottle, bowl, canister, jar, pothos, shelf, spoon, toolPot, towel } from './backProps'

function spiceShelves(b:Shop) {
  const spices=[0x6d321e,0x402314,0x6e6224,0xede0b6,0xdb7730,0xa7421c,0xc19957,0x443322,0x59472f]
  for(const [y,d] of [[2.517,.315],[2.119,.239]]) {
    b.at([-.482,y,-2.5],0,()=>shelf(b,3.041,d,'brass'))
  }
  b.at([-.482,2.519,-2.334],0,()=>{
    bowl(b,[-1.239,0,0],.182,'copper',.95,20)
    jar(b,[-.961,0,.02],.074,.171,0x7c4923)
    const contents=[0xffeed8,0xc5925b,0x55492a,0xe0b163,0x622d19,0x341b0f]
    for(let i=0;i<6;i++) {
      jar(b,[-.714+.209*i,0,b.rand()*.034],i===0?.124:.096,[.351,.278,.311,.383,.262,.297][i],contents[i],.58+b.rand()*.19)
    }
    for(let i=0;i<3;i++) for(let j=0;j<2+(i%2);j++) {
      bowl(b,[.548+i*.223,j*.032,0],.107,['pottery',0xe2c5a1],.95,12)
    }
    pothos(b,[1.294,0,.018],1.13,.981)
  })
  b.at([-.482,2.121,-2.38],0,()=>{
    let x=-1.292
    for(let i=0;i<17;i++) {
      const r=.046+.015*b.rand(), height=.125+.062*b.rand()
      jar(b,[x,0,b.rand()*.059],r,height,b.pick(spices),.5+.25*b.rand(),10)
      x+=r+.064
    }
    for(let i=0;i<2;i++) canister(b,[x+.068+i*.151,0,.021],.072,.169+b.rand()*.052,'steel',12)
    pothos(b,[1.119,0,.06],.436)
    bowl(b,[1.335,0,.01],.074,'chrome',1.02,14)
  })
}

function utensils(b:Shop) {
  b.at([.239,1.976,-2.402],0,()=>{
    b.rod([-.611,0,0],[.611,0,0],.012,'brass',.012,12)
    for(const x of [-.565,.565]) {
      b.rod([x,0,-.096],[x,0,.015],.017,'brass')
      b.box([x,0,-.089],[.045,.102,.017],['brass',0xa37a5b],.006)
    }
    for(let i=0;i<9;i++) {
      const x=[-.486,-.317,-.139,-.018,.092,.165,.262,.417,.5][i]
      b.at([x,0,0],0,()=>{
        b.curve([[0,-.015,-.012],[0,.014,-.006],[0,.015,.011],[0,-.047,.022],[0,-.051,.04],[0,-.031,.043]],.0026,'chrome',4,9)
        const handle=i===2||i===3?'beech':'rubber'
        const length=i===1?.265:i>3?.212:.239
        b.cyl([0,-length*.46-.041,.026],.012,length*.82,handle,.011,9)
        b.cyl([0,-length*.29,.026],.013,.014,'chrome',.013,9)
        b.cyl([0,-length-.019,.026],.009,.052,'chrome',.012,9)
        if (i<2) {
          b.at([0,-length-.127,.031],[-half,-.28+i*.73,0],()=>{
            bowl(b,[0,-.027,0],.116,'copper',.48,16)
            b.cyl([0,-.011,0],.084,.009,['copper',0xcb967e],.09,16)
          })
        } else if (i<4) {
          const width=i===2?.039:.033
          b.at([0,-length+.042,.024],pi,()=>{
            for(let j=0;j<4;j++) b.at([0,0,0],j*pi/4,()=>{
              b.curve([[0,0,0],[-width,-.112,0],[-width,-.18,0],[0,-.211,0],[width,-.18,0],[width,-.112,0],[0,0,0]],
                .00165,'chrome',4,12)
            })
          },[1,i===2?1:.77,1])
        } else if (i===4||i===5) {
          b.box([0,-.289,.025],[.018,.094,.016],'beech',.007)
        } else if (i===6) {
          b.box([0,-.308,.026],[.076,.153,.02],['iron',0x665b4f],.008)
        } else {
          const r=i===7?.083:.131
          b.at([0,-length-.119,.032+(i-7)*.047],[half,.095,0],()=>{
            b.ring([0,0,0],r,.006,'steel',20)
            b.ball([0,0,0],[r,.05,r],'smoke',10)
            for(let j=-3;j<=3;j++) {
              const offset=r*j*.25, span=Math.sqrt(r*r-offset*offset)
              b.rod([-span,0,offset],[span,0,offset],.0014,bolt,.0014,4,true)
              b.rod([offset,0,-span],[offset,0,span],.0014,bolt,.0014,4,true)
            }
          })
        }
      })
    }
  })
}

function faucet(b:Shop, commercial:boolean) {
  const h=commercial?.72:.23
  const spout=commercial?.238:.097
  b.cyl([0,.068,0],.014,.136,'chrome',.013,12)
  b.cyl([0,.012,0],.031,.024,'chrome',.029,14)
  for(const sign of [-1,1]) {
    const x=(commercial?.112:.052)*sign, y=commercial?.087:.047
    b.rod([0,y,0],[x,y,0],.015,'chrome',.015,10)
    b.cyl([x,y+.025,0],.016,.07,'chrome',.011,10)
    b.cyl([x,y+.079,0],.008,.059,'chrome',.007,8)
  }
  const loop:V[]=[[0,.111,0],[0,h*.787,0],[spout*.129,h*.938,.01],
    [spout*.451,h,.03],[spout*.789,h*.958,.076],[spout*.965,h*.794,.103],[spout,h*.63,.124]]
  b.curve(loop,.0115,'chrome',8,20)
  if (commercial) {
    const turns=20
    const wire:V[]=[]
    for(let i=0;i<=turns*6;i++) {
      const s=i/(turns*6), theta=(.5-s)*pi
      const cy=.583+.147*Math.cos(theta)
      const radius=.023*Math.cos(s*turns*2*pi)
      wire.push([spout*.5-(spout*.51+radius)*Math.sin(theta),cy+radius*Math.cos(theta),
        .125*s+.023*Math.sin(s*turns*2*pi)])
    }
    b.curve(wire,.0041,['chrome',0x999897],4,turns*6)
    b.rod([0,.273,0],[spout,.414,.124],.006,'chrome')
    b.cyl([spout,.369,.124],.016,.159,'iron',.013,12)
  }
  b.cyl([spout,commercial?.277:.148,.124],.024,.057,'chrome',.016,12)
}

function sinkCounter(b:Shop) {
  // The top is split around a recessed basin to keep the faucet and drain
  // visible from above. Cabinet doors sit proud of the stainless chassis.
  const left=-2.162,right=1.271, center=(left+right)/2, width=right-left
  const y=1.009,z=-2.136
  b.solid([center,.5,z],[width,1,.723])
  const sink=-.753
  for(const [a,c] of [[left+.027,sink-.368],[sink+.368,right-.027]]) {
    b.box([(a+c)*.5,.562,z],[c-a,.792,.657],['steel',0x919491],.009)
  }
  b.box([sink,.436,z],[.744,.54,.653],'steel')
  // Stainless draw-formed basin, sloping to a strainer a quarter metre
  // below the counter. The rear faucet remains clear of the rolled lip.
  const wall=surfaceGrid(48,8,(s,t)=>{
    const round=(v:number)=>Math.sign(v)*Math.abs(v)**.29
    const r=.911+.089*Math.sin(t*half)
    return [sink+.358*round(Math.sin(-2*pi*s))*r,.731+t*.269,z+.244*round(Math.cos(-2*pi*s))*r]
  })
  b.add(wall,'steel')
  b.deck([sink,.733,z],[.695,.467],'steel',[1,1],[24,16])
  b.cyl([sink,.736,z],.058,.006,'chrome',.056,22)
  b.cyl([sink,.742,z],.041,.008,'iron',.041,20)
  for(let i=0;i<5;i++) b.at([sink,.747,z],pi*i/5,()=>{
    b.box([0,0,0],[.004,.002,.083],'chrome')
  })
  b.cyl([sink,.749,z],.011,.008,'steel',.009,11)
  for(let i=0;i<4;i++) {
    const x=left+(i+.5)*width/4
    b.box([x,.559,z+.343],[width/4-.022,.775,.03],'steel',.008)
    b.box([x,.858,z+.367],[.244,.052,.024],'iron',.011)
    b.box([x,.88,z+.388],[.25,.019,.043],'chrome',.005)
    for(const dx of [-.312,.312]) b.cyl([x+dx,.082,z+.242],.027,.163,'steel',.025,10)
  }
  for (const [x1,x2] of [[left,sink-.367],[sink+.367,right]]) {
    b.box([(x1+x2)/2,y-.036,z],[x2-x1,.072,.706],'steel',.009)
    b.deck([(x1+x2)/2,y+.0006,z],[x2-x1-.021,.685],'steel',[1,1],[22,9])
  }
  for(const side of [-1,1]) {
    b.box([sink,y-.038,z+.298*side],[.745,.076,.112],'steel',.009)
    b.box([sink+side*.367,y-.036,z],[.034,.073,.514],'chrome',.007)
  }
  b.box([center,y+.093,-2.464],[width,.207,.052],'steel',.011)
  b.rod([left,y+.202,-2.443],[right,y+.202,-2.443],.012,'chrome')
  for(let i=0;i<7;i++) {
    const x=sink+.432+i*.059
    b.rod([x,y,z-.184],[x,y,z+.17],.004,['steel',0xd3d5d6],.004,7)
  }
  b.at([sink-.139,y,z-.293],0,()=>faucet(b,true))
  bottle(b,[-.339,y,-2.35],.044,.216,['glaze',0x73310b],true)
  toolPot(b,[1.037,y,-2.274])
  pothos(b,[-1.399,y,-2.105],.927)
  berryVase(b,[-1.803,y,-2.2],1.214)
  b.at([1.872,.978,-2.286],0,()=>{
    b.solid([0,-.152,0],[.58,.39,.434])
    b.box([0,-.103,0],[.568,.206,.435],'steel',.039)
    b.box([0,.048,-.181],[.551,.14,.052],'steel',.017)
    b.box([0,.002,.037],[.48,.003,.263],['steel',0x44403d],.001)
    b.at([-.051,0,-.133],0,()=>faucet(b,false))
    bottle(b,[.189,0,-.127],.035,.179,['glaze',0x662f0d],true)
    b.cyl([0,-.264,0],.043,.156,'chrome',.064,12)
    b.curve([[0,-.315,0],[0,-.466,0],[-.046,-.487,0],[-.082,-.451,0],[-.087,-.384,-.083],[-.087,-.384,-.2]],.018,'chrome',8)
    for(const s of [-1,1]) b.curve([[.139*s,-.177,-.08],[.136*s,-.287,-.099],[.118*s,-.302,-.208]],.009,'iron',6)
    b.box([-.037,.556,-.148],[.347,.307,.159],'steel',.024)
    b.box([-.039,.398,-.133],[.25,.016,.069],'iron',.005)
    b.box([-.045,.369,-.105],[.192,.097,.004],['paper',0xf4f0dc])
  })
}

function island(b:Shop) {
  const width=2.05, height=.972, depth=.659, edge=depth/2
  b.solid([0,height/2,0],[width,height,depth])
  b.box([0,height-.035,0],[width,.07,depth],'steel',.011)
  b.deck([0,height+.0005,0],[width-.026,depth-.023],'steel',[2,1],[48,16])
  b.box([0,.174,0],[width-.071,.048,depth-.063],'steel',.007)
  for(const side of [-1,1]) for(const front of [-1,1]) {
    const x=side*(width/2-.062),z=front*(edge-.057)
    b.cyl([x,.499,z],.028,.852,'chrome',.028,14)
    b.cyl([x,.066,z],.02,.117,'steel',.02,10)
    b.cyl([x,.012,z],.038,.021,'rubber',.038,10)
    b.cyl([x,.87,z],.031,.078,'steel',.031,12)
  }
  for(let i=0;i<3;i++) {
    const x=-.754+.284*i
    b.box([x,.492,0],[.273,.592,.464],'steel',.031)
    b.box([x,.785,0],[.279,.024,.485],'chrome',.011)
    b.box([x,.726,.236],[.14,.019,.021],'iron')
  }
  for(let i=0;i<11;i++) {
    const y=.218+i*.052
    b.box([.191,y,0],[.432,.044,.437],['steel',0xbfb9ad],.01)
    b.box([.191,y+.016,0],[.448,.014,.455],'chrome',.006)
  }
  b.box([.719,.584,0],[.525,.044,.569],'steel',.008)
  for (let i=0;i<2;i++) for(let j=0;j<2;j++) {
    const x=.617+i*.192,y=.645+j*.091
    b.cyl([x,y,.077],.085,.077,'copper',.091,12)
    b.ring([x,y+.04,.077],.089,.004,'brass',12,undefined,4)
  }
  bowl(b,[-.854,height,.036],.103,'chrome',1.07,16)
  bowl(b,[-.645,height,.082],.086,'steel',1,16)
  bowl(b,[-.508,height,.166],.093,['pottery',0xc49c72],.68,16)
  for(let i=0;i<5;i++) {
    const angle=2*pi*i/5
    b.ball([-.508+.048*Math.sin(angle),height+.069+.007*i,.166+.048*Math.cos(angle)],
      [.026,.032,.026],['pottery',b.pick([0xe5bc8f,0xb67341,0xe39e6a])],10,[.4,0,.62])
  }
  bowl(b,[-.211,height,.019],.153,'chrome',1,24)
  b.rod([-.209,height+.047,.031],[-.066,height+.19,-.019],.007,'beech',.008,8)
  towel(b,[-.68,height,edge],.269,.641)
}

export function bakehouse(b:Shop, game?:Game) {
  pastryBench(b)
  if(game)shapeBatch(b,game)
  spiceShelves(b)
  utensils(b)
  sinkCounter(b)
  b.at([0,0,-.777],0,()=>island(b))
  const trays=game && trayMotion(b,game)
  bakeryRack(b,trays)
  chinaShelf(b)
  ovens(b,game,trays)
}
