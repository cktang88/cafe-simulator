// node --import tsx tools/house-music.mjs
// Keep the real controls, game clock, storage and audio, skipping the scene.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {key} from '../src/state.ts'
import {createGame,openDay,setHouse,validateGame} from '../src/sim/index.ts'

const g=createGame(256)
assert.equal(setHouse(g,{music:'off'}),null)
assert.equal(openDay(g),null)
assert.ok(validateGame(g))
const output=process.env.FRAMES||'frames/house-music'
await mkdir(output,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-house-music',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'settings-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:850},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true}).last()
  const tap=name=>button(name).tap()
  const slider=name=>page.getByRole('slider',{name,exact:true})
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const preference=name=>page.evaluate(name=>localStorage.getItem('cd.'+name),name)
  await page.addInitScript(({g,key})=>{
    if(!localStorage.getItem(key)){
      localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
      localStorage.setItem('cd.sound','off')
    }
    window.streams=[]
    const audio=window.Audio
    window.Audio=function(...args){const e=new audio(...args);streams.push(e);return e}
  },{key,g})
  const capture=async(label)=>{
    for(const [width,height] of [[1440,850],[390,844],[320,568],[667,375],[568,320]]){
      await page.setViewportSize({width,height})
      const errors=await page.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
        const errors=[]
        const sheet=document.querySelector('.sheet').getBoundingClientRect()
        for(const el of document.querySelectorAll('.personal-mix,.personal-mix .row,.personal-mix button,.personal-mix input')){
          if(el.clientWidth+1<el.scrollWidth)errors.push('overflow '+el.className)
          const {x,y,height,width,bottom}=el.getBoundingClientRect()
          if(y<0||bottom>Math.min(innerHeight,sheet.bottom))errors.push('clipped '+el.textContent)
          if(!el.contains(document.elementFromPoint(x+width/2,y+height/2)))errors.push('blocked '+el.textContent)
          if(width<40||height<36)errors.push('small '+el.textContent)
        }
        return errors
      })
      await page.screenshot({path:output+'/'+label+'-'+width+'.jpg',quality:94})
      assert.deepEqual(errors,[],width+' '+label+' '+errors)
    }
  }
  await page.goto(server.resolvedUrls.local[0])
  await tap('Settings')
  assert.equal(await button('Your sound').getAttribute('aria-pressed'),'false')
  assert.equal(await button('Next track').isEnabled(),false)
  assert.equal(await slider('Music').getAttribute('aria-valuetext'),'46%')
  assert.equal(await slider('Café sounds').getAttribute('aria-valuetext'),'32%')
  await capture('muted')
  await tap('Call pickup names')
  assert.equal(await preference('pickup'),'off')
  await slider('Music').press('ArrowLeft')
  await slider('Café sounds').press('ArrowRight')
  assert.equal(await preference('volume'),'0.45')
  assert.equal(await preference('ambient'),'0.33')
  assert.equal(await preference('sound'),'off')
  await tap('Your sound')
  assert.equal(await preference('sound'),'on')
  assert.equal(await button('Next track').isEnabled(),false)
  assert.deepEqual(await read(),g)
  await tap('Café speakers')
  const radios=page.getByRole('group',{name:'Music'})
  assert.equal(await radios.getByRole('button',{name:'Off'}).getAttribute('aria-pressed'),'true')
  await radios.getByRole('button',{name:'Lively'}).tap()
  const lively=await read()
  assert.equal(lively.house.music,'lively')
  assert.equal(lively.time,g.time)
  await page.reload()
  await tap('Settings')
  assert.match(await button('Café speakers').innerText(),/lively/i)
  assert.equal(await button('Call pickup names').getAttribute('aria-pressed'),'false')
  await tap('Call pickup names')
  assert.equal(await preference('pickup'),'on')
  assert.equal(await button('Your sound').getAttribute('aria-pressed'),'true')
  assert.equal(await slider('Music').getAttribute('aria-valuetext'),'45%')
  assert.equal(await slider('Café sounds').getAttribute('aria-valuetext'),'33%')
  await page.waitForFunction(()=>streams.some(el=>el.src.endsWith('/morning.mp3')&&!el.paused&&Math.abs(el.volume-.45*1.13)<.001))
  await tap('Next track')
  await page.getByText('Apricot preserves',{exact:true}).waitFor()
  await capture('lively')
  await slider('Music').press('Home')
  assert.equal(await button('Next track').isEnabled(),false)
  await tap('Your sound')
  assert.equal(await preference('sound'),'off')
  assert.deepEqual(await read(),lively)
  assert.deepEqual(errors,[])
  console.log('Personal mute, sliders, saved café speakers, live track change and all listening controls passed at five sizes')
}finally{
  await browser.close()
  await server.close()
}
