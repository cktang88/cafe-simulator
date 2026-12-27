// Exercise the real game shell and its Escape/quick-serve shortcuts.
// Run with node --import tsx tools/check-prep-loop.mjs
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,openDay,startOrder} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const game=createGame(82)
assert.equal(openDay(game),null)
const ticket=game.orders[0].id
const expected=structuredClone(game)
assert.equal(startOrder(expected,ticket),null)
const server=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-prep-loop',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1024,height:690}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('WebGL'))errors.push(m.text())})
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game})
  page.setDefaultTimeout(60000)
  for(const mode of ['escape','skip','manual','auto']){
    await page.goto(server.resolvedUrls.local[0])
    await button(mode==='auto'?'Quick prep':'Make by hand').click()
    if(mode!=='auto')await page.locator('.hands').waitFor()
    if(mode==='escape')await page.keyboard.press('Escape')
    if(mode==='skip')await button('Use quick prep').click()
    if(mode==='manual'){
      for(let i=0;i<4;i++){
        await page.locator('.prep-action:enabled').waitFor()
        await page.keyboard.press(i%2?'Enter':'Space')
        await page.waitForFunction(n=>!document.querySelector('.hands')||
          document.querySelector('.prep-stages')?.getAttribute('aria-label')?.startsWith('Step '+n+' of '),i+2)
        if(!await page.locator('.hands').count())break
      }
    }
    await page.locator('.hands').waitFor({state:'detached'})
    const prepared=await saved()
    assert.equal(prepared.orders[0].id,ticket)
    assert.equal(prepared.orders[0].assigned,'player')
    assert.equal(prepared.orders[0].status,mode==='manual'?'ready':'making')
    assert.deepEqual(prepared.inventory,expected.inventory)
    assert.equal(prepared.time,mode==='manual'?expected.orders[0].readyAt:game.time)
    assert.equal(prepared.today.served,0)
    if(mode!=='manual'){
      await button('Change speed').click()
      await button('Change speed').click()
      await button('Resume').click()
    }
    // Deliberately early taps can leave a guest unhappy with the cup.
    // This check follows the original sale through that choice too.
    if(prepared.orders[0].concern){
      assert.ok(await button('Check drink').isVisible())
      await button('Serve anyway').click()
    }else await button(/^Serve /).click()
    const done=await saved()
    assert.equal(done.today.served,1)
    assert(!done.orders.some(o=>o.id===ticket))
    assert.equal(done.today.sales,game.orders[0].total)
    assert.deepEqual(errors,[])
    console.log(mode,'consumed one recipe, served the original ticket and credited one sale')
  }
}finally{
  await browser.close()
  await server.close()
}
