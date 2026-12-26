// Compare inexpensive snapshots from a single studio, including direct
// field edits without reloading the room. Set FAST=1 for the software shader.
// Example: node tools/finishes.mjs boulevard:window mill:glazing archive:glazing
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const {W,H,OUT='frames/finishes',FAST,SHOTS,RETURNS}=process.env
const frames=SHOTS?JSON.parse(SHOTS):process.argv.slice(2).map(text=>{
  const [theme,angle='window',lighting='morning',dressing]=text.split(':')
  return {theme,angle,lighting,edit:dressing?{dressing}:{},name:text.replaceAll(':','-')}
})
assert.ok(frames.length)
mkdirSync(OUT,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-finishes',logLevel:'error',
  server:{host:'127.0.0.1',watch:null,hmr:false,port:0},
  plugins:[{name:'studio-views',configureServer(server){server.middlewares.use((req,res,next)=>{
    if(req.url!=='/finishes')return next()
    res.setHeader('Content-Type','text/html')
    res.end('<!doctype html><html><head><link rel="icon" href="/bean.svg"></head><body><canvas></canvas></body></html>')
  })}}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:+W||864,height:+H||515}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION/.test(m.text()))errors.push(m.text().slice(0,700))})
  await page.goto(server.resolvedUrls.local[0]+'finishes')
  await page.evaluate(async({fast,returns})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {fitOut}=await import('/src/world/fitOut.ts')
    const {designView}=await import('/src/world/designViews.ts')
    const {fast:simplify}=await import('/src/world/fast.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {collections,startingPiece}=await import('/src/sim/design.ts')
    const {currentPlan,validPlan}=await import('/src/sim/renovation.ts')
    const {arrangeRoom,arrangements}=await import('/src/design/arrangements.ts')
    const game=createGame()
    game.decor.pieces=game.decor.layout.map(startingPiece)
    if(returns)game.house={...game.house,clearing:'return'}
    const lens=new Lens(document.querySelector('canvas'))
    const studio=fitOut(lens,game)
    let previous,quick
    window.frame=async({theme,angle='window',lighting='morning',edit={},arrangement,layout,pieces,slot=0,zoom=1,pitch=0,yaw=0})=>{
      const plan=arrangement?arrangeRoom(currentPlan(game.decor),arrangements[arrangement]):currentPlan(game.decor)
      plan.design={...collections[theme].design,...edit}
      if(layout)plan.layout=layout
      if(pieces)plan.pieces=pieces
      if(!validPlan(plan))throw Error('Check room settings')
      const equal=key=>previous&&JSON.stringify(plan[key])===JSON.stringify(previous[key])
      if(equal('layout')&&equal('pieces')){
        plan.layout=previous.layout;plan.pieces=previous.pieces
      }
      const same=equal('design')&&previous.layout===plan.layout
      if(!same)previous=plan
      const changed=await studio.apply(previous,lighting)
      if(fast)quick??=simplify(lens.scene)
      if(changed)quick?.update()
      lens.resize(innerWidth,innerHeight,1)
      lens.config.focus.value=designView(lens.camera,angle,previous,slot,yaw,pitch,zoom)
      lens.config.aperture.value=1.04
      lens.render(true,changed)
      return lens.renderer.domElement.toDataURL('image/jpeg',.965)
    }
  },{fast:!!FAST,returns:!!RETURNS})
  for(const shot of frames){
    const t=Date.now()
    const image=await page.evaluate(shot=>window.frame(shot),shot)
    const output=OUT+'/'+shot.name+'.jpg'
    writeFileSync(output,Buffer.from(image.slice(image.indexOf(',')+1),'base64'))
    console.log(output,Date.now()-t+'ms')
    assert.deepEqual(errors,[])
  }
}finally{
  await browser.close()
  await server.close()
}
