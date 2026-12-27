import type { Game } from '../sim'
import type { TrayMotion } from './backTrays'
import { Shop, half, pi, type Surface } from './backKit'
import { bowl, canister, jar, plate, pothos } from './backProps'
import { croissant, swirl } from './backPastry'

const brushed:Surface=['steel',0xb1ada4]

export function wheels(b:Shop,width:number,depth:number) {
  for(const sx of [-1,1]) for(const sz of [-1,1]) {
    b.at([width*.5*sx,0,depth*.5*sz],(sx+sz)*.287,()=>{
      b.cyl([0,.088,0],.017,.067,'chrome',.022,9)
      b.box([0,.069,.004],[.051,.055,.047],'steel')
      b.cyl([0,.038,.014],.039,.038,'rubber',.039,12,[0,0,half])
      b.cyl([0,.038,.014],.019,.044,'chrome',.019,9,[0,0,half])
    })
  }
}

function convectionFan(b:Shop) {
  b.cyl([0,0,0],.148,.011,'iron',.148,25,[half,0,0])
  for(let i=0;i<8;i++) b.at([0,0,.012],[0,0,pi*i/4],()=>{
    b.box([.013,.066,0],[.035,.098,.008],brushed,0,[.13,.51,.21])
    b.rod([0,0,.029],[0,.144,.029],.0036,'chrome',.0036,6,true)
  })
  b.cyl([0,0,.036],.027,.03,'chrome',.023,16,[half,0,0])
  for(let i=0;i<5;i++) b.ring([0,0,.041],.039+i*.025,.003,'chrome',21,0,4)
}

const baking=(g?:Game)=>g?.batches.some(b=>b.supplierAt===undefined)

function chamber(b:Shop,top:boolean,game?:Game,trays?:TrayMotion) {
  const convection=()=>(game?.equipment.oven.level??2)>0
  const condition=()=>game?.equipment.oven.condition??100
  const patina=()=>condition()<=35?0x875134:condition()<50?0xa27252:condition()<75?0xbf9061:0xd6aa75
  const lamp=()=>condition()<=35?0xff2011:condition()<50?0xff8120:0xffffff
  const angle=trays?.door(top)
  const door=(draw:()=>void)=>angle ? b.hinge(.57,.43,1.67,angle,draw) : draw()
  const metal:Surface=['chrome',0xdebea1]
  const base:Surface=['steel',0x857361]
  const dark:Surface=['iron',0x514a41]
  b.box([0,0,-.364],[1.242,1.024,.066],brushed,.009)
  for(const side of [-1,1]) {
    b.box([side*.583,0,0],[.084,1.024,.82],'steel',.009)
    b.box([0,side*.47,0],[1.193,.083,.836],'steel',.007)
    b.box([.104,.411*side,.016],[.883,.032,.686],base)
    door(()=>{
      b.box([.104,.438*side,.429],[.927,.119,.061],'steel',.01)
      b.box([.104,.382*side,.46],[.86,.027,.019],dark,.005)
    })
  }
  b.indicator(patina,tint=>b.box([.092,0,-.32],[.902,.84,.02],['steel',tint]))
  b.reveal(convection,()=>b.at([.074,.213,-.298],0,()=>convectionFan(b)))
  for(const x of [-.325,.515]) {
    b.indicator(patina,tint=>b.box([x,0,.035],[.034,.828,.741],['steel',tint]))
    door(()=>{
      b.box([x,0,.423],[.092,.833,.071],'steel',.009)
      b.box([x+(x<0?.045:-.045),0,.455],[.027,.771,.025],dark,.006)
    })
  }
  for(let row=0;row<3;row++) {
    const y=-.284+row*.213
    // The first four trays in trayPlan occupy the bottom two rails per
    // door. Keep the upper slides and sheet in their baked vertex ranges.
    const fitted=()=>row<2||convection()
    b.reveal(fitted,()=>{
      for(const x of [-.284,.478]) {
        b.box([x,y-.022,.024],[.023,.027,.697],metal)
        b.box([x,y-.043,.026],[.049,.013,.681],brushed)
      }
      const move=(draw:()=>void)=>trays ? trays.tray(row+(top?3:0),draw) : draw()
      move(()=>{
        b.indicator(patina,tint=>b.box([.101,y,.013],[.744,.021,.599],['steel',tint],.007))
        b.box([.101,y+.019,.31],[.765,.032,.014],metal,.005)
      })
    })
    b.reveal(()=>!trays&&fitted(),()=>{
      for(let i=0;i<3;i++) {
        b.at([-.154+i*.238,y+.01,.19],(b.rand()-.5)*.23,
          ()=>croissant(b,[0,0,0],0,true),[1.021,1.17,1.032])
      }
      for(let i=0;i<2;i++) {
        // Round rolls occupy the second row, seen at the oblique door angle.
        b.ball([-.041+i*.235,y+.041,-.071],[.084,.041,.067],['glaze',0xd48531],9)
      }
    })
  }
  door(()=>b.box([.093,0,.444],[.744,.762,.012],'smoke'))
  b.box([-.46,0,.044],[.232,.911,.751],brushed,.006)
  b.box([-.488,0,.43],[.255,.989,.074],'steel',.006)
  b.box([-.511,.068,.47],[.141,.786,.018],dark,.007)
  b.box([-.512,.303,.481],[.114,.113,.012],'rubber',.004)
  for(let i=0;i<3;i++) {
    const x=-.548+i*.034
    const on=()=>(game?.equipment.oven.level??2)>=i
    b.indicator(()=>on()?lamp():0x371708,tint=>b.box([x,.313,.489],[.021,.007,.006],['heat',tint]))
    b.indicator(()=>on()?0xe4814c:0x351c0e,tint=>b.box([x,.286,.489],[.016,.007,.006],tint))
  }
  for(const y of [.124,-.058]) {
    b.cyl([-.51,y,.485],.049,.014,'chrome',.049,16,[half,0,0])
    b.cyl([-.51,y,.504],.043,.035,'iron',.035,16,[half,0,0])
    b.box([-.504,y+.017,.522],[.006,.029,.003],0xe5d7bf,0,[0,0,-.29])
  }
  b.indicator(()=>baking(game)?0xffffff:0x501304,tint=>
    b.cyl([-.503,-.208,.481],.019,.013,['heat',tint],.019,10,[half,0,0]))
  for (let i=0;i<5;i++) b.box([-.491,-.433+i*.019,.469],[.153,.007,.008],'iron')
  for (const y of [-.314,.314]) {
    door(()=>{
      b.rod([-.354,y,.446],[-.354,y,.568],.024,'iron',.024,12)
      b.cyl([-.354,y,.557],.027,.086,brushed,.027,16)
    })
    b.box([.583,y,.424],[.053,.114,.054],brushed,.006)
  }
  door(()=>{
    b.cyl([-.354,0,.563],.021,.717,'chrome',.021,17)
    b.cyl([-.354,0,.563],.025,.53,'rubber',.025,17)
  })
  b.indicator(lamp,tint=>b.ball([-.277,.286,.151],[.022,.036,.035],['heat',tint],10))
}

export function ovens(b:Shop,game?:Game,trays?:TrayMotion) {
  b.at([2.058,0,-.143],-half,()=>{
    b.solid([0,1.175,.086],[1.275,2.35,1.018])
    wheels(b,1.064,.629)
    b.box([0,.171,0],[1.244,.134,.807],'steel',.009)
    b.box([0,.186,.412],[1.111,.083,.012],'iron')
    for(let i=0;i<5;i++) b.box([0,.143+.018*i,.424],[1.103,.009,.027],'steel',0,[.411,0,0])
    for(let row=0;row<2;row++) {
      b.at([0,.761+row*1.051,0],0,()=>chamber(b,row===1,game,trays))
    }
    b.box([0,2.364,.016],[1.284,.083,.864],'steel',.008)
    b.box([0,2.401,.022],[1.23,.025,.825],'chrome',.005)
    b.at([-.503,2.415,.147],-half,()=>pothos(b,[0,0,0],.849,.593))
    const heat=()=>baking(game)?2.15:1.45
    const lamp=b.light([-.251,1.238,.124],0xff8226,heat(),1.37)
    b.watch(heat,value=>{lamp.intensity=value})
  })
}

function bun(b:Shop,x:number,y:number,z:number) {
  b.ball([x,y+.026,z],[.081,.045,.074],['glaze',0xd48a43],14)
  for(let i=0;i<3;i++) {
    const r=(i-1)*.028
    b.ball([x+r,y+.068-4.8*r*r,z],[.008,.004,.035],['crumb',0xffe8a1],6,[0,.451,-6*r])
  }
}

export function bakeryRack(b:Shop,trays?:TrayMotion) {
  const depth=.618, width=.71
  b.at([-1.876,0,-1.167],.208,()=>{
    b.solid([0,1.178,0],[width,2.324,depth])
    wheels(b,width-.051,depth-.051)
    for(const front of [-1,1]) {
      const z=front*(depth*.5-.018)
      b.curve([[-.336,2.201,z],[-.322,2.254,z],[-.296,2.276,z],[.296,2.276,z],[.322,2.254,z],[.336,2.201,z]],.018,'steel',8,15)
      b.box([0,.161,z],[width,.056,.035],'steel',.006)
      for(const x of [-.336,.336]) {
        b.box([x,1.177,z],[.035,2.11,.034],'chrome',.005)
      }
    }
    for(const x of [-.338,.338]) {
      for(let i=0;i<15;i++) {
        const y=.198+i*.1324
        b.box([x,y,0],[.028,.032,.62],'steel')
        b.box([x*.956,y-.016,0],[.037,.009,.604],'chrome')
      }
      b.box([x,2.219,0],[.029,.027,.591],'steel')
    }
    for(let i=0;i<8;i++) {
      const y=.203+i*.2648
      const move=(draw:()=>void)=>trays ? trays.rack(i,draw) : draw()
      move(()=>{
        b.box([0,y,.005],[.642,.023,.572],['steel',0x988473],.005)
        b.box([0,y+.013,.289],[.655,.037,.018],'steel',.006)
        b.box([0,y+.031,.289],[.657,.008,.021],'chrome')
      })
      if(i===0) {
        for(let k=0;k<6;k++) b.box([0,y+.04+k*.022,.016],[.627,.017,.502],['paper',0xbd8d5a])
        continue
      }
      b.reveal(()=>!trays,()=>{
        for(let k=0;k<3;k++) {
          const x=(k-1)*.209
          if(i===7||i===1) croissant(b,[x,y+.011,.173],(b.rand()-.5)*.39,true)
          else if(i===5||i===4) swirl(b,[x,y+.011,.176],i===4)
          else bun(b,x,y+.019,.177)
          bun(b,x+.012,y+.019,-.014)
          b.ball([x,y+.04,-.194],[.084,.036,.071],['glaze',0xda8334],8)
        }
      })
    }
  })
}

// Open wire shelving, shared with the pantry. Each tier has a rolled front
// lip, diagonal truss and individual transverse wires.
export function metro(b:Shop,width:number,depth:number,levels:number[]) {
  const h=levels[levels.length-1]
  b.solid([0,h*.51,0],[width,h*1.02,depth])
  for(const sx of [-1,1]) for(const sz of [-1,1]) {
    const x=sx*(width*.5-.021),z=sz*(depth*.5-.021)
    b.cyl([x,h*.5+.026,z],.014,h+.048,'chrome',.014,11)
    b.cyl([x,.022,z],.022,.044,'rubber',.022,9)
    b.cyl([x,h+.045,z],.016,.017,'steel',.016,9)
    for(const y of levels) b.cyl([x,y-.024,z],.019,.061,'steel',.019,8)
  }
  for (const y of levels) {
    const n=Math.ceil(width/.037)
    for (let i=0;i<=n;i++) {
      const x=width*(i/n-.5)
      b.box([x,y-.004,0],[.005,.006,depth-.02],brushed)
      if(i===n) continue
      const y0=y-(i%2?.006:.046), y1=y-(i%2?.046:.006)
      b.rod([x,y0,depth*.5-.008],[x+width/n,y1,depth*.5-.008],.0032,'chrome',.0032,4,true)
    }
    for(const sign of [-1,1]) {
      b.box([0,y-.018,sign*depth*.29],[width,.024,.008],brushed)
      b.box([sign*width*.488,y-.022,0],[.016,.039,depth-.02],'steel')
      b.rod([-width*.5,y-.008,sign*depth*.489],[width*.5,y-.008,sign*depth*.489],.006,'chrome',.006,7)
      b.rod([-width*.5,y-.047,sign*depth*.489],[width*.5,y-.047,sign*depth*.489],.006,'steel',.006,7)
    }
  }
}

export function chinaShelf(b:Shop) {
  b.at([-2.208,0,-.032],half,()=>{
    metro(b,1.312,.531,[.167,.662,1.159,1.631,2.103,2.534])
    for(let k=0;k<3;k++) {
      const x=(k-1)*.388
      for(let j=0;j<5;j++) plate(b,[x,.664+.026*j,.021],.156,'steel',10)
      for(let j=0;j<3;j++) bowl(b,[x,1.16+.063*j,.021],.171,'steel',1.03,13)
      for(let j=0;j<9+k;j++) plate(b,[x,1.633+.025*j,.036],.162,['pottery',0xffe9cf],12)
      for(let j=0;j<6;j++) bowl(b,[x,2.104+.035*j,.048],.136,['pottery',0xeed7ba],.78,12)
      canister(b,[x,.169,.016],.162,.363,'steel',13)
    }
    pothos(b,[.419,2.535,.094],1.252,1.204)
    for (let i=0;i<3;i++) jar(b,[-.453+.256*i,2.535,.031],.114,.341,0xa28562,.741,10)
  })
}
