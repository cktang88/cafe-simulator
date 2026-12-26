import * as T from 'three'
import {translucentLeaves} from './plantDetails'
import {pbr, random, vec, type Point} from './build'
import {StreetMesh} from './streetMesh'

const tau = 2*Math.PI
const {sin,cos} = Math

// Tree wells line the two curbs. Keep the door axis and customer walk clear.
export const curbTrees:Point[] = [
  [-4.03,4.92,-10.55],[3.34,5.36,-10.61],
  [7.42,5.08,-8.24],[7.38,5.57,-3.22],[7.42,5.06,2.31],
]
export const distant:Point[] = [
  [-8.7,5.78,-16.504],[.97,5.58,-16.504],[4.844,5.17,-16.504],
  [14.53,6.16,-17.06],[14.586,5.81,-8.26],[14.586,5.55,-2.49],[14.586,5.37,4.28],
]
const autumn = [
  [0xa76138,0xc88244,0xd89b55,0xd5ba7b,0x937538],
  [0xa37c42,0xc9ba65,0xb7a842,0xd6b366,0x877334],
  [0x92442e,0xcb7741,0xd8a152,0xb85635,0xd8b769],
  [0x697044,0x9a7136,0x89824a,0xcaa445,0xbb7c41],
]

export function spray(leaves:StreetMesh, rng:()=>number, tip:Point, reach:number,
                      count:number, palette:number[], size:number, light:number) {
  const normal = vec(0,0,0)
  for (let j=0;j<count;j++) {
    const phi = rng()*tau, distance = reach*Math.sqrt(rng())
    const x = tip[0]+distance*sin(phi), z = tip[2]+distance*cos(phi)
    const rise = reach*(rng()-.51)*1.15
    const y = tip[1]+rise
    const a = rng()*tau, length = size*(.56+.65*rng())
    const dx = sin(a)*length, dz = cos(a)*length
    const dy = (rng()-.53)*length*1.25
    const w = .29+.17*rng(), tilt = (rng()-.5)*length
    const mid = y+dy*.59+length*.22
    normal.set(.56*sin(phi)+cos(a),.54 + rise/reach+.55*rng(),.56*cos(phi)-sin(a)).normalize()
    const color = palette[Math.floor(rng()*palette.length)]
    const tone = (.73+.47*rng()+.51*rise/reach)*light
    leaves.leaf(color,[x,y,z],[x+dx*.36+dz*w,mid+tilt*.6,z+dz*.36-dx*w],
      [x+dx,y+dy,z+dz],[x+dx*.58-dz*w,mid-tilt*.6,z+dz*.58+dx*w],normal,tone)
  }
}

// Curved joints matter on the five trees seen at arm's length. Split
// each sharp bend in two while keeping end rings aligned with the forks.
function rounded(points:Point[]):Point[] {
  const out:Point[]=[points[0]]
  for(let j=1;j<points.length-1;j++){
    const [x,y,z]=points[j]
    for(const [a,b,c] of [points[j-1],points[j+1]]){
      out.push([x*.74+a*.26,y*.74+b*.26,z*.74+c*.26])
    }
  }
  out.push(points[points.length-1])
  return out
}

function tree(bark:StreetMesh,leaves:StreetMesh,point:Point,seed:number,near:boolean) {
  const [x,h,z] = point
  bark.frame(x,z)
  leaves.frame(x,z)
  const rng = random(seed*336+389)
  const palette = autumn[seed%autumn.length]
  // Separate the growth stream from the foliage scatter. A change in
  // canopy density must never move a limb, even in the leafless months.
  const leaf=random(7108+seed*241)
  const trunk = seed%3===0?0xd6b491:seed%3===1?0xc2a58c:0xe5caae
  const twig = 0xbf9272
  // Distinct street trees, not a repeated radial split under every arch.
  // Crooked plane to the left, upright maple to the right. Keep the run
  // between 0.65 and 1.9 m inside the protection of each guard.
  const habit=seed%5
  const radius = [.161,.127,.135,.176,.14][habit]*(near?1:.91)
  const spread = [1.67,1.26,1.53,1.8,1.47][habit]*(near?1:1.095)
  const base = [1.72,2.18,1.98,1.59,2.09][habit]+.18*(rng()-.5)
  const bend = (near?1:.88)*[.164,-.086,-.172,.137,-.05][habit]
  const tilt = (rng()-.5)*.26
  const side = habit%2===0?-1:1
  const fork:Point = [bend*1.34,base,tilt]
  const path:Point[]=[
    [0,-.052,0],[-bend*.09,.059,-.006],[bend*.11,.258,.022],
    [bend*.37,.719,tilt*.24],[bend*1.06,base-.279,tilt*.64],fork,
    [fork[0]+side*.119,base+.388,tilt+.033],
    [fork[0]+side*.204,base+.912,tilt-.024],
    [fork[0]+side*.136,base+(h-base)*.57,tilt-.108],
    [fork[0]+side*.274,h-.52,tilt+.015],
    [fork[0]+side*.174,h-.11,tilt+.157],
  ]
  const widths=[1.63,1.32,1.095,1,.89,.954,.772,.565,.38,.162,.022].map(n=>n*radius)
  bark.tube(trunk,path,widths,near?11:6,seed+1)
  if(near)for(let i=0;i<5;i++){
    // A buttress ends in the soil. Stagger the roots in azimuth, never
    // allowing the lowest rings to reach the ironwork around the well.
    const angle=1.256*i+seed*2.32+(rng()-.5)*.36
    const dx=sin(angle),dz=cos(angle),reach=.236+.109*rng()
    bark.tube(0x927458,[[dx*radius*.48,.29+.19*rng(),dz*radius*.48],
      [dx*radius*.92,.114,dz*radius*.92],[dx*reach*.77,.018,dz*reach*.77],
      [dx*reach,-.034,dz*reach]],[.039,.074,.05,.028],5)
  }
  const phase = rng()*tau
  const arms = near ? 9 : 7
  for (let i=0;i<arms;i++) {
    const theta=phase+i*2.39996+(rng()-.5)*.71
    const d=spread*(.92-.55*i/arms)*(.82+.41*rng())
    const t=i/(arms-1)
    // Stagger the laterals vertically along real trunk segments. Avoid
    // evenly spaced umbrella spokes floating off the leaning leader.
    const f=(i===0?0:i===1?.32+rng()*.54:.5+t*2.68+.28*(rng()-.5))
    const at=5+Math.floor(f),next=path[at+1],prev=path[at]
    const weight=f%1
    const anchor=prev.map((x,j)=>x+(next[j]-x)*weight) as Point
    const high=Math.max(anchor[1]+.57,h*(.563+t*.362)+.38*(rng()-.6))
    const lateral=side*Math.cos(theta+.87)*.31+(rng()-.5)*.48
    const forward=theta+lateral
    const shoulder:Point = [anchor[0]+d*.35*sin(forward),anchor[1]+(high-anchor[1])*(.22+.21*rng()),
      anchor[2]+d*.35*cos(forward)]
    const joint:Point = [anchor[0]*.79+.776*d*sin(theta-.17),high-.32-.22*rng(),
      anchor[2]*.86+.776*d*cos(theta-.17)]
    const elbow:Point = [shoulder[0]*.39+joint[0]*.61+.126*sin(theta*2),
      shoulder[1]*.54+joint[1]*.46-.073,shoulder[2]*.39+joint[2]*.61+.106*cos(theta*3)]
    const limb=[anchor,shoulder,elbow,joint]
    const start=radius*(i===0?.65:i===1?.51:.42-.24*t)
    if(near)bark.tube(trunk,rounded(limb),[start,start*.821,start*.681,start*.597,start*.473,.022],6)
    else bark.tube(trunk,limb,[start,start*.75,start*.58,.022],4)
    if(near&&i<6){
      // Fine zigzag growth visible through the middle panes and in winter.
      const tw=forward-.79*side
      const spur:Point=[elbow[0]+.31*sin(tw),elbow[1]+.12+rng()*.34,elbow[2]+.31*cos(tw)]
      const tip:Point=[spur[0]+.28*sin(tw-.81),spur[1]+rng()*.36,spur[2]+.26*cos(tw-.81)]
      // Rounded elbows pass a little inside the polygon corner.
      const root:Point=elbow.map((x,j)=>x*.74+joint[j]*.26) as Point
      bark.tube(twig,[root,spur,tip],[.019,.011,.0025],4)
      bark.rod(twig,spur,[spur[0]+.17,spur[1]+.195,spur[2]-.085],.006,.001,3)
      spray(leaves,leaf,tip,.267,13,palette,.159,.98)
    }
    const forks = near ? 3 : 2
    for (let k=0;k<forks;k++) {
      const a = theta+(k/(forks-1)-.5)*1.06 + .19*(rng()-.5)
      const r = d*(.87+.24*rng())
      const end:Point = [r*sin(a)+anchor[0]*.68,high+(rng()-.5)*.61,r*cos(a)+anchor[2]*.75]
      const step:Point = [(end[0]+joint[0])*.5+.18*rng()-.09,(end[1]+joint[1])*.5-.075,
        (end[2]+joint[2])*.5+.23*rng()-.115]
      if(near)bark.tube(twig,rounded([joint,step,end]),[.026,.019,.014,.006],5)
      else bark.tube(twig,[joint,step,end],[.026,.016,.006],4)
      const shadow = .81+.56*i/arms+.15*rng()
      for (const sign of [-1,1]) {
        const dir = a+sign*(.78+rng()*.63)
        const tip:Point = [end[0]+sin(dir)*.39,end[1]+rng()*.53-.13,end[2]+cos(dir)*.39]
        bark.rod(twig,step,tip,.009,.0027,3)
        spray(leaves,leaf,tip,.52,near ? 40 : 22,palette,near ? .194 : .231,shadow)
      }
      spray(leaves,leaf,end,.58,near ? 29 : 12,palette,near ? .176 : .229,shadow*.87)
    }
  }
}

// The folded mesh runs along the diagonal of this tiny shared cutout.
// A restrained lobed margin and veins keep the silhouette soft up close.
function leafMap() {
  const margin=[
    [-1,0],[-1,.016],[-.62,.025],[-.71,.172],[-.58,.16],[-.535,.397],
    [-.404,.309],[-.41,.457],[-.315,.37],[-.273,.617],[-.176,.583],[-.128,.817],
    [.009,.624],[.096,.689],[.11,.491],[.193,.403],[.255,.596],[.314,.52],
    [.405,.531],[.47,.402],[.644,.319],[.505,.299],[.475,.209],[.413,.169],
    [.628,.182],[.596,.122],[.788,.086],[.756,.057],[.973,.013],[1,0],
  ]
  const n=128,pixels=new Uint8Array(n*n*4)
  const rng=random(110)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const along=(x+y+1)/n-1,across=Math.abs(x-y)/n
    let inside=false
    for(let j=1;j<margin.length;j++){
      const [u,v]=margin[j-1], [w,h]=margin[j]
      if((across>=v)!==(across>=h) && along<u+(w-u)*(across-v)/(h-v))inside=!inside
    }
    const vein=Math.min(across,Math.abs(along+.53-.51*across),Math.abs(along+.31-1.8*across))
    const light=.68+.115*rng()+.112*along+.103*sin(14*(along-across))+.31*Math.exp(-81*vein)
    const i=(y*n+x)*4
    pixels[i]=Math.min(255,light*255)
    pixels[i+1]=Math.min(255,light*249)
    pixels[i+2]=Math.min(255,light*231)
    pixels[i+3]=inside ? 255 : 0
  }
  const t=new T.DataTexture(pixels,n,n)
  t.generateMipmaps=true
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.needsUpdate=true
  return t
}

function foliage() {
  const m = new T.MeshLambertMaterial({side:T.DoubleSide,map:leafMap(),alphaTest:.39})
  return translucentLeaves(m)
}

export function trees(g:T.Group) {
  const bark = new StreetMesh(1.5), leaves = new StreetMesh()
  curbTrees.forEach((p,i)=>tree(bark,leaves,p,i,true))
  distant.forEach((p,i)=>tree(bark,leaves,p,i+5,false))
  const wood=bark.draw(g,'street branches',pbr('street-bark',0xffffff,1,1,.45),true)
  const crowns=leaves.draw(g,'street canopy',foliage(),true)
  // Prune gently above the shop awning, tapering growth in the last
  // 65 cm rather than flattening the crowns against a wall.
  for(const mesh of [wood,crowns]) {
    const p=mesh.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i)
      if(z> -9.8 && Math.abs(p.getX(i))<5.36 && z< -7.4){
        p.setZ(i,-9.8+.65*(1-Math.exp(-(z+9.8)/.65)))
      }
    }
  }
}
