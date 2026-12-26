import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Product } from '../sim'
import { finish } from './backFinish'
import { half, type Pair, type V } from './backKit'
import { laminated } from './backPastry'
import {crumbs,liner} from './pastryLiners'

/** Countertop-size silhouettes for the production racks. Vertex tinting
 * keeps one material for the crust, fillings, toppings and paper liners. */
function shapes() {
  const pieces:T.BufferGeometry[]=[]
  function add(g:T.BufferGeometry, tint:number, p:V=[0,0,0]){
    const c=new T.Color(tint)
    const pos=g.attributes.position
    const rgb=g.attributes.color ?? new T.BufferAttribute(new Float32Array(pos.count*3),3)
    for(let i=0;i<pos.count;i++) {
      const light=g.attributes.color ? 1 : .74+.31*Math.min(1,(pos.getY(i)+p[1])*39)
      const r=g.attributes.color ? rgb.getX(i) : light
      const green=g.attributes.color ? rgb.getY(i) : light
      const b=g.attributes.color ? rgb.getZ(i) : light
      rgb.setXYZ(i,c.r*r,c.g*green,c.b*b)
    }
    g.setAttribute('color',rgb)
    pieces.push(g.translate(...p))
  }
  function done() {
    const geometry=mergeGeometries(pieces)
    pieces.length=0
    return geometry
  }
  function pastry(profile:Pair[],tint:number,n=21,ripple=0) {
    const geometry=new T.LatheGeometry(profile.map(pair=>new T.Vector2(...pair)),n)
    const pos=geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      const a=i/profile.length
      const r=1+.012*Math.cos(a*6.28/n*7)+ripple*Math.cos(Math.PI*Math.floor(a))
      pos.setXYZ(i,pos.getX(i)*r,pos.getY(i),pos.getZ(i)*r)
    }
    geometry.computeVertexNormals()
    add(geometry,tint)
  }
  function dot(p:V,scale:V,tint:number) {
    add(new T.SphereGeometry(1,8,5).scale(...scale),tint,p)
  }
  function sprinkle(radius:number,y:number,colors:number[],size:number,n=12) {
    for(let i=0;i<n;i++){
      const a=i*2.4,d=Math.sqrt((i+.5)/n)*radius
      add(new T.BoxGeometry(size,.74*size,.8*size).rotateX(i*.77).rotateY(a),colors[i%colors.length],[Math.sin(a)*d,y,Math.cos(a)*d])
    }
  }
  function line(points:V[],radius:number,color:number){
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),points.length,radius,5),color)
  }

  add(laminated(()=>.47,true),0xf8b461)
  const croissant=done()
  pastry([[.05,0],[.066,.003],[.069,.009],[.065,.016],[.05,.022],[0,.023]],0xd79042)
  sprinkle(.058,.019,[0xd69350,0xa76530,0xe9a759],.006,15)
  const cookie=done()
  pastry([[.036,0],[.046,.052],[0,.052]],0xbc7541,40,.044)
  pastry([[.034,.042],[.056,.045],[.059,.054],[.049,.07],[.033,.08],[0,.084]],0xeaa34f)
  sprinkle(.03,.081,[0x72462b,0xb77739],.008)
  const muffin=done()
  for (const [y,height,color] of [[0,.028,0xbe7033],[.028,.009,0xffdfa4],[.037,.028,0xd3954f],[.065,.012,0xffecd1]]) {
    add(new T.CylinderGeometry(.109,.109,height,9,1,false,-.46,.92),color,[0,y+height*.5,-.066])
    for(const side of [-1,1])add(new T.BoxGeometry(.001,height,.109).rotateY(side*.46),color,[side*.0242,y+height*.5,-.017])
  }
  const cake=done()
  pastry([[.046,0],[.067,.004],[.076,.023],[.069,.046],[.057,.056],[0,.055]],0xde843a)
  line(Array.from({length:41},(_,i)=>[Math.sin(i*.51)*i*.0015,.056,Math.cos(i*.51)*i*.0015] as V),.004,0x73331a)
  const bun=done()
  pastry([[.049,0],[.065,.008],[.066,.023],[.062,.035],[.068,.041],[.061,.05],[.035,.056],[0,.058]],0xf5c281,18,.067)
  sprinkle(.05,.056,[0xb96b27,0xe9ae63,0xffe4b2],.009)
  const scone=done()
  add(new T.BoxGeometry(.111,.039,.106),0x4b2319,[0,.0195,0])
  add(new T.BoxGeometry(.112,.007,.107),0x75432e,[0,.042,0])
  sprinkle(.047,.046,[0x36130a,0x553920,0x573025],.012)
  const brownie=done()
  pastry([[.043,0],[.053,.002],[.065,.032],[.061,.037],[.054,.033],[0,.026]],0xd5893f,36,.032)
  dot([0,.028,0],[.056,.012,.056],0xffd984)
  const tart=done()

  // A separate instance layer lets a rack hold variations of a recipe.
  sprinkle(.042,0,[0xffffff,0xe7b58c],.009,19)
  const chips=done()
  for(let i=0;i<5;i++) dot([.023*Math.cos(i*1.29),.009,.023*Math.sin(i*1.29)],[.013,.014,.013],i%2?0xc93540:0x612343)
  const berries=done()
  line(Array.from({length:50},(_,i)=>[(.029-i*.00052)*Math.sin(i*.41),.004+i*.00053,(.029-i*.00052)*Math.cos(i*.41)] as V),.009,0xffebcd)
  const cream=done()
  for(let i=-2;i<=2;i++) line([[-.036,.001,.014*i],[-.017,.005,.014*i+.003],[.012,.004,.014*i-.006],[.036,.001,.014*i-.012]],.0027,0xffffff)
  const glaze=done()
  return {croissant,cookie,muffin,cake,bun,scone,brownie,tart,chips,berries,cream,glaze}
}

const heights:Record<string,number>={croissant:.061,cookie:.023,muffin:.084,cake:.077,bun:.058,scone:.058,brownie:.046,tart:.04}
const flavor:Record<string,number>={matcha:0x8fd665,berry:0xff8eaa,rose:0xffbdcd,chocolate:0x8a5747,caramel:0xd9a260,hazelnut:0xdaae85,cinnamon:0xd8a16a,citrus:0xffeda3}
const coatings:Record<string,[string,number]>={
  cream:['cream',0xfff7eb],foam:['cream',0xe4d9ad],chips:['chips',0x47251a],nuts:['chips',0xd59a55],
  berries:['berries',0xffffff],glaze:['glaze',0xfff6ee],drizzle:['glaze',0x985419],
}

function contact(){
  const data=new Uint8Array(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const edge=Math.min(1,Math.max(0,(Math.hypot(y-15.5,x-15.5)-6)/9.5))
    data.set([255,255,255,Math.round(185*(1-edge*edge*(3-2*edge)))],(y*32+x)*4)
  }
  const map=new T.DataTexture(data,32,32)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,color:0x180800})
}

export function ovenGoods(root:T.Group){
  const bins:Record<string,T.InstancedMesh>={}
  const material=finish('crumb','kitchen')
  const matrix=new T.Matrix4(),color=new T.Color()
  const vector=new T.Vector3()
  const geometry={...shapes(),liner:liner(),crumbs:crumbs(),contact:new T.PlaneGeometry(1,1).rotateX(-half)}
  for(const [id,shape] of Object.entries(geometry)){
    const sheet=id==='liner'
    const draw=new T.InstancedMesh(shape,id==='contact'?contact():sheet?finish('paper','kitchen'):material,sheet?15:8*6+7*9)
    draw.name='back · '+id
    draw.count=0
    draw.userData.noBake=true
    if(id!=='contact') {
      draw.setColorAt(0,color)
      draw.castShadow=!sheet;draw.receiveShadow=true
    }
    draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(draw)
    bins[id]=draw
  }
  function add(id:string,tint:T.Color) {
    const draw=bins[id]
    draw.setMatrixAt(draw.count,matrix)
    if(draw.instanceColor) draw.setColorAt(draw.count,tint)
    draw.count++
  }
  function paper(position:V,angle:number,key:number,rise:number,cool:boolean){
    const [x,y,z]=position
    matrix.makeRotationY(angle+(key%2)*Math.PI+Math.sin(key*7)*.017)
      .scale(vector.set(cool?.619:.716,1,cool?.532:.566)).setPosition(x,y,z)
    const grease=.78+.14*Math.sin(key*5)
    color.setRGB(.81+.18*grease,.74+.29*grease,.67+.36*grease)
    color.lerp(white,1-rise)
    add('liner',color)
  }
  const white=new T.Color(0xffffff)
  function place(p:Product,position:V,angle:number,rise:number,scale=1,cool=false,key=0) {
    const [x,y,z]=position
    const top=heights[p.base]??.045
    // A stable slot seed keeps browning and crumb placement locked to the
    // pastry while a tray slides or a neighbouring sheet empties.
    const seed=key*17.13+3.74
    angle+=.19*Math.sin(seed)
    const size=scale*(.991+.039*Math.cos(seed*1.66))
    const yScale=(.62+.38*rise)*size*(1+.061*Math.sin(seed*3.7))
    const caramel=rise*(.5+.5*Math.cos(seed*6.1))
    // Dough rises and caramelizes. Finishing ingredients go on the rack,
    // outside the hot chamber.
    matrix.makeRotationY(angle).scale(vector.set(size,yScale,size*(1+.055*Math.sin(seed*1.1)))).setPosition(x,y,z)
    color.setHex(flavor[p.flavor]??0xffffff)
    color.setRGB(color.r*(1.26-rise*.26),color.g*(2.53-rise*1.53),color.b*(4.1-rise*3.1))
    color.multiplyScalar(.99-.18*caramel)
    color.g*=1-.18*caramel
    color.b*=1-.28*caramel
    add(p.base,color)
    if((cool || p.topping==='chips' || p.topping==='nuts') && coatings[p.topping]){
      const [type,tint]=coatings[p.topping]
      matrix.setPosition(x,y+top*yScale,z)
      add(type,color.setHex(tint))
    }
    if(cool){
      matrix.makeRotationY(seed).scale(vector.set(size,1,size)).setPosition(x,y,z)
      add('crumbs',color.setHex(p.base==='brownie'?0x683421:0xffffff))
    }
    matrix.makeRotationY(angle).scale(vector.set((p.base==='croissant'?.27:.19)*size,1,.17*size)).setPosition(x,y+.0006,z)
    add('contact',color)
  }
  function update(draw:()=>void){
    for(const mesh of Object.values(bins))mesh.count=0
    draw()
    for(const mesh of Object.values(bins)){
      mesh.visible=!!mesh.count
      if(!mesh.count)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
      mesh.computeBoundingBox()
    }
  }
  return {update,place,paper}
}
