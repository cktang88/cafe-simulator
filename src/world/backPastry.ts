import * as T from 'three'
import { oak } from '../sim/design'
import { Shop, half, pi, surfaceGrid, type V, type Surface } from './backKit'
import { bowl, plate, porcelain, towel, toolPot } from './backProps'

/** A single, curled strip of laminated pastry. The seam travels with the
 * angle around the axis so each wrap narrows toward the middle of the roll. */
export function laminated(random:()=>number,baked:boolean) {
  const layers=baked?3:3.275
  const wobble=random()*pi
  const roll=surfaceGrid(baked?27:85,baked?8:18,(u,v)=>{
    const x=u*2-1
    const theta=-2*pi*v
    const bend=Math.sin(theta)
    const shift=(.155+.14*bend+.043*Math.cos(theta*2))*(1-x*x)
    const seam=Math.abs(x)*layers+shift
    const t=seam-Math.floor(seam)
    const spiral=.913+.149*t-.121*Math.pow(1-t,6)
    const tip=Math.pow(Math.max(0,1-Math.abs(x)**1.38),.711)
    const r=(.007+.029*tip)*spiral*(1+.024*Math.sin(21*x+theta+wobble))
    const width=x*(baked?.103:.092)+.006*bend*(1-x*x)+.005*Math.sin(wobble)*Math.cos(theta)
    const z=bend*r*(baked?1.18:1.069)+x*x*(baked?.033:.011+.014*Math.sin(wobble))
    const y=Math.max(.0014,(.006+.024*tip)+r*Math.cos(theta))*(baked?1.051:.9)
    return [width,y,z]
  },(u,v)=>{
    const x=u*2-1,theta=-2*pi*v
    const seam=Math.abs(x)*layers+(.155+.14*Math.sin(theta)+.043*Math.cos(theta*2))*(1-x*x)
    const t=seam-Math.floor(seam)
    const light=.768+.379*Math.sin(t*pi*.835)+random()*.094
    const crisp=(.5+Math.cos(theta)*.5)*(.75+.24*Math.cos(x*4))
    return baked?[light,light*(1-.62*crisp),light*(1-.8*crisp)]:[light,light,light*(.94+.053*t)]
  })
  return roll
}

export function croissant(b:Shop,p:V,rotation:number,baked=false) {
  const roll=laminated(()=>b.rand(),baked)
  b.add(roll,baked?['glaze',0xef9c44]:['crumb',0xffdda7],p,rotation)
}

export function swirl(b:Shop,p:V,fruit=false) {
  b.turned(p,[[.056,0],[.071,.006],[.082,.018],[.081,.032],[.065,.048],[.021,.047],[0,.043]],
    ['glaze',0xd4782d],12)
  if(fruit) {
    b.ball([p[0],p[1]+.045,p[2]],[.057,.011,.057],['glaze',0x5c1622],9)
    for (let i=0;i<5;i++) b.ball([p[0]+(b.rand()-.5)*.068,p[1]+.055,p[2]+(b.rand()-.5)*.063],
      .014,['glaze',b.pick([0xbc252d,0x3f2e42,0xae1c44])],5)
  } else {
    const line=Array.from({length:28},(_,i):V=>{
      const r=i*.0023, a=i*.631
      return [p[0]+r*Math.sin(a),p[1]+.049,p[2]+r*Math.cos(a)]
    })
    b.curve(line,.0041,['crumb',0x65240b],4,27)
  }
}

function wedges(b:Shop) {
  for(let i=0;i<3;i++) {
    const wedge=new T.Shape()
    wedge.moveTo(-.068,0)
    wedge.bezierCurveTo(-.053,-.002,.043,.002,.068,0)
    wedge.quadraticCurveTo(.036,.097,.006,.252+i*.003)
    wedge.quadraticCurveTo(-.024,.141,-.068,0)
    const piece=new T.ExtrudeGeometry(wedge,{depth:.0048,bevelSize:.0013,bevelThickness:.0009,bevelSegments:1,curveSegments:5})
    b.add(piece,['crumb',0xffdc9a],[-.489+.137*i,.0019,.722-.011*i],[-half,-.286+.136*i,0])
  }
  for (const [x,z,r] of [[-.089,.782,.187],[.068,.627,-.174],[.187,.809,-.297]]) {
    croissant(b,[x,.0004,z],r)
  }
}

function dough(b:Shop) {
  // Retain the ambient bake and the dusting across the bench. Only the
  // original practice dough is put away while a sheet is being shaped.
  b.reveal(()=>b.focus?.bay!=='bench',()=>wedges(b))
  // Loose flour catches the raking light separately from the thin dust layer.
  b.deck([-.037,.00135,.651],[1.661,.598],'flour')
  b.deck([.228,.00185,.721],[1.059,.398],'flour')
  const grain=new T.OctahedronGeometry(1)
  for(let i=0;i<648;i++) {
    const x=(b.rand()+b.rand()-1)*.841, z=.684+(b.rand()+b.rand()-1)*.266
    const r=.00091+b.rand()**2*.00317
    b.add(grain,['powder',0xfff9e1],[x,.0017,z],b.rand()*pi,[r*1.7,r,r])
  }
}

function powder(b:Shop,p:V,r:number) {
  bowl(b,p,r,['crumb',0xd5bd98],.72,20)
  const mound=surfaceGrid(20,6,(s,t)=>{
    const a=-2*pi*s
    const height=.841-.226*t+.085*Math.sin(s*13+t*18)*(1-t)+.075*Math.sin(s*19)*t+.081*b.rand()
    return [Math.sin(a)*t,height,Math.cos(a)*t]
  })
  b.add(mound,['crumb',0xfffbeb],p,0,[r*.944,r,r*.944])
}

function ingredients(b:Shop) {
  powder(b,[.918,.001,.576],.114)
  powder(b,[.864,.001,.817],.061)
  plate(b,[1.043,.001,.747],.119,porcelain,20)
  b.box([1.063,.045,.728],[.131,.066,.083],['pottery',0xffd367],.004,-.117)
  for(let i=0;i<3;i++) b.box([.986+i*.037,.031,.776],[.032,.032,.036],['pottery',0xffcf64],.003,b.rand()*.43)
  b.at([1.156,.001,.463],0,()=>{
    b.turned([0,0,0],[[.049,0],[.056,.005],[.058,.132],[.055,.137],[.053,.135],[.051,.012],[0,.012]],'copper',19)
    b.ring([0,.134,0],.056,.003,'brass',18)
    b.curve([[-.049,.107,0],[-.08,.139,0],[-.137,.152,0],[-.148,.135,0],[-.095,.129,0],[-.058,.098,0]],.004,'copper',7,13)
  })
  toolPot(b,[-.792,.001,.529],['crumb',0xdac6a9])
}

function pin(b:Shop) {
  b.at([.543,.043,.588],-.355,()=>{
    b.cyl([0,0,0],.041,.287,'beech',.041,36,[0,0,-half])
    for (const side of [-1,1]) b.at([.138*side,0,0],[0,0,-side*half],()=>{
      b.turned([0,0,0],[[.041,0],[.04,.006],[.035,.009],[.02,.009],[.017,.013],[.013,.021],
        [.013,.035],[.021,.07],[.022,.084],[.019,.092],[.008,.096],[0,.096]],['beech',0xc68d50],18)
      b.ring([0,.006,0],.038,.0014,['beech',0x845c42],22)
    })
    const dust=surfaceGrid(3,18,(s,t)=>[(s-.5)*.282,.0414*Math.cos((t-.5)*pi),-.0414*Math.sin((t-.5)*pi)])
    b.add(dust,'flour')
    const mote=new T.OctahedronGeometry(1)
    for(let i=0;i<98;i++) {
      const theta=(b.rand()-.37)*pi, r=.0414
      const size=.00068+b.rand()*.0011
      b.add(mote,['crumb',0xf7eee3],[(b.rand()-.5)*.277,r*Math.cos(theta),r*Math.sin(theta)],0,[size*1.51,size,size])
    }
  })
}

function mixer(b:Shop) {
  // A cast-metal pedestal, rounded motor hood and bayonet bowl.
  b.at([-1.091,.002,.61],-.284,()=>{
    const enamel:Surface=['steel',b.design.enamel===oak.enamel?0xd6d7d2:new T.Color(b.design.enamel).getHex()]
    b.box([-.014,.013,0],[.431,.022,.25],'rubber',.009)
    b.turned([-.013,0,0],[[.746,.009],[.915,.013],[.986,.025],[1,.039],[.983,.056],[.943,.067],[.868,.072],[0,.072]],
      enamel,32,0,[.254,1,.154])
    b.turned([-.136,.053,0],[[.122,0],[.104,.026],[.071,.079],[.064,.181],[.072,.257],[.093,.286],[.103,.331]],
      enamel,27,0,[.92,1,.991])
    b.cyl([-.135,.334,0],.084,.045,'chrome',.089,24)
    const hood=surfaceGrid(31,22,(s,t)=>{
      const a=2*pi*s
      const cap=.879+.127*Math.sin(pi*t)-.073*Math.cos(pi*t)
      const width=cap*(.204+.011*Math.sin(t*2*pi))
      const curve=Math.pow(Math.sin(pi*t),.263)
      return [-.024+width*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.646*curve,
        .343+.147*t,.119*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.82*curve]
    })
    b.add(hood,enamel)
    const band=surfaceGrid(36,3,(s,t)=>{
      const a=2*pi*s
      return [-.024+.211*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.646,
        .379+.032*t,.122*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.82]
    })
    b.add(band,'chrome')
    b.box([-.104,.394,.119],[.141,.019,.006],'iron',.001)
    b.rod([-.121,.393,.116],[-.157,.392,.15],.005,'chrome')
    b.ball([-.157,.392,.149],[.018,.013,.011],'rubber',12)
    for(let i=0;i<6;i++) b.box([-.047-i*.017,.416,.115],[.004,.008,.003],0x392d22)
    b.rod([.167,.399,0],[.204,.399,0],.044,enamel,.041,20)
    b.rod([.203,.399,0],[.211,.399,0],.042,'chrome',.038,20)
    b.rod([.209,.4,0],[.214,.4,0],.031,'iron',.029,18)
    b.cyl([.083,.341,0],.074,.041,'chrome',.087,28)
    b.cyl([.083,.309,0],.061,.028,enamel,.074,24)
    b.cyl([.083,.272,0],.013,.053,'chrome',.016,13)
    b.cyl([.088,.082,0],.07,.024,'iron',.066,21)
    b.ring([.088,.088,0],.067,.005,'chrome',22)
    bowl(b,[.088,.091,0],.126,'chrome',1.451,31)
    b.ring([.088,.273,0],.128,.004,'steel',31)
    for(let j=0;j<4;j++) b.at([.083,.261,0],j*pi/4,()=>{
      b.curve([[0,0,0],[-.059,-.07,0],[-.051,-.106,0],[0,-.136,0],[.051,-.106,0],[.059,-.07,0],[0,0,0]],.0024,'steel',4,14)
    })
  })
}

export function berryVase(b:Shop,p:V,scale=1) {
  b.at(p,0,()=>{
    const twig:Surface=['matte',0x6b4322]
    for(let i=0;i<7;i++) {
      const theta=i*2.279
      const reach=.071+.14*b.rand()
      const h=.37+b.rand()*.287
      const end:V=[Math.sin(theta)*reach,h,Math.cos(theta)*reach]
      b.rod([.035*Math.sin(theta),.017,.029*Math.cos(theta)],[0,.181,0],.0038,twig,.003,5,true)
      b.rod([0,.181,0],end,.0037,twig,.0014,5,true)
      for(let j=0;j<4;j++) {
        const t=.467+.126*j
        const out:V=[t*end[0],.181+(h-.181)*t,t*end[2]]
        const tip:V=[out[0]+(b.rand()-.5)*.104,out[1]+.043,out[2]+(b.rand()-.5)*.121]
        b.rod(out,tip,.0017,twig,.001,4,true)
        b.ball(tip,.009+b.rand()*.005,['glaze',b.pick([0xec5918,0xe87919,0xa93109])],6)
      }
    }
    b.turned([0,0,0],[[.045,0],[.06,.007],[.061,.143],[.036,.183],[.031,.207],[.04,.215],[.039,.229],[.029,.226],[.03,.185]],
      'glass',18)
    b.ring([0,.218,0],.037,.003,'chrome',16)
    b.ring([0,.012,0],.058,.003,'glass',16)
  },[scale,scale,scale])
}

export function pastryBench(b:Shop) {
  const width=2.621
  b.solid([0,.506,.672],[width,1.012,.641])
  b.box([0,.462,.675],[width-.085,.903,.548],['wood',0xceab83],.003)
  b.box([0,.962,.672],[width,.076,.641],'marble',.009,0,[1.34,.43])
  b.deck([0,1.0008,.672],[width-.017,.626],'marble',[1.34,.43],[105,32])
  for(let i=0;i<5;i++) {
    const x=(i-2)*.491
    b.box([x,.476,.951],[.48,.823,.03],'wood',.003)
    b.rod([x-.096,.791,.997],[x+.096,.791,.997],.012,'brass')
    for(const dx of [-.089,.089]) b.rod([x+dx,.791,.961],[x+dx,.791,.997],.009,'brass')
  }
  b.at([0,1.001,0],0,()=>{
    dough(b)
    ingredients(b)
    pin(b)
    towel(b,[-.67,.001,.992],.298,.388)
    mixer(b)
    b.fixture(b.design.arrangement!=='bare'&&b.design.foliage!=='none',()=>berryVase(b,[1.209,.001,.592],.91))
  })
}
