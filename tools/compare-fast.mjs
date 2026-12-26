// Compare paired, lossless frames produced by check-fast.mjs. The lens adds
// deterministic grain, so a direct RGB error and local structural similarity
// are more informative than comparing JPEG previews or rounded color means.
import fs from 'node:fs/promises'
import sharp from 'sharp'

const directory=process.env.FRAMES??'frames/fast'
const scenes=process.argv.slice(2)
if(!scenes.length){
  const files=await fs.readdir(directory)
  for(const p of files)if(p.endsWith('-fast.png')&&files.includes(p.replace('-fast','-base')))scenes.push(p.slice(0,-9))
}
const round=(x,d=2)=>Number(x.toFixed(d))
const luma=(p,i)=>.2126*p[i]+.7152*p[i+1]+.0722*p[i+2]
function compare(a,b,w,h){
  if(a.length!==b.length||a.length!==w*h*3)throw Error('Frame sizes do not match')
  let error=0,ssim=0,tiles=0
  const histogram=Array(256).fill(0)
  for(let i=0;i<a.length;i++){
    const e=Math.abs(a[i]-b[i])
    error+=e
    histogram[e]++
  }
  let p95=0,target=a.length*.95
  while(target>histogram[p95])target-=histogram[p95++]
  for(let y=0;y<=h-8;y+=8)for(let x=0;x<=w-8;x+=8){
    let m=0,n=0,aa=0,bb=0,ab=0
    for(let row=0;row<8;row++)for(let col=0;col<8;col++){
      const i=((row+y)*w+x+col)*3
      const p=luma(a,i),q=luma(b,i)
      m+=p;n+=q;aa+=p*p;bb+=q*q;ab+=p*q
    }
    m/=64;n/=64
    const va=aa/64-m*m,vb=bb/64-n*n,cov=ab/64-m*n
    ssim+=(2*m*n+6.5025)*(2*cov+58.5225)/((m*m+n*n+6.5025)*(va+vb+58.5225))
    tiles++
  }
  return {mean:round(error/a.length),p95,ssim:round(ssim/tiles,4)}
}
async function load(name){
  const path=directory+'/'+name
  const report=JSON.parse(await fs.readFile(path+'.json','utf8'))
  const pixels=await sharp(path+'.png').removeAlpha().raw().toBuffer()
  return {pixels,...report}
}
const rows=[]
for(const scene of scenes){
  const a=await load(scene+'-base'),b=await load(scene+'-fast')
  if(a.width!==b.width||a.height!==b.height||a.agent!==b.agent)throw Error('Incompatible frame settings')
  if(b.kinds.some(k=>k.startsWith('PMREM')))throw Error(scene+' generated a PMREM unexpectedly')
  const {width,height}=a
  const cold=round((a.first+a.prep)/(b.first+b.prep))
  const cpu=b.cpu?.[0]?round(a.cpu[0]/b.cpu[0]):null
  const warm=b.cpu?.[1]&&b.frames.length&&b.frames.length===a.frames.length?round(a.cpu[1]/b.cpu[1]):null
  rows.push({scene,width,height,programs:a.programs+' to '+b.programs,cold,cpu,warm,...compare(a.pixels,b.pixels,width,height)})
}
console.table(rows)
if(rows.length)await fs.writeFile(directory+'/comparison.json',JSON.stringify(rows,null,2))
