import {canPaint,printingSurface} from '../paint'
// All marks and surface finishes here are procedural. The same geometry can
// also be built headlessly by the ambient-occlusion baker.
import * as THREE from 'three'
import { localReflections } from './barLight.ts'

export function seeded(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

function canvas(w: number, h: number, paint:(c: CanvasRenderingContext2D) => void) {
  if (!canPaint()) return new THREE.Texture()
  const el = printingSurface(w,h)
  paint(el.getContext('2d', {willReadFrequently:true})!)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// Directional scratches in the roughness channel soften the reflected room
// without baking highlights or a particular time of day into the steel.
function grain(kind:'steel'|'wood'|'glaze'|'linen'|'powder') {
  const random = seeded(24041)
  const n = 256
  const pixels = new Uint8Array(n*n*4)
  const lines = Array.from({length:n}, () => random()-.5)
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const i = 4*(y*n + x), r = random()
    const u = 2*Math.PI*x/n, v = 2*Math.PI*y/n
    let b: number
    if (kind==='steel') {
      b = .75 + .28*lines[y] + .17*(r-.5) + .055*Math.cos(u*4+v*73)
    } else if (kind==='wood') {
      const warp = u + .052*Math.sin(3*u+v) + .08*Math.sin(v) + .016*Math.sin(u*4-v*3)
      const pore = Math.pow(.5+.5*Math.cos(47*warp + 3*Math.sin(warp*6)), 3)
      b = .75 + .18*Math.cos(warp*11) + .14*lines[x] + .11*(r-.5) - .24*pore
    } else if (kind==='linen') {
      b = .88 + .08*Math.sin(x*Math.PI*.5)*Math.cos(y*Math.PI*.5) + .12*(r-.5)
    } else if (kind==='powder') {
      b = .43 + .55*r + .065*Math.cos(19*u+4*Math.cos(11*v)) + .041*Math.sin(14*v+7*Math.sin(10*u))
    } else {
      b = r < .048 ? .1 + random()*.37 : .86 + .23*(r-.5) + .078*Math.cos(3*u+Math.cos(7*v))
    }
    const value = Math.min(255,Math.round(255*b))
    pixels[i] = pixels[i+1] = pixels[i+2] = value
    pixels[i+3] = 255
  }
  const map = new THREE.DataTexture(pixels,n,n)
  map.generateMipmaps = true
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function dialFace() {
  return canvas(1024,512, c => {
    // The narrow gauge on the right reads boiler pressure from 0–3 bar.
    // Separate scales share a texture and draw call.
    for(const steam of [false,true]){
      c.save()
      if(steam)c.translate(512,0)
      const shade = c.createRadialGradient(264,266,52,256,256,256)
      shade.addColorStop(0,'#fdf5e4')
      shade.addColorStop(.9,'#ece2cf')
      shade.addColorStop(1,'#847464')
      c.fillStyle = shade
      c.fillRect(0,0,512,512)
      c.translate(256,256)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold 36px sans-serif'
      for (let i=0;i<=60;i++) {
        const theta = Math.PI * (-.75 + 1.5*i/60)
        c.save()
        c.rotate(theta)
        c.fillStyle = i>=50 ? '#a03c21' : '#231b18'
        const major = !(i%10)
        c.fillRect(major ? -3 : -1.6,-219,major ? 6 : 3,major ? 30 : 14)
        if (major) {
          c.translate(0,-164)
          c.rotate(-theta)
          c.fillText(String(steam?i/20:i/5),0,0)
        }
        c.restore()
      }
      c.lineWidth = 7
      c.strokeStyle = '#41816b'
      c.beginPath()
      c.arc(0,0,226,steam?4.1:5.73,steam?4.71:6.05)
      c.stroke()
      c.fillStyle = '#3d3430'
      c.font = 'bold 22px sans-serif'
      c.fillText('B A R',0,88)
      c.font = '19px sans-serif'
      c.fillText(steam?'BOILER':'BREW',0,125)
      c.rotate(Math.PI*(steam?-.122:.354))
      c.beginPath()
      c.moveTo(-6,82)
      c.lineTo(-8,-3)
      c.lineTo(0,-201)
      c.lineTo(9,10)
      c.lineTo(7,82)
      c.closePath()
      c.fillStyle = '#281a14'
      c.fill()
      c.fillStyle = '#8e331f'
      c.fillRect(-5,47,10,34)
      c.restore()
    }
  })
}

function syrupLabels(){
  const titles=['Vanilla','Caramel','Hazelnut','Rose','Cinnamon','Citrus']
  const inks=['#5b542d','#7a401c','#693f29','#87383c','#7b3821','#676019']
  return canvas(768,512,c=>{
    for(const [i,title] of titles.entries()){
      c.save()
      c.translate(256*(i%3),256*Math.floor(i/3))
      c.fillStyle='#f4ead5'
      c.fillRect(0,0,256,256)
      c.fillStyle=c.strokeStyle=inks[i]
      c.lineWidth=4
      c.strokeRect(10,10,236,236)
      c.lineWidth=1.5
      c.strokeRect(16,16,224,224)
      c.textAlign='center'
      c.font='bold 24px serif'
      c.fillText('Nº 0'+(i+1),128,68)
      c.font='bold 41px serif'
      c.fillText(title,128,142,205)
      c.fillRect(82,164,92,2)
      c.font='bold 17px sans-serif'
      c.fillText('H O U S E   S Y R U P',128,204)
      c.restore()
    }
  })
}

function printed(map: THREE.Texture, roughness=.52) {
  return new THREE.MeshStandardMaterial({map, roughness, vertexColors:true})
}

function chillerFace(){
  return canvas(264,128,c=>{
    c.fillStyle='#081113'
    c.fillRect(0,0,264,128)
    c.fillStyle='#91e1e6'
    c.textAlign='center'
    c.font='bold 83px monospace'
    c.fillText('3.5',101,95)
    c.font='bold 40px monospace'
    c.fillText('°C',210,66)
    c.fillStyle='#9bc990'
    c.fillRect(192,85,37,6)
  })
}

function scaleFace() {
  return canvas(768,192,c => {
    c.fillStyle = '#101617'
    c.fillRect(0,0,768,192)
    c.strokeStyle = '#dadcd9'
    c.lineWidth = 3
    c.fillStyle = '#a4eef1'
    c.font = 'bold 70px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('00:00    0.0',380,101)
    c.font = '25px sans-serif'
    c.fillText('g',650,117)
    for (const x of [63,705]) {
      c.beginPath()
      c.arc(x,96,31,0,Math.PI*2)
      c.stroke()
      c.fillText(x<100 ? 'T' : '⏻',x,97)
    }
  })
}

function coffeeBag() {
  return canvas(384,512,c => {
    c.fillStyle = '#efdfbf'
    c.fillRect(0,0,384,512)
    c.strokeStyle = '#443426'
    c.lineWidth = 3
    c.strokeRect(12,12,360,488)
    c.fillStyle = '#29231c'
    c.textAlign = 'center'
    c.font = 'bold 34px serif'
    c.fillText('HOUSE ROAST',192,79)
    c.font = '18px sans-serif'
    c.fillText('W A S H E D   •   N °  0 4',192,117)
    c.beginPath()
    c.ellipse(192,225,84,83,0,0,Math.PI*2)
    c.stroke()
    for (let i=0;i<7;i++) {
      c.beginPath()
      c.moveTo(122+i*5,245+i*5)
      c.bezierCurveTo(210,241+i*6,143,198+i*7,233+i*4,180+i*7)
      c.stroke()
    }
    c.fillRect(28,345,328,2)
    c.font='italic 24px serif'
    c.fillText('Caramel  •  Cacao  •  Fig',192,390)
    c.font='bold 17px sans-serif'
    c.fillText('W H O L E   B E A N   /   1 K G',192,456)
  })
}

function millMarkings() {
  return canvas(1024,96,c => {
    c.fillStyle = '#191917'
    c.fillRect(0,0,1024,96)
    c.textAlign = 'center'
    c.fillStyle = '#f0dfbd'
    c.font = 'bold 33px sans-serif'
    for (let i=0;i<50;i++) {
      const x = (i+.5)*1024/50
      c.fillRect(x-1.8,7,3.6,i%5 ? 15 : 29)
      if (!(i%5)) c.fillText(String(i),x,77)
    }
  })
}

function blenderControls() {
  return canvas(768,372,c=>{
    c.fillStyle = '#211f1f'
    c.fillRect(0,0,768,372)
    c.fillStyle = '#ecdfc8'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.font = 'bold 21px sans-serif'
    for(const x of [106,662]) {
      c.fillText(x<384?'POWER':'PULSE',x,67)
      c.fillText(x<384?'OFF':'HOLD',x,328)
    }
    c.translate(384,206)
    for(let i=0;i<10;i++) {
      const a = Math.PI*(i/9-.5)*1.34
      c.fillText(String(i+1),148*Math.sin(a),-148*Math.cos(a))
    }
  })
}

function jugScale() {
  const map = canvas(160,720,c=>{
    c.fillStyle = '#282621'
    c.font = 'bold 34px sans-serif'
    c.fillText('ml',18,39)
    for(let i=0;i<=20;i++) {
      const y=62+i*32
      c.fillRect(126,y,i%4?19:32,3)
      if(!(i%4)) c.fillText(String(1500-i*50),18,y+10)
    }
  })
  return new THREE.MeshStandardMaterial({map,alphaTest:.4,roughness:.54,vertexColors:true})
}

function contact(box: boolean) {
  const map = canvas(128,128,c => {
    const data = c.createImageData(128,128)
    for (let iy=0; iy<128; iy++) for (let ix=0; ix<128; ix++) {
      const x = (ix-63.5)/64, y = (iy-63.5)/64
      const d = box ? Math.pow(x**8 + y**8,.125) : Math.hypot(x,y)
      const f = THREE.MathUtils.smoothstep(d,box?.62:.41,1)
      data.data[(iy*128+ix)*4+3] = 202*(1-f)
    }
    c.putImageData(data,0,0)
  })
  return new THREE.MeshBasicMaterial({
    map, transparent:true, depthWrite:false, vertexColors:true, toneMapped:false,
  })
}

function glass(opacity:number) {
  const mat = new THREE.MeshPhysicalMaterial({
    color:0xeef7f5, transparent:true, opacity, roughness:.066, metalness:.13,
    reflectivity:.7, vertexColors:true, depthWrite:false, side:THREE.FrontSide,
  })
  return localReflections(mat,'glass')
}

function makeFinishes() {
  const brushed = grain('steel')
  const standard = (roughness:number, metalness:number) =>
    new THREE.MeshStandardMaterial({roughness, metalness, vertexColors:true})
  const steel = localReflections(standard(.39,.945))
  steel.roughnessMap = brushed
  const gloss = localReflections(standard(.207,.92))
  gloss.roughnessMap = brushed
  const brushedCopper = localReflections(standard(.34,.98))
  brushedCopper.roughnessMap = brushed
  const timber = printed(grain('wood'),.33)
  const speckle = printed(grain('glaze'),.24)
  speckle.bumpMap = speckle.map
  speckle.bumpScale = .00023
  const powder = printed(grain('powder'),.97)
  powder.bumpMap = powder.map
  powder.bumpScale = .00047
  const cloth = printed(grain('linen'),.94)
  const chiller=printed(chillerFace(),.22)
  chiller.emissiveMap=chiller.map
  chiller.emissive.setHex(0xb8eafe)
  const display = printed(scaleFace(),.25)
  display.emissiveMap = display.map
  display.emissive.setHex(0x748e94)
  display.emissiveIntensity = .92
  const gauge = printed(dialFace(),.35)
  gauge.emissiveMap = gauge.map
  gauge.emissive.setHex(0xffe7bf)
  gauge.emissiveIntensity = .68
  return {
    steel, gloss, copper:brushedCopper, nickel:localReflections(standard(.215,.975)), chrome:localReflections(standard(.125,1)),
    enamel:localReflections(standard(.26,.28),'enamel'), rubber:standard(.72,.04), ceramic:standard(.23,.025),
    syrup:localReflections(standard(.17,.025),'syrup'),
    dry:standard(.865,.01), satin:standard(.43,.1), glossy:standard(.16,.09),
    wood:timber, glaze:speckle, powder, cloth,
    glass:glass(.12), crystal:glass(.28), ice:glass(.42),
    controls:printed(blenderControls(),.36), graduation:jugScale(),
    chiller, gauge, sack:printed(coffeeBag(),.82), display,
    markings:printed(millMarkings(),.42), labels:printed(syrupLabels(),.72),
    light:new THREE.MeshBasicMaterial({vertexColors:true}),
    contact:contact(false), footprint:contact(true),
  }
}

export type Finishes = ReturnType<typeof makeFinishes>
export type Surface = keyof Finishes
let finishes: Finishes | undefined
export const barFinishes = () => finishes ??= makeFinishes()
