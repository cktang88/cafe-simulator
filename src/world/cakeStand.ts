import * as T from 'three'
import {box,group,lathe,shade,shape} from './build'
import type {Palette} from './interior'
import type {Goods} from './retailGoods'
import type {Labels} from './retailCards'
import type {Facing} from './retailPlan'
import {pastryStands,registerPosition} from './places'
import {lampProbe,reflectedLamps} from './reflectedLamps'

// A thin rim of reflected light at grazing angles keeps the pastry visible
// through the shoulder. Use the same environment as the countertop. No
// offscreen refraction pass or scene copy for the two small domes.
function cloche(m:Palette){
  const lights=reflectedLamps(m.design)
  const glass=new T.MeshStandardMaterial({color:0xb0cac5,roughness:.094,metalness:.66,
    transparent:true,depthWrite:false,opacity:.039})
  glass.name='Hand-blown pastry glass'
  glass.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,lights)
    shader.fragmentShader=lampProbe+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float lineOfSight=clamp(dot(normalize(vViewPosition),normal),.0,1.);
      float grazing=pow(1.-lineOfSight,3.4);
      float specularPeak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
      vec3 here=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      // Narrow bright reflections sweep around the bell as the viewer
      // moves. Project the shop's four actual east windows onto the glass.
      float reach=(5.-here.x)/max(.05,ray.x);
      vec3 hit=here+ray*reach;
      float bay=clamp(floor((hit.z+6.49)/3.08+.5),0.,3.)*3.08-6.49;
      vec2 pane=vec2(hit.z-bay,hit.y-2.18);
      vec2 boundary=abs(pane)-vec2(1.14,1.34);
      float width=clamp(.011*reach,.05,.27);
      float sky=(1.-smoothstep(-width,width,max(boundary.x,boundary.y)))*smoothstep(.1,.4,ray.x);
      float post=abs(fract(pane.x/.464+.5)-.5);
      sky*=.35+.65*smoothstep(.03,.19,post);
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        sky*=smoothstep(.15,5.3,directionalLights[0].color.g);
      #endif
      float glint=counterLight(here,ray,.009);
      diffuseColor.a+=.63*grazing+.38*smoothstep(1.4,5.,specularPeak)+.124*sky+.38*glint;
      outgoingLight+=vec3(1.21,1.36,1.54)*sky+uBulb*glint*3.5;
      #include <opaque_fragment>
    `)
  }
  return glass
}

export function cakeStands(root:T.Group,m:Palette,goods:Goods,liner:T.Material,labels:Labels){
  const surface=registerPosition[1]
  const glass=cloche(m)
  for(const [i,[x,y,z]] of pastryStands.entries()){
    const g=group(root,x,surface,z)
    shade(g,0,0,0,.213,.211,.78,.64)
    // A waisted porcelain foot, weighted bottom ring and rolled edge.
    const foot=lathe(g,m.ceramic,[
      [0,.001],[.067,.001],[.07,.002],[.071,.006],[.069,.009],
      [.054,.014],[.036,.024],[.027,.037],[.022,.056],[.021,.091],
      [.024,.112],[.032,.127],[.051,.14],[.076,.149],[.076,.151],[0,.151],
    ],32)
    foot.scale.y=(y-.011)/.151
    lathe(g,m.brass,[[.067,.001],[.071,0],[.072,.003],[.071,.005],[.069,.006]],36)
    const plate=group(g,0,y,0)
    const clip=group(plate,0,0,0,i?-.24:.19)
    for(const side of [-1,1]){
      box(clip,m.brass,0,-.015,.117*side,.018,.024,.003)
      labels.mount(clip,14+i,0,-.039,.122*side,.92,side>0?0:Math.PI,-.18)
    }
    lathe(plate,m.ceramic,[
      [0,-.014],[.08,-.014],[.123,-.011],[.129,-.008],[.132,-.002],[.132,.003],
      [.131,.005],[.128,.006],[.125,.005],[.124,0],[0,0],
    ],44)
    lathe(plate,m.brass,[[.13,-.005],[.133,-.003],[.133,.001],[.131,.003]],48)
    const paper=shape(plate,new T.CircleGeometry(.114,48),liner,0,.00051,0)
    paper.castShadow=false
    paper.rotation.x=-Math.PI/2
    const dome=lathe(plate,glass,[
      [.115,.004],[.117,.001],[.12,.0003],[.122,.001],[.123,.004],[.122,.009],
      [.12,.012],[.12,.086],[.119,.096],[.116,.104],[.111,.112],[.104,.118],
      [.093,.123],[.08,.126],[.047,.129],[.027,.13],[.016,.132],[.015,.135],
      [.015,.14],[.011,.143],[.01,.149],[.012,.153],[.019,.159],[.021,.164],
      [.021,.169],[.018,.174],[.012,.177],[.006,.178],[0,.178],
    ],48)
    dome.receiveShadow=false
    lathe(plate,m.brass,[[.018,.131],[.019,.132],[.019,.135],[.016,.137],[.012,.138]],24)
  }

  return (stands:(Facing|null)[])=>{
    stands.forEach((line,i)=>{
      if(!line)return
      const [x,y,z]=pastryStands[i]
      const roll=line.product.base==='croissant'
      for(let j=0;j<line.count;j++){
        const side=line.count===1?0:j===0?-1:1
        // Turn a pair together on the diagonal. The long edges still
        // nest, but both pieces are visible from the till and the aisle.
        const dx=roll?.031:.054,dz=roll?.023:-.012
        goods.put(line,{
          at:[x+side*dx,surface+y+.00075,z+side*dz],
          yaw:roll?(side?.204+side*.043:-.52):.15*side,
          scale:line.count===2?1.013:1.098,
          footprint:roll?[.192,.128]:[.142,.144],
        })
      }
    })
  }
}
