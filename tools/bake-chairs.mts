import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {bakeAO} from './bakeAO'
import {chairs} from '../src/world/furnish'
import {bends,seats} from '../src/world/seatShade'
import {surfaces} from '../src/world/interior'
import {oak} from '../src/sim/design'
import {dispose,plane} from '../src/world/build'

T.TextureLoader.prototype.load=()=>new T.Texture() as any
Object.assign(globalThis,{document:{createElement:()=>createCanvas(8,8)}})
const dir=mkdtempSync(join(tmpdir(),'chair-'))
const word=(x:number)=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b}
const parts:Buffer[]=[]
try{
  for(const kind of seats)for(const bend of kind==='stool'?[0]:bends){
    const design={...oak,chair:kind==='stool'?'hoop' as const:kind,bend}
    const root=new T.Group(),m=surfaces('oak',design)
    chairs(root,m,0,0,0,kind==='stool')
    // Let the floor darken the heels, then remove its own vertex record.
    plane(root,m.floor,0,0,0,2,2,-Math.PI/2)
    const name=join(dir,kind+'-'+bend+'.ao')
    bakeAO(root,name,{samples:256,radius:.46,strength:.88})
    const bytes=readFileSync(name)
    const n=bytes.readUInt32LE(4),last=(n+1)*4
    const packet=Buffer.concat([bytes.subarray(0,4),word(n-1),bytes.subarray(8,last),
      bytes.subarray(last+4,bytes.length-bytes.readUInt32LE(last))])
    parts.push(word(packet.length),packet)
    dispose(root)
  }
  writeFileSync(process.env.OUT||'public/mat/chairs.ao',Buffer.concat([word(parts.length/2),...parts]))
}finally{rmSync(dir,{recursive:true,force:true})}
