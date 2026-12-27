import {canPaint} from '../paint'
import * as T from 'three'
import {readable} from '../design/contrast'
import type {Game,Order,Product} from '../sim'
import {designForPiece,resolveDesign} from '../sim/design'
import {lineRequest} from '../sim/round'
import {stamp} from './brand'
import {batch,box,canvasTex,cyl,glass,group,lathe,line,mat,plane,random,shape,shade} from './build'
import {labelCup} from './cupSeal'
import {vessel,type Vessel} from './drinkware'
import {drinkBlend,hex,type Blend} from './drinkLiquid'
import {surfaceMap} from './drinkFoam'

export type CarryKind='cup'|'bag'|'tray'
export type Parcel=T.Group&{userData:{kind:CarryKind;radius:number;grip:number;gifts:boolean;collect?:import('./collection').Collection}}
const lid=0x322e2b

// The folded foot, heat sleeve and line below the lid all travel with the
// original shell. All sizes share one paper material on a multi-cup carrier.
function paperCup(cup:T.Group,shell:T.MeshStandardMaterial,v:Vessel){
  const a=v.radius(0),r=v.radius(1),h=v.rim
  const rings=[
    [0,0,0x89705b],[a,0,0xbda088],[a+.33,1.25,0xe9d2b8],[a+.36,v.floor,0xffffff],
  ]
  if(h>70){
    const edge=(t:number)=>v.floor+(v.rim-v.floor)*t
    rings.push(
      [v.radius(.27)+.32,edge(.27)-.45,0xfef4e1],[v.radius(.27)+.71,edge(.27),0x7d533a],
      [v.radius(.28)+.64,edge(.28),0xc09268],[v.radius(.76)+.64,edge(.76),0xd7ab7e],
      [v.radius(.77)+.7,edge(.77),0x875832],[v.radius(.77)+.3,edge(.77)+.28,0xfff9f1],
    )
  }
  rings.push([r-.7,h-7,0xfff7ec],[r+2.2,h-2,0xa68669])
  const body=lathe(cup,shell,rings.map(([x,y])=>[x*.001,y*.001]),20)
  body.name='Folded paper cup'
  const tint=new T.BufferAttribute(new Uint8Array(body.geometry.attributes.position.count*3),3,true)
  const colors=rings.map(([,,c])=>new T.Color(c))
  for(let i=0;i<tint.count;i++){
    const c=colors[i%rings.length]
    tint.setXYZ(i,c.r,c.g,c.b)
  }
  body.geometry.setAttribute('color',tint)
  shell.vertexColors=true
}

// Keep the workstation's milk, syrup and tea colors through pickup.
// Warp five rings instead of baking another liquid map for each order.
function icedColumn(cup:T.Group,lower:T.MeshStandardMaterial,blend:Blend,base:number,rim:number,copy:number){
  const slices=14,steps=5
  const geo=new T.CylinderGeometry(rim,base,.127,slices,steps)
  const {position:p,uv}=geo.attributes
  const tint=new T.BufferAttribute(new Float32Array(p.count*3),3)
  const low=new T.Color(hex(blend.low)),middle=new T.Color(hex(blend.middle)),high=new T.Color(hex(blend.high))
  const color=new T.Color()
  for(let i=0;i<p.count;i++){
    const side=i<(slices+1)*(steps+1)
    const t=side?uv.getY(i):Number(p.getY(i)>0)
    const a=uv.getX(i)*2*Math.PI+copy*1.96
    const curl=Math.sin(3*a+6*t)+.42*Math.sin(7*a-4*t)
    const offset=(blend.ice&&t>0&&t<1?.066:0)*curl
    const height=t+offset
    if(side){
      const r=base+(rim-base)*height
      p.setXYZ(i,r*Math.sin(uv.getX(i)*2*Math.PI),.127*(height-.5),r*Math.cos(uv.getX(i)*2*Math.PI))
    }
    color.copy(low).lerp(middle,T.MathUtils.smoothstep(t-offset,.1,.51))
    color.lerp(high,T.MathUtils.smoothstep(t-offset,.5,.93))
    tint.setXYZ(i,color.r,color.g,color.b)
  }
  geo.setAttribute('color',tint)
  shape(cup,geo,lower,0,.068,0).name='cold-blend'
}

function clearWall(){
  const shell=glass(.163)
  shell.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      float rim=pow(1.-abs(dot(normal,eye)),3.);
      float line=1.-smoothstep(.01,.14,abs(reflect(-eye,normal).x-.63));
      diffuseColor.a+=.35*rim+.09*line;
      outgoingLight+=vec3(.44,.47,.51)*(rim+.74*line);
      #include <opaque_fragment>
    `)
  }
  return shell
}

// Use a single imprint for all copies in an order and keep the counter's
// cup dimensions. From the aisle, the swirls of milk distinguish iced
// matcha from the coffee in the next guest's hands.
type DrinkLine={p:Product;modifier:string;qty:number}
type Shop=Pick<Game,'brand'|'decor'>
type Request=Pick<Order,'takeaway'|'chairs'>

// Before an order can go to pickup, each serving is finished on its
// own. Keep the lid, modifiers and glazed tableware identical at both.
export type FinishingCup={shop:Shop;request:Request;modifier:string;side:1|-1}
export function finishCup(parent:T.Group,p:Product,{shop,request,modifier,side}:FinishingCup){
  // Leave the printed face visible across the working side of the bar.
  const tray=request.takeaway?group(parent,0,0,0,.26+side*2.145):parent
  return cups(tray,shop,request,[{p,modifier,qty:1}],1,false)
}

function cups(parent:T.Group,g:Shop,order:Request,lines:DrinkLine[],count:number,snack:boolean){
  const toGo=order.takeaway
  const style=designForPiece(resolveDesign(g.decor.theme,g.decor.design),g.decor.pieces?.[Number(order.chairs?.[0]?.split('-')[0])])
  let seal:T.MeshStandardMaterial|undefined
  let i=0,radius=0,grip=0,foot=0
  // Share the glass, porcelain, paper and lids across different recipes.
  // The tinted liquid and ice belong to just one line of the order.
  const materials=(cold:boolean)=>({
    shell:cold?clearWall():mat(toGo?0xfff1dd:style.ceramic,toGo?.75:.235),
    edge:mat(cold?0xfffbec:lid,cold?.32:.41),
  })
  let hotCup:ReturnType<typeof materials>|undefined,coldCup:ReturnType<typeof materials>|undefined
  let port:T.MeshStandardMaterial|undefined
  let ice:T.MeshStandardMaterial|undefined
  for(const {p,modifier,qty} of lines){
    const profile=vessel(p,toGo)
    const cold=p.temp==='iced'
    const color=drinkBlend(p,true,modifier)
    const {shell,edge}=cold?(coldCup??=materials(true)):(hotCup??=materials(false))
    const lower=mat(0xffffff,.35),top=mat(hex(color.top),.32)
    lower.vertexColors=true
    if(!toGo&&!cold){
      top.map=surfaceMap(p,color,false,true)
      if(top.map)top.color.setHex(0xffffff)
    }
    const a=toGo?profile.radius(0)*.001:cold?.03:p.base==='espresso'?.021:.03
    const r=toGo?profile.radius(1)*.001:cold?.039:p.base==='espresso'?.031:.046
    const h=toGo?profile.rim*.001:cold?.149:p.base==='espresso'?.055:.075
    if(!i){
      foot=a
      radius=toGo?(r+a)*.5:cold?.036:r
      grip=cold?.065:h*.414
    }
    for(let j=0;j<qty&&i<count;j++,i++){
      const x=count===1?(snack?.065:0):(i%2?-.061:.061)
      const z=count<3?0:i<2?.057:-.057
      const espresso=!toGo&&!cold&&p.base==='espresso'&&parent.userData.kind==='tray'
      // Turn the two handles out so either person can lift a drink
      // without reaching between hot cups.
      const turn=!toGo&&!cold&&x>0?Math.PI:0
      const cup=group(parent,x,espresso?.005:0,z,turn+(i%2?.26:-.26))
      cup.userData.foot=espresso?.038:a
      cup.name=(toGo?'takeaway-':'ceramic-')+p.id
      if(toGo||cold){
        if(!cold)paperCup(cup,shell,profile)
        else{
          const wall=[[0,0],[a,0],[a+.0006,.005],[r+.0007,h-.003],[r+.002,h]]
          // Spin a clear press-on lid with its shell. Separate transparent
          // meshes would sort against the other drinks on the same tray.
          if(toGo)wall.push([r+.003,h],[r+.003,h+.003],[r-.007,h+.008],[0,h+.008])
          else wall.push([r-.001,h])
          lathe(cup,shell,wall,20)
          icedColumn(cup,lower,color,a-.0005,r-.0017,i)
          cyl(cup,top,0,.133,0,r-.0017,.003,r-.0015,19)
          if(color.ice)for(const k of modifier==='Light ice'?[0]:[-1,0,1]){
            // Bevel the exposed corners of three partly submerged cubes.
            const block=lathe(cup,ice??=mat(0xa7bdb7,.128),[
              [.012,-.005],[.012,.002],[.008,.005],[0,.005],
            ],4)
            block.position.set(.018*k,.133,k?.009:-.014)
            block.rotation.set(.39*k,k*.91+.63*i,.24)
          }
        }
        if(toGo){
          seal=labelCup(cup,profile,g.brand,seal)
          if(cold){
            const straw=lathe(cup,edge,[[.0037,0],[.0037,.094],[.003,.094],[.003,.082]],9)
            straw.position.y=h-.019
            straw.rotation.set(.146,0,i%2?-.138:.16)
          }else{
            // Snap rim, raised drinking edge and recessed lid center.
            lathe(cup,edge,[[r-.001,h-.0028],[r+.003,h-.002],[r+.003,h+.002],
              [r-.001,h+.004],[r-.003,h+.013],[r-.004,h+.014],
              [r-.011,h+.014],[r-.013,h+.007],[r-.014,h+.006],[0,h+.006]],22)
            const opening=cyl(cup,port??=mat(0x100905,.93),0,h+.0141,r-.0074,.0023,.00032,.0023,10)
            opening.scale.x=2.83
          }
        }
      }else{
        if(espresso){
          // A small demitasse saucer fits the same slot in a four-cup tray.
          lathe(cup,shell,[[0,-.005],[.029,-.005],[.04,-.002],[.052,.003],
            [.053,.005],[.052,.007],[.049,.007],[.036,.002],[.029,0],[0,0]],23)
        }
        lathe(cup,shell,[[0,0],[a,0],[a+.0006,.0004],[a+.00085,.0025],[a+.002,.0038],
          [a+.004,h*.135],[r-.003,h*.44],[r,h-.002],
          [r-.0005,h],[r-.002,h+.0004],[r-.0035,h-.001],[r-.004,h*.78]],24)
        line(cup,shell,[[-r+.003,h*.84,0],[-r-.018,h*.88,0],[-r-.023,h*.623,0],[-r-.014,h*.344,0],[-r+.005,h*.331,0]],.0046,6,9)
        const liquid=cyl(cup,top,0,h-.01,0,r-.005,.004,r-.0035,24)
        liquid.rotation.y=-.11+i*.37-turn
      }
    }
  }
  if(parent.userData.kind==='tray'&&canPaint()){
    // Bake the contact patch into the non-slip liner for an in-house tray.
    // The takeaway carrier keeps the exposed kraft surface.
    const contact=toGo?new T.MeshBasicMaterial({color:0x291708,transparent:true,opacity:.78,depthWrite:false}):mat(0xffffff,.88)
    contact.map=canvasTex(256,224,c=>{
      if(!toGo){
        c.fillStyle=style.ink
        c.fillRect(0,0,256,224)
        c.fillStyle='#fff7e335'
        for(let y=3;y<224;y+=4)for(let x=3;x<256;x+=4)c.fillRect(x,y,1.6,1.5)
        c.strokeStyle=style.metal
        c.lineWidth=1.2
        c.strokeRect(5,5,246,214)
        stamp(c,{...g.brand,color:readable(style.ink,g.brand.color)},128,37,23)
      }
      for(const cup of parent.children){
        const x=128+cup.position.x*921,y=112+cup.position.z*956
        const radius=(cup.userData.foot+(toGo?.011:0))*926
        const gradient=c.createRadialGradient(x,y,0,x,y,radius+22)
        const shade=toGo?'#fff':'#100'
        gradient.addColorStop(0,shade)
        gradient.addColorStop(radius/(radius+22),shade+'d')
        gradient.addColorStop(.83,shade+'4')
        gradient.addColorStop(1,shade+'0')
        c.fillStyle=gradient
        c.fillRect(0,0,256,224)
      }
    })
    const base=plane(parent,contact,0,.00045,0,.274,.229,-Math.PI/2)
    base.castShadow=false
    base.name=toGo?'carrier-contact':'serving-mat'
  }
  return {radius,grip,foot,wood:style.wood}
}

function print(g:Game){
  const d=resolveDesign(g.decor.theme,g.decor.design)
  const m=mat(d.paper,.83)
  if(canPaint()){
    m.color.setHex(0xffffff)
    m.map=canvasTex(256,256,c=>{
      c.fillStyle=d.paper;c.fillRect(0,0,256,256)
      stamp(c,{...g.brand,color:readable(d.paper,g.brand.color)},128,128,97,d.paper)
    })
  }
  return m
}

function parcel(root:T.Group,g:Game,gift:boolean){
  const d=resolveDesign(g.decor.theme,g.decor.design)
  const kraft=mat(gift?d.paper:0xc7975e,.84),fold=mat(gift?d.accent:0x926638,.72)
  const width=gift?.24:.18,depth=gift?.121:.096,height=gift?.244:.18
  const bag=group(root,0,-height-.093,0)
  // Handles run across the hand on the outboard side of the hip.
  bag.rotation.y=-Math.PI/2
  bag.name=gift?'merchandise-bag':'bakery-bag'
  // A side gusset folds inward toward the top. Leave a narrow, shaded
  // opening between the two paper faces and crease both sides above the base.
  const inside=mat(gift?0x78604a:0x633f22,.89)
  const seam=kraft.clone()
  seam.color.multiplyScalar(.74)
  const tuck=gift?.033:.025
  const half=width*.5,halfDepth=depth*.5
  box(bag,kraft,0,.003,0,width,.006,depth)
  box(bag,inside,0,height-.025,0,width-2*tuck-.001,.003,depth-.002)
  // The wrapped purchase can just be seen through the open lip.
  const tissue=mat(0xebd9be,.98)
  for(const i of [-1,0,1]){
    const fold=box(bag,tissue,0,height-.02,halfDepth*.48*i,width*.65,.012,halfDepth*.49,.0021)
    fold.rotation.set(-.3+i*.36,-.06,.09*(i||.52))
  }
  for(const side of [-1,1]){
    const gusset=new T.PlaneGeometry(1,1,2,5)
    const p=gusset.attributes.position
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),t=p.getY(j)+.5
      const crease=x===0?tuck*(.075+.925*t):0
      p.setXYZ(j,side*(half-crease),height*t,-side*x*depth)
    }
    gusset.computeVertexNormals()
    seam.side=T.DoubleSide
    shape(bag,gusset,seam)
    for(const k of [-1,1]){
      const crease=box(bag,kraft,side*(half-.0012),.021,k*halfDepth*.49,.0026,.004,halfDepth*1.15)
      crease.rotation.x=k*.55
    }
    box(bag,kraft,0,height*.494,side*(halfDepth-.00086),width,height*.986,.0016)
    box(bag,inside,0,height-.009,side*(halfDepth-.00185),width-.001,.023,.0004)
  }
  for(const side of [-1,1]){
    box(bag,kraft,0,height*.973,side*depth*.5,width,.024,.0027)
    box(bag,fold,0,.012,side*(depth*.5+.0004),width-.001,.003,.001)
    plane(bag,print(g),0,height*.5,side*(depth*.5+.0006),width*.61,width*.61,0,side<0?Math.PI:0)
    line(bag,fold,[[-.051,height-.015,side*depth*.517],[-.046,height+.042,side*depth*.32],
      [-.029,height+.087,side*.007],[0,height+.093,side*.004],[.029,height+.087,side*.007],
      [.046,height+.042,side*depth*.32],[.051,height-.015,side*depth*.517]],.0033,6,16)
  }
}

// The pulp carrier is pressed in one piece with rounded corners, a
// tapered wall and a low rolled edge. The sides pinch in for a grip.
function pressedCarrier(root:T.Group){
  const pulp=mat(0xb39a7f,.94)
  if(canPaint()){
    pulp.map=canvasTex(128,128,c=>{
      const grain=random(419)
      const fleck=c.createImageData(128,128)
      for(let i=0;i<fleck.data.length;i+=4){
        const v=192+grain()*63
        fleck.data[i]=fleck.data[i+1]=fleck.data[i+2]=v
        fleck.data[i+3]=255
      }
      c.putImageData(fleck,0,0)
      c.fillStyle='#582a0a51'
      for(let i=0;i<186;i++)c.fillRect(grain()*128,grain()*128,1+grain()*2,.85)
    })
    pulp.map.wrapS=pulp.map.wrapT=T.RepeatWrapping
    pulp.map.repeat.set(2,2)
  }
  // The opening of each raised collar follows the cup foot,
  // including the smaller single shots.
  for(const cup of root.children.slice()){
    const r=cup.userData.foot
    if(!r)continue
    const collar=lathe(root,pulp,[[r+.012,0],[r+.009,.004],[r+.007,.015],
      [r+.006,.016],[r+.004,.016],[r+.0025,.013],[r+.001,.001]],14)
    collar.position.set(cup.position.x,0,cup.position.z)
  }
  const section=[[0,-.018],[.83,-.018],[.934,-.017],[.963,-.014],
    [1,.006],[.991,.009],[.977,.009],[.957,.007],[.925,0],[.83,0],[0,0]]
  const pan=lathe(root,pulp,section,32)
  const {position:p,uv}=pan.geometry.attributes
  for(let i=0;i<=32;i++){
    const side=Math.floor(i/8)%4,k=i%8
    const a=side*Math.PI/2+Math.min(k/4,1)*Math.PI/2
    const sx=side<2?1:-1,sz=side===0||side===3?1:-1
    const grip=k===6?.009:k===5||k===7?.002:0
    const radius=.019-grip
    const x=sx*.128*(side%2&&k>4?(6-k)*.5:1)+radius*Math.sin(a)
    const z=sz*.106*(side%2===0&&k>4?(6-k)*.5:1)+radius*Math.cos(a)
    section.forEach(([r,y],j)=>{
      const v=i*section.length+j
      p.setXYZ(v,r*x,y,r*z)
      uv.setXY(v,.5+r*x/.294,.5+r*z/.25)
    })
  }
  pan.geometry.computeVertexNormals()
}

// The lead carries the order from pickup. Additional pastries and gifts
// use a folded packet on the carrier. Guests collecting several drinks get
// a pulp tray. At a table the party gets individual cups and place settings.
export function carryOrder(g:Game,o:Order):Parcel|undefined{
  const p=g.products.find(p=>p.id===o.items[0]?.productId)
  if(!p)return
  const root=new T.Group() as Parcel
  root.name='carrying-'+o.id
  const drinks:DrinkLine[]=[]
  for(const [i,row] of o.items.entries()){
    const item=g.products.find(z=>z.id===row.productId)
    if(item?.temp)drinks.push({p:item,modifier:lineRequest(o,i),qty:row.qty})
  }
  const count=Math.min(4,drinks.reduce((n,d)=>n+d.qty,0))
  const extra=o.items.length>drinks.length
  const gift=o.items.some(item=>g.products.some(z=>z.id===item.productId&&z.category==='merch'))
  // A cashier can ring the pastry first. Choose the carrier from
  // the entire order so adding a drink never hides it inside a bag.
  const bag=count===0
  const tray=!bag&&(count>1||extra)
  root.userData={kind:bag?'bag':tray?'tray':'cup',grip:0,radius:0,gifts:gift}
  if(bag)parcel(root,g,gift)
  else{
    const {radius,grip}=cups(root,g,o,drinks,count,extra)
    Object.assign(root.userData,{radius,grip})
    if(tray){
      const d=resolveDesign(g.decor.theme,g.decor.design)
      if(o.takeaway)pressedCarrier(root)
      else{
        const timber=mat(d.wood,.72)
        box(root,timber,0,-.009,0,.294,.018,.251,.008)
        for(const side of [-1,1]){
          box(root,timber,0,.003,side*.12,.291,.017,.009,.003)
          box(root,timber,side*.142,.003,0,.009,.017,.239,.003)
        }
      }
      if(extra){
        const sleeve=group(root,count===1?-.053:count<4?-.068:0,0,count===1?0:count===2?-.091:count===3?-.056:0,.021)
        sleeve.name='folded-packet'
        const w=count===1?.105:count===2?.144:count===3?.094:.104
        const h=count===2||count===4?.032:.065
        // A four-cup tray has no space between the drinks. Slip the pack
        // underneath in the same two-handed grip.
        if(count===4)sleeve.position.y=-.018-h
        if(count<4&&canPaint())shade(sleeve,0,0,0,w*1.72,count===1?.221:.118,.64)
        const paper=mat(d.paper,.862)
        box(sleeve,paper,0,h*.5,0,w,h,count===1?.163:count===2?.044:.093,.003)
        plane(sleeve,print(g),0,h+.0005,0,h,h,-Math.PI/2)
      }
    }
  }
  // The four individual curved seals and the tinted liquid columns
  // keep their own UVs. Opaque cups, handles and lids share a draw.
  return batch(root) as Parcel
}
