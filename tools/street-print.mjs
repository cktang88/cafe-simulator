// Run node tools/street-print.mjs to repaint the street's single atlas.
// Fonts are the same local OFL packages used on the café's paper menu.
import {GlobalFonts,createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {artBounds,shopNames,sheetWidth,sheetHeight} from '../src/world/streetPrint.ts'

for(const family of ['fraunces','dm-sans','cormorant-garamond','caveat']){
  const path='node_modules/@fontsource-variable/'+family+'/files/'+family+'-latin-wght-normal.woff2'
  if(!GlobalFonts.registerFromPath(path,family))throw Error('Missing font '+path)
}
const canvas=createCanvas(sheetWidth,sheetHeight),c=canvas.getContext('2d')
const paper='#ffedcc',mustard='#e7aa51',clay='#bd5539',rose='#e2a891',black='#142422',
  teal='#153f38',red='#732423',blue='#213242',fern='#58856b',ocean='#496979'
const paints=[blue,black,teal,red,paper,blue,teal,'#402528']
const faces=['fraunces','dm-sans','fraunces','dm-sans','cormorant-garamond','fraunces','dm-sans','caveat']
const legend=['PAPER GOODS','EXHIBITIONS','FLOWERS','RECORDS','FINE FOODS','BOOKSELLERS','PRINT STUDIO','STATIONERY']
const sizes=[59,49,46,54,64,60,48,69]

function panel(kind,j,bg,draw){
  const {x,y,w,h}=artBounds(kind,j)
  c.save()
  c.translate(x,y)
  c.beginPath();c.rect(0,0,w,h);c.clip()
  rect(bg,0,0,w,h)
  draw(w,h)
  c.restore()
}
function rect(t,x,y,w,h){c.fillStyle=t;c.fillRect(x,y,w,h)}
function oval(t,x,y,w,h=w,angle=0){
  c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2)
  c.fillStyle=t;c.fill()
}
function polygon(t,...p){
  c.beginPath();c.moveTo(p[0],p[1])
  for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
  c.closePath();c.fillStyle=t;c.fill()
}
function text(t,words,font,size,x,y,spacing=0,width=490){
  c.fillStyle=t;c.font='680 '+size+'px "'+font+'"'
  c.textAlign='center';c.textBaseline='middle'
  c.letterSpacing=spacing+'px'
  c.fillText(words,x,y,width)
}
function stem(t,x,y,turn=0,s=1){
  c.save();c.translate(x,y);c.rotate(turn);c.scale(s,s)
  rect(t,-1,-22,2,56)
  for(const sign of [-1,1]){
    for(let j=0;j<3;j++)oval(t,sign*(9+j),-14+j*13-3*sign,11+j,4+j,.72*sign)
  }
  oval(t,0,-27,4,11)
  c.restore()
}
function motif(j,t,base){
  switch(j){
    case 0:case 5:
      for(const d of [-1,1]){
        polygon(t,64+3*d,36,64+31*d,27,64+31*d,65,64+3*d,75)
        polygon(t,64+3*d,79,64+35*d,69,64+35*d,31,64+39*d,31,64+39*d,72,64+3*d,83)
      }
      break
    case 1:case 6:
      for(let n=0;n<6;n++){
        const y=28+n*9
        polygon(t,28,y,55,y+6,79,y-7,100,y,100,y+5,79,y-2,55,y+11,28,y+5)
      }
      break
    case 2:case 4:stem(t,64,53,.52,1.04);break
    case 3:
      oval(t,64,53,34);oval(base,64,53,30)
      for(let i=17;i<=25;i+=6){oval(t,64,53,i);oval(base,64,53,i-1)}
      oval(t,64,53,14);oval(base,64,53,4);break
    case 7:
      oval(t,64,52,33);oval(base,77,38,31)
      text(t,'M',faces[j],36,76,42);break
  }
}
for(const [j,name] of shopNames.entries()){
  const base=paints[j],t=j===4?red:paper
  panel('lintel',j,base,()=>{
    text(t,name,faces[j],sizes[j],256,32,j===1?6:[2,4,5,7].includes(j)?1:11)
    if(j===2){
      for(const side of [-1,1])stem(t,256+217*side,32,side*.59,.76)
    }else if([0,3,7].includes(j))for(const left of [26,418]){
      rect(mustard,left,29,68,2)
      rect(mustard,left,34,68,2)
    }
  })
  panel('shield',j,base,()=>{
    c.strokeStyle=j===4?red:mustard;c.lineWidth=2
    c.strokeRect(7,7,114,114)
    motif(j,t,base)
    text(t,legend[j],'dm-sans',15,64,102,1,101)
  })
}

// Limited-run original paper cuts for the two print shops. They are also
// the sleeves in the listening window, with coloured jackets and vinyl.
function paperCut(j,bg,ink,t){
  switch(j){
    case 0:case 6:
      oval(ink,89,33,23)
      polygon(t,0,85,47,39,114,109,128,105,128,160,0,160)
      polygon(ink,0,93,128,64,128,160,0,160)
      for(let i=0;i<4;i++)oval(bg,49+i*4,102+7*i,27-i*4,1.2)
      break
    case 1:case 4:
      for(let i=0;i<4;i++){
        oval(i%2?t:ink,64,39+26*i,44,22)
        oval(bg,64,48+26*i,42,15)
      }
      break
    case 2:case 7:
      stem(ink,72,62,.42,1.45);stem(t,49,60,-.59,.91)
      oval(t,57,108,32,31);rect(t,35,87,44,17)
      rect(bg,32,82,52,4)
      break
    case 3:case 5:
      for(let i=0;i<6;i++){
        oval(i%2?bg:ink,81,86,65-i*7)
      }
      rect(t,30,0,12,160);rect(t,0,102,128,9);break
  }
}
const backgrounds=[paper,rose,paper,clay,blue,mustard,ocean,paper]
const pigments=[ocean,clay,teal,black,mustard,teal,paper,fern]
const accent=[clay,blue,clay,mustard,rose,paper,rose,mustard]
const titles=['MORNING','WAVES','TERRA','JULY','RILL','ETUDE','NOCTURNE','HARVEST']
for(let i=0;i<8;i++){
  const bg=backgrounds[i],ink=pigments[i],t=accent[i]
  panel('poster',i,bg,()=>{
    c.save()
    c.beginPath();c.rect(7,7,114,123);c.clip()
    paperCut(i,bg,ink,t)
    c.restore()
    text(ink,titles[i],'dm-sans',14,64,145,2)
  })
  panel('sleeve',i,bg,()=>{
    c.save()
    c.translate(64,64);c.rotate(Math.PI*.5*([1,3,4].includes(i)?1:0));c.translate(-64,-64)
    paperCut(i,bg,ink,t)
    c.restore()
    rect(black,22,96,84,19)
    text(paper,titles[i],'dm-sans',11,64,106,2,77)
  })
  for(let j=0;j<2;j++){
    panel('cover',i*2+j,j?t:ink,()=>{
      const col=j?ink:bg
      text(col,titles[i],'fraunces',12,32,j?74:23,0,53)
      if(j){oval(col,32,34,16);oval(t,39,29,9)}
      else stem(col,32,58,-.15,.65)
      rect(col,22,85,20,1)
    })
  }
}

// Printed grain and slight unevenness from the roller, fixed across loads.
const pixels=c.getImageData(0,0,sheetWidth,sheetHeight)
let seed=179
for(let k=0;k<pixels.data.length;k+=4){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const gain=1+((seed>>>16)/65535-.56)*.036
  for(let q=k;q<k+3;q++)pixels.data[q]*=gain
}
c.putImageData(pixels,0,0)
writeFileSync('public/mat/street-type-d.webp',canvas.toBuffer('image/webp',88))
