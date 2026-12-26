// Lightweight review of the actual Team book, delegated tickets and touch.
// node --import tsx tools/delegation.mjs
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,openDay,hire,schedule,validateGame,ownerUntil,setOwnerFocus} from '../src/sim/index.ts'
import {arrive} from '../src/sim/customers.ts'
import {key} from '../src/state.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const local=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-delegation',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const g=createGame(114)
hire(g,'jo')
openDay(g)
for(let i=0;i<6;i++)arrive(g)
const first=g.orders[0]
setOwnerFocus(g,'requests')
const special=g.orders.find(o=>ownerUntil(g,o))
assert(special?.modifier&&special.items.length===3)
setOwnerFocus(g,'shared')
assert(validateGame(g))
let browser
try{
  await local.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-dev-shm-usage','--disable-webgl']})
  const page=await browser.newPage({viewport:{width:1320,height:790},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(20_000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true})
  const show=name=>button(name).tap()
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  await page.addInitScript(({g,key})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
    localStorage.setItem('cd.sound','off')
  },{g,key})
  await page.goto(local.resolvedUrls.local[0])
  const settle=()=>page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  async function shot(name){
    if(FRAMES)await page.screenshot({path:FRAMES+'/'+name+'.jpg',quality:94})
  }
  const sizes=[[1320,790],[768,1024],[390,844],[320,568],[667,375],[568,320]]
  async function check(name,selector){
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await settle()
      assert(await page.locator(name==='ticket'?'.pass-ticket':'.owner-plan').isVisible())
      const issues=await page.evaluate(sel=>{
        const list=[]
        for(const b of document.querySelectorAll(sel)){
          const {x,y,width,height}=b.getBoundingClientRect()
          if(!width){list.push('invisible '+b.className);continue}
          if(!b.contains(document.elementFromPoint(x+width/2,y+height/2)))list.push('blocked '+b.className)
          if(b.scrollWidth>b.clientWidth+1)list.push('width '+b.className)
          if(b.matches('.pass-ticket,.ticket button.wide,.owner-plan button')&&(width<48||height<32))list.push('small '+b.className)
        }
        const book=document.querySelector('.team-book')
        if(book&&book.scrollWidth>book.clientWidth+1)list.push('book width')
        const ticket=document.querySelector('.ticket')
        if(!book&&ticket.scrollHeight>ticket.clientHeight+2)list.push('ticket height '+(ticket.scrollHeight-ticket.clientHeight))
        return list
      },selector)
      await shot(name+'-'+width)
      assert.deepEqual(issues,[],name+' '+width)
    }
  }
  await show('Dismiss 3D notice')
  const selected=page.locator('.ticket .speaker span')
  assert.equal(await selected.innerText(),first.customer)
  await show('Team')
  await show('Requests')
  assert.equal((await read()).ownerFocus,'requests')
  await check('requests','.owner-plan button')
  await show('Close panel')
  assert.equal(await selected.innerText(),special.customer)
  await check('ticket','.pass-ticket,.ticket button.wide,.ticket .speaker,.ticket .total .decline,.ticket .remaining')
  await page.setViewportSize({width:1320,height:790})
  await show(first.customer+' · waiting')
  assert.equal(await selected.innerText(),first.customer)
  await show('Team')
  await show('Specials')
  await show('Requests')
  await show('Close panel')
  assert.equal(await selected.innerText(),first.customer)
  await show(special.customer+' · Yours')
  await page.reload()
  await show('Dismiss 3D notice')
  assert.equal(await selected.innerText(),special.customer)
  await page.setViewportSize({width:320,height:568})
  await show('Pass to team')
  assert.equal(await page.locator('.toast').innerText(),special.customer+' → Jo Silva')
  const overlaps=await page.locator('.service-toast').evaluate(toast=>{
    const r=toast.getBoundingClientRect()
    return [...document.querySelectorAll('.unpause,.ticket,.queue-item,.dialogue,.shift-status')].filter(el=>{
      const box=el.getBoundingClientRect()
      return box.left<r.right&&box.right>r.left&&box.top<r.bottom&&box.bottom>r.top
    }).map(el=>el.className)
  })
  assert.deepEqual(overlaps,[])
  const state=await read()
  const order=state.orders.find(o=>o.id===special.id)
  assert.equal(order.assigned,'jo')
  assert.equal(state.inventory.cups.qty,g.inventory.cups.qty-special.party)
  assert.equal(state.time,g.time)
  assert.equal(state.today.served,0)
  assert(validateGame(state))
  await shot('passed')
  await show('Office')
  assert.equal(await page.locator('.service-toast').count(),0)
  await show('Close panel')
  // Replay just the same request with an idle barista to check the
  // live countdown, then compare with a barista scheduled later.
  async function replay(game){
    assert(validateGame(game))
    await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify({game,stage:'play'})),{key,game})
    await page.reload()
    await show('Dismiss 3D notice')
    assert.equal(await selected.innerText(),game.orders[0].customer)
  }
  setOwnerFocus(g,'requests')
  g.orders=[special]
  await replay(g)
  await page.locator('button.unpause').tap()
  await page.getByText(/Yours for [1-7]s/).waitFor()
  await shot('countdown')
  await page.getByText(/Jo Silva is preparing/).waitFor()
  assert.equal(await page.locator('[data-owner]').count(),0)
  const solo=createGame(114)
  hire(solo,'jo')
  schedule(solo,'jo',9,15,'barista')
  setOwnerFocus(solo,'requests')
  openDay(solo)
  for(let i=0;i<6;i++)arrive(solo)
  solo.orders=solo.orders.filter(o=>o.modifier)
  await replay(solo)
  assert.equal(await page.locator('[data-owner],.pass-ticket').count(),0)
  await show('Team')
  await page.getByText(/working solo/).waitFor()
  await show('Close panel')
  await show('Quick prep')
  assert.equal((await read()).orders[0].assigned,'player')
  assert.deepEqual(errors,[])
  console.log('Owner controls, ticket priority, one-touch delegation and pause passed')
}finally{await browser?.close();await local.close()}
