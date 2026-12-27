// Compare two optics settings against the same higher-resolution render.
// Usage: node tools/compare-edges.mjs frames/edges frames/hi
import sharp from 'sharp'
import {readdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const [trial,reference,source]=process.argv.slice(2)
const load=path=>sharp(path).removeAlpha().raw().toBuffer({resolveWithObject:true})
const names=source?readdirSync(trial).filter(f=>/^(staff|guest)\d+(-\d+)?\.png$/.test(f)).map(f=>f.slice(0,-4)):
  readdirSync(trial).filter(file=>file.endsWith('-aa.png')).map(f=>f.replace('-aa.png',''))
assert.ok(names.length)
const linear=Array.from({length:256},(_,k)=>Math.pow(k/255,2.2))
for(const name of names){
  const [a,b,hi]=await Promise.all([load(join(source||trial,name+(source?'.png':'-src.png'))),
    load(join(trial,name+(source?'.png':'-aa.png'))),load(join(reference,name+'.png'))])
  const {width:w,height:h}=a.info
  const factor=hi.info.width/w
  assert(Number.isInteger(factor)&&factor>1)
  assert.equal(h*factor,hi.info.height)
  assert.equal(b.info.width,w)
  assert.equal(b.info.height,h)
  assert.equal(w*h*3,b.data.length)
  const target=new Float32Array(w*h)
  const light=(pixels,i)=>.26*pixels[i*3]+.65*pixels[i*3+1]+.09*pixels[i*3+2]
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    let l=0
    for(let c=0;c<3;c++){
      let sum=0
      for(let j=0;j<factor;j++)for(let i=0;i<factor;i++){
        const start=(y*factor+j)*factor*w+x*factor+i
        sum+=linear[hi.data[start*3+c]]
      }
      l+=255*Math.pow(sum/(factor*factor),1/2.2)*(c===0?.26:c===1?.65:.09)
    }
    target[k]=l
  }
  function measure(data,edge){
    let n=0,error=0,absolute=0,detail=0,reference=0
    for(let j=1;j<h-1;j++)for(let i=j*w+1;i<j*w+w-1;i++){
      const dx=target[i+1]-target[i-1],dy=target[i+w]-target[i-w]
      if(edge&&dx*dx+dy*dy<1600)continue
      const e=target[i]-light(data,i)
      error+=e*e
      absolute+=Math.abs(e)
      detail+=Math.hypot(light(data,i+1)-light(data,i-1),light(data,i+w)-light(data,i-w))
      reference+=Math.hypot(dx,dy)
      n++
    }
    assert.ok(n>0&&reference>0,`Empty comparison for ${name}`)
    return [Math.sqrt(error/n),absolute/n,detail/reference*100]
  }
  const score=(data,e)=>measure(data,e).map(v=>v.toFixed(2)).join('/')
  console.log(source?name:name.slice(4),'all',score(a.data,false),score(b.data,false),'edges',score(a.data,true),score(b.data,true))
}

