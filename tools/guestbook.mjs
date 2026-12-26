// node --import tsx tools/guestbook.mjs
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createGame,openDay,nextDay,hire,tick,chooseEvent,validateGame} from '../src/sim/index.ts'
import {guestRecords} from '../src/guestbook.ts'
import {guestPhoto} from '../src/guestPhoto.ts'

const server=await createServer({cacheDir:'node_modules/.vite-guestbook',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox','--disable-dev-shm-usage']})
const page=await browser.newPage({viewport:{width:1280,height:780},reducedMotion:'reduce'})
page.setDefaultTimeout(16000)
const errors=[],photos=new Set()
page.on('request',request=>{
  const {pathname}=new URL(request.url())
  if(pathname.startsWith('/people/neighbors/'))photos.add(pathname)
})
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const button=name=>page.getByRole('button',{name,exact:true})
const click=name=>button(name).click()
const log=page.locator('.journal')
const leaf=page.locator('.journal-leaf')
const session=async(game)=>{
  assert.ok(validateGame(game))
  await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),game)
  await page.reload()
  await click('Shift journal')
  await log.waitFor()
}
const outing=()=>page.locator('.journal-turn [role=status]').innerText()
const sizes=[[1312,780],[390,844],[320,568],[667,375],[568,320]]
const proof=async(name,width,height)=>{
  await page.setViewportSize({width,height})
  await page.evaluate(()=>document.fonts.ready)
  await page.evaluate(()=>Promise.all([...document.images].filter(img=>img.closest('.guest-line')).map(img=>img.decode())))
  const issues=await page.evaluate(()=>{
    const overflow=[]
    const rect=node=>node.getBoundingClientRect()
    const dialog=document.querySelector('.sheet')
    if(dialog.scrollHeight>dialog.clientHeight+1)overflow.push('dialog overflows')
    for(const el of dialog.querySelectorAll('.journal, .journal-leaf, .journal-find, .journal-turn, .journal-sections, .guest-line, .journal-item, .guest-order, .guest-signature, .guest-note, h2')){
      if(el.scrollWidth>el.clientWidth+1)overflow.push(el.className+' width '+(el.scrollWidth-el.clientWidth))
    }
    for(const el of dialog.querySelectorAll('button, select, input')){
      const r=rect(el)
      if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))overflow.push((el.getAttribute('aria-label')||el.innerText)+' blocked')
      if(r.width<30||r.height<30)overflow.push('undersized '+el.innerText)
    }
    const leaf=document.querySelector('.journal-leaf')
    if(leaf.clientHeight<100)overflow.push('page too short '+leaf.clientHeight)
    return overflow
  })
  const path='frames/guestbook/'+name+'-'+width+'.jpg'
  await page.screenshot({path,quality:92})
  assert.deepEqual(issues,[],path)
}
try{
  mkdirSync('frames/guestbook',{recursive:true})
  const g=createGame(245)
  g.brand.name='Les Fleurs de Montréal'
  assert.equal(hire(g,g.staff[0].id),null)
  await page.goto(server.resolvedUrls.local[0])
  await session(g)
  await click('Regulars')
  await page.getByText('Serve your first guest to start this book.').waitFor()
  await click('Close')
  for(let day=1;day<=3;day++){
    assert.equal(openDay(g),null)
    for(let i=0;i<1500&&g.phase!=='report';i++){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>o.cost===0)),null)
      tick(g,4)
    }
    assert.equal(nextDay(g),null)
  }
  await session(g)
  const all=guestRecords(g)
  const regulars=all.filter(p=>p.count>1)
  const first=all.filter(p=>p.count===1)
  assert.ok(regulars.length>12&&first.length>6)
  assert.equal(await outing(),'1–8 of '+g.log.length+' entries')
  for(const size of sizes)await proof('log',...size)
  await click('Next page')
  assert.equal(await outing(),'9–16 of '+g.log.length+' entries')
  await click('Reviews')
  assert.equal(await log.locator('.journal-item:not(.review)').count(),0)
  await click('All')
  const day=g.log.at(-1).day
  await page.getByLabel('Journal day').selectOption(String(day))
  assert.deepEqual(await log.locator('.journal-date').count(),1)
  assert.ok((await log.locator('.journal-date').innerText()).includes(String(day)))
  await page.getByLabel('Search journal').fill('nonexistent lowercase')
  await click('Show all notes')
  assert.equal(photos.size,0,'Hidden guest pages should not fetch portraits')
  await click('Regulars')
  assert.equal(await outing(),'1–6 of '+regulars.length+' guests')
  assert.equal((await log.locator('.guest-signature small').allTextContents()).includes('1 visit'),false)
  await page.locator('summary').first().click()
  for(const size of sizes)await proof('regulars',...size)
  const current=regulars.slice(0,6).map(g=>guestPhoto(g.portrait,g.name))
  assert.deepEqual(photos,new Set(current),'Only the six visible guest records should fetch portraits')
  const displayed=await log.locator('.guest-photo').evaluateAll(images=>images.map(img=>[
    new URL(img.currentSrc).pathname,img.loading,img.naturalWidth,img.naturalHeight,
  ]))
  assert.deepEqual(displayed,current.map(path=>[path,'lazy',112,112]))
  const search=page.getByLabel('Find guest by name or order')
  const group=page.getByLabel('Guest visits')
  await group.selectOption('new')
  assert.equal(await outing(),'1–6 of '+first.length+' guests')
  assert.equal(await log.locator('.guest-signature small').first().innerText(),'1 visit')
  await search.fill('nonexistent lowercase')
  await click('Show everyone')
  const target=regulars.find(p=>p.visit.modifier)||regulars[0]
  await search.fill(target.name.toUpperCase())
  assert.ok((await log.locator('.guest-signature b').allTextContents()).includes(target.name))
  await search.fill(target.visit.itemName)
  assert.ok(await log.locator('.guest-line').count())
  await search.press('Escape')
  assert.equal(await search.inputValue(),'')
  assert.ok(await log.isVisible())
  await group.selectOption('returning')
  const firstOnly=first.find(p=>regulars.every(other=>!other.keywords.includes(p.name.toLowerCase())))
  assert.ok(firstOnly)
  await search.fill(firstOnly.name)
  await click('Search all guests')
  assert.equal(await search.inputValue(),firstOnly.name)
  assert.ok((await log.locator('.guest-signature b').allTextContents()).includes(firstOnly.name))
  await search.fill('')
  await group.selectOption('returning')
  while(await button('Next page').isEnabled())await click('Next page')
  await leaf.evaluate(el=>el.scrollTo(0,el.scrollHeight))
  await proof('end',390,844)
  await click('Close')
  await log.waitFor({state:'hidden'})
  await click('Shift journal')
  await page.keyboard.press('Escape')
  await log.waitFor({state:'hidden'})
  await page.getByTitle('Rating and reviews').click()
  await page.getByRole('dialog',{name:'Shift journal'}).waitFor()
  assert.equal(await button('Reviews').getAttribute('aria-pressed'),'true')
  assert.ok(await log.locator('.journal-item.review').count())
  assert.ok((await log.locator('header small').innerText()).includes(g.reputation.toFixed(2)))
  await proof('rating',320,568)
  await click('Close')
  assert.deepEqual(errors,[])
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
  assert.deepEqual(after.visits,JSON.parse(JSON.stringify(g.visits)))
  assert.deepEqual(after.log,g.log)
  assert.deepEqual(after.regulars,g.regulars)
  const saved=structuredClone(g)
  const visit=saved.visits[regulars[0].name]
  Object.assign(visit,{itemName:'È'.repeat(32),base:'latte',favorite:'custom-'+(++saved.sequence),
    temp:'hot',modifier:'Oat milk',decaf:true,oat:true,party:3,wantsSeat:true,takeaway:true})
  await session(saved)
  await click('Regulars')
  await search.fill('e'.repeat(8))
  await page.locator('summary').first().click()
  assert.ok((await leaf.innerText()).includes('To go · Wanted a seat'))
  assert.ok((await leaf.innerText()).includes('Retired from the menu'))
  assert.ok((await leaf.innerText()).includes('Prefers oat milk and decaf'))
  assert.equal(await outing(),'1 guest')
  await proof('retired',320,568)
  assert.deepEqual(errors,[])
  console.log('Tested',all.length,'guests and',regulars.length,'regulars across',sizes.length,'sizes. Journal, search, pages, filters, portraits, expansion and both close methods passed.')
}finally{await browser.close();await server.close()}
