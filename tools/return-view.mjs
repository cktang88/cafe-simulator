// Real station switches and composited pixels on the production renderer.
// node --import tsx tools/return-view.mjs
import {chromium} from 'playwright'
import {preview} from 'vite'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {fresh,key} from '../src/state.ts'

const {DIST='dist',OUT='frames/routes',W='1024',H='620',LOCAL}=process.env
mkdirSync(OUT,{recursive:true})
const server=await preview({build:{outDir:DIST},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:+W,height:+H},reducedMotion:'no-preference'})
 page.setDefaultTimeout(160000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(/GL_INVALID|shader error|WebGL:.*error/.test(m.text()))errors.push(m.text().slice(0,200))})
 const samples=new Map()
 const change=(a,b)=>b.reduce((s,x,i)=>s+Math.abs(x-a[i]),0)/b.length
 await page.addInitScript(({game,key})=>{
    localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
    localStorage.setItem('cd.sound','off')
 },{game:fresh(42).game,key})
 const buttons={bar:'Espresso bar',tea:'Tea station',floor:'Back to counter'}
 const times=[]
 let prev
 for(const view of ['floor','bar','floor','tea','floor','bar','floor','tea','floor']){
   const start=Date.now()
   if(!times.length)await page.goto(server.resolvedUrls.local[0]+(LOCAL?'?renderer=local':''))
   else await page.getByRole('button',{name:buttons[view],exact:true}).first().click()
   const scene=page.locator('canvas.shown[data-view="'+view+'"]:not([aria-busy])')
   await scene.waitFor()
   assert.equal(await scene.getAttribute('data-renderer'),LOCAL?'local':'worker')
   const ms=Date.now()-start
   await page.waitForTimeout(300)
   const shot=await page.screenshot({path:OUT+'/'+times.length+'-'+view+'.png'})
   // Exclude clock, ink and ticket animations during the comparison.
   const pixels=await sharp(shot).extract({left:Math.floor(W*.15),top:Math.floor(H*.31),
     width:Math.floor(W*.46),height:Math.floor(H*.33)}).resize(220,109).removeAlpha().raw().toBuffer()
   const first=samples.get(view)
   const error=first?change(first,pixels):0
   console.log(view,ms+'ms',first?'mean change '+error.toFixed(3):'cold')
   assert.ok(error<1,'reused background differs from first shot')
   if(prev)assert.ok(change(prev,pixels)>12,'previous station still on screen')
   prev=pixels
   samples.set(view,pixels)
   times.push(ms)
 }
 assert.deepEqual(errors,[])
 console.log('Repeat mean',Math.round(times.slice(4).reduce((a,b)=>a+b,0)/5)+'ms')
}finally{
 await browser.close()
 await server.close()
}
