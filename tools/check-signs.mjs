// node tools/check-signs.mjs     FAST=1 OUT=frames/signs node tools/check-signs.mjs
// Isolate the sidewalk at opening and after dark. Render through the game's actual
// camera, print material and film curve without building the rest of the café.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {createServer} from 'vite'

const {OUT,FAST}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-signs',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  if(OUT)await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:894,height:552}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]
  const styles=['caveat','dm-sans','cormorant-garamond'].map(font=>
    '<link rel="stylesheet" href="/node_modules/@fontsource-variable/'+font+'/index.css">')
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'+styles.join('')+'<canvas></canvas>'}))
  await page.goto(url)
  const images=await page.evaluate(async useFast=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {storefront}=await import('/src/world/storefront.ts')
    const {designView}=await import('/src/world/designViews.ts')
    const {lampColor}=await import('/src/world/finishes.ts')
    const {dispose}=await import('/src/world/build.ts')
    const {collections}=await import('/src/sim/design.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {currentPlan}=await import('/src/sim/renovation.ts')
    for(const name of ['Caveat','DM Sans','Cormorant Garamond']){
      if(!(await document.fonts.load('bold 44px "'+name+' Variable"')).length)throw Error('Missing font '+name)
    }
    const game=createGame()
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,useFast)
    const quick=useFast?(await import('/src/world/fast.ts')).fast(l.scene):null
    l.config.aperture.value=1.1
    l.config.focus.value=designView(l.camera,'sign',currentPlan(game.decor))
    l.config.exterior.value=1
    const frames={}
    // In the clear, with no tree shadows. Only the print face needs drawing.
    lamps.sun.shadow.mapSize.set(64,64)
    for(const [name,{design}] of Object.entries(collections)){
      const front=storefront(surfaces(name,design),game)
      lamps.bounce.color.copy(lampColor(design.bulb))
      lamps.bounce.intensity=.0069*design.brightness
      l.staticRoot.add(front)
      front.traverse(o=>{
        if(o.isMesh)o.visible=o.material.name==='Sidewalk menu'
      })
      for(const hour of [7,21]){
        relight(l,lamps,hour,'Sunny')
        quick?.update()
        l.render()
        frames[name+'-'+hour]=l.renderer.domElement.toDataURL('image/jpeg',.95)
      }
      l.staticRoot.remove(front)
      dispose(front)
    }
    quick?.dispose()
    l.dispose()
    return frames
  },!!FAST)
  assert.deepEqual(errors,[])
  const failures=[]
  for(const [name,image] of Object.entries(images)){
    const jpg=Buffer.from(image.split(',')[1],'base64')
    if(OUT)await writeFile(OUT+'/'+name+'-Sunny-sign.jpg',jpg)
    const pixels=await sharp(jpg).removeAlpha().raw().toBuffer()
    const price=spread(pixels,443,363,483,379)
    const hours=spread(pixels,428,427,504,446)
    console.log(name,'price',price.toFixed(2),'hours',hours.toFixed(2))
    if(Math.min(price,hours)<4.5)failures.push(name)
  }
  assert.deepEqual(failures,[],'Faded prices or hours at opening or after dark')
}finally{
  await browser.close()
  await server.close()
}

// Use the central price and hours on the single-special sign. A percentile
// range in linear light rejects isolated bright pixels and JPEG outliers.
function spread(rgb,x1,y1,x2,y2){
  function linear(v){
    v/=255
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
  }
  const light=[]
  for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
    const i=3*(894*y+x)
    light.push(.05+.2126*linear(rgb[i])+.7152*linear(rgb[i+1])+.0722*linear(rgb[i+2]))
  }
  light.sort((a,b)=>a-b)
  return light[Math.floor(.95*light.length)]/light[Math.floor(.05*light.length)]
}
