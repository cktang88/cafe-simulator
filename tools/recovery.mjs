// Run with node --import tsx tools/recovery.mjs. No 3D context required.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {
  closeDay,createGame,dismissOrder,hire,MAX_LOAN,openDay,openingHelp,schedule,setBudget,
  setHours,setPar,validateGame,
} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const out=process.env.FRAME_DIR||'frames'
mkdirSync(out,{recursive:true})
const ok=result=>assert.equal(result,null)
const server=await createServer({cacheDir:'node_modules/.vite-recovery',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'},
  plugins:[{name:'skip-recovery-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export {World as CupPreview}'
  }}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const errors=[]
const empty=createGame(121)
empty.loan=MAX_LOAN
empty.money=-1190.98
empty.autoRestock=false
empty.decor.layout.fill(null)
for(const p of empty.products)p.stock=0
for(const s of Object.values(empty.inventory)){s.qty=0;s.lots=[]}
for(const id of ['jo','mei','ria'])ok(hire(empty,id))
ok(setHours(empty,5,15))
for(const e of empty.staff.filter(e=>e.hired))ok(schedule(empty,e.id,5,15,e.role))
const offer=openingHelp(empty).offer

const receipt=createGame()
ok(hire(receipt,'jo'))
ok(setBudget(receipt,200))
for(const id of ['beans','matcha','oat','chai','syrup','decaf'])
  ok(setPar(receipt,id,receipt.inventory[id].qty*2))
ok(setPar(receipt,'cups',250))
ok(setPar(receipt,'sugar',3000))
ok(openDay(receipt))
for(const order of [...receipt.orders])ok(dismissOrder(receipt,order.id))
ok(closeDay(receipt))

async function load(game,width,height){
  assert(validateGame(game))
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(({key,game})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
  },{key,game})
  await page.goto(server.resolvedUrls.local[0])
  return page
}

async function capture(page,name){
  await page.evaluate(()=>document.fonts.ready)
  const problems=await page.evaluate(()=>[...document.querySelectorAll('.desk,.mg,.roaster-letter,.roaster-invoice,.report,.morning,.opening-slip')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className))
  assert.deepEqual(problems,[],name)
  await page.screenshot({path:join(out,name+'.jpg'),quality:92})
}

try{
  const lastMug=structuredClone(empty)
  lastMug.products.find(p=>p.id==='mug').stock=1
  for(const e of lastMug.staff)e.hired=false
  assert.equal(openingHelp(lastMug),null)
  for(const [width,height] of [[1280,800],[320,568]]){
    const page=await load(lastMug,width,height)
    await page.locator('.morning-link').click()
    const notice=page.getByRole('region',{name:'Supplier credit'})
    assert.match(await notice.innerText(),/open with merchandise alone/)
    await capture(page,'mug-'+width)
    await page.getByRole('button',{name:'Review agreement'}).click()
    await page.getByRole('button',{name:'Cancel',exact:true}).click()
    const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
    assert.deepEqual(await state(),lastMug)
    if(width===320){
      await page.getByRole('button',{name:'Review agreement'}).click()
      await page.getByRole('button',{name:'Sign for $1,258.12'}).click()
      await page.getByText(/Delivery received/).waitFor()
      const saved=await state()
      assert.ok(validateGame(saved))
      assert.equal(saved.money,0)
      assert.equal(saved.inventory.beans.qty,1000)
      assert.equal(saved.products.find(p=>p.id==='mug').stock,1)
      assert.equal(saved.supplierDebt,offer.balance)
    }
    await page.reload()
    await page.getByRole('button',{name:'Open café'}).click()
    assert.equal((await state()).phase,'open')
    await page.close()
  }
  console.log('A single remaining mug allows optional supplier credit and retail-only opening')
  for(const [width,height] of [[1280,800],[390,844],[320,568]]){
    for(const route of ['menu','stock','finance']){
      const g=structuredClone(empty)
      if(route==='finance'){g.loan-=10;g.money=-1.36}
      else{
        const full=createGame()
        g.inventory.cups=full.inventory.cups
        if(route==='menu')g.inventory.decaf=full.inventory.decaf
        else g.money=5.15
      }
      const help=openingHelp(g)
      assert.equal(help.tab,route)
      const page=await load(g,width,height)
      const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).last().click()
      const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
      if(route==='menu'){
        await capture(page,'hint-'+width)
        await click('To open Check menu')
      }else await click('Open café')
      const plan=page.getByRole('region',{name:'Opening plan'})
      await plan.waitFor()
      assert.ok((await plan.innerText()).includes(help.starter.item.name))
      await capture(page,'open-'+route+'-'+width)
      if(route==='finance'){
        await click('Review plan')
        await click('Cancel')
        assert.equal((await state()).loan,g.loan)
        await click('Review plan')
        await plan.getByRole('button',{name:'Borrow $7.36 & list'}).click()
      }else await plan.getByRole('button',{name:route==='menu'?'List on menu':'Order & list · $5.15'}).click()
      await page.getByText('Ready to open',{exact:true}).waitFor()
      const result=await state()
      assert.ok(validateGame(result))
      assert.equal(openingHelp(result),null)
      assert.equal(result.money,route==='menu'?g.money:0)
      assert.equal(result.loan,route==='finance'?MAX_LOAN-2.64:g.loan)
      await click('Back to café')
      await page.getByRole('button',{name:'Low cash Check shifts'}).waitFor()
      await click('Open café')
      assert.equal((await state()).phase,'open')
      await page.close()
    }
    const due=createGame(114)
    due.inventory.berries.lots[0].expires=2
    const floor=await load(due,width,height)
    const hint=floor.getByRole('button',{name:'Use today Berries'})
    await hint.waitFor()
    const rect=await hint.boundingBox()
    const opening=await floor.getByRole('button',{name:'Open café'}).boundingBox()
    assert.ok(rect.x+rect.width<opening.x)
    await capture(floor,'use-berries-'+width)
    await hint.click()
    await floor.getByRole('button',{name:/^Feature today · Berry smoothie/}).click()
    const after=await floor.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
    assert.equal(after.products.find(p=>p.base==='smoothie').daySpecial,'off')
    assert.ok(validateGame(after))
    await floor.close()
    console.log(width,'menu, stock and bank opening plans verified')
  }
  for(const [width,height] of [[1280,800],[393,810],[320,568],[667,375]]){
    const page=await load(empty,width,height)
    const click=name=>page.getByRole('button',{name,exact:true}).click()
    const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
    await click('Open café')
    const offerPaper=page.getByRole('region',{name:'Supplier credit'})
    await offerPaper.waitFor()
    const text=await offerPaper.innerText()
    for(const term of ['$2,000','$3.00 interest a day','$1,190.98','$22.00','$8.50','$36.64','$1,258.12','25%','$100'])assert(text.includes(term),text)
    assert.match(await page.locator('.mg').innerText(),/Wages are \$500\.00/)
    await capture(page,'recovery-'+width)
    await click('Review agreement')
    await click('Cancel')
    assert.deepEqual(await state(),empty)
    await click('Review agreement')
    await page.getByRole('button',{name:'Sign for $1,258.12'}).scrollIntoViewIfNeeded()
    await capture(page,'recovery-sign-'+width)
    await click('Sign for $1,258.12')
    await page.getByText(/Delivery received/).waitFor()
    const signed=await state()
    assert(validateGame(signed))
    assert.equal(signed.money,0)
    assert.equal(signed.today.sales,0)
    assert.equal(signed.supplierDebt,offer.balance)
    await capture(page,'recovery-signed-'+width)
    await click('Review shifts')
    await page.locator('[data-page="staff"]').waitFor()
    await page.reload()
    await click('Open café')
    assert.equal((await state()).phase,'open')
    await page.close()

    const closing=await load(receipt,width,height)
    const morning=closing.locator('.morning')
    const print=await morning.innerText()
    for(const line of ['$105.30','$180.00','$285.30','$85.30 over your $200.00 daily budget'])assert(print.includes(line),print)
    await closing.getByRole('button',{name:'Start day 2'}).scrollIntoViewIfNeeded()
    await capture(closing,'budget-'+width)
    await closing.getByRole('checkbox',{name:'Ingredient delivery tomorrow'}).uncheck()
    assert.doesNotMatch(await morning.innerText(),/over your/)
    await closing.close()
    console.log(width,height,'terms, cancellation, approval, saved reopening and budget checked')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
