// FRAMES=frames/hiring node --import tsx tools/hiring.mjs
// Walk through the actual staff book. No WebGL renderer required.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,RENT,projectedWages,setHours,validateGame,nextDay,chooseEvent,tick} from '../src/sim/index.ts'
import {startShift,atBreak,keepPlaying,simulate} from '../src/sim/featured.ts'
import {cents} from '../src/sim/common.ts'
import {hiringPlan,budgetLeft} from '../src/management/shiftPlan.ts'
import {key} from '../src/state.ts'

const views=[[1312,800],[1100,750],[820,590],[768,1024],[667,375],[568,320],[390,844],[320,568]]
const output=process.env.FRAMES
if(output)await mkdir(output,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-hiring',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'hiring-without-webgl',enforce:'pre',configureServer(vite){
    vite.middlewares.use('/stage',(_,res)=>{
      res.setHeader('Content-Type','text/html')
      res.end('<!doctype html><title>Load a recorded shift</title>')
    })
  },load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
try{
  const page=await browser.newPage({viewport:{width:1312,height:800},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=(name,el=page)=>el.getByRole('button',{name,exact:typeof name==='string'}).last()
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const person=name=>page.getByRole('article',{name})
  const jo=person('Jo Silva'),mei=person('Mei Chen')
  const option=(el,rush=true)=>button(rush?/^Rush hire/:/^Hire/,el)
  const url=server.resolvedUrls.local[0]
  const load=async g=>{
    assert(validateGame(g))
    await page.goto(new URL('stage',url).href)
    await page.evaluate(({key,g})=>{
      localStorage.setItem('cd.sound','off')
      localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
    },{key,g})
    await page.goto(url)
    await button('Team').tap()
    await page.locator('.team-book').waitFor()
  }
  const sweep=async (label,target,layouts=views)=>{
    for(const [width,height] of layouts){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>document.fonts.ready)
      await page.locator('.desk .mg').evaluate(el=>{el.scrollTop=0})
      await target.evaluate(el=>el.scrollIntoView({block:'nearest'}))
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
      const issues=await page.evaluate(()=>{
        const problems=[]
        for(const el of document.querySelectorAll('.mg,.team-book,.crew,.applicants,.candidate-list,.applicant,.hire-options,.hire-options button,.hire-options span,.applicant-heading,.staff-cost')){
          if(el.scrollWidth>el.clientWidth+1)problems.push('overflow '+el.className+' by '+(el.scrollWidth-el.clientWidth))
          if(el.matches('.hire-options button')){
            const b=el.getBoundingClientRect()
            if(b.width<44||b.height<44||el.scrollHeight>el.clientHeight+1)problems.push('clipped '+el.textContent)
          }
        }
        return problems
      })
      const accessible=await target.evaluate(el=>{
        const b=el.getBoundingClientRect()
        const receivesTap=el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
        return {top:b.top,bottom:b.bottom,height:innerHeight,receivesTap}
      })
      if(output)await page.screenshot({path:output+'/'+label+'-'+width+'.jpg',quality:94})
      assert.deepEqual(issues,[],label+' '+width+' '+issues)
      assert(accessible.receivesTap&&accessible.top>=-.5&&accessible.bottom<=accessible.height+.5,
        label+' hidden at '+width+' '+JSON.stringify(accessible))
    }
  }
  const g=createGame(42)
  await load(g)
  assert.match(await option(jo).innerText(),/48[\s\S]*12 items/)
  assert.match(await option(jo,false).innerText(),/128[\s\S]*32 items/)
  assert.match(await option(jo,false).innerText(),/\$1,024\/week/)
  assert.match(await option(jo).innerText(),/\$336\/week/)
  await sweep('apply',option(jo))
  const before=await read()
  await button('Whole café').tap()
  assert.match(await option(jo).innerText(),/25 items total/)
  assert.match(await option(jo,false).innerText(),/45 items total/)
  assert.match(await page.locator('.applicant-heading').innerText(),/13 items to break even/)
  assert.deepEqual(await read(),before)
  await sweep('shop',option(jo))
  await option(jo).tap()
  const one=await read()
  assert(validateGame(one))
  assert.equal(one.money,before.money)
  assert.equal(one.today.wages,0)
  assert.equal(projectedWages(one),48)
  assert.deepEqual([one.staff[0].startHour,one.staff[0].endHour],[7,10])
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Start')
  await button('View applicants').tap()
  assert.equal(await page.locator('.crew-slip,.owner-plan').count(),0)
  await button('Back to shift cover').tap()
  assert(await jo.getByRole('combobox',{name:'Start'}).isVisible())
  await button('View applicants').tap()
  assert.match(await page.locator('.applicant-heading').innerText(),/25 items to break even/)
  assert.match(await option(mei).innerText(),/36 items total/)
  await button('Wages only').tap()
  assert.match(await option(mei).innerText(),/12 items to cover/)
  await sweep('next',option(mei))
  const q=hiringPlan(one).offers.get('mei')[1]
  assert.deepEqual([q.start,q.end],[12,15])
  await option(mei).press('Enter')
  const both=await read()
  assert.equal(projectedWages(both),93)
  assert.equal(budgetLeft(both),g.budget-93-RENT)
  assert.equal(both.money,before.money)
  assert(validateGame(both))
  await page.reload()
  await button('Team').tap()
  assert.match(await page.locator('.staff-cost').innerText(),/\$93 wages/)
  assert.deepEqual((await read()).staff,both.staff)
  assert.equal(startShift(both),null)
  while(!atBreak(both)){
    if(both.event)assert.equal(chooseEvent(both,both.event.options.findIndex(o=>!o.cost)),null)
    tick(both,1)
  }
  // Nobody worked the till manually. Repeat the shift live, using the
  // same incident choices, to audit any time paid on the last drink.
  const live=structuredClone(both)
  assert.equal(keepPlaying(live),null)
  let extra
  for(let i=0;i<80&&live.phase!=='report';i++){
    if(live.event){
      const options=live.event.options.map((o,i)=>o.cost?-1:i).reverse()
      assert(options.some(i=>i>=0&&!chooseEvent(live,i)))
    }
    tick(live,1200,g=>{extra=g.today.wages})
  }
  assert.equal(live.phase,'report')
  assert(Number.isFinite(extra))
  assert.equal(simulate(both),null)
  assert.equal(both.phase,'report')
  assert.equal(both.today.wages,cents(93+extra))
  assert.equal(both.today.wages,live.today.wages)
  assert.equal(both.today.hours.jo,3)
  assert.equal(both.today.hours.mei,3)
  assert(validateGame(both))
  assert.equal(nextDay(both),null)
  assert.equal(projectedWages(both),93)
  assert(validateGame(both))
  console.log('Two rush hires, cover recalculation, keyboard focus, reload, next-day rota and $93 base wages plus',extra,'overtime')
  const small=createGame(42)
  small.budget=RENT+50
  await load(small)
  assert.match(await option(jo,false).innerText(),/78 over budget/)
  assert.doesNotMatch(await option(jo).innerText(),/over budget/)
  await sweep('budget',option(jo,false))
  await option(jo,false).tap()
  const saved=await read()
  assert.equal(projectedWages(saved),128)
  assert.equal(budgetLeft(saved),-78)
  assert(validateGame(saved))
  await button(/over today’s budget/).tap()
  assert.match(await page.locator('.finance-goal').innerText(),/\$180/)
  const short=createGame(42)
  assert.equal(setHours(short,21,23),null)
  await load(short)
  assert.equal(await page.locator('[data-rush]').count(),0)
  assert.match(await option(jo,false).innerText(),/32[\s\S]*9 pm[\s\S]*11 pm/)
  await option(jo,false).tap()
  assert.equal(projectedWages(await read()),32)
  console.log('Low-budget offers, Finance reconciliation and two-hour close across',views.length,'layouts')
  const empty=createGame(42)
  for(const p of empty.products){p.enabled=false;p.special=false}
  await load(empty)
  const alert=page.locator('.applicant-heading .mg-warn')
  assert.match(await alert.innerText(),/No items available/)
  assert.equal(await button('Whole café').count(),0)
  const latte=empty.products.find(p=>p.id==='latte-hot')
  latte.enabled=true
  latte.price=.5
  await load(empty)
  assert.match(await alert.innerText(),/no margin/)
  assert.equal(await button('Wages only').count(),0)
  assert.match(await option(jo).innerText(),/No margin/)
  await sweep('loss',option(jo),[views[0],views.at(-1)])
  assert.deepEqual(errors,[])
  console.log('An empty menu and a loss-making latte correctly disable item estimates')
}finally{
  await browser.close()
  await server.close()
}
