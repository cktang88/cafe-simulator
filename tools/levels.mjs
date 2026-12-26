// Compare the same camera with full and reduced workstations. Reuse the
// scene, materials and lights so any deviation comes from geometry alone.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import {strict as assert} from 'node:assert'
const server=await createServer({cacheDir:'node_modules/.vite-lod',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  mkdirSync('frames',{recursive:true})
  const page=await browser.newPage({viewport:{width:1440,height:840}})
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>{console.error(e.message);process.exitCode=1})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,500))})
  await page.goto(server.resolvedUrls.local[0]+'tools/view.html?mill-counter#levels')
  await page.waitForFunction(()=>window.rendered)
  const grab=async(name)=>{
    const data=await page.locator('canvas').first().evaluate(c=>c.toDataURL('image/png'))
    const img=sharp(Buffer.from(data.split(',')[1],'base64'))
    await img.clone().jpeg({quality:96}).toFile('frames/levels-'+name+'.jpg')
    return img.removeAlpha().raw().toBuffer()
  }
  const reduced=await grab('room')
  const switched=await page.evaluate(()=>window.compareLevels())
  assert.equal(switched,2)
  const full=await grab('full')
  let abs=0,changed=0
  for(let i=0;i<full.length;i++){
    const delta=Math.abs(reduced[i]-full[i])
    abs+=delta
    if(delta>12)changed++
  }
  console.log('room vs. full, RGB mean error',abs/full.length,'of 255, channels >12 apart',100*changed/full.length,'%')
  assert(abs/full.length<1.5 && changed<.02*full.length)
}finally{
  await browser.close();await server.close()
}
