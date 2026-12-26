// Browser checks for the management book. No 3D device required.
import {campaignEstimate} from '../src/management/shiftPlan.ts'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {campaigns,createGame,projectedWages,validateGame} from '../src/sim/index.ts'
const server=await createServer({cacheDir:'node_modules/.vite-ledger',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const focused=!!process.env.OPERATIONS_ONLY
const errors=[]
const issue=(...e)=>{errors.push(e);console.error(...e)}
const page=await browser.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce',hasTouch:true})
page.setDefaultTimeout(18000)
page.on('pageerror',e=>issue(e.message))
page.on('response',r=>{if(r.status()>=400)issue(r.status(),r.url())})
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const click=name=>page.getByRole('button',{name,exact:true}).last().click()
const size=(width,height)=>page.setViewportSize({width,height})
const shot=async(name,capture=true)=>{
 await page.evaluate(()=>document.fonts.ready)
 await page.waitForTimeout(capture?230:25)
 const issues=await page.evaluate(()=>{
   const errors=[]
   for(const el of document.querySelectorAll('.desk,.tabs,.desk .mg,.desk>footer,.desk>header')){
     if(el.scrollWidth>el.clientWidth+1)errors.push(el.className+' overflows by '+(el.scrollWidth-el.clientWidth))
   }
   for(const el of document.querySelectorAll('.desk>header button,.desk .tabs button,.desk>footer button')){
     const b=el.getBoundingClientRect()
     if(b.width===0)continue
     if(b.left<0||b.right>innerWidth+.5||b.top<0||b.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))errors.push((el.textContent||el.title)+' outside window')
   }
   return errors
 })
 if(issues.length)issue(name,issues)
 if(capture)await page.screenshot({path:'frames/book-'+name+'.jpg',quality:95})
}
mkdirSync('frames',{recursive:true})
try{
 const game=createGame(42)
 await page.addInitScript(game=>{
   if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'menu'}))
 },game)
 await page.goto(server.resolvedUrls.local[0])
 await page.locator('.mg-menu-pane').waitFor()
 if(!focused){
   await shot('menu')
   await click('New recipe')
   await shot('new')
   await click('Back to menu')
   await click('Bakery')
   await shot('bakery')
   await click('Merch')
   await shot('merch')
   await click('Menu')
   for(const [w,h] of [[1280,720],[1024,768],[768,1024],[393,812],[360,730],[320,590],[844,390]]){
     await size(w,h)
     await shot('setup-'+w,![360,768].includes(w))
   }
   await size(1366,800)
 }
 await click('Enter café')
 await click('Office')
 if(!focused){
   await shot('office')
   await size(390,844)
   await shot('office-mobile')
   await click('Team')
   await shot('team-mobile')
   await size(1366,800)
   await shot('team')
   const tabs=['Hours','Menu','Finance','Ads','Gear','Stock','Décor','Bakery','Merch','Team']
   for(const tab of tabs){await click(tab);await shot(tab)}
   console.log('Captured opening, office and all ten chapters')
   for(const [w,h] of [[960,648],[820,585],[640,900],[393,820],[360,740],[320,590],[844,390]]){
     await size(w,h)
     for(const tab of tabs){
        await click(tab)
        await shot(tab+'-'+w,w===393||tab==='Gear'&&w===844)
     }
   }
 }
 // The list changes order under the finger when an applicant is hired.
 // Tap twice at the same physical point rather than resolving a locator twice.
 await size(390,844)
 await click('Team')
 const sam=page.getByRole('article',{name:'Sam Kim'})
 const hire=sam.getByRole('button',{name:/^Hire/})
 await page.locator('.desk .mg').evaluate(el=>el.scrollTop=el.scrollHeight)
 await hire.scrollIntoViewIfNeeded()
 const box=await hire.boundingBox()
 const point=[box.x+box.width/2,box.y+box.height/2]
 await page.touchscreen.tap(...point)
 // Even a delayed repeat on a heavily loaded browser must never hire the
 // next applicant. This exceeds the desk's ordinary 375 ms tap guard.
 await page.waitForTimeout(430)
 await page.touchscreen.tap(...point)
 const state=await saved()
 assert.deepEqual(state.staff.filter(e=>e.hired).map(e=>e.id),['sam'])
 assert.equal(state.money,game.money)
 const role=sam.getByRole('combobox',{name:'Role'})
 await role.waitFor()
 assert(await role.evaluate(el=>{
   const r=el.getBoundingClientRect()
   return el===document.elementFromPoint(r.x+12,r.y+12)
 }),'The new staff member’s role must be within view')
 await shot('hired-390')
 const employee=name=>page.getByRole('article',{name})
 const recruit=async name=>{
   const person=employee(name)
   if(!await person.count())await click('View applicants')
   await person.getByRole('button',{name:/^Hire/}).press('Enter')
   await person.getByRole('combobox',{name:'Start'}).waitFor()
   assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Start')
 }
 await sam.getByRole('button',{name:/^Rush/}).click()
 assert.equal(projectedWages(await saved()),3*16)
 await recruit('Jo Silva')
 await employee('Jo Silva').getByRole('button',{name:/^Rush/}).click()
 await recruit('Ria Shah')
 const roster=await saved()
 assert.equal(roster.staff.filter(p=>p.hired).length,3)
 assert.equal(projectedWages(roster),3*16+3*16+8*19)
 await shot('crew-390')
 await click('View applicants')
 assert.equal(await page.getByRole('button',{name:'Team full'}).count(),2)
 await click('Back to shift cover')
 const choose=page.getByRole('group',{name:'Choose an employee'})
 await choose.getByRole('button',{name:/^Sam/}).click()
 await role.selectOption('cashier')
 await sam.getByRole('button',{name:/^Train both skills/}).press('Enter')
 assert.equal((await saved()).money,game.money-95)
 assert.equal((await saved()).staff.find(p=>p.id==='sam').role,'cashier')
 await sam.getByRole('button',{name:'End employment'}).click()
 await sam.getByRole('button',{name:'Cancel'}).click()
 assert.equal((await saved()).staff.filter(p=>p.hired).length,3)
 await sam.getByRole('button',{name:'End employment'}).click()
 await sam.getByRole('button',{name:'Dismiss'}).press('Enter')
 const reduced=await saved()
 assert.equal(reduced.staff.filter(p=>p.hired).length,2)
 assert.equal(projectedWages(reduced),3*16+8*19)
 assert.equal(validateGame(reduced),true)
 console.log('Replayed taps, rush shifts, three hires, role choice, training and dismissal')
 await click('Hours')
 const slider=page.getByRole('slider',{name:'Expected parties by hour'})
 const selected=async()=>Number(await slider.getAttribute('aria-valuenow'))
 assert.equal(await selected(),8)
 await page.getByRole('button',{name:'Next hour'}).tap()
 assert.equal(await selected(),9)
 await click('Previous hour')
 assert.equal(await selected(),8)
 await slider.press('End')
 assert.equal(await selected(),22)
 await slider.press('ArrowLeft')
 assert.equal(await selected(),21)
 await slider.press('Home')
 assert.equal(await selected(),5)
 await slider.tap({position:{x:11,y:24}})
 assert.equal(await selected(),5)
 await slider.tap({position:{x:(await slider.boundingBox()).width-10,y:24}})
 assert.equal(await selected(),22)
 await page.getByRole('button',{name:/^Late/}).click()
 assert.equal(await selected(),15)
 const alternate=await saved()
 assert.equal(alternate.openHour,14)
 assert.equal(validateGame(alternate),true)
 await shot('hours-late-390')
 await click('Undo hours')
 assert.deepEqual((await saved()).staff,reduced.staff)
 assert.equal((await saved()).openHour,reduced.openHour)
 console.log('Verified tactile and keyboard hour selection and undoing a shift change')
 await click('Ads')
 const pick=page.getByRole('group',{name:'Select a campaign'})
 const adCard=page.locator('.ad-proof')
 const before=await saved()
 const office=campaigns.find(p=>p.id==='office')
 const estimate=campaignEstimate(before,office)
 await pick.getByRole('button',{name:/^Office tasting/}).tap()
 assert.equal((await adCard.locator('.ad-estimate strong').allTextContents()).join(' '),
              '~'+Math.round(estimate.extra)+' ~'+estimate.items)
 assert.match(await adCard.locator('.ad-action').innerText(),/Over budget/)
 assert.deepEqual((await saved()).campaigns,[])
 await shot('office-offer-390')
 const launch=adCard.getByRole('button',{name:'Launch office tasting'})
 await launch.scrollIntoViewIfNeeded()
 const offer=await launch.boundingBox()
 const touch=[offer.x+offer.width/2,offer.y+offer.height/2]
 await page.touchscreen.tap(...touch)
 await page.touchscreen.tap(...touch)
 const promoted=await saved()
 assert.deepEqual(promoted.campaigns,[{id:'office',untilDay:game.day+office.days-1}])
 assert.equal(promoted.money,before.money-office.cost)
 assert.equal(promoted.today.advertising,office.cost)
 assert.equal(validateGame(promoted),true)
 assert.match(await adCard.locator('.ad-action').innerText(),/Paid/)
 await pick.getByRole('button',{name:/^Loyalty cards/}).tap()
 await shot('loyalty-offer-390')
 assert.equal((await saved()).money,promoted.money)
 console.log('Verified promotion estimates, budget warning, branded offers and a single launch charge')
 assert.deepEqual(errors,[])
 if(!focused)console.log('Checked every chapter at seven additional sizes')
}finally{
 await browser.close();await server.close()
}
