// Reproducible tile for uncoated stock. Fibres cross the edge and wrap.
import {createCanvas} from '@napi-rs/canvas'
import {mkdirSync,writeFileSync} from 'node:fs'
let seed=438129
const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const n=512,can=createCanvas(n,n),c=can.getContext('2d')
const data=c.createImageData(n,n)
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const wave=Math.sin((x+y*.5)*4*Math.PI/n)*.94
 const v=242+wave+Math.min(12,Math.max(-27,(rand()+rand()+rand()-1.5)*18))
 data.data.set([v+5,v+3,v,255],(y*n+x)*4)
}
c.putImageData(data,0,0)
for(let i=0;i<6600;i++){
 const x=rand()*n,y=rand()*n,r=rand()**3*9+.5,a=rand()*Math.PI*2
 c.strokeStyle=rand()<.53?'rgba(101,71,34,.13)':'rgba(255,255,255,.78)'
 c.lineWidth=rand()*.72+.15
 const dx=Math.sin(a)*r,dy=Math.cos(a)*r
 for(const j of [0,x<n/2?n:-n])for(const k of [0,y<n/2?n:-n]){
   if(x+j < -12 || x+j > n+12 || y+k < -12 || y+k > n+12)continue
   c.beginPath();c.moveTo(x+j,y+k);c.quadraticCurveTo(x+j+dx*.58-.45,y+k+dy*.4+.3,x+j+dx,y+k+dy)
   c.stroke()
 }
}
mkdirSync('public/ui',{recursive:true})
writeFileSync('public/ui/paper.webp',can.toBuffer('image/webp',87))
