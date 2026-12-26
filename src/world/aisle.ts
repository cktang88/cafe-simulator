import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {batch,box,canvasTex,mat,plane,random,texture} from './build'

// The centre of the clear queue path runs from the inside edge of the
// doormat toward the till. Keep the 1.37 m mat and both end landings clear.
const length=4.864,center=-3.845
const field=.0014

function inlay(root:T.Group,d:InteriorDesign,w:number) {
  const brass=mat(d.metal,.28,.79)
  const border=new T.MeshStandardMaterial({map:texture('oak-d',.37,.08),color:d.aisleTint,roughness:.44})
  const strip=(x:number,z:number,width:number,depth:number,finish:T.Material,y:number)=>{
    plane(root,finish,x,y,z,width,depth,-Math.PI/2)
  }
  // Square corner blocks, with a brass diamond set across each mitre.
  for(const sign of [-1,1]){
    const side=sign*(w-.062)*.5,end=sign*(length-.062)*.5
    strip(side,0,.062,length,border,field)
    strip(0,end,w-.124,.062,border,field)
    for(const delta of [-.019,.019,.065]){
      const n=delta===.065?.009:.007
      strip(side-sign*delta,0,n,length-.062-2*delta+n,brass,field+.0006)
      strip(0,end-sign*delta,w-.062-2*delta-n,n,brass,field+.0006)
    }
    for(const step of [-1,1]){
      const x=side-sign*.064,z=step*((length-.062)*.5-.064)
      strip(x,z,.108,.108,border,field+.00095)
      const stud=plane(root,brass,x,field+.0013,z,.062,.062,-Math.PI/2)
      stud.rotation.z=Math.PI/4
    }
  }
}

function mosaic(root:T.Group,d:InteriorDesign,w:number){
  // Lay a whole number of tesserae across the aisle. A width adjustment
  // changes their count, keeping the border and corner rosettes intact.
  const n=10,cols=2*Math.round(w/.054)+1,rows=181
  const tone=new T.Color(d.paper).lerp(new T.Color(d.tile),.42)
  const paper='#'+tone.getHexString()
  function ink(i:number,j:number){
    const u=Math.min(i,cols-1-i),v=Math.min(j,rows-1-j)
    const edge=Math.min(u,v)
    if(edge<1)return d.aisleTint
    if(edge===1)return paper
    if(u<10&&v<10){
      const da=Math.abs(u-5),db=Math.abs(v-5)
      if(da+db===0)return d.metal
      if(da+db===1||da===1&&db===1)return d.aisleTint
      if(da+db===3)return d.aisleTint
      return paper
    }
    if(edge===8)return d.aisleTint
    // Dots, leaves and split diamonds share a nine-cell repeat.
    if(edge<8){
      const step=(u>v?u:v)-10
      const x=step%9,y=edge-5
      if(d.motif==='grain'||d.motif==='botanical'){
        if((x===1||x===2)&&Math.abs(y)===1||x===3&&Math.abs(y)===2)return d.aisleTint
        if(x>0&&x<4&&y===0)return d.metal
      }else if(d.motif==='check'){
        if(x<4&&y>=-2&&y<2&&(y<0)===(x<2))return d.aisleTint
      }else{
        if(Math.abs(x-2)+Math.abs(y)===2)return d.aisleTint
        if(x===2&&y===0)return d.metal
      }
      if(x===6&&y===0)return d.aisleTint
    }
    return paper
  }
  const r=random(335)
  const map=canvasTex(n*cols,n*rows,c=>{
    c.fillStyle=d.grout;c.fillRect(0,0,n*cols,n*rows)
    const gap=Math.min(2,.37+d.joint*.17)
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const x=i*n+gap*.5,y=j*n+gap*.5
      c.fillStyle=ink(i,j);c.fillRect(x,y,n-gap,n-gap)
      c.fillStyle='rgba(255,244,206,.38)';c.fillRect(x,y,n-gap,.69)
      c.fillStyle='rgba(36,21,15,'+(.032+r()*.123)+')'
      c.fillRect(x,y,n-gap,n-gap)
      c.fillRect(x,y+n-gap-.7,n-gap,.7)
    }
  })
  const finish=new T.MeshStandardMaterial({map,normalMap:texture('marble-n',.73,2.59),
    normalScale:new T.Vector2(.19,.19),roughness:.36})
  plane(root,finish,0,field,0,w,length,-Math.PI/2)
}

function runner(root:T.Group,d:InteriorDesign,w:number){
  const width=428,h=Math.round(length*width/w)
  const map=canvasTex(width,h,c=>{
    const r=random(25)
    const band=(offset:number,size:number,col:string)=>{
      c.strokeStyle=col;c.lineWidth=size
      c.strokeRect(offset,offset,width-2*offset,h-2*offset)
    }
    c.fillStyle=d.aisleTint;c.fillRect(0,0,width,h)
    band(4,7,d.ink);band(10,3,d.metal);band(27,25,d.panels)
    band(44,4,d.metal);band(50,2,d.paper);band(57,7,d.ink)
    function lozenge(x:number,y:number,r:number,color:string){
      c.beginPath();c.moveTo(x,y-r)
      c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath()
      c.fillStyle=color;c.fill()
    }
    const count=Math.round((h-54)/28)
    for(const s of [27,width-27])for(let j=0;j<=count;j++){
      const y=27+j*(h-54)/count
      lozenge(s,y,10,d.metal);lozenge(s,y,6,d.aisleTint)
    }
    for(const y of [27,h-27])for(let i=1;i<13;i++)lozenge(27+i*(width-54)/13,y,7,d.metal)
    const motifs=Math.round((h-122)/(width-122))
    for(let j=0;j<motifs;j++){
      const cx=width*.5,cy=61+(j+.5)*(h-122)/motifs
      c.save();c.translate(cx,cy)
      c.scale(1,(h-122)/motifs/(width-122))
      lozenge(0,0,142,d.metal);lozenge(0,0,137,d.aisleTint)
      lozenge(0,0,125,d.ink);lozenge(0,0,114,d.panels)
      for(let i=0;i<4;i++){
        lozenge(111,111,24,d.panels);lozenge(111,111,14,d.metal);lozenge(111,111,7,d.aisleTint)
        for(let k=0;k<4;k++)lozenge(14+k*26,89-k*26,10,d.metal)
        lozenge(0,68,36,d.aisleTint)
        lozenge(0,73,16,d.metal)
        c.rotate(Math.PI*.5)
      }
      lozenge(0,0,53,d.metal);lozenge(0,0,44,d.aisleTint)
      lozenge(0,0,21,d.panels);lozenge(0,0,10,d.paper)
      c.restore()
    }
    // Slightly uneven rows are easiest to see in the stripes by the edges.
    for(let j=0;j<h;j++){
      c.fillStyle=j%2?'rgba(255,239,207,'+r()*.137+')':'rgba(17,7,2,'+r()*.21+')'
      c.fillRect(0,j,width,1)
    }
    for(let i=0;i<width;i+=2){
      c.fillStyle='rgba(33,14,4,'+r()*.154+')'
      c.fillRect(i,0,1,h)
    }
  })
  const weave=new T.MeshStandardMaterial({map,normalMap:texture('linen-n',1.9,6.5),
    normalScale:new T.Vector2(.73,.73),roughness:.98})
  box(root,mat(d.panels,.96),0,.0016,0,w,.0032,length)
  plane(root,weave,0,.0035,0,w,length,-Math.PI/2)
}

export function aisle(d:InteriorDesign){
  const root=new T.Group()
  root.name='Center aisle'
  root.position.z=center
  const w=d.aisleWidth*.001
  if(d.aisle==='mosaic')mosaic(root,d,w)
  if(d.aisle==='brass')inlay(root,d,w)
  if(d.aisle==='flatweave')runner(root,d,w)
  batch(root)
  root.traverse(o=>{
    o.userData.noBake=true
    o.castShadow=false
  })
  return root
}
