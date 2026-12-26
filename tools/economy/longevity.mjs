// Use the same morning for size, persistence, walk-ins and notebook checks.
// CHECKPOINTS=frames/years DAYS=365 SEEDS=1 node --import tsx tools/economy/seasons.mts jo buffer
// node tools/economy/longevity.mjs frames/years/*.json
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {readFileSync} from 'node:fs'
import {basename} from 'node:path'
import assert from 'node:assert/strict'

const files=process.argv.slice(2)
assert.ok(files.length,'Supply one or more planning saves from seasons.mts')
const server=await createServer({
  cacheDir:'node_modules/.vite-years',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'},logLevel:'error',
  plugins:[{name:'without-world',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']})
try{
  for(const file of files){
    const text=readFileSync(file,'utf8')
    const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:393,height:820},reducedMotion:'reduce'})
    try{
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      await page.addInitScript(text=>{
        localStorage.setItem('cd.sound','off')
        localStorage.setItem('cafedays.state.v1',text)
      },text)
      await page.goto(server.resolvedUrls.local[0])
      await page.locator('.hud').waitFor()
      const costs=await page.evaluate(async()=>{
        const {key,decodeSave,openStore}=await import('/src/state.ts')
        const {closeDay,openDay,validateGame}=await import('/src/sim/index.ts')
        const {setWalkIn}=await import('/src/sim/customers.ts')
        const {approaches,walkIn}=await import('/src/world/entrances.ts')
        const {forecastCopy}=await import('/src/sim/forecastCopy.ts')
        const original=localStorage.getItem(key)
        const store=openStore(),save=store.initial,g=save.game
        if(store.recovery!==null||g.phase!=='planning')throw Error('Need a readable morning save')
        const median=values=>+values.sort((a,b)=>a-b)[values.length>>1].toFixed(3)
        function measure(count,operation){
          const samples=[]
          for(let i=0;i<11;i++){
            const start=performance.now()
            for(let j=0;j<count;j++)operation()
            if(i>1)samples.push((performance.now()-start)/count)
          }
          return median(samples)
        }
        await document.fonts.ready
        async function panel(selector,scope){
          const samples=[]
          for(let i=0;i<10;i++){
            await new Promise(requestAnimationFrame)
            const start=performance.now()
            document.querySelector(selector).click()
            await Promise.resolve()
            // The office is lazy-loaded. Warm it on the untimed pass so
            // the following nine samples measure repeat panel opening.
            if(!i){
              for(let frame=0;frame<300&&!document.querySelector(scope);frame++){
                await new Promise(requestAnimationFrame)
              }
            }
            const node=document.querySelector(scope)
            if(!node?.offsetHeight)throw Error('Missing '+scope)
            if(i)samples.push(performance.now()-start)
            document.querySelector('[aria-label="Close panel"]').click()
            await Promise.resolve()
          }
          return median(samples)
        }
        const finance=await panel('[title="Finances"]','.mg-finance')
        const hours=await panel('.dial','.mg-hours')
        let bytes
        const encode=measure(4,()=>{bytes=JSON.stringify(save).length})
        // Compare a full save to storing the same bytes directly, then a
        // repeat request with no intervening simulation state changes.
        const alternates=[original,original+' ']
        let at=0
        const storage=measure(4,()=>{
          if(localStorage.getItem(key)!==alternates[at])throw Error('Concurrent writer')
          at=1-at
          localStorage.setItem(key,alternates[at])
        })
        const decode=measure(2,()=>{if(!decodeSave(original))throw Error('Invalid save')})
        const validate=measure(2,()=>{if(!validateGame(g))throw Error('Invalid game')})
        const balance=g.money
        // Alternate the balance to exercise a real write on every pass.
        let previous=original
        const full=measure(4,()=>{
          g.money=g.money===balance?balance+1:balance
          if(localStorage.getItem(key)!==previous)throw Error('Concurrent writer')
          previous=JSON.stringify(save)
          localStorage.setItem(key,previous)
        })
        localStorage.setItem(key,original)
        const start=performance.now()
        if(store.write(save)!=='saved')throw Error('Storage failure')
        const first=+(performance.now()-start).toFixed(2)
        const write=measure(4,()=>{
          g.money=g.money===balance?balance+1:balance
          if(store.write(save)!=='saved')throw Error('Storage failure')
        })
        const raw=localStorage.getItem(key)
        if(JSON.stringify(decodeSave(raw))!==JSON.stringify(save))throw Error('Reload mismatch')
        const restore=measure(2,()=>{if(!decodeSave(raw))throw Error('Failed to load local copy')})
        const idle=measure(4,()=>{
          if(store.write(save)!=='saved')throw Error('Repeated write failed')
        })
        const active=JSON.parse(original).game
        if(openDay(active))throw Error('Failed to open')
        // Stage one visitor just inside the approach window, and recreate
        // the predictor so we time real forecasts rather than cache hits.
        active.nextArrival=active.time+walkIn-.1
        const forecast=measure(2,()=>approaches()(active))
        const deep=measure(2,()=>structuredClone({...active,history:[],log:[]}))
        const serviceCopy=measure(2,()=>forecastCopy(active,'service'))
        const morningCopy=measure(2,()=>forecastCopy(active,'morning'))
        const arrive=measure(30,()=>setWalkIn(active,active.time+10))
        const closing=Array.from({length:110},()=>({...g,phase:'open',inventory:structuredClone(g.inventory),
          products:structuredClone(g.products),today:structuredClone(g.today),history:[...g.history],log:[]}))
        const settle=measure(10,()=>{
          const c=closing.pop()
          if(closeDay(c)||c.phase!=='report')throw Error('Failed to close')
        })
        return {day:g.day,visits:Object.keys(g.visits).length,chars:bytes,local:raw.length,encode,storage,full,first,write,idle,decode,restore,validate,arrive,forecast,deep,serviceCopy,morningCopy,settle,finance,hours}
      })
      assert.deepEqual(errors,[])
      console.log(basename(file),JSON.stringify({bytes:Buffer.byteLength(text),...costs}))
    }finally{await page.close()}
  }
}finally{
  await browser.close()
  await server.close()
}
