// Offline procedural texture authoring for the two back rooms.
// Run from the repository root with node tools/backMaps.mjs.
import sharp from 'sharp'
const tau = 2*Math.PI
const clamp = (n, a=0, b=1) => Math.min(b,Math.max(a,n))
let seed = 423961
const rand = () => (seed = (Math.imul(seed, 1664525)+1013904223)>>>0) / 4294967296
const ns = Array.from({length:65536},rand)
function noise(x,y,period) {
  const u = x*period, v = y*period
  const i = Math.floor(u), j = Math.floor(v)
  function at(s,t) { return ns[((s%period)*7381 + (t%period)*7549) & 65535] }
  const a=u-i,b=v-j
  return (1-b)*((1-a)*at(i,j)+a*at(i+1,j)) + b*((1-a)*at(i,j+1)+a*at(i+1,j+1))
}
async function map(file,size,write,channels=3,quality=90) {
  const pixels=Buffer.alloc(size*size*channels)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const colors=write((x+.5)/size,(y+.5)/size)
    for(let k=0;k<channels;k++) pixels[channels*(y*size+x)+k]=Math.round(clamp(colors[k],0,255))
  }
  await sharp(pixels,{raw:{width:size,height:size,channels}}).webp({quality}).toFile('public/back/'+file+'.webp')
}
function joint(u,v) {
  // 200 × 100 mm running bond, 2.8 mm weathered grout with rolled glaze edges.
  const row=Math.floor(v*20), col=Math.floor(u*10+(row%2)/2)
  const x=((u*10+(row%2)/2)%1-.5)*.2, y=(v*20%1-.5)*.1
  const p=.1-Math.abs(x), q=.05-Math.abs(y)
  const salt=ns[row*10+col%10]
  return {p,q,x,y,salt}
}
await map('tile-d',1024,(u,v)=>{
 const {p,q,salt}=joint(u,v)
 const grout=clamp((.0023-Math.min(p,q))*650)
 const n=(rand()-.5)*4+(salt-.5)*13
 return [236+n-75*grout,231+n-82*grout,220+n-90*grout]
})
await map('tile-n',1024,(u,v)=>{
 const {p,q,x,y,salt}=joint(u,v)
 const f=t=>Math.max(0,1-(t-.0019)**2/.000012)
 const w=10*(noise(u,v,41)-.5), angle=6.283*salt
 return [128 + Math.sign(x)*53*f(p) + 3*Math.cos(angle) + w,
         128 - Math.sign(y)*53*f(q) + 3*Math.sin(angle) + w*.6,253]
},3,96)
await map('tile-r',512,(u,v)=>{
 const {p,q,salt}=joint(u,v)
 return [Math.min(p,q) < .0025 ? 178 : 40+29*salt+9*rand()]
},1)
await map('towel-d',512,(u,v)=>{
 const stripe = t=>Math.abs(Math.abs(t-.5)-.35)
 const s=Math.min(stripe(u),stripe(v))
 const base=(s<.013||s>.022&&s<.029?80:239) - 26*rand()
 return [base,base*.947,base*.854]
})
await map('rug-d',768,(u,v)=>{
 const x=Math.min(u,1-u),y=Math.min(v,1-v)*2.15
 const d=Math.min(x,y)
 const binding=(d<.013 || d>.027&&d<.032 || d>.065&&d<.075 || d>.08&&d<.085)
 const motif=d>.034&&d<.061&&Math.sin((x<y?2.15*v:u)*tau*42)*Math.sin(tau*40*d)>.15
 const threads=Math.sin(2*tau*82*u)*Math.cos(2*tau*172*v)
 const base=(binding?.55:motif?.38:1)*(.75+rand()*.22+.1*threads+.19*noise(u,v,22))
 return [190*base,140*base,90*base]
})
await map('leaf-d',128,(u,v)=>{
 const x=Math.abs(u-.5)
 const vein=clamp(1-85*x)
 const rib=clamp(1-45*Math.abs(Math.sin((v-.23*x)*tau*4)))
 const shade=.62+.17*noise(u,v,22)+.18*(1-1.4*x)+.1*rand()
 return [195*shade+90*vein+30*rib,234*shade+52*vein+15*rib,133*shade+80*vein+20*rib]
})
await map('crumb-d',256,(u,v)=>{
 const n=noise(u,v,54)*.15+noise(u,v,16)*.07
 const c=.77+n+.14*rand()
 return [255*c,251*c,248*c]
})
await map('flour',512,(u,v)=>{
 const s=(u-.5)*2, t=(v-.5)*2
 const cloud=clamp(.97-Math.hypot(s*.93,t*1.1)+.64*(noise(u,v,21)-.5))
 const grain=rand()
 const alpha=grain>.965 ? cloud*1.6 : cloud*noise(u,v,37)*grain*1.53
 return [255,250,236,255*alpha]
},4,86)
// Fine directional scuffing survives only at close focus. Wider irregularities
// keep brushed worktops from reflecting the same line all the way across.
await map('steel-n',512,(u,v) => {
 const q=3*(noise(u,v,24)-.5), d=1.8*(noise(u,v,7)-.5)
 return [128 + q+2.4*d,128 + q + d + 7.5*(noise(u/18,v,491)-.5),255]
},3,97)
await map('marble-r',512,(u,v)=>[60+38*noise(u,v,11)+10*rand()+14*noise(u,v,123)],1,92)
