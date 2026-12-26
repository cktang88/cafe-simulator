// Exercise file import, download, replacement and recovery with real browser
// file objects. No WebGL dependency for this boundary.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {readFileSync,mkdirSync} from 'node:fs'
import {createGame,openDay} from '../src/sim/index.ts'
import {decodeSave,key} from '../src/state.ts'

const server=await createServer({cacheDir:'node_modules/.vite-save',plugins:[
  {name:'save-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }},
],server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const errors=[]
const url=server.resolvedUrls.local[0]
const context=await browser.newContext({viewport:{width:396,height:785}})
const page=await context.newPage()
const read=()=>page.evaluate(k=>localStorage.getItem(k),key)
const click=name=>page.getByRole('button',{name,exact:true}).last().click()
const upload=text=>page.locator('input[type=file][aria-label="Café Days save file"]').setInputFiles({name:'store.json',mimeType:'application/json',buffer:Buffer.from(text)})
const shot=name=>page.screenshot({path:'frames/save-'+name+'.jpg',quality:94})
async function download(name){
  const required=page.waitForEvent('download')
  await click(name)
  const data=await required
  return readFileSync(await data.path(),'utf-8')
}
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(30000)
mkdirSync('frames',{recursive:true})
try{
 const game=createGame(81)
 game.brand.name='Daybreak'
 assert.equal(openDay(game),null)
 const backup=JSON.stringify({game,stage:'play'})
 const raw='{"game":{"stage":'
 await page.addInitScript(({key,raw})=>{
   if(!sessionStorage.getItem('visited')){
     localStorage.setItem(key,raw)
     sessionStorage.setItem('visited','1')
   }
 },{key,raw})
 await page.goto(url)
 await page.getByText('Recover your café').waitFor()
 await page.evaluate(()=>document.fonts.ready)
 await shot('bad')
 await page.reload()
 assert.equal(await download('Download original data'),raw)
 await upload('{bad')
 await page.getByText(/could not be read/).waitFor()
 assert.equal(await read(),raw)
 await upload(backup)
 await click('Keep café')
 assert.equal(await read(),raw)
 await upload(backup)
 await page.getByText('Load this café').waitFor()
 await shot('preview')
 await click('Load this café')
 await page.locator('.hud').waitFor()
 assert.deepEqual(JSON.parse(await read()),JSON.parse(backup))
 await page.waitForTimeout(600)
 assert.deepEqual(JSON.parse(await read()),JSON.parse(backup),'paused restore')
 await click('Settings')
 const saved=await download('Export save')
 assert.deepEqual(JSON.parse(saved),JSON.parse(backup))
 await click('Start a new café')
 await click('Replace saved game')
 await page.getByRole('textbox',{name:'Café name'}).waitFor()
 await click('Settings')
 await upload(saved)
 await click('Load this café')
 assert.deepEqual(JSON.parse(await read()),JSON.parse(backup))
 await page.reload()
 await page.locator('.hud').waitFor()
 assert.deepEqual(JSON.parse(await read()),JSON.parse(backup))
 // Optional full-season fixture. The local shelf can compact old records.
 // Export and import must still deliver a complete standalone v1 save.
 if(process.env.SEASON){
   const season=readFileSync(process.env.SEASON,'utf8')
   const expected=decodeSave(season)
   assert.ok(expected&&expected.game.day>14)
   await click('Settings')
   await upload(season)
   await click('Load this café')
   await page.locator('.hud').waitFor()
   const stored=await read()
   assert.ok(stored.length<season.length)
   assert.deepEqual(decodeSave(stored),expected)
   await page.reload()
   await click('Settings')
   const exported=await download('Export save')
   assert.deepEqual(JSON.parse(exported),JSON.parse(season))
   assert.equal(await read(),stored,'reopening preserved the same local bytes')
   await upload(exported)
   await click('Load this café')
   await page.locator('.hud').waitFor()
   assert.deepEqual(decodeSave(await read()),expected)
   // A second tab has the same year in memory. Changing shops in the
   // first must block even an explicit replacement from the stale tab.
   const peer=await context.newPage()
   peer.on('pageerror',e=>errors.push(e.message))
   await peer.goto(url)
   await peer.locator('.hud').waitFor()
   await click('Settings')
   await upload(saved)
   await click('Load this café')
   assert.deepEqual(JSON.parse(await read()),JSON.parse(backup))
   for(const name of ['Settings','Start a new café','Replace saved game'])
     await peer.getByRole('button',{name,exact:true}).last().click()
   await peer.getByText('Another tab changed this café. Export before reloading.').waitFor()
   await peer.close()
   assert.deepEqual(JSON.parse(await read()),JSON.parse(backup))
   console.log('Day',expected.game.day,'round trip',stored.length,'chars on shelf,',exported.length,'exported')
 }
 const blocked=await browser.newPage()
 blocked.on('pageerror',e=>errors.push(e.message))
 await blocked.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('private')}}))
 await blocked.goto(url)
 await blocked.getByRole('button',{name:'Set up menu'}).click()
 await blocked.getByRole('button',{name:'Enter café'}).click()
 await blocked.getByRole('button',{name:'Settings'}).click()
 await blocked.getByText(/Local storage is unavailable/).waitFor()
 assert.deepEqual(errors,[])
 console.log('Recovered original bytes, rejected bad files, round-tripped a live shift and played without storage')
}finally{
 await browser.close();await server.close()
}
