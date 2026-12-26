import * as T from 'three'
import {box,rod,type Point} from './build'
import type {Palette} from './interior'
import {StreetMesh} from './streetMesh'
import {lampColor} from './finishes'
import {oak,type InteriorDesign} from '../sim/design'
import {luminousCenters,pendants} from './pendantPlan'

// A pane reflects a small fraction of the room at normal incidence. At a
// grazing angle a much brighter strip of the environment is reflected.
export function paneGlass(moving=false,d:InteriorDesign=oak) {
  const lamps=luminousCenters(d).map(p=>new T.Vector4(p.x,p.y,p.z,p.radius))
  const tint=lampColor(d.bulb).multiplyScalar(.01*d.brightness)
  const material=new T.MeshStandardMaterial({
    side:moving ? T.DoubleSide : T.FrontSide,
    transparent:true,depthWrite:false,forceSinglePass:true,
    roughness:.148,metalness:.41,color:0xd0e1e1,opacity:.057,
  })
  material.onBeforeCompile=shader=>{
    shader.uniforms.paneLamps={value:lamps}
    shader.uniforms.paneTint={value:tint}
    shader.fragmentShader=`uniform vec4 paneLamps[${pendants.length}];
    uniform vec3 paneTint;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float incidence=abs(dot(normal,normalize(vViewPosition)));
      float edgeReflection=pow(clamp(1.-incidence,0.,1.),4.);
      diffuseColor.a+=.45*edgeReflection;
      outgoingLight=mix(outgoingLight,vec3(.73,.79,.78),edgeReflection*.39);
      // Reflect the view about the actual pane, so the images also follow
      // hinged leaves. Evaluate ray-to-sphere distance in room coordinates.
      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 here=cameraPosition-vViewPosition*mat3(viewMatrix);
      float shine=0.;
      if(ray.y>-.035||here.y>1.56){
        for(int i=0;i<${pendants.length};i++){
          vec4 bulb=paneLamps[i];
          vec3 delta=bulb.xyz-here;
          float reach=dot(delta,ray);
          vec3 miss=delta-max(.0,reach)*ray;
          // The narrower outer glint fades first as a lamp recedes. Blur
          // from surface imperfections grows with reflected distance.
          float width=bulb.w+.006*abs(reach);
          float d2=dot(miss,miss)/(width*width);
          float core=1.-smoothstep(.42,1.26,d2);
          float halo=.36/(1.+d2*.93);
          shine+=(core+halo)*(bulb.w/width);
        }
      }
      // Reflected light is on the room side of the glazing. Keep a warm
      // core even as the street changes from daylight to cool blue hour.
      float indoor=1.;
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        indoor=1.-smoothstep(.0,3.7,directionalLights[0].color.r);
      #endif
      float edgeFade=smoothstep(-.035,.014,ray.y)+smoothstep(1.56,1.84,here.y);
      vec3 warmth=mix(vec3(1.),vec3(1.28,.97,.75),indoor);
      outgoingLight+=paneTint*warmth*shine*min(1.,edgeFade)*mix(1.18,5.57,indoor);
      #include <opaque_fragment>
    `)
  }
  return material
}

// The movable door leaves already have their own glazing. These seven
// stationary panes include the curved fanlights and share a single draw.
export function windows(g:T.Group,m:Palette) {
  const panes=new StreetMesh()
  function aperture(x:number,z:number,angle:number,width:number,door=false){
    const r=width*.5-.04
    const rise=(door?.734:r)*Math.max(.06,m.design.windowArc*.01)
    const top=door?2.892:3.64-rise
    panes.frame(x,z,angle)
    const edge=(j:number):Point=>{
      const a=j*Math.PI/24
      return [-r*Math.cos(a),top+rise*Math.sin(a),-.048]
    }
    if(!door)panes.face(0xffffff,0,(top+.71)*.5,-.048,width-.15,top-.73)
    for(let j=0;j<24;j++){
      const a=edge(j),b=edge(j+1)
      panes.quad(0xffffff,[a[0],top-.01,-.048],[b[0],top-.01,-.048],b,a)
    }
  }
  aperture(0,-8,0,2.1,true)
  for(const side of [-1,1])aperture(side*2.9,-8,0,2.4)
  for(let j=0;j<4;j++)aperture(5,-6.49+j*3.08,-Math.PI/2,2.54)
  const pane=panes.draw(g,'room glazing',paneGlass(false,m.design))
  pane.receiveShadow=false
  // Cover the building joints at the sill returns and in the slender
  // reveals between the side frames, without changing the baked room.
  for(let j=0;j<4;j++) {
    const z=-6.49+j*3.08
    for(const side of [-1,1]){
      // A splayed casing bridges the sash and the plaster. A square
      // return at this angle mirrored the sky as a white hairline.
      const casing=box(g,m.trim,4.981,1.953,z+side*1.27,.073,3.91,.087)
      const p=casing.geometry.attributes.position
      for(let i=0;i<p.count;i++)if(p.getX(i)<0)p.setZ(i,p.getZ(i)*.565)
      casing.geometry.computeVertexNormals()
    }
  }
  for(const sign of [-1,1]){
    box(g,m.panels,sign*4.973,3.887,-1.85,.073,.079,12.33)
    box(g,m.panels,0,3.887,-1.85+sign*6.119,10,.079,.077)
  }
}

// A narrow keeper and lever on the central stile of each casement.
export function latch(parent:T.Group,m:Palette,bars:number,r:number,sill:number,top:number,guestSide=true) {
  const u=bars%2 ? r/bars : 0
  const handle=sill+(top-sill)*(bars===7?.5:bars===2?.39:.4)
  const y=guestSide&&m.design.dressing!=='open'?Math.max(handle,.864+m.design.privacy*.001):handle
  box(parent,m.brass,u,y,.038,.042,.106,.016)
  rod(parent,m.brass,[u,y,.042],[u,y,.086],.012,.009,8)
  rod(parent,m.brass,[u-.018,y,.086],[u+.089,y,.086],.011,.008,8)
}
