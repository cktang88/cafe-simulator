import * as T from 'three'
import type {Pour} from '../sim/pours'
import type {Vessel} from './drinkware'

type Mark=Exclude<Pour,'plain'>
const {smoothstep:s,lerp}=T.MathUtils
const {sin,cos,PI}=Math

// Cup coordinates in meters. The first thin stream sinks beneath the
// crema. Lowering the pitcher floats the milk on top, then a final lift
// pulls a fine stem through it. The meter can return without undoing art.
export function milkPath(mark:Mark,v:Vessel,fill:number,finish:number,time:number) {
  const low=s(fill,.177,.394)
  const spread=s(fill,.32,.71)
  const lift=s(finish,.028,.45)
  const stem=s(finish,.07,.62)
  const away=s(finish,.56,1)
  const depth=.27+.39*s(fill,.125,.365)+.34*s(fill,.365,.934)
  const surface=(v.floor+depth*(v.level-v.floor))*.001
  const radius=v.radius(depth)*.001
  // The wrist pauses at each tulip lobe. A rosetta needs a continuous
  // ripple while retreating to the far side of the drink.
  const beats=mark==='rosetta'?5:3
  const arc=spread*beats*2*PI
  const width=mark==='rosetta'?.235:mark==='heart'?.062:.033
  const wave=width*sin(arc)*(1-.55*spread)
  const waiting=.034*sin(7*time)*s(spread,.75,1)
  const sweep=mark==='heart'?-.061-.144*spread:
      .361-.836*spread+(mark==='tulip'?.084*sin(arc):0)
  const a=lerp(.21*sin(8*time),wave+waiting,low)*(1-lift)
  const b=lerp(.19*cos(8*time),lerp(sweep,.814,stem),low)
  const x=radius*a,z=radius*b
  const offset=.081*(1-low)+.013+.037*lift+.071*away
  const pressure=mark==='tulip'?1-.58*low*(.5+.5*cos(arc))**3:1
  return {x,z,spread,stem,depth,away,pressure,height:Math.max(v.rim*.001+.014,surface+offset)}
}

// The shape itself is the one generated for the recipe, including grain
// and fine rings. Reveal its passes in fluid order, without redrawing or
// uploading either surface texture during the animation.
export function floatingMilk(cup:T.Group,mark:Mark) {
  type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const plain=cup.getObjectByName('liquid-surface') as Surface
  const foam=cup.getObjectByName('milk-surface') as Surface
  const {material}=foam
  const phase={value:new T.Vector3(0,0,mark==='heart'?1:0)}
  if(material.map&&plain.material.map){
    material.onBeforeCompile=shader=>{
      shader.uniforms.beforePour={value:plain.material.map}
      shader.uniforms.inkPhase=phase
      shader.fragmentShader=`uniform sampler2D beforePour;
        uniform vec3 inkPhase;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec3 crema=texture2D(beforePour,vMapUv).rgb;
          vec2 local=vec2(vMapUv.x-.5,.5-vMapUv.y)*2.;
          float r=length(local);
          float spread=inkPhase.x;
          float pull=inkPhase.y;
          float heart=inkPhase.z;
          // The first wide crescent curls around the new lobes.
          float border=smoothstep(.50,.74,r)*smoothstep(-.22,.11,local.y);
          float layer=.385-.48*local.y+.178*abs(local.x);
          float arrival=mix(layer,.14+.122*abs(local.x),border);
          float center=length(local-vec2(0.,-.066));
          float opening=mix(arrival,.038+.96*center,heart);
          float joined=smoothstep(opening-.076,opening+.076,spread);
          float thin=1.-smoothstep(.022,.072,abs(local.x));
          float stem=smoothstep(.79-.80*local.y,.92-.8*local.y,1.47*pull);
          float milk=mix(joined,joined*stem,thin*(1.-heart)*.68);
          milk=mix(milk,1.,smoothstep(.84,1.,pull));
          diffuseColor.rgb=mix(crema,diffuseColor.rgb,milk*smoothstep(.0,.11,spread));
        `)
    }
  }
  return (spread:number,stem:number)=>{
    phase.value.x=spread
    phase.value.y=stem
    plain.visible=false
    foam.visible=true
  }
}
