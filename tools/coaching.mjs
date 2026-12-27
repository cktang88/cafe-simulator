import {callOutFixture} from './economy/callOutFixture.ts'
// Set up a two-person training shift using the real roster controls,
// finish the shifts in the simulator, then inspect the returned book.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {chooseEvent,createGame,hire,nextDay,openDay,projectedWages,tick,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const output=process.env.FRAMES||'frames/coaching'
await mkdir(output,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-coaching-book',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'roster-without-webgl',enforce:'pre',configureServer(vite){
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
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=(name,el=page)=>el.getByRole('button',{name,exact:typeof name==='string'}).last()
  const tap=(name,el)=>button(name,el).tap()
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const portrait=name=>page.getByRole('article',{name})
  const theo=portrait('Theo Davis')
  await page.addInitScript(({g,key})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
  },{g:createGame(26),key})
  const load=async (g,team=true)=>{
    assert.ok(validateGame(g))
    // Avoid a pagehide write from the prior in-game save.
    await page.goto(new URL('stage',server.resolvedUrls.local[0]).href)
    await page.evaluate(({g,key})=>localStorage.setItem(key,JSON.stringify({stage:'play',game:g})),{g,key})
    await page.goto(server.resolvedUrls.local[0])
    if(team)await tap('Team')
  }
  const shot=async(label,el)=>{
    await page.evaluate(()=>document.fonts.ready)
    if(el)await el.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const width=page.viewportSize().width
    const issue=await page.evaluate(()=>{
      const issues=[]
      for(const e of document.querySelectorAll('.working-week,.week-keys,.working-days,.team-book,.crew,button,.practice-stamps,.crew-subjects,.crew-note,.cover-booked,.cover-request,.cover-actions,.crew-lesson,.crew-live-lesson,.mg,.mg-staff-card')){
        if(!e.closest('.mg'))continue
        if(e.clientWidth<e.scrollWidth-2)issues.push('overflow '+e.className)
        if(e.matches('.club-menu button,.cover-actions button,.cover-booked button,.crew-subjects button,.crew-lesson button,.applicant .mg-primary')){
          const b=e.getBoundingClientRect()
          if(b.width<40||b.height<39)issues.push('small '+e.textContent)
        }
      }
      return issues
    })
    assert.deepEqual(issue,[],label+' '+width+' '+issue)
    await page.screenshot({path:output+'/'+label+'-'+width+'.jpg',quality:94})
  }
  const views=[[1312,800],[820,590],[390,844],[320,568],[667,375],[568,320]]
  const sweep=async(label,el)=>{
    for(const [width,height] of views){
      await page.setViewportSize({width,height})
      await shot(label,el)
    }
    await page.setViewportSize({width:390,height:844})
  }
  await page.goto(server.resolvedUrls.local[0])
  await tap('Team')
  await page.locator('.application-note').first().waitFor()
  assert.match(await theo.innerText(),/learn/)
  await sweep('hire')
  await tap(/^Hire/,portrait('Jo Silva'))
  await tap('View applicants')
  await button(/^Hire/,theo).press('Enter')
  await tap(/^Every day/,theo)
  const rota=theo.locator('.working-week')
  assert.match(await rota.innerText(),/56h · \$832\/week/)
  assert.match(await rota.innerText(),/16h at time and a half · \$104 extra/)
  await tap('Sat–Sun',rota)
  assert.deepEqual((await read()).staff[2].daysOff,[0,1,2,3,4])
  assert.match(await theo.innerText(),/No wages due/)
  assert.equal(projectedWages(await read()),128)
  await sweep('week',rota)
  assert.match(await rota.innerText(),/16h · \$208\/week/)
  await tap('Monday',rota)
  assert.deepEqual((await read()).staff[2].daysOff,[1,2,3,4])
  assert.equal(projectedWages(await read()),232)
  await tap('Daily',rota)
  assert.equal((await read()).staff[2].daysOff,undefined)
  await tap(/^Every day/,theo)
  await tap('Coach on shift No fee')
  await tap('Espresso',theo)
  await page.locator('.crew-target').waitFor()
  assert.equal((await read()).staff[2].learning,'coffee')
  assert.match(await theo.innerText(),/Jo can demonstrate/)
  await sweep('choose',page.locator('.crew-lesson'))
  await tap(/Pause practice/)
  assert.equal((await read()).staff[2].learning,undefined)
  await button('Espresso',theo).press('Enter')
  const plan=await read()
  assert.equal(plan.staff[2].learning,'coffee')
  assert.ok(validateGame(plan))
  await page.reload()
  await tap('Team')
  await tap(/^Theo/,page.getByRole('group',{name:'Choose an employee'}))
  await button(/^Espresso practice/).waitFor()
  assert.deepEqual((await read()).staff,plan.staff)

  const g=structuredClone(plan)
  let live,graduated
  for(let day=1;day<=6;day++){
    assert.equal(openDay(g),null)
    while(g.phase!=='report'){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
      tick(g,3)
      if(!live&&g.phase==='open'&&!g.event&&g.today.lessons?.theo?.served&&g.today.welcomes)live=structuredClone(g)
    }
    assert.ok(validateGame(g))
    console.log('Day',day,'Theo',g.today.lessons?.theo,'welcomes',Object.values(g.today.welcomes??{}).map(n=>n.count))
    const finished=g.today.lessons?.theo?.finished
    assert.equal(nextDay(g),null)
    if(finished)graduated=structuredClone(g)
    if(graduated&&live)break
  }
  assert.ok(live&&graduated)
  await load(live)
  await page.locator('.crew-live-lesson').waitFor()
  await page.locator('.crew-note').first().waitFor()
  await sweep('live',page.locator('.crew-live-lesson').first())
  await load(graduated)
  await tap(/^Theo/,page.getByRole('group',{name:'Choose an employee'}))
  await tap(/^Espresso signed off/)
  assert.equal(await button(/^Espresso/,page.locator('.crew-subjects')).isDisabled(),true)
  await sweep('earned',page.locator('.crew-lesson'))
  await tap('Register',theo)
  assert.equal((await read()).staff[2].learning,'counter')
  assert.equal((await read()).staff[2].practice.coffee,12)
  const week=createGame(91)
  assert.equal(hire(week,'jo'),null)
  const close=()=>{
    week.nextIncident=1441
    while(week.phase!=='report'){
      if(week.event)assert.equal(chooseEvent(week,week.event.options.findIndex(o=>!o.cost)),null)
      tick(week,1200)
    }
  }
  while(week.day<5){
    assert.equal(openDay(week),null)
    close()
    assert.equal(nextDay(week),null)
  }
  const paidLate=week.history.reduce((n,day)=>n+(day.lateMinutes?.jo??0),0)
  const regular=128+Math.round(paidLate*8*100/60)/100
  await load(week,false)
  await tap(/Shift request/)
  const note=page.locator('.cover-request')
  const select=note.locator('select')
  await select.selectOption('mei')
  await sweep('request',note)
  await tap('Keep shifts',note)
  assert.equal((await read()).today.relief.keep,true)
  await tap('Undo',page.locator('.cover-booked'))
  await select.selectOption('owner')
  await tap('Cover today',note)
  assert.equal(projectedWages(await read()),96)
  assert.equal(await portrait('Jo Silva').getByLabel('Finish').count(),0)
  await tap('Undo',page.locator('.cover-booked'))
  assert.equal(projectedWages(await read()),regular)
  await select.selectOption('mei')
  await tap('Book trial',note)
  assert.equal(projectedWages(await read()),126)
  await page.reload()
  await tap('Team')
  await page.locator('.cover-booked').waitFor()
  await tap(/^Mei/,page.getByRole('group',{name:'Choose an employee'}))
  assert.equal(await portrait('Mei Chen').getByLabel('Finish').count(),0)
  assert.match(await portrait('Mei Chen').innerText(),/Paid trial/)
  await sweep('trial',page.locator('.cover-booked'))
  Object.assign(week,await read())
  assert.equal(openDay(week),null)
  close()
  assert.ok(week.today.byEmployee.mei>0)
  assert.ok(!week.staff[1].hired)
  assert.equal(nextDay(week),null)
  await load(week)
  assert.match(await portrait('Jo Silva').innerText(),/Thanks for the cover/)
  const club=page.locator('.club-offer')
  await club.waitFor()
  assert.match(await club.innerText(),/running club/)
  await tap('Pass',club)
  assert.ok((await read()).today.referral.declined)
  await tap('Undo',page.locator('.cover-booked'))
  await club.locator('.club-menu button').last().tap()
  await sweep('referral',club)
  await tap(/^Take order/,club)
  const booked=await read()
  assert.ok(booked.today.referral)
  assert.equal(openDay(booked),null)
  assert.match(booked.orders[0].quote,/Jo sent us/)
  assert.ok(validateGame(booked))
  const team=portrait('Jo Silva')
  assert.match(await team.innerText(),/weekly overtime/)
  await tap(/^Every day/,team)
  await sweep('overtime',team.locator('.working-week'))
  await tap(/^Every day/,team)
  await tap(/Review Mei/)
  assert.match(await portrait('Mei Chen').innerText(),/Yesterday’s trial/)
  await tap(/^Hire/,portrait('Mei Chen'))
  assert.ok((await read()).staff[1].hired)
  console.log('Reviewed an optional request, back to original shifts, solo cover, trial wages and recovery')
  const illness=callOutFixture()
  await load(illness,false)
  await page.locator('.situation').waitFor()
  await sweep('unwell',page.locator('.situation'))
  await tap(/^Call /,page.locator('.situation'))
  await tap('Team')
  await page.locator('.live-list').waitFor()
  assert.match(await page.locator('.live-list').innerText(),/Home sick/)
  assert.match(await page.locator('.live-list').innerText(),/Arrives|cover paid/)
  const staffed=await read()
  assert.ok(validateGame(staffed))
  assert.ok(staffed.today.sick?.relief)
  await sweep('on-call',page.locator('.live-list'))
  assert.deepEqual(errors,[])
  console.log('Reviewed applicants, practice, return visits, teaching and next skill at',views.length,'sizes')
}finally{
  await browser.close()
  await server.close()
}
