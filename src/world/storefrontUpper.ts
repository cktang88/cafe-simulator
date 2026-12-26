import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {mat,pbr,random} from './build'
import {StreetMesh} from './streetMesh'

// Sightlines above the canopy need real depth between the stone surrounds,
// sash rails and curtains. One mesh per finish serves both upper floors.
export function upperStoreys(g:T.Group,d:InteriorDesign) {
  const brick=new StreetMesh(2.52),stone=new StreetMesh(1.7)
  const joinery=new StreetMesh(),glass=new StreetMesh()
  const frame=new T.Color(d.trim).lerp(new T.Color(d.iron),.68)
  const render=d.walls==='board' || d.walls==='subway'
  const wall=render ? new T.Color(d.wall) : new T.Color(0xf9b497).lerp(new T.Color(d.wood),.31)
  const sill=new T.Color(d.ceramic).lerp(new T.Color(d.paper),.24)
  const r=random(1297)
  function row(x:number,z:number,yaw:number,width:number,count:number) {
    for(const mesh of [brick,stone,joinery,glass])mesh.frame(x,z,yaw)
    brick.face(wall,0,7.514,0,width,6.47,.67,1.14)
    stone.box(sill,0,7.581,.035,width,.13,.131)
    stone.box(sill,0,10.699,.121,width+.05,.203,.315)
    joinery.box(frame,0,10.841,.098,width+.067,.096,.362)
    for(const side of [-1,1]) {
      for(let i=0;i<13;i++) {
        const w=i%2?.251:.398
        stone.box(sill,(width-w)*.5*side,4.733+.471*i,.046,w,.453,.11)
      }
    }
    for(let i=0;i<count;i++)for(let j=0;j<2;j++){
      const u=(i+.5-count*.5)*(width-.595)/count
      const y=5.961+j*3.062,h=2.012-.131*j,w=1.108
      // Deep shadows under lintels, a projecting lower sill, a fine
      // mid-rail and a few partially closed linen blinds.
      joinery.face(0x251f19,u,y,.015,w+.215,h+.235,.72,.12)
      joinery.face(frame,u,y,.026,w+.1,h+.084,.83,.65)
      const light=r()
      glass.face(0x577782,u,y,.052,w,h,.111+light*.309,1.387+light*.612)
      if(light<.46) {
        const l=h*(light+.242)
        joinery.face(0xb09d86,u,y+(h-l)*.5,.059,w-.055,l-.034,.63,.29)
        joinery.face(0xc0af8d,u,y+h*.5-l,.067,w-.041,.043,.93,.68)
      }
      for(const sign of [-1,1]) {
        joinery.box(frame,u+sign*(w*.5+.02),y,.075,.059,h+.124,.119)
      }
      joinery.box(frame,u,y,.096,w+.041,.068,.097)
      joinery.face(frame,u,y,.117,.042,h)
      const bottom=y-h*.5, top=y+h*.5
      stone.box(sill,u,bottom-.091,.086,w+.353,.135,.303)
      stone.box(sill,u,top+.133,.072,w+.297,.214,.221)
      stone.box(sill,u,top+.269,.085,w+.424,.073,.252)
      for(const sign of [-1,1])stone.box(sill,u+sign*w*.405,bottom-.223,.076,.117,.129,.157)
    }
  }
  row(0,-8.25,Math.PI,10.5,5)
  row(5.25,-1.85,Math.PI/2,12.8,6)
  const facing=pbr(render?'wall':'street-brick',0xffffff,1,1,.69,.97)
  if(render)facing.color.setRGB(2.3,3.2,5.2)
  else facing.color.setRGB(1.86,1.91,2.23)
  brick.draw(g,'upper storeys',facing)
  const marble=pbr('marble',0xffffff,1,1,.21,.89)
  marble.color.setRGB(1.48,1.99,2.82)
  stone.draw(g,'upper window surrounds',marble)
  joinery.draw(g,'upper sashes',mat(0xffffff,.53))
  glass.draw(g,'upper glazing',mat(0xffffff,.169,.4))
}
