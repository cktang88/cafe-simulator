// node --import tsx tools/finance.mjs
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {
  campaigns, chooseEvent, createGame, editProduct, hire, launchCampaign, margin, money,
  nextDay, openDay, teamTips, tick, train, validateGame,
} from '../src/sim/index.ts'
import {tradingTarget} from '../src/sim/business.ts'
import {key} from '../src/state.ts'

const out = process.env.FRAME_DIR || 'frames/finance'
mkdirSync(out,{recursive:true})
const ok = result => assert.equal(result,null)
const server = await createServer({cacheDir:'node_modules/.vite-finance',plugins:[
  {name:'paper-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }},
],server:{
  host:'127.0.0.1',port:0,watch:null,hmr:false,
}})
await server.listen()
const browser = await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/chromium',args:['--disable-webgl']})
const errors = []
async function load(game, width = 1280, height = 800) {
  assert(validateGame(game))
  const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:true})
  page.setDefaultTimeout(12_000)
  page.on('pageerror',e => errors.push(e.message))
  await page.addInitScript(({key,game}) => localStorage.setItem(key,JSON.stringify({game,stage:'play'})),{key,game})
  await page.goto(server.resolvedUrls.local[0])
  await page.getByTitle('Finances',{exact:true}).click()
  await page.getByRole('region',{name:'Break-even'}).waitFor()
  return page
}

const size = async (page,width,height,name) => {
  await page.setViewportSize({width,height})
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page.evaluate(() => [...document.querySelectorAll('.mg,.mg-finance,.mg-finance *')]
    .filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
    .map(el => [el.className,el.scrollWidth - el.clientWidth]))
  assert.deepEqual(overflow,[],name)
  await page.screenshot({path:out+'/'+name+'.jpg',quality:93})
}

try {
  const today = createGame(121)
  ok(hire(today,'jo'))
  for (const c of campaigns) ok(launchCampaign(today,c.id))
  ok(train(today,'jo'))
  const g = await load(today)
  const goal = g.getByRole('region',{name:'Break-even'})
  assert.match(await goal.innerText(),new RegExp('About '+tradingTarget(today).items+' items'))
  assert.match(await goal.innerText(),/\$449.00 costs/)
  assert(!await g.getByText('Stock purchases',{exact:true}).isVisible())
  await size(g,1280,800,'over-budget')
  await size(g,393,820,'over-budget-phone')
  await g.getByText('How it adds up',{exact:true}).click()
  await g.getByText('Cash & costs',{exact:true}).click()
  await g.getByText('Closing bills & refills',{exact:true}).click()
  assert(await g.getByText('Stock purchases',{exact:true}).isVisible())
  assert.match(await goal.innerText(),/\$174.00/)
  assert.match(await goal.innerText(),/\$95.00/)
  for (const [width,height] of [[320,568],[667,375],[844,390],[1200,700]]) await size(g,width,height,'open-'+width)
  await g.getByRole('textbox',{name:'Daily budget'}).fill('550')
  await g.getByRole('textbox',{name:'Daily budget'}).press('Enter')
  assert(await g.getByText('$101.00 remaining',{exact:true}).isVisible())
  await g.getByRole('button',{name:'Borrow $100.00'}).click()
  assert.match(await goal.innerText(),/\$449.15 costs/)
  await g.getByRole('button',{name:'Repay',exact:true}).click()
  await g.getByRole('button',{name:'Repay $100.00'}).click()
  assert.match(await goal.innerText(),/\$449.00 costs/)
  await g.close()

  // Blur commits a typed amount. Charging that amount under the old
  // button, or accepting the same transfer twice, changes closing costs.
  for (const [width,height,method] of [[390,844,'tap'],[1366,800,'click']]) {
    const p = await load(createGame(42),width,height)
    const button = name => p.getByRole('button',{name,exact:true})
    const credit = p.getByRole('textbox',{name:'Credit amount'})
    const balance = () => p.evaluate(key=>JSON.parse(localStorage.getItem(key)).game.loan,key)
    for (const [mode,old,updated,total] of [['Borrow',100,700,700],['Repay',700,120,580]]) {
      if (mode==='Repay') await button(mode).click()
      await credit.fill(String(updated))
      await button(mode+' '+money(old))[method]()
      assert.equal(await balance(),mode==='Borrow'?0:700)
      const next = button(mode+' '+money(updated))
      await next.scrollIntoViewIfNeeded()
      const bounds = await next.boundingBox()
      const tap = () => (method==='tap'?p.touchscreen:p.mouse)[method](bounds.x+bounds.width/2,bounds.y+bounds.height/2)
      await tap()
      await p.waitForTimeout(425)
      await tap()
      assert.equal(await balance(),total)
      if (mode==='Borrow') {
        await button('Borrow more').click()
        assert.equal(await balance(),total)
      }
    }
    await size(p,320,568,'receipt-compact')
    await p.close()
  }

  const loss = createGame(121)
  loss.decor.layout.fill(null)
  for(const p of loss.products)ok(editProduct(loss,p.id,{enabled:p.id==='filter-hot',price:p.id==='filter-hot'?.5:p.price}))
  const warning = await load(loss)
  assert.match(await warning.locator('.finance-goal').innerText(), /loses about \$0.02 including cups/)
  await size(warning,1280,800,'cups')
  await warning.getByRole('button',{name:'Edit menu',exact:true}).click()
  await warning.locator('.mg-menu-list').waitFor()
  await warning.close()

  ok(openDay(today))
  while(today.phase!=='report'){
    if(today.event) ok(chooseEvent(today,today.event.options.findIndex(o => !o.cost)))
    tick(today,1200)
  }
  const last = today.today
  ok(nextDay(today))
  const history = await load(today)
  await history.getByLabel('Ledger day').selectOption('1')
  const receipt = history.getByRole('region',{name:'Daily ledger'})
  assert.match(await receipt.innerText(),/Trading profit/)
  assert((await receipt.innerText()).includes(money(margin(last))))
  await history.getByText('Tickets & items sold',{exact:true}).click()
  assert(await history.getByText('Average ticket',{exact:true}).isVisible())
  await history.getByText('Cash & costs',{exact:true}).click()
  assert.ok(teamTips(last)>0)
  assert.match(await receipt.innerText(),/Direct tips to staff/)
  assert((await receipt.innerText()).includes('Jo '+money(teamTips(last))))
  if(last.dining?.cups) assert.match(await receipt.innerText(),/takeaway cup/)
  for(const [w,h] of [[320,568],[393,810],[768,1024],[1140,760]])await size(history,w,h,'history-'+w)
  await history.close()

  // Optional longer run from tools/economy/seasons.mts.
  if(process.env.SEASON){
    const {game}=JSON.parse(readFileSync(process.env.SEASON,'utf8'))
    assert.ok(game.day>28&&game.phase==='planning')
    const p=await load(game,393,820)
    const range=p.getByRole('combobox',{name:'Ledger range'})
    const date=p.getByRole('combobox',{name:'Ledger day'})
    const line=p.getByRole('region',{name:'Daily ledger'})
    const snapshot=async(w,h)=>{
      await p.setViewportSize({width:w,height:h})
      await line.evaluate(e=>e.scrollIntoView({block:'start'}))
      await size(p,w,h,'archive-'+await date.inputValue()+'-'+w)
      const [a,b]=await Promise.all([range.boundingBox(),date.boundingBox()])
      assert.equal(Math.round(a.y),Math.round(b.y),'one date line at '+w)
    }
    const all=[]
    for(let day=game.day;day>0;day-=28){
      await range.selectOption(String(day))
      assert.equal(await date.inputValue(),String(day))
      const rows=await date.locator('option').evaluateAll(opts=>opts.map(o=>Number(o.value)))
      assert.ok(rows.length<=28)
      all.push(...rows)
    }
    assert.deepEqual(all,Array.from({length:game.day},(_,i)=>game.day-i))
    await date.selectOption('1')
    assert.ok((await line.innerText()).includes(money(margin(game.history[0]))))
    for(const [w,h] of [[320,568],[393,820],[768,1024],[1200,800]])await snapshot(w,h)
    await p.getByRole('group',{name:'Inspect a day'}).getByRole('button').last().click()
    assert.equal(await date.inputValue(),String(game.day))
    assert.equal(await range.inputValue(),String(game.day))
    await date.selectOption(String(game.day-1))
    assert.ok((await line.innerText()).includes(money(margin(game.history.at(-1)))))
    await snapshot(320,568)
    await snapshot(393,820)
    await p.close()
    console.log('Reached all',all.length,'receipts, including the opening shift')
  }
  assert.deepEqual(errors,[])
  console.log('Break-even, bill detail, cup losses, budget, loans, history and layouts passed')
} finally {
  await browser.close()
  await server.close()
}
