// Run with npm run dev in another terminal. STILLS=1 stores the Three.js
// camera's render as a loading placeholder for less powerful WebGL devices.
import { chromium } from 'playwright'
import fs from 'node:fs'
import sharp from 'sharp'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const modes=process.argv.slice(2)
if(!modes.length)modes.push('floor')
try{
 for(const mode of modes) {
  const page=await browser.newPage({viewport:{width:+process.env.W||1300,height:+process.env.H||780}})
  page.on('pageerror',e=>{console.error(e.message.slice(0,450));process.exitCode=1})
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url().slice(-100))})
  page.on('console',m=>{if(['log','error'].includes(m.type()))console.log(mode,m.text().slice(0,750))})
  await page.goto((process.env.URL||'http://localhost:5173')+'/tools/view.html?'+mode+(process.env.NATIVE?'#native':''))
  await page.waitForFunction(()=>window.rendered,{},{timeout:150000})
  fs.mkdirSync('frames',{recursive:true})
  const canvas=await page.locator('canvas').first().evaluate(c=>c.toDataURL('image/png'))
  const data=Buffer.from(canvas.split(',')[1],'base64')
  if((await sharp(data).stats()).channels[0].stdev<5)throw Error(mode+' rendered an empty frame')
  await sharp(data).jpeg({quality:95}).toFile('frames/'+mode+'.jpg')
  if(process.env.STILLS) {
    fs.mkdirSync('public/art',{recursive:true})
    await sharp(data).webp({quality:83,effort:5}).toFile('public/art/'+mode+'.webp')
  }
  await page.close()
 }
} finally {
 await browser.close()
}
