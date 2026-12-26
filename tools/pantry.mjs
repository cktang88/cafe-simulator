// node --import tsx tools/pantry.mjs
// Exercise inventory and furniture previews without loading a 3D renderer.
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,validateGame} from '../src/sim/index.ts'
const server=await createServer({cacheDir:'node_modules/.vite-pantry',logLevel:'error',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-dev-shm-usage']})
const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}})
page.setDefaultTimeout(8000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const role=(kind,name)=>page.getByRole(kind,{name,exact:typeof name==='string'}).last()
const click=name=>role('button',name).click()
const shot=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(100)
  await page.screenshot({path:'frames/pantry/'+name+'.jpg',quality:94})
}
const size=(width,height)=>page.setViewportSize({width,height})
const checkVisible=async locator=>{
  await locator.waitFor()
  const result=await locator.evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return [x>=-1,y>=-1,x+width<innerWidth+1,y+height<innerHeight+1,
      el.contains(document.elementFromPoint(x+width/2,y+height/2))]
  })
  assert.ok(result.every(Boolean),'Not visible '+await locator.innerText()+' '+result)
}
async function load(g){
  assert.ok(validateGame(g))
  await page.evaluate(game=>{
    localStorage.setItem('cafedays.state.v1',JSON.stringify({stage:'play',game}))
    localStorage.setItem('cd.sound','off')
  },g)
  await page.reload()
  await click('Stock')
}
try{
  mkdirSync('frames/pantry',{recursive:true})
  await page.goto(server.resolvedUrls.local[0])
  await load(createGame(355))
  await click('Décor')
  for(const [w,h] of [[390,844],[320,568],[667,375],[1300,754]]){
    await size(w,h)
    await click(/^Bookcase/)
    await shot('bookcase-'+w)
    await checkVisible(page.getByText('A3 · Bookcase',{exact:true}))
    await checkVisible(role('button',/^Place ·/))
    assert.equal((await state()).decor.layout[2],null)
    await click('Cancel')
    await page.getByText('A3 · Open space',{exact:true}).waitFor()
  }
  const before=(await state()).money
  await click(/^Bookcase/)
  await click(/^Place ·/)
  assert.equal((await state()).decor.layout[2],'shelf')
  assert.equal((await state()).money,before-135)
  await click(/^Window bench/)
  await page.getByText('A3 · Window bench',{exact:true}).waitFor()
  await page.getByText(/50% trade-in on Bookcase/).waitFor()
  await click('Cancel')
  await click(/^Empty/)
  await page.getByText('A3 · Open space',{exact:true}).waitFor()
  await click('Cancel')
  await click('Move')
  await click(/^Space B2/)
  assert.equal((await state()).decor.layout[5],'shelf')
  assert.equal((await state()).money,before-135)
  assert.ok(validateGame(await state()))
  console.log('Bookcase, replacement and removal previews reflect the staged item. Cancel, charge and move passed.')
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
