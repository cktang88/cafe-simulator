import * as T from 'three'
import {canvasTex,group,random,shape} from './build'
import {scoredLoaf} from './shelfBread'
import type {Stationery} from './shelfStationery'

const tau=2*Math.PI
const {sin,cos,abs,pow}=Math

// Over-under strands use a repeating relief map. At a one-metre viewing
// distance the weave is visible without a separate mesh for every fibre.
function willow(){
  const map=canvasTex(512,256,c=>{
    const r=random(423)
    c.fillStyle='#57351c'
    c.fillRect(0,0,512,256)
    for(let i=0;i<16;i++){
      const x=32*i+16
      const g=c.createLinearGradient(x-10,0,x+10,0)
      g.addColorStop(0,'#664426')
      g.addColorStop(.48,'#dbac72')
      g.addColorStop(1,'#76502b')
      c.fillStyle=g
      c.fillRect(x-10,0,20,256)
    }
    for(let j=0;j<16;j++)for(let i=-1;i<=8;i++){
      const x=64*i+(j%2?48:16),y=16*j+8
      const g=c.createLinearGradient(0,y-8,0,y+8)
      g.addColorStop(0,'#7c4927')
      g.addColorStop(.2,'#e7bd83')
      g.addColorStop(.38,'#f3ce94')
      g.addColorStop(.7,'#bf8752')
      g.addColorStop(1,'#744020')
      c.save()
      c.translate(x,y)
      c.globalAlpha=.82+.18*r()
      c.beginPath()
      c.moveTo(-25,-6)
      c.quadraticCurveTo(0,-9,25,-6)
      c.lineTo(24,6)
      c.quadraticCurveTo(0,8,-25,6)
      c.closePath()
      c.clip()
      c.translate(-x,-y)
      c.fillStyle=g
      c.fillRect(x-28,y-8,56,16)
      for(let s=-1;s<=1;s+=2){
        const end=c.createLinearGradient(x,0,x+s*25,0)
        end.addColorStop(0,'#66300800')
        end.addColorStop(.7,'#66300826')
        end.addColorStop(1,'#4d2c0da8')
        c.fillStyle=end
        c.fillRect(x,y-8,s*25,16)
      }
      c.fillStyle='#46170017'
      for(let k=0;k<16;k++)c.fillRect(x-29+51*r(),y-7+14*r(),14*r(),.92)
      c.restore()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00085,roughness:.76,side:T.DoubleSide})
}

// A shallow market basket with a rolled rim and arched carrying handle.
// Both facing directions are modelled for the customer and barista views.
function weave(g:T.Group,m:T.Material,handle:boolean){
  function shell(profile:number[][],repeat:number){
    const geo=new T.PlaneGeometry(1,1,32,profile.length-1)
    const {position:p,uv}=geo.attributes
    for(let i=0;i<p.count;i++){
      const [f,y,v]=profile[Math.round(uv.getY(i)*(profile.length-1))]
      const angle=uv.getX(i)*tau
      const power=(t:number)=>Math.sign(t)*pow(abs(t),.76)
      p.setXYZ(i,.321*f*power(sin(angle)),y,.142*f*power(cos(angle)))
      uv.setXY(i,uv.getX(i)*repeat,v)
    }
    geo.computeVertexNormals()
    shape(g,geo,m)
  }
  shell([[0,.012,-.5],[.85,.012,0],[.86,.023,.12],[.968,.114,.96]],7)
  shell([[.84,0,0],[.86,0,.05],[.863,.014,.18]],6)
  shell([[.96,.104,0],[.999,.109,.04],[1,.119,.095],[.977,.127,.14],[.926,.124,.19],[.921,.113,.24],[.96,.104,.29]],10)
  if(handle){
    const curve=new T.CatmullRomCurve3([-.301,-.272,-.20,0,.20,.272,.301].map((x,i)=>
      new T.Vector3(x,[.092,.231,.313,.363,.313,.231,.092][i],-.016)))
    const tube=new T.TubeGeometry(curve,20,.012,6)
    const uv=tube.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*7,uv.getY(i)*.5)
    shape(g,tube,m)
  }
}

export function breadBaskets(crust:T.MeshStandardMaterial,labels:Stationery){
  let wicker:T.Material
  return (parent:T.Group,seed:number,handle:boolean)=>{
    wicker??=willow()
    const g=group(parent)
    const rand=random(seed*191)
    weave(g,wicker,handle)
    if(handle){
      for(const j of [-1,1,0]){
        // The upper loaf bridges both shoulders, supported at its ends.
        const geo=scoredLoaf((seed+4+j)%3,false,j?.226:.249,.083,seed+j,12)
        geo.rotateX(Math.PI*.5-.16*(j+1))
        geo.rotateZ(j?.056*j:-.03)
        geo.rotateY(j?(rand()-.5)*.115:-.214)
        geo.computeBoundingBox()
        shape(g,geo,crust,j*.121,(j?.012:.151)-geo.boundingBox!.min.y,j?0:.023)
      }
    }else{
      for(let j=-2;j<=2;j++){
        const geo=scoredLoaf((seed+4+j)%3,true,.295+.061*rand(),.045+rand()*.004,seed+j,12)
        geo.rotateY(.56*(rand()-.5))
        geo.rotateZ(-.127*j+.095*(rand()-.5))
        geo.rotateX(-.272-.165*rand())
        geo.computeBoundingBox()
        shape(g,geo,crust,.109*j,.012-geo.boundingBox!.min.y,-.104-geo.boundingBox!.min.z)
      }
    }
    labels.ticket(g,handle?'white':'baton',handle?.089:-.099,.027,.148,.051,.13,handle?.044:-.057,true)
  }
}
