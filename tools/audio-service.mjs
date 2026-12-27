// UI-level audio checks. Trigger real service actions without a WebGL renderer.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,openDay,validateGame,setHouse,finishOrder,startOrder,serveOrder} from '../src/sim/index.ts'
import {attend,tableOffer} from '../src/sim/tableTalk.ts'
import {arrive} from '../src/sim/customers.ts'

const app=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'silent',cacheDir:'node_modules/.vite-audio-service'})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-webgl','--no-sandbox','--disable-dev-shm-usage']})
const errors=[]

function open(service){
  const g=createGame(702)
  g.decor.layout.fill('bistro')
  setHouse(g,{service})
  assert.equal(openDay(g),null)
  return g
}

async function session(game){
  assert.ok(validateGame(game))
  const p=await browser.newPage({viewport:{width:1260,height:810},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.url().includes('/audio/')&&r.status()>=400)errors.push(r.url())})
  await p.addInitScript(g=>{
    localStorage.setItem('cafedays.state.v1',JSON.stringify({stage:'play',game:g}))
    window.cues=[]
    const names=new WeakMap()
    const data=Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer=async function(){
      const b=await data.call(this)
      if(this.url.includes('/audio/'))names.set(b,this.url.split('/').at(-1).split('.')[0])
      return b
    }
    const decode=AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData=async function(b,...rest){
      const decoded=await decode.call(this,b,...rest)
      names.set(decoded,names.get(b))
      return decoded
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      cues.push(names.get(this.buffer))
      return start.apply(this,args)
    }
  },game)
  await p.goto(app.resolvedUrls.local[0])
  const click=name=>p.getByRole('button',{name,exact:true}).last().click()
  const cues=()=>p.evaluate(()=>cues)
  const hear=async name=>{
    await p.waitForFunction(name=>cues.includes(name),name,{timeout:4500})
  }
  return {p,click,cues,hear}
}
try{
  for(const method of ['here','takeaway']){
    const g=open(method)
    const {p,click,cues,hear}=await session(g)
    const [ready,hand]=method==='here'?['saucer','serve']:['lid','paper']
    await click('Resume')
    await click('Quick prep')
    await hear('shot')
    await hear(ready)
    await click('Serve '+g.orders[0].customer)
    await hear(hand)
    await p.waitForFunction(()=>cues.some(q=>q?.startsWith('call-')),null,{timeout:2500})
    const played=await cues()
    assert.deepEqual(played.filter(q=>!q?.startsWith('call-')),['shot',ready,hand])
    assert.equal(played.filter(q=>q?.startsWith('call-')).length,1)
    await p.close()
    console.log('Quick prep and handoff passed for '+method)
  }
  const g=open('here')
  for(let attempt=0;attempt<80&&g.guests.length<8;attempt++){
    if(!g.orders.length)arrive(g)
    const o=g.orders[0]
    if(!o)continue
    assert.equal(startOrder(g,o.id),null)
    assert.equal(finishOrder(g,o.id,.86),null)
    assert.equal(serveOrder(g,o.id),null)
  }
  const accepts=q=>{
    const quote=tableOffer(g,q)
    if(!quote)return
    const copy=structuredClone(g)
    assert.equal(attend(copy,q.customer,'pastry',quote),null)
    return copy.money>g.money
  }
  const yes=g.guests.find(q=>accepts(q)===true)
  const no=g.guests.find(q=>accepts(q)===false)
  const drink=g.guests.find(q=>q!==yes&&q!==no)
  assert.ok(yes&&no&&drink)
  const {p,click,cues,hear}=await session(g)
  await p.getByTitle('Seating and house rules').click()
  for(const guest of [drink,no,yes]){
    await click('Check on '+guest.customer)
    await click(guest===drink?'Bring water':'Offer pastry')
    await click('Back to the tables')
    if(guest===drink)await hear('water')
    if(guest===yes)await hear('plate')
    if(guest===no)await p.waitForTimeout(240)
    assert.deepEqual(await cues(),guest===yes?['water','plate']:['water'])
  }
  await p.close()
  assert.deepEqual(errors,[])
  console.log('Water, declined and accepted pastry passed')
}finally{
  await browser.close()
  await app.close()
}
