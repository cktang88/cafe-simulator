import * as T from 'three'
import {hairLight} from './hair'

type Point=[number,number,number]

// A few locks outside the baked hairline, in millimetres from the eyes.
// Build one shared, head-bound strip mesh per style at first use.
export function flyaways(scene:T.Group,key:string,origin:T.Vector3){
  const blonde=key==='guest1',auburn=key==='guest14'
  if(!blonde&&!auburn&&key!=='guest0'&&key!=='guest4')return
  const head=scene.getObjectByName('actor_head') as T.SkinnedMesh
  const bone=head.skeleton.bones.findIndex(b=>b.name==='Head')
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[]
  const joints:number[]=[],weights:number[]=[]
  let seed=Number(key.slice(5))+523
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  function lock(count:number,width:number,...guides:Point[]){
    for(let i=0;i<count;i++){
      const spread=i?Math.max(1.8,width*.61):0
      const path=new T.CatmullRomCurve3(guides.map(([x,y,z])=>new T.Vector3(
        x+(2*random()-1)*spread,y+(2*random()-1)*spread,z+(2*random()-1)*spread)))
      const steps=(guides.length-1)*3
      const shine=.48+random()*1.27
      const thickness=width*(i?.31+.32*random():1)
      const reach=i?.79+.21*random():1
      const axis=new T.Vector3()
      for(let j=0;j<=steps;j++){
        const t=j/steps,p=path.getPoint(t*reach),tangent=path.getTangent(t*reach)
        const outward=new T.Vector3(1.22*p.x,p.y-8,p.z+86).normalize()
        const across=tangent.clone().cross(outward).normalize()
        if(j===0)axis.copy(across)
        // Parallel transport avoids a half twist at a tight curl.
        else axis.projectOnPlane(tangent).addScaledVector(across,.23).normalize()
        const radius=thickness*(.49+.1*Math.sin(t*5)-.33*t**4)
        const tint=shine*(.45+.6*T.MathUtils.smoothstep(t,0,.4))
        for(const side of [0,1]){
          positions.push(...p.clone().addScaledVector(axis,radius*(side*2-1)).multiplyScalar(.001).add(origin).toArray())
          normals.push(outward.x,outward.y,outward.z)
          uv.push(side,t)
          color.push(tint,tint,tint)
          joints.push(bone,0,0,0)
          weights.push(1,0,0,0)
        }
        if(j>0){
          const last=positions.length/3-1
          index.push(last-3,last-2,last,last-3,last,last-1)
        }
      }
    }
  }
  if(key==='guest4'){
    lock(4,4,[-40,96,-20],[-42,91,-9],[-39,80,-11],[-42,69,-10],[-40,63,-7])
    lock(4,5,[-17,106,-34],[-18,104,-5],[-7,94,1],[7,83,-2],[10,73,1])
    lock(4,4,[30,100,-27],[24,102,-5],[26,90,-2],[32,75,-6],[31,70,-4])
    lock(3,3,[2,104,-20],[-8,99,-4],[-14,86,-2],[-12,74,0])
    lock(3,4,[-72,44,-45],[-80,62,-54],[-75,78,-68],[-63,90,-84])
    lock(3,5,[-54,61,-35],[-56,85,-22],[-55,94,-32],[-42,106,-66])
    lock(3,4,[9,104,-38],[13,114,-42],[26,116,-72],[23,111,-109])
    lock(2,4,[-27,111,-49],[-33,114,-71],[-26,115,-98],[-32,109,-117])
  }else if(blonde){
    // Loose bun with one long wave past the left temple and a shorter
    // strand curling up behind the opposite ear.
    lock(5,6,[32,94,-36],[52,91,-28],[63,74,-23],[73,48,-26],[77,14,-17],[74,-8,-11],[80,-36,-8],[73,-60,-18])
    lock(3,4,[49,76,-44],[69,68,-38],[77,39,-33],[80,-4,-37],[73,-24,-32])
    lock(4,5,[-38,93,-44],[-59,91,-42],[-70,58,-32],[-74,29,-35],[-80,4,-40],[-77,-23,-36])
    lock(3,3.6,[-42,87,-45],[-63,73,-35],[-72,45,-27],[-78,5,-31])
    lock(4,5,[3,78,-6],[14,96,-4],[28,119,-28],[22,128,-66],[5,119,-123])
    lock(3,4,[9,76,-7],[16,95,-3],[27,117,-31],[25,126,-71],[16,113,-131])
    lock(4,6,[-18,77,-15],[-27,91,-7],[-35,108,-35],[-25,120,-82],[-13,109,-142])
    lock(2,3,[16,102,-182],[29,121,-172],[13,135,-193],[-21,129,-190],[-26,116,-172])
  }else if(auburn){
    lock(5,6,[-31,81,-35],[-52,70,-23],[-62,53,-25],[-73,22,-27],[-78,-12,-26],[-68,-54,-18],[-62,-65,-24])
    lock(3,3,[-44,67,-38],[-65,53,-25],[-78,24,-26],[-80,2,-31],[-79,-24,-28])
    lock(3,4,[59,50,-47],[69,31,-33],[75,10,-38],[79,-23,-42])
    lock(4,5,[8,77,-19],[25,87,-17],[39,90,-37],[38,97,-84],[14,88,-137])
    lock(3,4,[-12,81,-20],[-9,91,-12],[-15,102,-47],[-10,105,-106])
  }else{
    lock(3,4,[-58,45,-45],[-68,35,-39],[-72,16,-38],[-76,4,-43],[-71,-24,-41])
    lock(5,5,[31,85,-42],[53,76,-31],[62,58,-28],[70,29,-27],[77,3,-27],[77,-17,-35],[70,-36,-26])
    lock(3,3,[56,63,-47],[73,44,-37],[75,18,-33],[82,-7,-33])
    lock(3,3,[-13,79,-17],[-20,91,-11],[-32,110,-51],[-25,120,-86],[-23,116,-132])
    lock(3,3,[7,79,-17],[12,96,-15],[23,108,-36],[17,124,-81],[4,120,-127])
    lock(3,2.5,[9,118,-82],[0,124,-101],[4,122,-121],[8,113,-141])
  }
  const g=new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const material=new T.MeshStandardMaterial({color:blonde?0x9a8467:auburn||key==='guest4'?0x38241c:0x1b1411,
    vertexColors:true,roughness:.79,transparent:true,depthWrite:false,opacity:.77,side:T.DoubleSide})
  material.name='hairline'
  material.forceSinglePass=true
  material.customProgramCacheKey=()=>'loose-strands'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 strandUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      strandUV=uv;
    `)
    shader.fragmentShader='varying vec2 strandUV;\n'+hairLight+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float x=strandUV.x;
      float pixel=fwidth(x);
      float fine=1.-smoothstep(.05,.26,pixel);
      float band=.62+.25*sin(x*28.)+.13*sin(x*57.);
      float coverage=smoothstep(0.,.34,min(x,1.-x));
      coverage=mix(coverage,.74,smoothstep(.15,.96,pixel));
      diffuseColor.a*=coverage*mix(.63,band,fine)*smoothstep(.03,.26,strandUV.y)*(1.-smoothstep(.66,1.,strandUV.y));
      vec3 fibers=max(outgoingLight-totalSpecular,vec3(0.));
      outgoingLight=fiberLight(diffuseColor.rgb,fibers,totalSpecular,normal,
                               normalize(vViewPosition),viewMatrix[1].xyz);
      #include <opaque_fragment>
    `)
  }
  const mesh=new T.SkinnedMesh(g,material)
  mesh.name='temple hair'
  mesh.bind(head.skeleton,head.bindMatrix)
  scene.add(mesh)
}
