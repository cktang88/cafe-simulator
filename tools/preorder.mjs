// Exercise regulars' weekday pickups without a rendering context.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {chooseEvent,createGame,hire,nextDay,openDay,tick,validateGame} from '../src/sim/index.ts'
import {neighborhoodOffer} from '../src/sim/preorder.ts'
import {key} from '../src/state.ts'

const g=createGame(23)
assert.equal(hire(g,'jo'),null)
for(let day=1;day<=2;day++){
  assert.equal(openDay(g),null)
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  if(day===1)assert.equal(nextDay(g),null)
}
const offer=neighborhoodOffer(g)
assert.ok(offer)
g.inventory.cups={qty:0,lots:[],par:0}
assert.ok(validateGame(g))
const frames=process.env.FRAMES??'frames/preorders'
await mkdir(frames,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-preorder',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'preorder-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const errors=[]
try{
  for(const [width,height] of [[1280,800],[390,844],[320,568]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(({g,key})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
      localStorage.setItem('cd.sound','off')
    },{g,key})
    const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
    const tap=name=>page.getByRole('button',{name,exact:true}).last().tap()
    const shot=async label=>{
      await page.evaluate(()=>document.fonts.ready)
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('.report,.pickup-note,.mg,.opening-slip,.ticket')]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className))
      assert.deepEqual(overflow,[])
      await page.screenshot({path:frames+'/'+label+'-'+width+'.jpg',quality:94})
    }
    await page.goto(server.resolvedUrls.local[0])
    const check=page.getByRole('checkbox',{name:/Book 3 pickups/})
    await check.waitFor()
    assert.equal(await check.isChecked(),false)
    await check.check()
    await page.locator('.pickup-note').evaluate(el=>el.scrollIntoView({block:'center'}))
    assert.ok((await page.locator('.morning').innerText()).includes('cups'))
    await shot('invite')
    await tap('Start day 3')
    assert.deepEqual((await state()).preorder,offer)
    await tap('Open café')
    await page.locator('.opening-slip').waitFor()
    await shot('shortage')
    await tap('Cancel series')
    await tap('Keep pickups')
    await tap('Buy packs · $8.50')
    await tap('Back to café')
    await page.reload()
    await tap('At opening Team pickup')
    await page.locator('.opening-slip').waitFor()
    await shot('confirmed')
    await tap('Back to café')
    await tap('Open café')
    await page.locator('.ticket').waitFor()
    const active=await state()
    assert.ok(validateGame(active))
    assert.equal(active.orders[0].customer,offer.customer)
    assert.equal(active.orders[0].preorder,true)
    assert.equal(active.today.sales,0)
    assert.match(await page.locator('.ticket').innerText(),/pickup\s*× 3/i)
    await shot('pickup')
    if(width===320){
      const load=async loan=>{
        const tomorrow=structuredClone(g)
        assert.equal(nextDay(tomorrow,undefined,undefined,true),null)
        Object.assign(tomorrow,{money:0,loan})
        assert.ok(validateGame(tomorrow))
        await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game:tomorrow})
        await page.reload()
        await tap('Open café')
        await page.locator('.opening-slip').waitFor()
      }
      await load(0)
      await tap('Review credit')
      await page.locator('.mg-credit').waitFor()
      assert.equal((await state()).loan,0)
      await load(2000)
      await shot('credit-limit')
      await tap('Cancel series')
      await tap('Cancel remaining')
      await page.locator('.opening-slip').waitFor({state:'detached'})
      assert.equal((await state()).preorder,undefined)
      assert.equal((await state()).today.sales,0)
      assert.equal((await state()).loan,2000)
    }
    await page.close()
    console.log(width,'invited',offer.customer,'paid for supplies, reloaded and received the three-drink ticket')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
