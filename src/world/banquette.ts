import * as T from 'three'
import {ball,box,cyl,group,line,shade,shape} from './build'
import type {Palette} from './interior'
import type {benchSpan} from './seating'
import {readingLight} from './tableSetting'

type Span=ReturnType<typeof benchSpan>

// One continuous slipcover over the back. The dimples deform the fabric
// around the actual buttons. Keep UVs in metres across all the channels.
function quilt(g:T.Group,m:Palette,width:number,lampX?:number){
  const channels=m.design.quilting==='channel'
  const tufted=m.design.quilting==='buttons'
  const cloth=m.seat
  const back=group(g,0,.672,-.245)
  back.rotation.x=-.096
  const w=width-.008,h=.447
  box(back,cloth,0,0,-.031,w,h,.15,.047)
  const bays=Math.round(w/(channels?.123:.205))
  const cols=bays*(channels||tufted?6:2),rows=tufted?20:8
  const cover=new T.PlaneGeometry(w-.002,h-.002,cols,rows)
  const p=cover.attributes.position,uv=cover.attributes.uv
  const press=(x:number,y:number)=>{
    let t=0
    // Three staggered rows, with the same spacing on both sides of a seam.
    for(let i=-1;i<=1;i++){
      const u=x*bays/w-(i?.5:0)
      const dx=(u-Math.round(u))*w/bays,dy=y-i*h*.25
      t+=Math.exp(-310*(dx*dx+dy*dy))
    }
    return t
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const k=(cols+1)*j+i
    const x=p.getX(k),y=p.getY(k)
    const fold=channels?Math.pow(Math.abs(Math.sin(i*Math.PI/6)),.58):1
    const edge=Math.min(1,(w*.5-Math.abs(x))*27,(h*.5-Math.abs(y))*22)
    const roll=1-(1-edge)**2
    const depth=tufted?.09-.039*press(x,y):.060+.036*fold
    p.setZ(k,.006+roll*(depth-.006))
    uv.setXY(k,x+.5,y+.5)
  }
  cover.computeVertexNormals()
  if(lampX===undefined)shape(back,cover,cloth)
  else{
    // Reflected colour from the cap reaches the top folds. The overhang
    // shields the lower cushion. Keep the user-selected cloth and its grain.
    const lit=cloth.clone()
    lit.onBeforeCompile=cloth.onBeforeCompile
    lit.vertexColors=true
    const warm=m.lamp.emissive.clone().multiplyScalar(.99*m.lamp.emissiveIntensity)
    const colors=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
    for(let k=0;k<p.count;k++){
      const dx=p.getX(k)-lampX,dy=h*.5-p.getY(k)
      const gain=Math.exp(-18*dx*dx-10*dy)
      colors.setXYZ(k,1+warm.r*gain,1+warm.g*gain,1+warm.b*gain)
    }
    cover.setAttribute('color',colors)
    shape(back,cover,lit)
  }
  if(tufted)for(let i=-1;i<=1;i++){
    const count=bays-((bays%2===0)===(i===0)?1:0)
    for(let j=0;j<count;j++){
      const x=(j-(count-1)*.5)*w/bays
      const stud=ball(back,m.brass,x,i*h*.25,.054,.0125,7)
      stud.scale.z=.63
    }
  }
}

function slipSeat(g:T.Group,m:Palette,w:number,lampX?:number){
  box(g,m.seat,0,.388,.018,w-.005,.154,.542,.05)
  // Rolled welt around the front of the cushion, along its two eased corners.
  const end=w*.5-.004
  line(g,m.seat,[[-end,.419,.223],[-end+.007,.419,.265],[-end+.04,.419,.288],
    [0,.419,.289],[end-.04,.419,.288],[end-.007,.419,.265],[end,.419,.223]],.004,6,24)
  quilt(g,m,w,lampX)
  shade(g,0,0,0,w*1.37,1.19,.63,.491)
}

export function sofa(g:T.Group,m:Palette){
  const w=1.42
  box(g,m.trim,0,.19,0,w,.259,.594,.03)
  slipSeat(g,m,w)
  for(const side of [-1,1]){
    box(g,m.seat,side*(w*.5-.036),.422,0,.145,.396,.664,.064)
    const pillow=box(g,side===1?m.accent:m.white,side*.516,.593,-.038,.245,.299,.167,.08)
    pillow.rotation.set(-.29,.08,side*-.213)
    for(const t of [-1,1])cyl(g,m.brass,side*w*.41,.043,.214*t,.029,.086)
  }
}

export function banquette(g:T.Group,m:Palette,span:Span){
  const {width:w,center,wall}=span
  const cabinet=group(g,center,0,0)
  cabinet.name='fitted bench'
  const length=w-.002
  const radius=.004+.012*m.design.corner/100
  // Recessed toe, brass shoe and face frame all stop at the joint. The cap
  // overhangs the cushioning by 15 mm and meets its mate on the next bench.
  box(cabinet,m.iron,0,.041,-.038,length,.082,.535)
  box(cabinet,m.brass,0,.054,.231,length,.021,.008)
  box(cabinet,m.trim,0,.196,-.02,length,.239,.588,radius)
  box(cabinet,m.wood,0,.193,.277,length-.094,.151,.014,.006)
  for(const y of [.11,.277])box(cabinet,m.brass,0,y,.273,length-.081,.005,.018)
  box(cabinet,m.trim,0,.488,-.356,length,.836,.108,radius)
  box(cabinet,m.wood,0,.909,-.311,length,.036,.216,.004)
  box(cabinet,m.brass,0,.906,-.203,length,.004,.003)
  const lampX=wall&&m.design.arrangement!=='lamp'?length*.5-.30:undefined
  slipSeat(cabinet,m,length,lampX)
  if(lampX!==undefined){
    // Align with the near end of this panel. Even the last seat has enough
    // shoulder room to lean back under the largest shade.
    readingLight(group(cabinet,lampX,.9271,-.311),m,false)
  }
}
