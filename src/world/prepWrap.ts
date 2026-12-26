import * as T from 'three'
import {canvasTex,group,lathe,line,mat,place,plane,shade,shape,vec} from './build'
import {stamp} from './brand'
import {productModel} from './products'
import {shot,type PrepRecipe,type PrepShot} from './prepStage'

const {sin,cos,PI}=Math
const {smoothstep}=T.MathUtils

function paperMaterial(r:PrepRecipe) {
  const kraft=r.product.category==='bakery'
  const paper=mat(kraft?0xbf8955:0xfff2e1,.82)
  paper.side=T.DoubleSide
  if(typeof document!=='undefined'){
    paper.map=canvasTex(512,512,c=>{
      c.fillStyle='#fff9ef';c.fillRect(0,0,512,512)
      c.globalAlpha=.135
      for(let x=72;x<512;x+=183)for(let y=69;y<512;y+=187)stamp(c,r.brand,x,y,56)
    })
  }
  return paper
}

// The first crease comes up against the side of the product, then the
// second folds over the top. The edges overlap in order beneath the seal.
function tissue(stage:PrepShot,r:PrepRecipe,w:number,h:number,d:number,z:number) {
  const paper=paperMaterial(r)
  plane(stage.still,paper,0,.00044,z,w,d,-PI/2)
  const sheets=[-1,1].map(sign=>{
    const mesh=shape(stage.live,new T.PlaneGeometry(1,1,34,18),paper)
    mesh.frustumCulled=false
    mesh.name='tissue'
    return {mesh,sign}
  })
  const seal=mat(0xffffff,.46)
  if(typeof document!=='undefined'){
    seal.map=canvasTex(256,256,c=>{
      c.fillStyle='#fff4db';c.beginPath();c.arc(128,128,127,0,2*PI);c.fill()
      stamp(c,r.brand,128,128,127)
    })
    seal.alphaTest=.5
  }
  const sticker=plane(stage.live,seal,0,h+.012,z,w*.34,w*.34,-PI/2)
  return (time:number,finish:number,measure:number)=>{
    for(const {mesh,sign} of sheets){
      const pos=mesh.geometry.attributes.position
      const flap=.585*w
      const fold=sign<0?smoothstep(finish,0,.71):smoothstep(finish,.18,.93)
      const angle=.42+.53*measure+.046*sin(3*time)+.08*sign
      const turn=angle*(1-fold)+PI*fold
      for(let i=0;i<pos.count;i++){
        const u=(i%35)/34,v=Math.floor(i/35)/18
        const p=u*(h+flap)
        const length=Math.max(0,p-h)
        const bow=sin(PI*v)*sin(u*PI)*w*.053*(1-fold)
        const x=w*.5+length*cos(turn)+bow
        const y=.00044+Math.min(p,h)+sin(turn)*length
        const ripple=w*.005*sin(43*v+u*18)*sin(PI*u)
        const overlap=sign>0?fold*.004*smoothstep(p,.72*h,h):0
        pos.setXYZ(i,x*sign,y+ripple+overlap,z+d*(v-.5))
      }
      pos.needsUpdate=true
      mesh.geometry.computeVertexNormals()
    }
    const sealed=smoothstep(finish,.81,1)
    sticker.visible=sealed>0
    sticker.position.y=h+.008+w*.173*(1-sealed)
    sticker.scale.setScalar(sealed)
  }
}

function plate(stage:PrepShot,r:number,z:number) {
  const plate=group(stage.still,0,0,z)
  const ceramic=mat(0xffecd0,.254),gold=mat(0xd7a168,.27,.84)
  lathe(plate,ceramic,[
    [0,.001],[.69*r,0],[.74*r,.002],[.92*r,.008],[r,.016],[r,.019],
    [.98*r,.021],[.96*r,.021],[.83*r,.011],[.72*r,.008],[0,.008],
  ],64)
  const ring=shape(plate,new T.TorusGeometry(.969*r,.00072,7,66),gold,0,.021,0)
  ring.rotation.x=PI/2
  // A dessert fork lies lengthwise beside the plate.
  const fork=group(plate,r+.035,.002,.006,-.085)
  line(fork,gold,[[0,.005,-.041],[0,0,-.016],[0,.003,.019],[0,.001,.072]],.0037)
  for(const i of [-1.5,-.5,.5,1.5]){
    const x=i*.0045
    line(fork,gold,[[0,.005,-.04],[x,.004,-.049],[x,.004,-.062],[x,.009,-.081]],.0011,6,8)
  }
  if(typeof document!=='undefined')shade(plate,0,.00027,0,r*2.46,r*2.29,.69)
}

export async function wrap(r:PrepRecipe) {
  const p=r.product
  const product=await productModel(p,r.brand,r.detail)
  if(p.base==='shirt'||p.base==='tote')product.rotation.x=-PI/2
  const bounds=new T.Box3().setFromObject(product,true)
  const size=bounds.getSize(vec(0,0,0)),center=bounds.getCenter(vec(0,0,0))
  const bakery=p.category==='bakery'
  const plated=bakery&&!r.order.takeaway
  const w=Math.max(size.x,.109)+.042,h=size.y+.012,d=Math.max(size.z,.079)+.039
  const z=.117, radius=Math.max(w,d)*.642,scale=Math.max(w,h,d)
  const s=shot('wrap',[0,h*.51,z],[.19*scale,(bakery?1.83:1.19)*scale,1.96*scale],
    [plated?radius*3.22:w*1.96,plated?radius*2:Math.max(w*.86,(h+d*.71)*1.15)])
  const base=plated?.00835:.001
  const anchor=group(s.live,0,base,z)
  place(anchor,product,-center.x,-bounds.min.y,-center.z)
  if(typeof document!=='undefined')shade(anchor,0,.00001,0,size.x*1.42,size.z*1.46,.64)
  if(plated)plate(s,radius,z)
  const fold=plated?null:tissue(s,r,w,h,d,z)
  s.pose=({time,measure=50,finish})=>{
    if(fold)fold(time,finish,measure/100)
    else {
      anchor.position.x=radius*(measure/100-.5)*.65*(1-finish)
      anchor.position.y=base+.014*(1-finish)
      anchor.rotation.y=(.19-measure*.0038)*(1-finish)
    }
  }
  return s
}
