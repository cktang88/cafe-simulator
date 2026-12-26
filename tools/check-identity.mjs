import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const server=await createServer({
  cacheDir:'node_modules/.vite-identity',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
const path=process.env.FRAMES||'frames/identity'
const browser=await chromium.launch({
  executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'],
})
const errors=[]
const site=server.resolvedUrls.local[0]
try{
  await mkdir(path,{recursive:true})
  const page=await browser.newPage({viewport:{width:1180,height:920}})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(site+'tools/imprints.html')
  await page.locator('canvas').last().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const rows=await page.locator('main > svg, main > canvas').evaluateAll(els=>els.map(e=>{
    const {x,y,width,height}=e.getBoundingClientRect()
    return {left:Math.round(x),top:Math.round(y),width,height}
  }))
  const shot=await page.screenshot({path:path+'/proof.png',fullPage:true})
  assert.equal(rows.length,60)
  let worst=0
  for(let i=0;i<rows.length;i+=2) {
    const pixels=await Promise.all(rows.slice(i,i+2).map(r=>sharp(shot).extract(r).raw().toBuffer()))
    const diff=pixels[0].reduce((sum,v,j)=>sum+Math.abs(v-pixels[1][j]),0)/pixels[0].length
    worst=Math.max(worst,diff)
    if(diff>1.5)console.warn('pair',i/2,diff)
  }
  console.log('Worst mean channel error',worst)
  assert.ok(worst<2)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
