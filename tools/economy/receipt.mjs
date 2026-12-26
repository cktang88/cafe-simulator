// node --import tsx tools/economy/receipt.mjs
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {
  createGame,editProduct,openDay,chooseEvent,tick,validateGame,hire,setBudget,money,nextDay,margin,teamTips,
} from '../../src/sim/index.ts'
import {openingPlan} from '../../src/sim/opening.ts'
import {key} from '../../src/state.ts'

const out=process.env.OUT||'frames/economy'
mkdirSync(out,{recursive:true})
const server=await createServer({
  cacheDir:'node_modules/.vite-economy',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'},
  plugins:[{name:'receipts-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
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
    const details=page.getByText('How the numbers add up',{exact:true})
    await details.click()
    assert.ok(teamTips(g.today)>0)
    assert.ok((await page.locator('.day-tape').innerText()).includes('Guests tipped the team '+money(teamTips(g.today))+' directly.'))
    await details.click()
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
  for(let day=2;day<=14;day++){
    assert.equal(nextDay(g),null)
    if(day===10)for(const id of ['matcha-iced','chai-hot','lemonade-iced'])
      assert.equal(editProduct(g,id,{enabled:true}),null)
    assert.equal(openDay(g),null)
    while(g.phase!=='report'){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
      tick(g,1600)
    }
    if(day!==7&&day!==14)continue
    assert.ok(validateGame(g))
    const week=g.history.slice(-7)
    const amount=money(week.reduce((sum,l)=>sum+margin(l),0))
    for(const [width,height] of [[1232,862],[320,568],[667,375]]){
      const page=await pageAt({width,height},g)
      const summary=page.locator('.week-tape summary')
      assert.ok((await summary.innerText()).includes(amount))
      await summary.click()
      const chart=page.getByRole('group',{name:'Daily trading profit'})
      const bars=chart.getByRole('button')
      assert.equal(await bars.count(),7)
      if(day===14)assert.match(await page.locator('.week-tape small').innerText(),/last week/i)
      for(const i of [0,3,6]){
        await bars.nth(i).click()
        const label=await page.locator('.week-legend').innerText()
        assert.ok(label.includes(money(margin(week[i]))))
        assert.ok(label.includes(week[i].served+' served'))
      }
      await chart.evaluate(el=>el.scrollIntoView({block:'center'}))
      await shot(page,'week-'+day+'-'+width)
      await summary.click()
      await page.close()
      console.log(day,width,'weekly trading profit',amount)
    }
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
