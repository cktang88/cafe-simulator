import * as T from 'three'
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
  const trunk = 0xc7a587, twig = 0xc49976
  const radius = .124+rng()*.051, lean = rng()-.59, bend = rng()-.33
  const spread = near ? 1.42 : 1.86
  const base = h*(.301+.058*rng())
  const fork:Point = [lean*.27,base,bend*.26]
  bark.tube(trunk,[[0,-.04,0],[.01,.12,.01],[lean*.08,.69,bend*.04],
    [lean*.16,1.18,bend*.22],fork,[lean*.48,base+.57,bend*.42],[lean*.55,base+.86,bend*.43]],
    [radius*1.58,radius*1.23,radius,radius*.91,radius*.82,radius*.58,radius*.42],near ? 11 : 7)
  const phase = rng()*tau
  const arms = near ? 9 : 7
  for (let i=0;i<arms;i++) {
    const theta = phase+i*2.39
    const d = spread*(1.07-.76*i/arms) + .14*rng()
    const high = h*(.559+i*.388/(arms-1)) + .31*(rng()-.64)
    const anchor:Point = [fork[0]+lean*.22*i/arms,base+.797*i/arms,fork[2]+bend*.14*i/arms]
    const shoulder:Point = [anchor[0]+d*.34*sin(theta+.13),anchor[1]+.44+.21*rng(),
      anchor[2]+d*.34*cos(theta+.13)]
    const joint:Point = [.71*d*sin(theta-.1),high-.45-.21*rng(),.71*d*cos(theta-.1)]
    const elbow:Point = [shoulder[0]*.39+joint[0]*.61+.069*sin(theta*2),
      shoulder[1]*.54+joint[1]*.46-.081,shoulder[2]*.39+joint[2]*.61+.083*cos(theta*3)]
    const limb=[anchor,shoulder,elbow,joint]
    const start=.064-.021*i/arms
    if(near)bark.tube(trunk,rounded(limb),[start,.051,.044,.038,.035,.029],6)
    else bark.tube(trunk,limb,[start,.046,.037,.029],4)
    const forks = near ? 3 : 2
    for (let k=0;k<forks;k++) {
      const a = theta+(k/(forks-1)-.5)*.91 + .17*(rng()-.5)
      const r = d*(.89+.19*rng())
      const end:Point = [r*sin(a),high+(rng()-.5)*.68,r*cos(a)]
      const step:Point = [(end[0]+joint[0])*.5+.18*rng()-.09,(end[1]+joint[1])*.5-.075,
        (end[2]+joint[2])*.5+.23*rng()-.115]
      if(near)bark.tube(twig,rounded([joint,step,end]),[.026,.019,.014,.006],5)
      else bark.tube(twig,[joint,step,end],[.026,.016,.006],4)
      const shadow = .81+.56*i/arms+.15*rng()
      for (const sign of [-1,1]) {
        const dir = a+sign*(.78+rng()*.63)
        const tip:Point = [end[0]+sin(dir)*.39,end[1]+rng()*.53-.13,end[2]+cos(dir)*.39]
        bark.rod(twig,step,tip,.009,.0027,3)
        spray(leaves,rng,tip,.52,near ? 43 : 24,palette,near ? .194 : .231,shadow)
      }
      spray(leaves,rng,end,.58,near ? 30 : 14,palette,near ? .176 : .229,shadow*.87)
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
  m.shadowSide = T.DoubleSide
  // Thin leaves transmit the warm sunlight that strikes their reverse side.
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        float through = max(0., -dot(normal,directionalLights[0].direction));
        outgoingLight += diffuseColor.rgb * (.15 + .15*through*directionalLights[0].color);
      #endif
      #include <opaque_fragment>
    `)
  }
  return m
}

export function trees(g:T.Group) {
  const bark = new StreetMesh(1.5), leaves = new StreetMesh()
  curbTrees.forEach((p,i)=>tree(bark,leaves,p,i,true))
  distant.forEach((p,i)=>tree(bark,leaves,p,i+5,false))
  const wood=bark.draw(g,'street branches',pbr('street-bark',0xffffff,1,1,.45),true)
  const crowns=leaves.draw(g,'autumn',foliage(),true)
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
