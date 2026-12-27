import {canPaint} from '../paint'
import * as T from 'three'
import {batch,box,canvasTex,cyl,group,mat,plane,shade,shape} from './build'

export type TableProp='laptop'|'read'|'phone'
type Ink=CanvasRenderingContext2D
const metals=[0x9b9b97,0x8d8f92,0xa69180,0x4a4c50]
const bindings=[0x203948,0xa25039,0x2f5146,0x963139,0x705040]

// Original surfaces printed directly onto 3D geometry. The little displays
// use unlit materials with subdued white points for indoor brightness.
function print(w:number,h:number,draw:(c:Ink)=>void,lit=false){
  const map=canPaint()?canvasTex(w,h,draw):null
  return lit?new T.MeshBasicMaterial({map,color:0xbdbdc1}):new T.MeshStandardMaterial({map,roughness:.72})
}

function laptopDisplay(c:Ink){
  c.fillStyle='#243844';c.fillRect(0,0,512,320)
  c.fillStyle='#162127';c.fillRect(0,0,512,15)
  c.fillStyle='#e0e0d5';c.font='bold 8px sans-serif'
  c.fillText('Letters     File      Edit      Format     Tools      Window',12,10)
  c.fillStyle='#b7bdbc';c.fillRect(8,22,490,272)
  c.fillStyle='#394349';c.fillRect(8,22,490,19)
  c.fillStyle='#e6e0cf';c.fillRect(165,46,218,248)
  c.fillStyle='#c3c9c8';c.fillRect(8,41,72,253)
  for(let i=0;i<4;i++){
    c.fillStyle=i===0?'#516966':'#b1b6b4'
    c.fillRect(25,47+i*61,41,54)
    c.fillStyle='#eee9df';c.fillRect(27,49+i*61,37,50)
    c.fillStyle='#9c9b94'
    for(let j=0;j<9;j++)c.fillRect(30,59+i*61+j*3,(j%4?29:17),1)
  }
  c.fillStyle='#414547';c.font='bold 12px Georgia'
  c.fillText('Field notes',187,79)
  c.fillStyle='#858177'
  for(let i=0;i<4;i++)for(let j=0;j<(i===3?2:6);j++){
    c.fillRect(j===0?198:187,96+i*51+j*6,j===0?165:j===5?[147,72,74][i]:174,2.2)
  }
  const colors=['#e77957','#ffeece','#ad9c69','#5f8f93','#9baca2','#e2c08a']
  for(let i=0;i<6;i++){
    c.fillStyle=colors[i];c.beginPath();c.arc(43+i*6,31,1.7,0,2*Math.PI);c.fill()
    c.fillStyle=colors[(i+1)%6];c.fillRect(203+i*18,302,13,13)
  }
}

function laptop(index:number,lap:boolean){
  const root=new T.Group()
  const shell=mat(metals[index%metals.length],.32,.56),black=mat(0x141719,.49)
  box(root,shell,0,.007,0,.287,.014,.184,.005)
  box(root,black,0,.011,.084,.202,.011,.009,.002)
  const track=mat(0x737678,.43,.32)
  box(root,track,0,.0143,-.055,.121,.001,.057,.0004)
  box(root,shell,0,.0147,-.055,.119,.001,.055,.0004)
  // One atlas preserves sharp key spacing without 70 individual key meshes.
  box(root,black,0,.014,.025,.253,.002,.099,.001)
  const caps=print(512,204,c=>{
    c.fillStyle='#55565a';c.fillRect(0,0,512,204)
    c.font='bold 12px sans-serif';c.textAlign='center';c.textBaseline='middle'
    const rows=['~1234567890-+=',' QWERTYUIOP[]',' ASDFGHJKL\' ',' ZXCVBNM,./ ','          ']
    rows.forEach((letters,row)=>{
      let x=0
      const widths=[1,1.5,1.9,2,1.27]
      for(let i=0;i<letters.length;i++){
        const span=i===letters.length-1?512-x:i===0?36*widths[row]:row===4&&i===4?161:36
        c.fillStyle='#131416';c.beginPath();c.roundRect(x+1,2+row*41,span-3,37,4);c.fill()
        c.fillStyle='#bbbcc1'
        c.fillText(letters[i],x+span/2,21+row*41)
        x+=span
      }
    })
  })
  plane(root,caps,0,.0152,.025,.25,.097,Math.PI/2,Math.PI)
  const lid=group(root,0,.012,.084)
  lid.name='cover'
  lid.rotation.x=.214
  box(lid,shell,0,.089,0,.287,.184,.007,.003)
  box(lid,black,0,.09,-.0038,.283,.178,.002,.001)
  plane(lid,print(512,320,laptopDisplay,true),0,.093,-.005,.272,.163,0,Math.PI)
  for(let i=0;i<3;i++)box(lid,track,(i-1)*.008,.089,.0038,.005,.014-.003*Math.abs(1-i),.0007,.0003)
  if(!lap&&canPaint())shade(root,0,.0001,0,.463,.31,.78,.625).name='contact'
  return root
}

function phoneDisplay(c:Ink){
  c.fillStyle='#202627';c.fillRect(0,0,160,320)
  c.fillStyle='#4e6965';c.fillRect(0,0,160,48)
  c.fillStyle='#d6dfd9';c.font='bold 10px sans-serif'
  c.fillText('Messages',51,32)
  for(let i=0;i<8;i++){
    const sent=(i%4===1||i%4===2)
    const w=51+Math.ceil(Math.abs(32*Math.sin(i*2.7)))
    const x=sent?147-w:11
    c.fillStyle=sent?'#658780':'#3f4448'
    c.beginPath();c.roundRect(x,58+i*28,w,20,7);c.fill()
    c.fillStyle='#cacccc';c.fillRect(x+7,64+i*28,w-14,2)
    c.fillRect(x+7,69+i*28,w*.49,2)
  }
  c.fillStyle='#778184';c.beginPath();c.roundRect(8,285,144,20,7);c.fill()
  c.fillStyle='#e0e5e3';c.fillRect(55,312,50,2)
}

// Repaint the existing lit screen on a change of activity. The commuter
// who was reading in the queue keeps the same case, grip and glass.
export function showWallet(device:T.Group,paying:boolean){
  if(!!device.userData.wallet===paying)return
  device.userData.wallet=paying
  const panel=device.getObjectByName('messages') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  const map=panel?.material.map
  if(!map)return
  const c=(map.image as HTMLCanvasElement).getContext('2d')!
  if(!paying)phoneDisplay(c)
  else{
    c.fillStyle='#12191b';c.fillRect(0,0,160,320)
    c.fillStyle='#396875';c.beginPath();c.roundRect(9,59,142,89,8);c.fill()
    c.fillStyle='#62959a';c.beginPath();c.arc(114,102,34,0,2*Math.PI);c.fill()
    c.fillStyle='#ebc983';c.beginPath();c.roundRect(23,92,23,17,3);c.fill()
    c.fillStyle='#feffff';c.fillRect(24,125,59,4)
    c.lineWidth=4;c.strokeStyle='#9ad0ba';c.lineCap='round'
    for(let i=0;i<3;i++){
      c.beginPath();c.arc(58,221,19+i*8,-.67,.67);c.stroke()
    }
    c.fillRect(55,312,50,2)
  }
  map.needsUpdate=true
}

function handset(index:number){
  const root=new T.Group()
  const shell=mat(bindings[index%bindings.length],.4),metal=mat(0x706b69,.29,.57),black=mat(0x111515,.21,.15)
  box(root,shell,0,0,0,.074,.154,.01,.004)
  box(root,black,0,0,-.005,.071,.15,.001,.0005)
  plane(root,print(160,320,phoneDisplay,true),0,0,-.0056,.068,.143,0,Math.PI).name='messages'
  box(root,black,0,.069,-.006,.027,.005,.001,.0005)
  for(const s of [-1,1])box(root,metal,s*.037,.022,0,.0013,.02,.003)
  box(root,metal,.018,.055,.0056,.029,.035,.002,.001)
  for(const y of [.048,.062]){
    cyl(root,black,.019,y,.0075,.006,.002,.006,12).rotation.x=Math.PI/2
  }
  return root
}

function spread(c:Ink){
  c.fillStyle='#e9d9b8';c.fillRect(0,0,768,512)
  for(const x of [0,384]){
    const g=c.createLinearGradient(x,0,x+384,0)
    const back=x===0
    g.addColorStop(0,back?'#efe6cc':'#b3a78b')
    g.addColorStop(.12,'#eee6d1');g.addColorStop(.8,'#f4ead4')
    g.addColorStop(1,back?'#b3a78b':'#ede0c3');c.fillStyle=g;c.fillRect(x,0,384,512)
    c.textAlign='center';c.fillStyle='#655543';c.font='11px Georgia'
    c.fillText(back?'THE LETTERS':'A WINTER MORNING',x+192,37)
    c.fillText(back?'34':'35',x+192,477)
    for(let i=0;i<30;i++){
      const indent=(i+(back?0:3))%8
      c.fillStyle='#796c58'
      c.fillRect(x+44+(indent===0?20:0),61+i*13,indent===7?132:273+Math.sin(i*17.7)*10-(indent===0?19:0),2.4)
      for(let j=0;j<10;j++){
        c.fillStyle='#ece3ca'
        c.fillRect(x+60+Math.cos(j*3.7+i)*8+j*27,61+i*13,5,3)
      }
    }
  }
}

function book(index:number,lap:boolean){
  const root=new T.Group()
  const canvas=mat(bindings[index%bindings.length],.82),paper=mat(0xd5bf9c,.83)
  const page=print(768,512,spread)
  // A shallow arch on either side of the binding catches the window light.
  const cover=group(root,0,.023,0)
  cover.name='cover'
  for(const sign of [-1,1]){
    const leaf=sign<0?group(cover,0,-.023,0):root
    const geo=new T.PlaneGeometry(.1295,.174,16,2)
    const p=geo.getAttribute('position'),uv=geo.getAttribute('uv')
    for(let i=0;i<p.count;i++){
      const x=sign*.06475-p.getX(i),d=Math.abs(x)/.1295
      uv.setX(i,.5-x/.259)
      p.setXYZ(i,x,.014+.009*Math.sin(Math.PI*d**.62),p.getY(i))
    }
    geo.computeVertexNormals()
    shape(leaf,geo,page)
    box(leaf,canvas,sign*.068,.002,0,.135,.004,.183,.001)
    box(leaf,paper,sign*.065,.009,0,.129,.01,.175,.002)
    box(leaf,paper,sign*.064,.014,0,.113,.006,.174,.002)
    box(leaf,paper,sign*.058,.018,0,.079,.004,.174,.002)
  }
  box(root,canvas,0,.005,-.007,.006,.003,.206,.001)
  if(!lap&&canPaint())shade(root,0,.0001,0,.41,.281,.72,.61).name='contact'
  return root
}

// The regular open prop stays fully batched. Only someone packing up
// needs a separate transform for the two halves of the book or laptop.
export function foldingProp(kind:'laptop'|'read',index:number,lap=false){
  const object=kind==='laptop'?laptop(index,lap):book(index,lap)
  object.name='guest-'+kind
  const cover=object.getObjectByName('cover') as T.Group
  const contact=object.getObjectByName('contact')
  cover.removeFromParent()
  batch(object).add(batch(cover))
  // The curved spread sits higher in the middle than at the cut edge.
  // Fill the squeezed page block and wrap the spine only as it shuts.
  const binding=kind==='read'?group(object,0,.014,0):undefined
  if(binding){
    box(binding,mat(0xd5bf9c,.83),.065,.005,0,.129,.011,.174,.001)
    box(binding,mat(bindings[index%bindings.length],.82),.001,.0045,0,.006,.036,.183,.002)
    binding.visible=false
    binding.scale.y=0
  }
  function close(fraction:number){
    if(kind==='laptop'){
      cover.rotation.x=.214-(Math.PI/2+.214)*fraction
      cover.position.y=.012+.009*fraction
    }else{
      cover.rotation.z=-Math.PI*fraction
      const shut=T.MathUtils.smoothstep(fraction,.84,1)
      cover.position.y=.023-.009*shut
      if(binding){
        binding.visible=shut>0
        binding.scale.y=shut
      }
      if(contact){
        const folded=1-Math.max(0,Math.cos(cover.rotation.z))
        contact.scale.x=1-.5*folded
        contact.position.x=.06775*folded
      }
    }
  }
  return {object,close,contact}
}

export function guestProp(kind:TableProp,index:number,lap=false){
  const object=kind==='phone'?handset(index):kind==='laptop'?laptop(index,lap):book(index,lap)
  object.name='guest-'+kind
  return batch(object)
}
