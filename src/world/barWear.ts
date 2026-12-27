import * as T from 'three'
import {barLayout} from './barLayout'
import {seeded} from './barMaterials'

// Service is a discrete visual change. Invalidate the expensive cached
// counter only when a band changes, never after every half point of wear.
export function serviceBand(condition:number){
  return condition<=35?4:condition<50?3:condition<75?2:condition<92?1:0
}

// A shared 19 cm splash pattern. R carries coffee droplets, G the pale
// mineral rim left by evaporating water and B loose fines from the chute.
// It is sampled in machine coordinates, so a splash stops at a real slot.
function residue(){
  const n=256
  const pixels=new Uint8Array(4*n*n)
  const random=seeded(42942)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4
    pixels[i+2]=Math.round(32+32*random())
    pixels[i+3]=255
  }
  for(let i=0;i<1800;i++){
    const x=n*random(),y=n*random()
    const channel=i<550?0:i<922?1:2
    const r=(channel===2?.88:1.96)*(.42+random()**5*(channel===1?2.6:1.8))
    const strength=.28+.71*random()
    const range=Math.ceil(r*1.33+1)
    for(let v=-range;v<=range;v++)for(let u=-range;u<=range;u++){
      const a=Math.floor(x)+u,b=Math.floor(y)+v
      const d=Math.hypot(a-x,(b-y)*.87)/r
      if(d>1.1)continue
      const ring=T.MathUtils.smoothstep(d,.62,.87)*(1-T.MathUtils.smoothstep(d,.89,1.1))
      const fill=(1-T.MathUtils.smoothstep(d,.49,1))*(channel===1?.15:1)
      const index=4*((b+n)%n*n+(a+n)%n)+channel
      pixels[index]=Math.max(pixels[index],Math.round(255*Math.max(fill,ring)*strength))
    }
  }
  // The fourth channel is a single 19 cm patch of splashback. Coffee
  // spits in fans around the spout, with a few fine trails dragged down
  // by gravity. A wiped area separates the denser small islands.
  for(let i=3;i<pixels.length;i+=4)pixels[i]=0
  for(let group=0;group<9;group++){
    const x=46+random()*154,y=21+random()**2*129
    const angle=(x-123)*.0022
    const count=5+Math.floor(11*random())
    for(let drop=0;drop<count;drop++){
      const a=x+33*(random()-.5),b=y+38*(random()-.5)
      const size=.38+random()**3*1.97
      const trail=drop===0?2+13*random():.82*random()
      const opacity=.33+random()*.51
      for(let j=-Math.ceil(trail+size+1);j<=size+1;j++)for(let k=-5;k<=5;k++){
        const z=Math.min(0,Math.max(j,-trail))
        const r=Math.sqrt((k-angle*z)**2+(j-z)**2)
        const duty=trail>3?.19+.81*Math.min(1,1+z/trail)**4:.96
        const u=Math.floor(a)+k,v=Math.floor(b)+j
        const d=(u+v*n)*4+3
        const bead=1-T.MathUtils.smoothstep(r,.6*size*duty,size*duty+.84)
        if(d>0&&d<pixels.length)pixels[d]=Math.max(pixels[d],Math.round(bead*opacity*255))
      }
    }
  }
  const texture=new T.DataTexture(pixels,n,n)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.needsUpdate=true
  return texture
}
let marks:T.DataTexture|undefined

const surface=/* glsl */`
  if(serviceState.x>.0){
    vec3 s=vEquipmentPoint;
    float stain=0.,chalk=0.,dust=0.;
    float wear=serviceState.x*(.42+.58*serviceState.x);
    vec2 uv=s.xy+vec2(.12*s.y,.052*s.x);
    if(serviceState.w>.5){
      // Spilled matcha falls on the ice lip. Scale collects at the water
      // line and around the skirt of the kettle and the metered spouts.
      float kettle=length(s.xz-vec2(.436,.124));
      float base=step(kettle,.076)*(1.-smoothstep(.035,.089,s.y));
      float bin=step(-.455,s.x)*step(s.x,.07)*step(s.z,-.12);
      float font=step(.078,s.x)*step(s.x,.302)*step(s.z,-.13);
      uv+=vec2(s.z*.8,.67*s.z);
      chalk=base+.69*bin+.47*font;
      stain=.58*bin*(1.-smoothstep(.092,.13,s.y));
      if(s.x>.86&&s.x<1.06&&s.y<.185)stain=.6;
    }else{
      float across=abs(s.x);
      float groupX=abs(across-serviceState.z);
      if(serviceState.y>.07)groupX=min(groupX,across);
      float center=1.-smoothstep(.066,.164,groupX);
      if(s.y>.071&&s.y<.084&&s.z>.002&&s.z<.272&&across<.339+serviceState.y){
        uv=s.xz;
        float gap=length(vec2(groupX,s.z-.127));
        float cup=1.-smoothstep(.0012,.0038,abs(gap-.053));
        stain=(.91+.31*cup)*(1.-smoothstep(.04,.146,gap));
        chalk=.29+.88*cup;
        dust=.57*center;
      }else if(abs(s.z)<.009&&s.y>.08&&s.y<.29&&across<.334+serviceState.y){
        stain=.68*center*(1.-smoothstep(.115,.234,s.y));
        chalk=.21*(1.-smoothstep(.109,.212,s.y));
      }else if(s.y>.211&&s.y<.295&&s.z>.061&&s.z<.193){
        stain=center*.61;
        chalk=.31;
      }else if(s.y>.11&&s.y<.194&&s.z>.147&&s.z<.225&&abs(across-.34-serviceState.y)<.018){
        chalk=1.18;
      }
      if(abs(s.x+.481+serviceState.y)<.087&&s.y<.20&&s.z>-.015&&s.z<.084){
        if(s.y<.064)uv=s.xz;
        dust=1.22;
        stain=.74;
      }
    }
    // Droplets bead on horizontal steel. A faint tail stretches the
    // wet ones down the rear panel under the spouts.
    bool rear=serviceState.w<.5&&abs(s.z)<.009&&s.y>.084;
    if(rear)uv=vec2(s.x*.86,s.y-.076+.011*cos(s.x*19.));
    vec4 pattern=texture2D(servicePattern,uv/.19);
    vec3 marks=pattern.rgb;
    if(rear&&stain>.0){
      float streak=smoothstep(.025,.18,abs(s.x+.13));
      marks.r=mix(.18*marks.r,.03*marks.r,streak)+.96*pattern.a;
    }
    float site=clamp(marks.r*stain*1.48+marks.b*dust*.75,0.,1.);
    float scale=clamp(chalk*(.11+marks.g*1.45),0.,1.);
    vec3 deposit=serviceState.w>.5?vec3(.168,.2,.044):vec3(.047,.022,.013);
    float light=clamp(dot(outgoingLight,vec3(.39,.65,.08)),.075,.94);
    outgoingLight=mix(outgoingLight,deposit*(.37+.64*marks.b+light),min(.97,site*wear*1.25));
    outgoingLight=mix(outgoingLight,vec3(.8,.69,.58)*(.22+light),scale*wear*.84);
  }
`

// The illuminated rim of the outer brew key, kettle switch and dispenser
// lamps shift from cream to amber below 50%, then red at the overnight mark.
const pilot=/* glsl */`
  if(serviceState.x>=.75){
    vec3 s=vEquipmentPoint;
    if((serviceState.w<.5&&s.y>.343&&s.y<.412&&s.z>.203&&
        (abs(abs(s.x-.0435)-serviceState.z)<.009||
         (serviceState.y>.07&&abs(s.x-.0435)<.009)))||
       (serviceState.w>.5&&(s.x>.32||s.y>.4))){
      outgoingLight=serviceState.x<1.?vec3(6.,.85,.035):vec3(5.,.08,.018);
    }
  }
`

// Localize material hooks, never buffers or scans. The shader handles
// changes even after the renderer has supplied its own software materials.
export function barWear(station:T.Group,condition=100){
  const tea=station.name==='Tea station'
  const {groups,offset}=barLayout(station.userData.level)
  const parameters=new T.Vector4(serviceBand(condition)*.25,offset*.001,-groups[0]*.001,+tea)
  for(const mesh of station.children){
    if(!(mesh instanceof T.Mesh))continue
    const key=mesh.name.split(' / ')[1]
    const lamp=key==='light'
    if(!lamp&&!['steel','gloss','chrome','rubber'].includes(key))continue
    const source=mesh.material as T.Material
    const {onBeforeCompile}=source
    const program=source.customProgramCacheKey()
    const material=mesh.userData.localPaint?source:source.clone()
    mesh.material=material
    mesh.userData.localPaint=true
    material.onBeforeCompile=(shader,renderer)=>{
      onBeforeCompile.call(material,shader,renderer)
      shader.uniforms.serviceState={value:parameters}
      if(!lamp)shader.uniforms.servicePattern={value:marks??=residue()}
      shader.vertexShader='varying vec3 vEquipmentPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nvEquipmentPoint=position;')
      shader.fragmentShader='varying vec3 vEquipmentPoint; uniform vec4 serviceState; uniform sampler2D servicePattern;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',(lamp?pilot:surface)+'\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey=()=>program+(lamp?'-pilot':'-deposit')
  }
  return (condition:number)=>{
    const amount=serviceBand(condition)*.25
    if(parameters.x===amount)return false
    parameters.x=amount
    return true
  }
}
