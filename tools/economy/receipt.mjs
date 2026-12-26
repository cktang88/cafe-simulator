// node --import tsx tools/economy/receipt.mjs
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {
  createGame,editProduct,openDay,chooseEvent,tick,validateGame,hire,setBudget,money,
} from '../../src/sim/index.ts'
import {openingPlan} from '../../src/sim/opening.ts'
import {key} from '../../src/state.ts'

const out=process.env.OUT||'frames/economy'
mkdirSync(out,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-economy',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl']})
const errors=[]
const g=createGame(321)
for(const item of g.products)assert.equal(editProduct(g,item.id,{enabled:item.id==='latte-hot'}),null)
assert.equal(hire(g,'jo'),null)
assert.equal(setBudget(g,236),null)
assert.equal(openDay(g),null)
while(g.phase!=='report'){
  if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
  tick(g,1600)
}
assert.ok(validateGame(g))
const base=openingPlan(g)
const offer=openingPlan(g,undefined,undefined,false,true)
assert.ok(!base.overBudget&&offer.overBudget)
const shot=async(page,name)=>{
  assert.equal(await page.locator('.report').evaluate(el=>el.scrollWidth-el.clientWidth),0)
  await page.screenshot({path:out+'/'+name+'.jpg',quality:91})
}

async function pageAt(viewport,game){
  const page=await browser.newPage({viewport})
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(({key,game})=>{
    localStorage.setItem(key,JSON.stringify({stage:'play',game}))
  },{key,game})
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.morning').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  return page
}
try{
  for(const [width,height] of [[1376,886],[393,810],[320,568],[667,375]]){
    const page=await pageAt({width,height},g)
    const extra=page.getByRole('checkbox',{name:'Extra whole milk tomorrow only'})
    const pantry=page.getByRole('checkbox',{name:'Ingredient delivery tomorrow'})
    const totals=page.locator('.opening-total')
    assert.equal(await extra.isChecked(),false)
    assert.ok((await totals.innerText()).includes(money(base.balance)))
    assert.ok((await page.locator('.extra-pack').innerText()).includes(money(offer.overBudget)))
    await pantry.uncheck()
    assert.equal(await extra.count(),0)
    await pantry.check()
    await extra.check()
    assert.ok((await totals.innerText()).includes(money(offer.balance)))
    assert.ok((await totals.innerText()).includes(money(offer.overBudget)))
    await pantry.uncheck()
    await pantry.check()
    assert.equal(await extra.isChecked(),false)
    await extra.scrollIntoViewIfNeeded()
    await shot(page,'pack-'+width)
    await extra.check()
    await page.getByRole('button',{name:'Start day 2'}).click()
    await totals.waitFor({state:'detached'})
    const restored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
    assert.ok(validateGame(restored))
    assert.equal(restored.money,offer.balance)
    assert.equal(restored.inventory.milk.par,g.inventory.milk.par)
    assert.equal(restored.inventory.milk.qty,8120)
    await page.close()
    console.log(width,'quoted and received one pack')
  }
  const low={...g,money:base.committed}
  const page=await pageAt({width:385,height:810},low)
  assert.ok(await page.getByRole('checkbox',{name:'Extra whole milk tomorrow only'}).isDisabled())
  assert.match(await page.locator('.extra-pack').innerText(),/\$3\.80 short/)
  await page.close()
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
