import * as T from 'three'
import {readable} from '../design/contrast'
import type {Brand} from '../sim'
import type {Palette} from './interior'
import {stamp} from './brand'
import {batch,box,canvasTex,cyl,group,line,mat,plane,random,shape} from './build'
import {registerPosition} from './places'

// An 80 mm thermal roll sits inside the unit. The cut edge curls away
// from the cashier so the preprinted header is visible above the blade.
function printer(root:T.Group,m:Palette,polymer:T.Material,brand:Brand){
  const shell=group(root,.767,0,.028,-.445)
  const seams=m.cord
  box(shell,seams,0,.005,0,.111,.01,.122,.004)
  box(shell,polymer,0,.039,0,.122,.068,.136,.008)
  box(shell,seams,0,.073,0,.118,.007,.132,.003)
  const lid=mat(0x303130,.31)
  box(shell,lid,0,.085,-.017,.122,.022,.102,.007)
  box(shell,polymer,0,.081,.053,.122,.018,.03,.006)
  box(shell,seams,0,.09,.034,.084,.008,.01,.001)
  box(shell,m.silver,0,.092,.04,.083,.002,.004)
  box(shell,seams,-.044,.09,.053,.021,.003,.011,.001)
  box(shell,lid,-.044,.092,.053,.019,.004,.009,.0017)
  box(shell,m.silver,-.044,.094,.053,.009,.00025,.0009)
  box(shell,m.brass,.048,.09,.054,.012,.002,.003)
  for(const x of [-.044,.044]){
    cyl(shell,m.silver,x,.044,.068,.0021,.00075,.0021,10).rotation.x=Math.PI/2
    box(shell,seams,x,.044,.06851,.0026,.00051,.0004)
  }
  box(shell,seams,0,.047,.068,.037,.012,.0008,.0003)
  box(shell,m.silver,0,.049,.06845,.019,.00085,.00035)
  box(shell,m.brass,-.012,.044,.06866,.004,.002,.0004)
  for(let i=0;i<7;i++)box(shell,seams,-.018+.006*i,.025,.068,.002,.016,.001)
  // A small strip of paper remains after the cutter shears the last receipt.
  const tape=canvasTex(256,224,c=>{
    c.fillStyle='#fffaf0';c.fillRect(0,0,256,224)
    c.font='bold 26px "DM Sans Variable", sans-serif'
    c.textAlign='center'
    c.fillStyle='#554f47'
    c.fillText(brand.name,128,52,215)
    for(let x=18;x<240;x+=10)c.fillRect(x,69,5,2)
  })
  const roll=new T.PlaneGeometry(.079,.069,30,9)
  const {position:p,uv}=roll.attributes
  for(let i=0;i<p.count;i++){
    const t=uv.getX(i)-.5,v=uv.getY(i)
    const a=v*(1.136+.1*t)
    const tear=v===1?(i%2)*.00081:0
    p.setXYZ(i,t*.079,.092+.058*Math.sin(a)+.002*t*t-tear,.036-.058*(1-Math.cos(a)))
  }
  roll.computeVertexNormals()
  shape(shell,roll,new T.MeshStandardMaterial({map:tape,side:T.DoubleSide,roughness:.84}))
  // A short lead drops through a brass cable grommet under the stand.
  line(root,seams,[[.796,.018,-.023],[.818,.005,-.069],[.86,.004,-.081],[.884,.006,-.062]],.0034,6,14)
  line(root,seams,[[.989,.068,.013],[.994,.014,-.043],[.943,.004,-.073],[.884,.006,-.061]],.0031,6,14)
  cyl(root,m.brass,.884,.0015,-.061,.025,.003)
  cyl(root,seams,.884,.003,-.061,.022,.0015)
}

function hardware(root:T.Group,m:Palette,polymer:T.Material){
  const seams=m.cord
  const pos=group(root,registerPosition[0],0,registerPosition[2],-.42)
  box(pos,seams,0,.0015,0,.146,.003,.129,.001)
  box(pos,m.brass,0,.016,0,.1566,.0015,.1396,.0006)
  box(pos,polymer,0,.032,0,.114,.006,.091,.003)
  const bezel=group(pos,0,.207,0)
  bezel.rotation.x=-.32
  box(bezel,m.silver,0,0,0,.29668,.19568,.002,.00094)
  box(bezel,polymer,0,0,-.0126,.123,.09,.005,.002)
  cyl(bezel,seams,0,.0915,.0102,.0025,.0007,.0025,12).rotation.x=Math.PI/2
  cyl(bezel,m.silver,0,.0915,.01056,.0011,.00016,.0011,12).rotation.x=Math.PI/2
  const bell=group(root,.942,0,.203)
  for(const y of [.009,.023,.033]){
    const ring=new T.TorusGeometry(y===.009?.056:y===.023?.0475:.046,.00115,5,48)
    shape(bell,ring,m.brass,0,y,0).rotation.x=Math.PI/2
  }
}

function packetPaper(m:Palette,brand:Brand){
  const {design:d}=m
  const paper=d.paper
  const grain=random(442)
  const scan=canvasTex(384,512,c=>{
    c.fillStyle=paper
    c.fillRect(0,0,384,512)
    const ink=readable(paper,brand.color)
    stamp(c,{...brand,color:ink},192,246,110)
    c.fillStyle=readable(paper,d.ink)
    for(const y of [52,428]){
      c.fillRect(20,y,344,3)
      c.fillRect(20,y+6,344,1)
    }
    for(let i=0;i<1100;i++){
      c.fillStyle=i%2?'#fff9e628':'#63361517'
      c.fillRect(grain()*384,grain()*512,1+grain()*4,.5+grain())
    }
    for(const x of [24,358]){
      const folded=c.createLinearGradient(x-13,0,x+10,0)
      folded.addColorStop(0,'#714c3200')
      folded.addColorStop(.62,'#4a291145')
      folded.addColorStop(.72,'#ffffff57')
      folded.addColorStop(1,'#ffffff00')
      c.fillStyle=folded;c.fillRect(x-13,0,23,512)
    }
  })
  return new T.MeshStandardMaterial({map:scan,roughness:.83,side:T.DoubleSide})
}

function pastryBags(root:T.Group,m:Palette,brand:Brand){
  const bags=group(root,.649,0,.205,-.245)
  const crease=mat(m.design.paper,.83)
  crease.color.multiplyScalar(.77)
  const paper=packetPaper(m,brand)
  const r=random(265)
  // Build the folded stack in three groups. Full-size sheets below the top
  // would resolve to subpixel slivers and leave broken white lines at the edge.
  for(let i=0;i<3;i++){
    const x=(r()-.5)*.006,z=(r()-.5)*.007
    const layer=group(bags,x,i*.0052,z,(r()-.5)*.076)
    box(layer,crease,0,.0026,0,.139,.0052,.185,.0011)
    if(i<2)continue
    const cover=new T.PlaneGeometry(.14,.186,20,14)
    const {position:p,uv}=cover.attributes
    for(let j=0;j<p.count;j++){
      const u=uv.getX(j),v=uv.getY(j)
      const fold=.00065*Math.sin(u*16)*Math.cos(v*8)+.00114*Math.abs(.5-v)
      const curl=.0024*v**11*(1+Math.sin(u*8+.91))
      const hem=v===1?(j%2)*.0009:0
      p.setXYZ(j,p.getX(j),.0062+fold+curl,-p.getY(j)+hem)
    }
    cover.computeVertexNormals()
    shape(layer,cover,paper)
  }
}

// Include the stand and bell in the same contact sheet as the paper. Keep
// soft edges below the props when the direct light is behind a cloud.
function contact(root:T.Group){
  const map=canvasTex(384,384,c=>{
    for(const [x,z,w,h,yaw] of [
      [.649,.205,.14,.184,-.245],[.767,.028,.116,.129,-.445],
      [.98,.025,.145,.126,-.42],[.942,.203,.075,.075,0],
    ]){
      c.save()
      c.translate((x-.5)*608,(z+.189)*608)
      c.rotate(-yaw)
      for(let i=10;i>=0;i--){
        const halfX=w*304+i*1.64,halfZ=h*304+i*1.64
        c.fillStyle='rgba(31,14,6,'+(.18-.016*i)+')'
        c.beginPath()
        c.roundRect(-halfX,-halfZ,2*halfX,2*halfZ,7+i*1.4)
        c.fill()
      }
      c.restore()
    }
  })
  const shadow=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-.8,opacity:.94})
  plane(root,shadow,.816,.00032,.127,.632,.632,-Math.PI/2)
}

export function counterKit(m:Palette,brand:Brand){
  const root=new T.Group()
  root.name='Till and packaging'
  const polymer=mat(0x363735,.49)
  printer(root,m,polymer,brand)
  hardware(root,m,polymer)
  pastryBags(root,m,brand)
  contact(root)
  batch(root)
  root.traverse(o=>o.userData.noBake=true)
  root.position.y=registerPosition[1]
  return root
}
