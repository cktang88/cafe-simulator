import * as T from 'three'
import {mat,lit,dispose,type Point} from './build'
import {hue,StreetMesh,type Finish} from './streetMesh'
import {traffic} from './traffic'

const {abs,PI,sin,cos}=Math
const tire=.316,axle=1.269
const rubber=0x17191e,black=0x101218,silver=0xa2a6a8,alloy=0x676d75
const paints=[0x28536a,0xd1c8b8,0x773732,0x606967,0x233534]
const ends=[-1,1]
type Section=[x:number,h:number,r:number]

// The exterior shell points down +x. Each station is [length, height,
// half-width]. The wheel wells cut into the lower sill's actual contour.
function station(sections:Section[],x:number){
  const index=Math.max(1,sections.findIndex(p=>p[0]>=x))
  const a=sections[index-1],b=sections[index]
  const t=T.MathUtils.clamp((x-a[0])/(b[0]-a[0]),0,1)
  return {h:a[1]+t*(b[1]-a[1]),r:a[2]+t*(b[2]-a[2])}
}
const shoulders:Section[]=[
  [-2.031,.795,.64],[-1.98,.883,.744],[-1.912,.926,.797],[-1.773,.964,.845],
  [-1.45,.965,.856],[-.85,.941,.859],[-.21,.923,.854],[.516,.904,.852],
  [1.11,.892,.851],[1.34,.864,.84],[1.63,.807,.814],
  [1.81,.776,.782],[1.951,.719,.711],[2.018,.664,.585],[2.041,.623,.468],
]
function ordered(rows:Point[][],sign:number){return sign>0?rows:rows.reverse()}
function raised(a:Section[],x:number,sign:number,dy=0,dz=0):Point{
  const {h,r}=station(a,x)
  return [x,h+dy,sign*(r+dz)]
}

function coachwork(paint:StreetMesh,trim:StreetMesh){
  for(const s of ends){
    const length=shoulders.map(([x])=>x)
    for(const center of [-axle,axle]){
      const well:Point[][]=[]
      // Tire, rolled arch lip, and shadowed liner follow the same curve.
      for(let i=0;i<=14;i++){
        const t=i*PI/14,x=center-.365*cos(t),y=tire+.365*sin(t)
        const {r}=station(shoulders,x)
        length.push(x)
        well.push([[x,y,s*(r+.023)],[x,y,s*.613]])
      }
      length.push(center-.372,center+.372)
      trim.loft(black,ordered(well,-s))
      trim.tube(rubber,well.map(([p])=>p),[.014],4)
    }
    const panels:Point[][]=[]
    for(const x of length.sort((a,b)=>a-b)){
      const {h,r}=station(shoulders,x)
      const distance=abs(abs(x)-axle)
      const skirt=.204+Math.max(0,abs(x)-1.63)*.204
      const y=distance<=.365001?tire+Math.sqrt(Math.max(0,.365**2-distance**2)):skirt
      const arch=distance<=.365001?1:0
      const span=h-y
      panels.push([
        [x,y,s*(r-.048+.071*arch)],
        [x,y+.054*span,s*(r-.018+.045*arch)],
        [x,y+.214*span,s*(r+.003+.03*arch)],
        [x,y+.677*span,s*(r+.033)],
        [x,h-.176*span,s*(r+.043)],
        [x,h-.128*span,s*(r+.039)],
        [x,h-.053*span,s*(r+.017)],
        [x,h,s*r],
      ])
    }
    paint.loft(0xffffff,ordered(panels,s),[.31,.53,.828,.865,.956,1.12,1.08,1.05])
    trim.box(rubber,0,.221,s*.823,1.837,.081,.066,true)
    trim.rod(alloy,[-.85,.245,s*.854],[.866,.245,s*.852],.011,.011,4)
    // The beltline falls towards the hood with the rising door crease.
    const belt=[-1.71,-1.43,-.85,-.21,.516,1.12]
    trim.tube(black,belt.map(x=>raised(shoulders,x,s,.004,.005)),[.016],5)
    trim.tube(silver,belt.map(x=>raised(shoulders,x,s,.005,.021)),[.008],4)
    for(const x of [-.236,.835,-1.308]){
      const y=abs(x)>1?.684:.282
      const {h,r}=station(shoulders,x)
      const span=h-y
      const side:Point[]=[[x,h-.008,s*(r+.011)],[x-.007,h-.179*span,s*(r+.046)],[x-.045,(y+h)*.5,s*(r+.027)],[x-.041,y,s*(r+.004)]]
      trim.tube(0x37373a,side,[.0054],4)
    }
    for(const x of [-1.008,-.074]){
      const {h,r}=station(shoulders,x)
      trim.rod(rubber,[x-.081,h-.117,s*(r+.038)],[x+.072,h-.115,s*(r+.038)],.027,.026)
      trim.rod(silver,[x-.065,h-.106,s*(r+.052)],[x+.069,h-.104,s*(r+.052)],.014,.016)
    }
    // A narrow stalk and body-colour cap keep both mirrors clear of the glass.
    trim.rod(rubber,[.814,.918,s*.811],[.801,.981,s*.921],.026,.022)
    paint.tube(0xffffff,[[.775,1.01,s*.843],[.781,1.011,s*.93],[.794,1.02,s*.975],[.813,1.025,s*.994]],[.032,.067,.046,.005],8)
    trim.tube(0x545a61,[[.726,1.008,s*.87],[.722,1.009,s*.94],[.741,1.019,s*.978]],[.016,.04,.006],7)
  }
  trim.box(black,0,.311,0,3.667,.182,1.348,true)
  // A very shallow crown across the hood catches the sky on sunny days.
  for(const end of ends){
    const xs=end<0?shoulders.filter(a=>a[0]<=-1.773):shoulders.filter(a=>a[0]>=1.11)
    const bonnet:Point[][]=xs.map(([x,h,r])=>[-1,-.864,-.673,-.339,0,.339,.673,.864,1]
      .map(t=>[x,h+.079*(1-t*t),t*r] as Point))
    paint.loft(0xffffff,bonnet.reverse())
    const [x,h,r]=end<0?shoulders[0]:shoulders[shoulders.length-1]
    const grille:Point[][]=[]
    for(const t of [-1,-.911,-.685,-.42,0,.42,.685,.911,1]){
      const px=x+end*.031*(1-t*t)
      grille.push([[px-end*.011,.289,r*t],[px,.329,r*t],[px,.58,r*t],[x,h+.078*(1-t*t),r*t]])
    }
    paint.loft(0xffffff,ordered(grille,-end),[.53,.72,.89,1])
    trim.box(black,x,.316,0,.049,.081,r*1.97,true)
    const nose=x+.042*end
    if(end>0){
      trim.box(rubber,nose,.482,0,.027,.228,.812,true)
      for(let i=0;i<5;i++)trim.box(i===4?silver:alloy,nose+end*.015,.399+i*.048,0,.012,.013,.793,true)
    }else trim.box(0x242221,nose,.49,0,.022,.162,.387,true)
    trim.box(0xdcd4bc,nose+end*.026,.481,0,.018,.13,.347,true)
    for(let k=-3;k<=3;k++)trim.box(0x373533,nose+end*.036,.481,k*.042,.009,.066,.023,true)
  }
}

function canopy(paint:StreetMesh,trim:StreetMesh,glass:StreetMesh,wagon:boolean){
  const roof:Section[]=wagon?[
    [-1.773,1.021,.719],[-1.664,1.317,.662],[-1.553,1.439,.626],[-1.412,1.47,.613],
    [-1.29,1.493,.604],[-.631,1.514,.604],[-.253,1.521,.61],[.193,1.485,.604],
    [.396,1.436,.607],[.704,1.249,.652],[1.11,.974,.752],
  ]:[
    [-1.773,1.021,.719],[-1.661,1.16,.683],[-1.477,1.324,.662],[-1.243,1.406,.621],
    [-1.12,1.438,.604],[-.636,1.473,.598],[-.285,1.481,.603],[.176,1.449,.604],
    [.374,1.397,.618],[.731,1.227,.646],[1.11,.974,.752],
  ]
  const top=(rows:Section[],target:StreetMesh,color:Finish)=>{
    const shell:Point[][]=rows.map(([x,h,r])=>[-1,-.896,-.674,-.346,0,.346,.674,.896,1]
      .map(t=>[x,h+.067*(1-t*t),t*r] as Point))
    target.loft(color,shell.reverse())
  }
  top(roof.slice(0,4),glass,0x3d5264)
  top(roof.slice(3,9),paint,0xffffff)
  top(roof.slice(8),glass,0x46637c)
  for(const [x,h,r] of [roof[0],roof[roof.length-1]]){
    const rim=[-1,-.75,-.5,-.25,0,.25,.5,.75,1]
    trim.tube(black,rim.map(t=>[x,h+.065*(1-t*t)-.014,t*r]),[.034],5)
  }
  for(const s of ends){
    const panes:Point[][]=roof.map(([x,h,r])=>{
      const point=raised(shoulders,x,s)
      return [point,[x,(h+point[1])*.5,s*(r*.49+abs(point[2])*.51+.017)],[x,h,s*r]]
    })
    glass.loft(0x233949,ordered(panes,s),[.591,.782,1.22])
    const frame=roof.map(([x,h,r]):Point=>[x,h,s*r])
    paint.tube(0xffffff,frame,[.04],7)
    trim.tube(black,frame.map(([x,y,z])=>[x,y-.034,z+s*.022]),[.019],5)
    const a=roof[3][0],b=roof[8][0]
    const rear:Point[][]=roof.slice(0,5).map(([x,h,r],i)=>{
      const start=raised(shoulders,x,s,.004,.006)
      return [start,[i===4?a:x,h+.015,s*(r+.03)]]
    })
    paint.loft(0xffffff,ordered(rear,s))
    for(const [x,dx,r] of [[-.213,-.049,.047],[.991,b-.99,.025],[-1.037,a+1.025,.026]]){
      const lower=raised(shoulders,x,s,.005,.008),upper=raised(roof,x+dx,s,-.024,.018)
      const middle:Point=[x+dx*.5,(lower[1]+upper[1])*.5,(lower[2]+upper[2])*.5+.024*s]
      trim.tube(black,[lower,middle,upper],[r],6)
    }
    // Two low headrests and seat backs remain silhouettes behind the tint.
    trim.tube(black,[[-.269,.642,s*.358],[-.311,1.065,s*.358],[-.337,1.142,s*.358]],[.216,.167,.116],7)
    trim.box(0x373533,-.351,1.193,s*.35,.16,.196,.226,true)
    trim.box(black,-1.195,1.061,s*.35,.162,.176,.237,true)
    if(wagon)trim.tube(silver,[[a,roof[3][1]+.042,s*.557],[-1.25,1.546,s*.557],[-.487,1.571,s*.557],[.248,1.502,s*.557]],[.029],6)
  }
  trim.box(0x2d3034,.714,.894,0,.623,.125,1.334,true)
  trim.box(black,-1.032,.881,0,.822,.14,1.336,true)
  // A driver's head, collar and arms. These sit on the left of the cabin.
  trim.tube(0x383536,[[-.236,.755,-.342],[-.153,1.044,-.342],[-.129,1.148,-.342]],[.208,.192,.068],8)
  trim.tube(0xa77958,[[-.127,1.115,-.342],[-.066,1.197,-.342],[-.065,1.29,-.342],[-.082,1.335,-.342]],[.042,.094,.106,.076],9)
  trim.tube(0x2f2620,[[-.12,1.166,-.342],[-.097,1.278,-.342],[-.066,1.331,-.342],[-.077,1.364,-.342]],[.061,.112,.098,.026],10)
  for(const s of ends){
    trim.tube(0x3a4149,[[-.11,1.061,-.342+s*.134],[.112,.918,-.342+s*.16],[.361,.995,-.342+s*.124]],[.071,.049,.037],7)
  }
  trim.tube(black,Array.from({length:19},(_,i)=>[.378-.067*cos(i*PI/9),.891+.158*cos(i*PI/9),-.342+.175*sin(i*PI/9)]),[.021],5)
}

// Local wheel +z points outwards. The two wheels on one axle are part of
// the same draw, spinning exactly a turn per circumference travelled.
function wheels(){
  const b=new StreetMesh()
  for(const s of ends){
    const loop=(r:number,z:number,steps=24):Point[]=>Array.from({length:steps+1},(_,i)=>{
      const a=i*2*PI/steps
      return [r*cos(a),r*sin(a),s*z]
    })
    const rim=(color:number,profile:[number,number][],steps=24)=>{
      const rings=profile.map(([r,z])=>loop(r,z,steps))
      b.loft(color,ordered(rings,-s))
    }
    rim(rubber,[[.001,.642],[.287,.648],[tire,.687],[tire,.804],[.297,.843],[.219,.853],[.201,.84]])
    rim(0x33353b,[[.205,.824],[.001,.824]],18)
    rim(silver,[[.217,.844],[.207,.855],[.196,.847]])
    for(let i=0;i<7;i++){
      const theta=i*2*PI/7
      const r=(u:number,a:number,d:number):Point=>[u*cos(theta+a),u*sin(theta+a),d*s]
      b.rod(silver,r(.03,-.269,.858),r(.204,.041,.848),.031,.018,5)
      b.rod(alloy,r(.095,-.084,.851),r(.204,-.167,.842),.013,.01,4)
    }
    rim(alloy,[[.068,.856],[.057,.877],[.001,.879]],12)
  }
  return b
}

function lights(front:StreetMesh,back:StreetMesh,trim:StreetMesh){
  for(const s of ends){
    for(const end of ends){
      const head:Point[]=[[2.062,.566,s*.391],[2.04,.596,s*.524],[2,.639,s*.663],[1.903,.682,s*.772],[1.794,.719,s*.831]]
      const rear:Point[]=[[-2.067,.716,s*.359],[-2.054,.719,s*.601],[-2.009,.737,s*.739],[-1.911,.762,s*.844],[-1.726,.802,s*.884]]
      const rim=end>0?head:rear
      const width=end>0?[.039,.057,.063,.051,.016]:[.028,.065,.071,.053,.018]
      const shell:Point[][]=[],lens:Point[][]=[],edge:Point[]=[]
      for(const [i,[x,y,z]] of rim.entries()){
        const h=width[i],dx=i<3?.013*end:0,dz=i>0?.019*s:0
        shell.push([[x,y-h,z],[x+dx,y+.011,z+dz],[x,y+h,z]])
        lens.push([[x+dx+.004*end,y-.45*h,z+dz],[x+dx+.014*end,y+.013,z+dz+.009*s],[x+dx+.014*end,y+.682*h,z+dz+.005*s]])
        edge.push([x+dx+.017*end,y-.285*h,z+dz+.013*s])
      }
      trim.loft(end>0?0x282f32:0x4f1711,ordered(shell,-end*s))
      const emitter=end>0?front:back
      emitter.loft(0xffffff,ordered(lens,-end*s),[.18,.84,.46])
      trim.tube(end>0?alloy:0xa8391b,edge,[.012,.012,.015,.013,.004],5)
    }
  }
  back.rod(0xffffff,[-1.779,1.045,-.19],[-1.779,1.045,.19],.018,.018,5)
}

function contact(){
  const b=new StreetMesh(),n=64,data=new Uint8Array(4*n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const r=(((x+.5)*2/n-1)*2.164)**4+(((y+.5)*2/n-1)*3.46)**4
    data.set([255,255,255,Math.round(Math.max(0,1-r)**2*255)],(y*n+x)*4)
  }
  const map=new T.DataTexture(data,n,n)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  b.patch(0,.019,0,11.5,10.)
  const shade=new T.MeshLambertMaterial({color:0x030303,map,transparent:true,opacity:.891,depthWrite:false})
  const brake={value:0}
  shade.customProgramCacheKey=()=>'car road shadow'
  shade.onBeforeCompile=shader=>{
    shader.uniforms.stopLamps=brake
    shader.vertexShader='varying vec2 pavement; varying vec2 facing;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        pavement=position.xz;
        facing=modelMatrix[0].xz;
        #include <begin_vertex>
      `)
    // The road is rendered once per camera. Sweep two rounded rectangles
    // from the tires toward the projected roof. Both depend on the sun
    // direction and strength, so the moving shadow tracks the tree shadows.
    shader.fragmentShader=`
      varying vec2 pavement;
      varying vec2 facing;
      uniform float stopLamps;
      float swept(vec2 p, vec2 stepTo, vec2 radius, float softness){
        vec2 k=stepTo/radius,q=p/radius;
        float t=clamp(dot(q,k)/max(.0001,dot(k,k)),0.,1.);
        vec2 edge=max(vec2(0.),abs(p-stepTo*t)-radius+.22);
        return 1.-smoothstep(.22-softness,.22+softness,length(edge));
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float daylight=0.,direct=0.;
      vec2 shadowStep=vec2(0.);
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        vec3 sun=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
        vec2 side=vec2(-facing.y,facing.x);
        shadowStep=-vec2(dot(sun.xz,facing),dot(sun.xz,side))/max(.39,sun.y);
        daylight=smoothstep(.0,1.22,directionalLights[0].color.g);
        direct=smoothstep(.67,6.7,directionalLights[0].color.r);
      #endif
      float low=swept(pavement-shadowStep*.184,shadowStep*.637,vec2(1.937,.857),.188);
      float high=swept(pavement+vec2(.348,0.)-shadowStep*.826,shadowStep*.58,vec2(1.17,.684),.258);
      vec2 wheel=(abs(pavement)-vec2(1.269,.774))*vec2(3.1,5.7);
      float contact=1.-smoothstep(.03,1.,dot(wheel,wheel));
      float shade=max(.70*direct*max(low,high),max(diffuseColor.a,.921*contact));
      // Twin cuts of headlights on the ground and a shorter red pool that
      // brightens when the car is waiting. The road plane clips at the curb.
      vec2 d=vec2(pavement.x,abs(pavement.y)-.62);
      float wide=.371+max(.0,d.x-1.93)*.31;
      vec2 front=vec2((d.x-3.)*.385,d.y/wide);
      vec2 rear=vec2((d.x+2.13)*1.36,d.y*1.89);
      float head=(1.-daylight)*(1.-smoothstep(.01,1.,dot(front,front)))*smoothstep(1.91,2.91,d.x);
      float stop=(1.-daylight)*(.17+.49*stopLamps)*(1.-smoothstep(.0,1.,dot(rear,rear)));
      float glow=head+stop;
      outgoingLight=mix(vec3(.005,.003,.003),vec3(.143,.103,.064),head);
      outgoingLight+=stop*vec3(.092,.007,.004);
      diffuseColor.a=max(shade,.72*glow);
      #include <opaque_fragment>
    `)
  }
  return {b,shade,brake}
}

function clearcoat(material:T.MeshStandardMaterial){
  // Add the strip of sky and the darker roofs at the horizon to the
  // environment highlights. On a curved surface these sweep with the eye.
  material.customProgramCacheKey=()=>'car finish'
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float power=.0;
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        power=smoothstep(.0,3.8,directionalLights[0].color.g);
      #endif
      float skyline=.48+.038*floor(3.*sin(ray.x*8.+ray.z*5.));
      float windows=1.-smoothstep(.13,.42,abs(fract((ray.x+ray.z)*9.)-.5));
      float level=smoothstep(.07,.12,ray.y)*(1.-smoothstep(.24,.29,ray.y));
      float light=smoothstep(skyline-.086,skyline+.086,ray.y);
      float edge=1.-abs(dot(normal,normalize(vViewPosition)));
      vec3 sky=vec3(.263,.351,.457)*light*(.113+power);
      vec3 house=vec3(.184,.093,.037)*windows*level;
      float glint=1.-smoothstep(.0,.057,abs(ray.y-.317));
      outgoingLight+=(sky+house)*(.22+1.46*edge*edge);
      outgoingLight+=vec3(.072,.061,.05)*glint*(.21+power);
      #include <opaque_fragment>
    `)
  }
  return material
}

// One car at a time. Cache the small number of body colours for this room,
// reusing their meshes across passes even as the camera changes.
export function streetCar(paint:number){
  const root=new T.Group()
  root.name='passing car'
  root.userData.street=true
  const coach=new StreetMesh(),trim=new StreetMesh(),glass=new StreetMesh()
  const front=new StreetMesh(),rear=new StreetMesh()
  const wagon=paint===1||paint===4
  coachwork(coach,trim)
  canopy(coach,trim,glass,wagon)
  lights(front,rear,trim)
  const color=hue(paints[paint])
  coach.draw(root,'clearcoat',clearcoat(mat(color,.231,.331)))
  trim.draw(root,'wheel wells and cabin',mat(0xffffff,.471,.238))
  const pane=clearcoat(mat(0xffffff,.136,.472))
  pane.transparent=true
  pane.opacity=.911
  pane.depthWrite=false
  glass.draw(root,'cabin glass',pane)
  const head=lit(0xffe3bc,.717),tail=lit(0xbd1007,.259)
  front.draw(root,'lamps',head)
  rear.draw(root,'brakes',tail)
  const wheel=mat(0xffffff,.454,.282)
  wheel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // The cached street shadow map cannot include moving mudguards.
      float y=cameraPosition.y-(vViewPosition*mat3(viewMatrix)).y;
      outgoingLight*=1.-.93*smoothstep(.29,.479,y);
      #include <opaque_fragment>
    `)
  }
  const a=wheels().draw(root,'wheels',wheel)
  const b=a.clone()
  b.userData.shared=true
  root.add(b)
  a.position.set(axle,tire,0)
  b.position.set(-axle,tire,0)
  const {b:shadow,shade,brake}=contact()
  shadow.draw(root,'road contact',shade)
  return {root,pose(distance:number,braking:boolean){
    a.rotation.z=b.rotation.z=-distance/tire
    tail.emissiveIntensity=braking?2.831:.259
    brake.value=+braking
  }}
}

type Car=ReturnType<typeof streetCar>
export function vehicles(actors:T.Group,tracks:number){
  const forecast=traffic(tracks)
  const cars=new Map<number,Car>()
  const extent=new T.Sphere(new T.Vector3(),5.64)
  let current:Car|undefined
  function hide(){
    if(!current)return false
    current.root.visible=false
    current=undefined
    return true
  }
  function step(day:number,elapsed:number,rain:boolean,view:T.Frustum){
    const next=forecast(day,elapsed,rain)
    if(!next)return hide()
    const {x,z,yaw,distance,paint,braking}=next
    extent.center.set(x,.614,z)
    if(!view.intersectsSphere(extent))return hide()
    let car=cars.get(paint)
    if(!car){
      car=streetCar(paint)
      cars.set(paint,car)
      actors.add(car.root)
    }
    if(current===car&&current.root.position.x===x&&current.root.position.z===z&&
       current.root.rotation.y===yaw)return false
    if(current!==car){
      hide()
      current=car
      current.root.visible=true
    }
    current.root.rotation.y=yaw
    current.root.position.set(x,-.154,z)
    current.pose(distance,braking)
    return true
  }
  return {step,hide,dispose(){
    hide()
    for(const car of cars.values())dispose(car.root)
    cars.clear()
  }}
}
