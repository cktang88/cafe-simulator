// Busy counter with a scheduled relief worker, real assignments and a frozen clock.
// node --import tsx tools/live-crew.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {key} from '../src/state.ts'
import {
  chooseEvent, createGame, hire, launchCampaign, openDay, schedule, setHouse, tick, validateGame,
} from '../src/sim/index.ts'
import {liveShift} from '../src/management/liveShift.ts'

const g=createGame(12)
for(const [id,start,end,role] of [['jo',7,10,'barista'],['mei',10,13,'cashier'],['ria',12,15,'all-rounder']]){
  assert.equal(hire(g,id),null)
  assert.equal(schedule(g,id,start,end,role),null)
}
for(const c of ['office','social','flyers'])assert.equal(launchCampaign(g,c),null)
assert.equal(setHouse(g,{sharing:'open'}),null)
assert.equal(openDay(g),null)
// Use the first real rush in Jo's final hour with a request the owner
// can claim. The exact minute shifts with the receipt and dialogue mix.
while(g.time<599){
  if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
  tick(g,.7)
  if(g.time<540||g.event)continue
  const live=liveShift(g)
  if(live.waiting.length>=3&&live.ticket&&live.assignments[0].order&&live.assignments[0].quote&&
    liveShift({...g,ownerFocus:'requests'}).held)break
}
assert.ok(validateGame(g))
const {waiting,assignments,ticket}=liveShift(g)
const {order,quote}=assignments[0]
assert.ok(order&&quote&&ticket&&waiting.length>=3)
const output=process.env.FRAMES||'frames/live-crew'
await mkdir(output,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-live-crew',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'ledger-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:850},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const tap=name=>page.getByRole('button',{name,exact:typeof name==='string'}).last().tap()
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  await page.addInitScript(({g,key})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
  },{key,g})
  const capture=async(label)=>{
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    })
    const width=page.viewportSize().width
    const errors=await page.evaluate(label=>{
      const errors=[]
      for(const el of document.querySelectorAll('.team-book,.live-spread,.watch-ticket,.extra-terms,.live-crew button,.mg,.ledger-index button')){
        if(el.clientWidth<el.scrollWidth-1)errors.push('overflow '+el.className)
      }
      for(const el of document.querySelectorAll(label==='office'?'.ledger-index button':label==='team'?
        '.live-counter button,.owner-plan .shift-options button,.extra-hour,.watch-ticket:first-of-type:is(button)':
        '.extra-terms button')){
        const {x,y,width,height}=el.getBoundingClientRect()
        if(y<0||y+height>innerHeight||!el.contains(document.elementFromPoint(x+width/2,y+height/2)))errors.push('blocked '+el.textContent)
        if(width<42||height<38)errors.push('small '+el.textContent)
      }
      return errors
    },label)
    assert.deepEqual(errors,[],width+' '+label+' '+errors)
    await page.screenshot({path:output+'/'+label+'-'+width+'.jpg',quality:94})
  }
  const views=[[1440,850],[390,844],[320,568],[667,375],[568,320]]
  await page.goto(server.resolvedUrls.local[0])
  await tap('Office')
  await page.locator('.ledger-index').waitFor()
  assert.match(await page.locator('.contents [aria-label=Team]').innerText(),/1 on duty/i)
  assert.match(await page.locator('.contents [aria-label=Finance]').innerText(),/\$11.* over/i)
  for(const [width,height] of views){
    await page.setViewportSize({width,height})
    await capture('office')
  }
  await tap('House rules')
  await page.locator('.house-mix').waitFor()
  await tap('Team')
  await page.locator('.live-crew').waitFor()
  for(const [width,height] of views){
    await page.setViewportSize({width,height})
    await page.locator('.desk .mg').evaluate(el=>el.scrollTop=0)
    await capture('team')
    await tap(/Ask Jo to stay/)
    assert.equal((await read()).staff[0].endHour,10)
    assert.match(await page.locator('.extra-terms').innerText(),/\$166/)
    await page.locator('.extra-terms').evaluate(el=>el.scrollIntoView({block:'center'}))
    await capture('review')
    await tap('Cancel')
    assert.equal((await read()).staff[0].endHour,10)
    console.log(width,'queue, roster, extra-hour pay preview and cancellation')
  }
  await tap('View '+order.customer+' with Jo Silva')
  const guest=page.locator('.ticket .speaker span')
  assert.equal(await guest.innerText(),order.customer)
  await tap('Team')
  await tap(new RegExp('Help.*'+ticket.customer))
  assert.equal(await guest.innerText(),ticket.customer)
  await tap('Team')
  await tap(/Ask Jo to stay/)
  await tap('Add hour · $16')
  const state=await read()
  assert.equal(state.staff[0].endHour,11)
  assert.equal(state.staff[0].extended,true)
  assert.equal(state.time,g.time)
  assert.equal(state.money,g.money)
  assert.deepEqual(state.today,g.today)
  assert.deepEqual(state.orders,g.orders)
  assert.deepEqual(state.inventory,g.inventory)
  assert.ok(validateGame(state))
  await page.reload()
  await tap('Team')
  await page.getByText('Extended to 11 am').waitFor()
  assert.equal(await page.locator('.extra-hour').count(),0)
  await tap('Requests')
  const preferred=liveShift(await read()).held
  assert.ok(preferred)
  await tap(new RegExp('Yours.*'+preferred.customer))
  assert.equal(await guest.innerText(),preferred.customer)
  await tap('Pass to team')
  const passed=await read()
  assert.equal(passed.orders.find(o=>o.id===preferred.id).passed,true)
  assert.equal(passed.time,g.time)
  assert.deepEqual(errors,[])
  console.log('Assignments, extra pay, reload, counter shortcuts and a busy handoff passed')
}finally{
  await browser.close()
  await server.close()
}
