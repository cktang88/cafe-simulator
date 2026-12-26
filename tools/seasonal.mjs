// node --import tsx tools/seasonal.mjs
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createGame,openDay,validateGame} from '../src/sim/index.ts'
import {ledger} from '../src/sim/common.ts'
import {decodeSave,key} from '../src/state.ts'

const server=await createServer({
  cacheDir:'node_modules/.vite-seasonal',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'},logLevel:'error',
  plugins:[{name:'menu-without-world',enforce:'pre',load(id){
    if(id.endsWith('/src/Turntable.tsx'))return 'export function Turntable(){return null}'
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']})
const errors=[]
const out=process.env.FRAMES??'frames/seasonal'
mkdirSync(out,{recursive:true})
try{
  for(const day of [15,43]){
    const game=createGame(42)
    game.weather=day===15?'Heat':'Cold'
    game.day=day
    for(const stock of Object.values(game.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=day-1
    game.today=ledger(day)
    game.history=Array.from({length:day-1},(_,i)=>ledger(i+1))
    if(day===43)assert.equal(openDay(game),null)
    assert.ok(validateGame(game))
    const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
    p.on('pageerror',err=>errors.push(err.message))
    await p.addInitScript(({key,game})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
      localStorage.setItem('cd.sound','off')
    },{game,key})
    const role=(kind,name)=>p.getByRole(kind,{name,exact:true}).last()
    const tap=name=>role('button',name).tap()
    const read=async()=>{
      const state=decodeSave(await p.evaluate(key=>localStorage.getItem(key),key))
      assert.ok(state)
      return state.game
    }
    const browse=()=>tap('Browse seasonal drinks')
    const sizes=[[390,844],[320,568],[568,320],[820,640],[1312,780]]
    async function check(name,screens=sizes){
      for(const [w,h] of screens){
        await p.setViewportSize({width:w,height:h})
        await p.evaluate(()=>document.fonts.ready)
        const issues=await p.evaluate(()=>{
          const issues=[]
          for(const e of document.querySelectorAll('.mg, .seasonal, .seasonal button, .seasonal-sheet, .seasonal-options, .seasonal-portrait, .seasonal-sheet footer')){
            if(e.clientWidth>0&&e.scrollWidth>e.clientWidth+1)issues.push(e.className+' overflow')
          }
          const frame=document.querySelector('.seasonal-sheet[open]')
          const buttons=frame?.querySelectorAll('footer button,header button,select')??document.querySelectorAll('.seasonal>button')
          for(const e of buttons){
            const b=e.getBoundingClientRect()
            if(!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push(e.textContent+' obscured')
          }
          return issues
        })
        if(issues.length)errors.push([name,w,...issues])
        await p.screenshot({path:out+'/'+day+'-'+name+'-'+w+'.jpg',quality:92})
      }
    }
    await p.goto(server.resolvedUrls.local[0])
    await tap('Menu')
    await p.locator('.seasonal').waitFor()
    await check('offer')
    await browse()
    await check('choices')
    await p.keyboard.press('Escape')
    await role('dialog','Seasonal special').waitFor({state:'hidden'})
    await browse()
    await tap('Customize drink')
    assert.equal(await role('textbox','Menu name').inputValue(),day===15?'Iced berry matcha':'Hazelnut mocha')
    await tap('Back to menu')
    if(day===15){
      await browse()
      await tap('Customize drink')
      await role('checkbox','Oat milk').check()
      await role('textbox','Menu name').fill('Orchard foam')
      await tap('Through day 28')
      await tap('Feature to day 28')
      const original=(await read()).products.find(p=>p.rotation)
      assert.equal(original.name,'Orchard foam')
      assert.equal(original.rotation.through,28)
      assert.equal(original.milk,'oat')
      assert.ok(original.ingredients.oat)
      await tap('Manage')
      await tap('End special')
    }
    await tap('Feature today')
    const first=await read()
    const original=first.products.find(p=>p.rotation)
    assert.equal(original.rotation.through,day)
    assert.equal(original.name,day===15?'Iced berry matcha':'Hazelnut mocha')
    assert.deepEqual(first.inventory,game.inventory)
    if(day===43)assert.deepEqual(first.orders,game.orders)
    await p.reload()
    await tap('Menu')
    await tap('Manage')
    await tap('Through day '+(day+13))
    assert.equal((await read()).products.find(p=>p.id===original.id).rotation.through,day+13)
    await check('posted',[[390,844],[320,568],[1312,780]])
    const showAd=async()=>{
      await tap('Ads')
      await p.getByRole('button',{name:/^Local social ads/}).tap()
    }
    await showAd()
    const proof=p.locator('.proof-print.social')
    assert.ok((await proof.innerText()).includes(original.name))
    assert.ok((await proof.innerText()).includes(original.price.toFixed(2)))
    for(const [width,height] of [[320,568],[390,844],[1312,780]]){
      await p.setViewportSize({width,height})
      await proof.scrollIntoViewIfNeeded()
      assert.equal(await proof.evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
      await p.screenshot({path:out+'/'+day+'-ad-'+width+'.jpg',quality:92})
    }
    await tap('Menu')
    await tap('Manage')
    const drink=role('combobox','Choose a drink')
    await drink.selectOption('idea-1')
    await check('replace',[[390,844],[320,568],[568,320]])
    await tap('Today only')
    const changed=await read()
    const replacement=changed.products.find(p=>p.rotation)
    assert.equal(replacement.rotation.through,day)
    assert.equal(changed.products.find(p=>p.id===original.id).enabled,false)
    assert.deepEqual(changed.orders,first.orders)
    await tap('Manage')
    await tap('Edit name & price')
    const name=role('textbox','Menu name')
    await name.fill('The neighborhood signature')
    await tap('Save changes')
    await check('renamed',[[320,568],[390,844]])
    await tap('Manage')
    await tap('End special')
    assert.equal((await read()).products.some(p=>p.rotation),false)
    await browse()
    await drink.selectOption(original.id)
    await tap('Today only')
    assert.equal((await read()).products.find(p=>p.rotation).id,original.id)
    await tap('Manage')
    await tap('End special')
    await showAd()
    assert.ok(!(await proof.innerText()).includes(original.name))
    assert.equal((await read()).money,game.money)
    await p.close()
    console.log('Checked day',day,game.phase)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
