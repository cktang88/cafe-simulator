import * as T from 'three'
import {lit,mat,pbr,random,texture} from './build'
import {hue,StreetMesh} from './streetMesh'
import {artBounds,sheetWidth,sheetHeight,type Printing} from './streetPrint'
import {spray} from './streetTrees'

type Shop = {
  wall:'brick'|'stucco'|'stone'
  wallColor:number
  trim:number
  frame:number
  sill:number
  canopy?:number
  stripe?:number
  balcony?:boolean
  display?:'plants'|'prints'|'market'
  door:number
  levels:number
}

// Bay widths and finish changes follow the old party walls. Upper sashes
// continue on the return façades, but the awnings stop short of each corner.
const units:Shop[] = [
  {wall:'brick',wallColor:0xffc4a9,trim:0x29473f,frame:0xf7e4c9,sill:0xd8b596,canopy:0x24433e,display:'plants',door:1,levels:3},
  {wall:'stucco',wallColor:0xf5e9d9,trim:0x762f21,frame:0x483424,sill:0xf7e3c7,canopy:0xeac49b,stripe:0x8c3428,door:-1,levels:2},
  {wall:'brick',wallColor:0xc59380,trim:0x171d20,frame:0x252825,sill:0xa68065,display:'prints',door:0,levels:3,balcony:true},
  {wall:'stone',wallColor:0xf4efff,trim:0x343f50,frame:0x232c31,sill:0xffedd3,canopy:0x293344,door:1,levels:3},
  {wall:'brick',wallColor:0xffad8c,trim:0x452d26,frame:0x332622,sill:0xe1d6bc,canopy:0xf5e2c1,display:'market',door:-1,levels:2,balcony:true},
  {wall:'stone',wallColor:0xf2dcc3,trim:0x3e5040,frame:0x302c27,sill:0xb69b78,canopy:0x314e46,stripe:0xeecc92,display:'prints',door:0,levels:3},
  {wall:'stucco',wallColor:0xffcc92,trim:0x3a2222,frame:0x593829,sill:0xeecca5,door:-1,levels:2},
]

const iron=0x272523, brass=0xd9a364
const stock=[0x704237,0xc59862,0x735342,0x405a53,0xe1c39d,0xb35037,0x899279,0xcda670,0xd8b791]
const tint=(c:number,n:number)=>hue(c).clone().multiplyScalar(n)

// Fire up the display windows around dusk. Position is measured within
// each bay so that lamps project their warm pools onto the actual goods.
const displayLighting=/* glsl */ `
  if(lampPoint.z!=0.){
    float dim=1.-smoothstep(.09,1.33,keyLight);
    vec3 warm=vec3(1.,.474,.153);
    float side=abs(lampPoint.x);
    if(lampPoint.z<0.){
      float height=.33-lampPoint.y;
      float across=abs(side-.26);
      float under=1.-smoothstep(.007,.125,across*across+height*height*.31);
      float fall=1.-smoothstep(.33,.58,side);
      float pool=(.26+1.28*under)*fall*smoothstep(-.14,.005,height);
      vec3 goods=.048+.64*sqrt(max(vec3(.0),diffuseColor.rgb));
      outgoingLight+=-lampPoint.z*warm*(.19+1.36*dim)*pool*goods;
    }else{
      float edge=1.-smoothstep(.19,.51,side);
      float shade=.36+.42*edge+.26*lampPoint.y;
      outgoingLight+=warm*shade*lampPoint.z*dim*.85;
    }
  }
`

// Reflect the opposite side of the street in the plate glass. Intersect
// the reflected ray with the café wall and with the nearer row of trees.
// Keeping the reflections in world space gives them separate parallax,
// without a second render of the block or a per-shop reflection map.
const plateGlass=/* glsl */ `
  vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  vec3 here=cameraPosition-vViewPosition*mat3(viewMatrix);
  bool mainStreet=abs(outsideNormal.z)>.7;
  vec3 offset=mainStreet?vec3(here.x,here.y,-8.-here.z):vec3(here.z,here.y,here.x-5.);
  vec3 look=mainStreet?ray:vec3(ray.z,ray.y,-ray.x);
  look.z=max(.14,look.z);
  vec2 wall=offset.xy+look.xy*(offset.z/look.z);
  vec2 trees=offset.xy+look.xy*((offset.z-2.56)/look.z);
  float sun=smoothstep(.0,3.7,keyLight);
  float x=mainStreet?abs(wall.x):abs(mod(wall.x+8.03,3.08)-1.54);
  float bay=mainStreet?min(abs(x-2.9),x+.06):x;
  vec2 arch=vec2(bay,max(.0,wall.y-2.52));
  float window=1.-smoothstep(1.04,1.18,length(arch));
  float rib=1.-smoothstep(.018,.086,abs(mod(bay+.21,.42)-.21));
  float sill=mainStreet&&x<1.06?.0:.7;
  window*=smoothstep(sill-.04,sill+.04,wall.y)*(.94-.78*rib);
  float high=1.-smoothstep(.0,.036,abs(mod(wall.y-.42,3.08)-.142));
  float strip=1.-smoothstep(.0,.048,abs(wall.y-2.29));
  vec3 face=vec3(.5,.343,.203)*(.91+.14*high);
  vec3 archLight=mix(vec3(.73,.319,.117),vec3(.098,.132,.147),sun);
  vec3 color=mix(face,archLight,window*(1.-strip));
  float lamp=1.-smoothstep(.012,.19,length(vec2(bay-.23,wall.y-2.57)));
  color+=window*lamp*vec3(1.,.56,.216);
  color=mix(color,vec3(.26,.232,.201),1.-smoothstep(-.036,.12,wall.y));
  vec2 trunk=vec2(mainStreet?min(abs(trees.x+4.03),abs(trees.x-3.34)):
     min(abs(trees.x+8.24),min(abs(trees.x+3.22),abs(trees.x-2.31))),trees.y);
  float branch=min(trunk.x,abs(trunk.x-.74*max(.0,trunk.y-1.55)));
  float trunkMask=1.-smoothstep(.0,.21,branch);
  color*=1.-trunkMask*smoothstep(-.13,.05,trunk.y)*.89;
  float sky=smoothstep(3.99,4.99,wall.y);
  color=mix(color,vec3(.91,1.22,1.65),sky);
  float edge=(1.-look.z)*(1.-look.z);
  outgoingLight=.27*outgoingLight+color*(.089+.538*sun)*(1.+1.6*edge);
  diffuseColor.a=.246+.59*edge;
`

class Block {
  private brick=new StreetMesh(2.5)
  private stone=new StreetMesh(2)
  private stucco=new StreetMesh(2.5)
  private trim=new StreetMesh()
  private glass=new StreetMesh()
  private plants=new StreetMesh()
  private display=new StreetMesh()
  private linen=new StreetMesh(1.03)
  private light=new StreetMesh()
  private paper=new StreetMesh()
  private tenant=0
  private edition=0
  private rng=random(967)

  // Distant cross streets close each view along the road. Plain massing,
  // sash recesses and the occasional stair light read through the haze.
  // Reuse the same finishes, texture density and batched lighting as the
  // close buildings. No extra draws or street lamps at the horizon.
  horizon(x:number,z:number,angle:number){
    for(const m of [this.brick,this.stucco,this.trim,this.glass])m.frame(x,z,angle)
    const levels=[3,5,4,3]
    for(let j=0;j<4;j++){
      const mid=(j-1.5)*9
      const h=levels[j]*3.13+3.22
      const depth=-j*.21
      const wall=j%2?this.brick:this.stucco
      wall.face(j%2?0xc79c83:0xd4c3b6,mid,h*.5-.1,depth,9.12,h+.28,.58,1.29)
      this.trim.face(0x604b42,mid,h,depth+.16,9.07,.24)
      this.trim.face(0x453734,mid,1.39,depth+.12,8.62,2.84)
      for(let i=0;i<3;i++){
        const u=mid+(i-1)*2.54
        const light=j===2&&i===0?.64:.0
        this.glass.litWindow(u,2,1.38,2.19,light,()=>{
          this.glass.face(0x385368,u,1.42,depth+.19,2.11,2.19)
        })
        for(let level=0;level<levels[j];level++){
          const y=4.89+level*3.13
          const lit=(i+j*5+level*7)%9===0?.44:0
          this.glass.litWindow(u,1.3,y,1.98,lit,()=>{
            this.glass.face(0x233642,u,y,depth+.12,1.3,1.98,.37,1.27)
          })
          this.trim.face(0x927968,u,y-1.07,depth+.16,1.71,.12)
        }
      }
    }
  }

  // Hang a printed face between two posts or jambs. Varying z turns a
  // projecting sign onto the street without a second mesh or material.
  private print(type:Printing,j:number,x:number,y:number,z:number,w:number,h:number,d=0) {
    const region=artBounds(type,j)
    const u=(region.x+2)/sheetWidth,v=(region.y+2)/sheetHeight
    const l=x-.5*w,r=x+.5*w,a=y-.5*h,b=y+.5*h,f=z-.5*d,g=z+.5*d
    this.paper.panel([l,a,f],[r,a,g],[r,b,g],[l,b,f],u,v,(region.w-4)/sheetWidth,(region.h-4)/sheetHeight)
  }

  private signs(s:Shop,w:number) {
    const b=this.trim,n=this.tenant
    // Glass door medallion above the pull. Use the fascia where there is
    // no awning. The canvas shops carry their letters on the fabric drop.
    const door=s.door*(w*.5-1.01)
    this.print('shield',n,door,1.567,-.018,.308,.308)
    if(!s.canopy)this.print('lintel',n,0,2.893,.417,w*.613,.324)
    if(n!==1&&n!==2&&n!==3&&n!==5&&n!==7)return
    const x=(w*.5-.161)*(n===3?1:-1)
    const y=2.678+.131*(n%2)
    b.box(iron,x,y+.33,.214,.147,.68,.187,true)
    b.rod(iron,[x,y+.536,.22],[x,y+.536,1.334],.03,.03,7)
    b.rod(iron,[x,y+.254,.24],[x,y+.533,.524],.018,.018,5)
    for(const k of [-1,1])b.rod(brass,[x,y+.536,.907+k*.201],[x,y+.295,.907+k*.201],.012,.012,4)
    b.box(iron,x,y,.907,.082,.606,.606,true)
    for(const k of [-1,1])this.print('shield',n,x+k*.049,y,.907,0,.576,-k*.576)
  }

  // A book display set back from the pane, with varied stacks and two
  // shelves at different heights. Shallow wall bays limit overdraw.
  private shelves(x:number,w:number) {
    const b=this.trim,r=this.rng
    for(let i=0;i<2;i++) {
      const y=.66+i*.49
      b.box(0x754633,x,y,-.26,w,.057,.23)
      const vinyl=this.tenant===3
      const count=vinyl?Math.floor(w/.378):Math.floor(w*(2.5+r()))
      const step=w/count
      for(let j=0;j<count;j++) {
        const h=vinyl?.314:.172+.19*r(),px=x+(j+.5-count/2)*step
        const color=stock[Math.floor(r()*stock.length)]
        const width=vinyl?h:Math.min(.91*step,h*.719)
        b.box(color,px,y+.027+h*.5,-.214,width,h,.095)
        if(vinyl)this.print('sleeve',(j+3*i)%8,px,y+.027+h*.5,-.16,width,h)
        else this.print('cover',(j+5*i+this.tenant*2)%16,px,y+.027+h*.5,-.16,width,h)
        if(!vinyl&&step-width>.096){
          b.face(0x935739,px-width*.5-.04,y+h*.46,-.196,.063,h*.84)
          b.face(0xefc87d,px-width*.5-.04,y+h*.76,-.194,.061,.017)
        }
      }
    }
  }

  private florist(x:number,w:number) {
    const b=this.trim,r=this.rng
    const n=Math.ceil(w/.61)
    for(let i=0;i<n;i++) {
      const px=x+w*((i+.5)/n-.5), rise=.49+.43*r(), y=rise+.264
      b.box(0x7f5736,px,rise*.5,-.245,w/n-.018,rise,.37)
      const clay=stock[Math.floor(r()*stock.length)]
      b.tube(clay,[[px,rise,-.21],[px,y-.043,-.21],[px,y,-.21]],[.092,.154,.16],7)
      const clusters=2+Math.floor(r()*2)
      for(let j=0;j<clusters;j++) {
        const tx=px+.14*(j-clusters*.5),h=y+.16+r()*.42,tz=-.212+.12*(r()-.5)
        b.rod(0x516231,[px,y-.055,-.21],[tx,h,tz],.012,.006,3)
        spray(this.plants,r,[tx,h-.09,tz],.127,19,[0x385d31,0x79913c,0x9aa24e],.138,1.28)
        if(j%2)spray(this.plants,r,[tx,h+.032,tz],.106,9,[0xc65c48,0xe29d50,0xecc682],.11,1.63)
      }
    }
  }

  // The market shares the neighboring bookshop's proportions. Its crates
  // have a stepped silhouette and lean towards the window. Individual
  // apples, citrus and squash sit behind slatted wood and price tickets.
  private market(x:number,w:number) {
    const b=this.trim,r=this.rng,n=Math.round(w/.78)
    const fruit=[0xbc3d22,0xe18927,0x8ba53f,0xa74231,0xe59731]
    const step=w/n
    for(let i=0;i<n;i++){
      const px=x+(i+.5-.5*n)*step,y=.713+r()*.186,left=px-step*.5
      b.box(0x775031,px,.5*y,-.221,step-.044,y,.416)
      for(const side of [-1,1])b.box(0xa87342,px+side*(step*.5-.054),y-.045,-.178,.054,.486,.393)
      for(let q=0;q<3;q++){
        const row=y+.08*q
        b.face(q%2?0x9e6331:0xb8783b,px,row-.145,.004,step-.047,.062)
        const count=q===2?3:4
        for(let j=0;j<count;j++){
          const radius=.052+r()*.023,fx=left+step*(j+.5+(q===2?.5:0))/4
          const z=-.088-.072*q,h=row+.031+r()*.021
          const color=tint(fruit[i%5],.83+.38*r())
          b.tube(color,[[fx,h-radius,z],[fx,h+.008,z],[fx,h+radius,z]],[.019,radius,.018],5)
          if(q===2)b.rod(0x56442c,[fx,h+radius-.01,z],[fx+.018,h+radius+.026,z],.009,.006,3)
        }
      }
      b.face(0xffedbc,px,y-.042,.019,.144,.082)
      b.face(0x3b2617,px,y-.038,.022,.092,.021)
      // Long-neck bottles on a narrow shelf, grouped by color.
      b.box(0x603b25,px,1.318,-.251,step,.036,.293)
      if(i%2)continue
      for(let j=0;j<4;j++){
        const fx=px+(j-1.5)*.111
        b.tube(i===2?0x572e1a:0x25422d,[[fx,1.329,-.211],[fx,1.553,-.211],[fx,1.577,-.211],[fx,1.674,-.211]],
          [.046,.046,.018,.018],5)
        b.face(0xe4c48a,fx,1.442,-.164,.078,.099)
      }
    }
  }

  private gallery(x:number,w:number) {
    const n=Math.ceil(w/1.49)
    for(let i=0;i<n;i++) {
      const b=this.trim,px=x+w*((i+.5)/n-.5)
      const h=1.03+.23*this.rng(), width=w/n*.7, y=1.38
      b.box(iron,px,y,-.342,width,h,.11)
      b.face(0xecd7b9,px,y,-.284,width-.063,h-.067,1,.55)
      this.print('poster',this.edition++%8,px,y,-.277,width-.181,h-.184)
      b.face(0xffedd6,px,y-h*.5-.078,-.291,.21,.073)
    }
  }

  private lamps(x:number,w:number) {
    const b=this.trim
    for (let j=-1;j<=1;j+=2) {
      const xp=x+w*.26*j
      b.face(iron,xp,2.18,-.29,.027,.54)
      b.quad(0x95562c,[xp-.149,1.89,-.25],[xp+.149,1.89,-.25],[xp+.064,2.01,-.25],[xp-.064,2.01,-.25])
      this.light.face(0xffffff,xp,1.869,-.24,.24,.052)
    }
  }

  private shop(s:Shop,w:number,close:boolean) {
    const b=this.trim, c=s.trim, edge=w*.5
    const door=s.door*(edge-1.01)
    // Shop recess and inset entry. All panes are real openings into a
    // shallow alcove with a dark lintel and projecting woodwork.
    b.face(0x271d19,0,1.47,-.49,w,3,1.32,.49)
    b.floor(0x867560,0,.012,-.162,w,.81,1.1,.41)
    for(const side of [-1,1]) {
      const x=side*(edge-.173)
      b.box(c,x,1.49,-.147,.35,3.06,.74)
      b.box(c,x,.29,.181,.42,.58,.195)
      b.box(c,x,2.68,.201,.394,.127,.145)
      b.face(tint(c,1.89),x,1.63,.227,.178,1.97)
    }
    for(const x of [door-.569,door+.569]) b.box(c,x,1.36,-.165,.11,2.76,.645)
    b.box(c,door,.268,-.079,1.07,.477,.089)
    b.box(c,door,2.26,-.065,1.07,.083,.093)
    this.display.face(0x486166,door,1.495,-.047,1.04,2.078,.23,1.04)
    for(const x of [door-.437,door+.437]) b.face(c,x,1.389,-.027,.071,1.711)
    b.face(c,door,1.023,-.021,.99,.057)
    b.box(brass,door+.341,1.04,-.004,.034,.42,.078)
    b.box(s.sill,door,.043,.139,1.24,.086,.417)

    for(const side of [-1,1]) {
      const l=side===-1 ? -edge+.34 : door+.62
      const r=side===-1 ? door-.62 : edge-.34
      const width=r-l
      if(width<.15)continue
      const x=(l+r)*.5, count=Math.ceil(width/1.49)
      const foot=close?.462:.73
      b.box(c,x,foot*.5,.016,width,foot,.272)
      b.box(c,x,foot,.113,width,.072,.26)
      this.display.face(0x637c7e,x,1.43+foot*.5,.066,width,2.86-foot,.1,1.23)
      for(let j=0;j<count;j++) {
        const u=l+j*width/count
        if(j)b.box(c,u,1.57,.111,.052,2.33,.128)
        b.face(tint(c,1.46),u+width/count*.5,foot*.47,.156,width/count-.09,foot*.66)
      }
      if(close){
        const light=s.display==='prints'?-.76:s.display==='plants'?-.94:-1.2
        b.litWindow(x,width,1.24,1.96,light,()=>{
          b.face(0x966545,x,1.397,-.45,width,2.225,.27,.18)
          if(s.display==='plants')this.florist(x,width)
          else if(s.display==='market')this.market(x,width)
          else if(s.display==='prints')this.gallery(x,width)
          else this.shelves(x,width)
          this.lamps(x,width)
        })
      }else{
        // A little light and depth where the road leads away. These
        // distant display windows only need the silhouette of the stock.
        b.litWindow(x,width,1.24,1.96,-.91,()=>{
          b.face(0x906249,x,1.32,-.366,width,1.94,.23,.14)
          b.face(0x5b3829,x,1.022,-.207,width,.083)
          for(let j=0;j<6;j++){
            const cx=x+(j-2.5)*width/6
            const h=.26+.28*((j+count)%3)
            b.face(stock[(j+count)%stock.length],cx,1.061+.5*h,-.164,width*.102,h,.5,1.1)
          }
        })
      }
    }
    b.box(c,0,2.306,.104,w-.33,.076,.168)
    b.box(c,0,2.92,-.063,w,.553,.9)
    b.face(tint(c,.64),0,2.908,.398,w-.46,.399)
    b.face(brass,0,3.074,.402,w-.43,.017)
    b.box(s.sill,0,3.21,.19,w,.095,.536)
    b.box(s.sill,0,3.322,.202,w,.106,.637)
  }

  private awning(s:Shop,w:number,close:boolean) {
    const canvas=this.linen, width=w-.61
    const n=s.stripe ? Math.round(width/.439)*2+1 : 1
    const depth=1.04+.52*this.rng(), h=2.52+.21*this.rng()
    const drop=close?.315:.187
    for(let j=0;j<n;j++) {
      const l=(j/n-.5)*width,r=((j+1)/n-.5)*width
      const color=tint(j%2 ? s.stripe! : s.canopy!,2.67)
      // A two-panel fold gives a slightly bowed profile to each canopy.
      const d=depth*.7, y=h+(3.15-h)*.29
      canvas.quad(color,[l,h,depth],[r,h,depth],[r,y,d],[l,y,d],1.12,.95)
      canvas.quad(color,[l,y,d],[r,y,d],[r,3.15,.393],[l,3.15,.393],.95,.63)
      canvas.face(color,(l+r)*.5,h-.5*drop,depth,r-l,drop,.72,1.02)
    }
    for(const x of [width*-.488,width*.488]){
      this.trim.rod(iron,[x,2.19,.198],[x,h,depth-.025],.018,.016,4)
      this.trim.rod(iron,[x,h,depth-.025],[x,3.14,.388],.014,.014,4)
    }
    if(close)this.print('lintel',this.tenant,0,h-drop*.52,depth+.009,width*.554,.219)
    this.trim.face(0xe0c398,0,h-drop+.002,depth+.003,width,.017,.69,.83)
    if(!s.stripe) {
      this.trim.face(0xc39c6e,0,h-.042,depth+.003,width,.011,.59,.73)
    }
  }

  private sash(s:Shop,x:number,y:number,width:number,height:number,lower:boolean) {
    const b=this.trim
    b.face(0x372d29,x,y,.021,width+.206,height+.18,.76,.21)
    b.face(s.frame,x,y,.034,width+.095,height+.053,1,.62)
    const pane=0x5b778a
    const shade=this.rng()
    // Some apartments are unoccupied. Keep the same ones lit each time
    // a camera or a studio preview returns to this corner.
    const lit=shade>.72||shade<.147?.39+.91*shade:0
    this.glass.litWindow(x,width,y,height,lit,()=>{
      this.glass.face(pane,x,y,.05,width-.016,height-.046,.21+shade*.21,.95+.91*shade)
    })
    if(shade<.51) {
      const len=height*(.94-shade)
      b.face(0xb0967d,x,y+(height-len)*.5,.059,width-.061,len-.08,.73,.17)
    }
    b.face(s.frame,x,y+.013,.072,width,.068)
    if(lower){
      b.face(s.frame,x,y,.081,.042,height)
      b.box(s.sill,x,y-height*.5-.081,.115,width+.34,.132,.297)
      b.box(s.sill,x,y+height*.5+.093,.076,width+.31,.137,.218)
      if(shade>.79&&this.tenant!==5){
        const bottom=y-height*.5-.014
        b.box(0x8c644a,x,bottom+.121,.209,width*.879,.209,.299)
        b.box(0xa37a50,x,bottom+.205,.209,width*.917,.044,.313)
        const r=random(Math.round(1000*shade))
        for(const offset of [-.295,0,.295]){
          spray(this.plants,r,[x+offset,bottom+.279,.205],.176,24,[0x396444,0x688945,0xb9ad64],.167,1.62)
        }
      }else if(shade<.185){
        // Louvered window air conditioners vary the regular sash rhythm.
        b.box(0xbcb4a0,x,y-height*.5+.164,.211,.627,.346,.304)
        for(let i=-3;i<=3;i++)b.face(0x665d54,x,y-height*.5+.164+.037*i,.365,.524,.018)
      }
    }else{
      b.face(s.sill,x,y-height*.5-.078,.11,width+.33,.132)
      b.face(s.sill,x,y+height*.5+.098,.08,width+.27,.142)
    }
  }

  private railing(w:number) {
    const b=this.trim, width=w*.68
    b.box(iron,0,3.79,.423,width,.084,.939)
    b.box(iron,0,4.738,.85,width,.061,.074)
    const posts=Math.ceil(width/.165)
    for(let i=0;i<=posts;i++)b.face(iron,(i/posts-.5)*width,4.27,.851,.026,.921)
    for(const side of [-1,1]) {
      const x=side*width*.5
      b.rod(iron,[x,4.733,.848],[x,4.733,.02],.028,.027,4)
      b.rod(iron,[x,3.81,.438],[x,4.733,.438],.023,.023,4)
      b.rod(iron,[x*.89,3.39,.093],[x*.89,3.79,.796],.027,.027,4)
    }
  }

  bay(x:number,z:number,angle:number,width:number,id:number,close=true) {
    const s=units[id],b=this.trim
    for(const m of [this.brick,this.stone,this.stucco,b,this.glass,this.plants,this.display,this.linen,this.light,this.paper])m.frame(x,z,angle)
    const wall=this[s.wall]
    const height=3.388+s.levels*3.08
    const color=tint(s.wallColor,s.wall==='brick'?2.2:3.6)
    wall.face(color,0,(height+3.23)*.5,0,width,height-3.23,.72,1.2)
    b.box(s.sill,0,height,.111,width,.246,.393)
    b.box(s.frame,0,height-.223,.088,width,.107,.233)
    this.shop(s,width,close)
    if(s.canopy)this.awning(s,width,close)
    if(close){
      this.signs(s,width)
      this.tenant++
    }
    const n=width>5.82 ? 3 : 2
    for(let i=0;i<s.levels;i++)for(let j=0;j<n;j++) {
      const offset=(j+.5-n*.5)*(width-.4)/n
      this.sash(s,offset,4.967+i*3.08,Math.min(1.206,(width-.39)/n*.64),i?1.804:1.974,!i&&close)
    }
    if(s.balcony && close)this.railing(width)
  }

  finish(g:T.Group) {
    const base=g.children.length
    this.brick.draw(g,'red brick',pbr('street-brick',0xffffff,1,1,.55,.91))
    this.stone.draw(g,'stone facing',pbr('brick',0xffffff,1,1,.48,.94))
    this.stucco.draw(g,'rendered walls',pbr('wall',0xffffff,1,1,.45,.88))
    this.trim.draw(g,'shops and window joinery',mat(0xffffff,.61))
    this.glass.draw(g,'sash windows',mat(0xffffff,.176,.35))
    const plant=new T.MeshLambertMaterial({side:T.DoubleSide})
    this.plants.draw(g,'florist displays',plant)
    const glass=mat(0xffffff,.105,.29)
    glass.transparent=true
    glass.opacity=.215
    glass.depthWrite=false
    this.display.draw(g,'display glass',glass)
    const awning=pbr('linen',0xffffff,1,1,.34,.97)
    awning.side=T.DoubleSide
    this.linen.draw(g,'awnings',awning)
    this.light.draw(g,'window lights',lit(0xffac58,3.85))
    const ink=mat(0xffffff,.637)
    ink.map=texture('street-type-d')
    ink.emissiveMap=ink.map
    ink.emissive.setRGB(.305,.167,.072)
    this.paper.draw(g,'street lettering and print editions',ink)
    // The café HDR contains an interior. Add cool, diffuse skylight for
    // the shaded side of the street, following daylight and weather.
    for(const mesh of g.children.slice(base)) {
      if(!(mesh instanceof T.Mesh))continue
      const m=mesh.material
      if(!(m instanceof T.MeshStandardMaterial) || m.emissiveIntensity!==1)continue
      const glow=!!mesh.geometry.getAttribute('displayCoord')
      const pane=m===glass
      m.customProgramCacheKey=()=>glow?'lit shop':pane?'display pane':'shop'
      m.onBeforeCompile=shader=>{
        if(glow){
          shader.vertexShader='in vec3 displayCoord; varying vec3 lampPoint;\n'+shader.vertexShader
            .replace('#include <begin_vertex>','lampPoint=displayCoord;\n#include <begin_vertex>')
          shader.fragmentShader='varying vec3 lampPoint;\n'+shader.fragmentShader
        }
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float keyLight=.0;
          #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
            keyLight=directionalLights[0].color.g;
          #endif
          float daylight=.17+.83*clamp(keyLight*.167,0.,1.);
          vec3 outsideNormal=inverseTransformDirection(normal,viewMatrix);
          float skyFactor=.75+.25*outsideNormal.y;
          float openSky=smoothstep(.9,6.35,keyLight)*skyFactor;
          // The room probe is too dark across the road. Upper moldings
          // and projecting sills see a much larger patch of blue sky than
          // the undersides of a canopy or a display shelf.
          vec3 daylightFill=vec3(.52,.67,.88)+vec3(1.13,1.16,1.22)*openSky;
          outgoingLight+=daylight*(vec3(.013,.016,.021)+
            diffuseColor.rgb*daylightFill*skyFactor);
          ${glow?displayLighting:''}
          ${pane?plateGlass:''}
          #include <opaque_fragment>
        `)
      }
    }
  }
}

export function shops(g:T.Group) {
  const block=new Block()
  // Main frontages, then returns into the two streets at the junction.
  const corner=16.72,front=-18.78,half=Math.PI/2
  function row(x:number,z:number,angle:number,widths:number[],ids:number[],near=true) {
    for(let i=0;i<widths.length;i++){
      const d=widths[i],dx=Math.cos(angle)*d,dz=-Math.sin(angle)*d
      block.bay(x+dx*.5,z+dz*.5,angle,d,ids[i],near)
      x+=dx;z+=dz
    }
  }
  row(-15.99,front,0,[6.25,5.81,6.23,5.59],[3,2,0,1])
  row(corner,-11.1,-half,[6.17,5.73,6.38,6.07],[4,3,5,6])
  row(corner,front,0,[6.7,6.5,5.7],[0,5,1],false)
  row(corner,-36.88,-half,[6.2,5.2,6.7],[4,2,0],false)
  row(7.89,front,half,[5.59,6.73],[1,3],false)
  row(35.79,-11.1,Math.PI,[5.73,7.17,6.17],[2,5,4],false)
  // The café shares its party walls with two small commercial terraces.
  // They close the opposite ends of the sidewalk in exterior views.
  row(-5.25,-8.25,Math.PI,[6.18,6.73,5.84],[3,1,2],false)
  row(5.25,22.98,half,[5.93,6.21,6.29],[1,6,5],false)
  block.horizon(-28,-13.63,half)
  block.horizon(41,-13.63,-half)
  block.horizon(11.07,-39.5,0)
  block.horizon(11.07,23.8,Math.PI)
  block.finish(g)
}
