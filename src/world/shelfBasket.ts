import * as T from 'three'
import {group,random,shape,texture} from './build'
import {scoredLoaf} from './shelfBread'
import type {Stationery} from './shelfStationery'

const tau=2*Math.PI
const {sin,cos,abs,pow}=Math

function willow(){
  const map=texture('shelf-willow-d')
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
        const geo=scoredLoaf((seed+4+j)%3,false,j?.226:.249,.083,seed+j,12,j===0)
        geo.rotateX(Math.PI*.5-.16*(j+1))
        geo.rotateZ(j?.056*j:-.03)
        geo.rotateY(j?(rand()-.5)*.115:-.214)
        geo.computeBoundingBox()
        shape(g,geo,crust,j*.121,(j?.012:.144)-geo.boundingBox!.min.y,j?0:.023)
      }
    }else{
      // Tuck four shorter batons into the gaps between the five baguettes.
      // The front row leans on the tall bread, which fans out against the rim.
      for(let j=-4;j<=4;j++){
        const short=j%2!==0
        const length=short?.209+rand()*.052:.316+rand()*.047
        const radius=short?.048+rand()*.006:.041+rand()*.004
        const geo=scoredLoaf((seed+4+j)%3,true,length,radius,seed+j,short?9:12)
        geo.rotateY(.77*(rand()-.5))
        geo.rotateZ(-.051*j+.118*(rand()-.5))
        geo.rotateX(short?-.347-.11*rand():-.224-.048*rand())
        geo.computeBoundingBox()
        shape(g,geo,crust,.051*j+.006*(rand()-.5),.012-geo.boundingBox!.min.y,short?.049:-.054)
      }
    }
    labels.ticket(g,handle?'white':'baton',handle?.089:-.099,.027,.148,.051,.13,handle?.044:-.057,true)
  }
}
