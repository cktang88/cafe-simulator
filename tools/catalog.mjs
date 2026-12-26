import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const server=await createServer({cacheDir:'node_modules/.vite-catalog',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
const page=await browser.newPage()
const errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,220)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,280))})
try{
 await page.goto(server.resolvedUrls.local[0]+'tools/catalog.html')
 await page.waitForFunction(()=>typeof window.catalog==='object')
 const list=await page.evaluate(()=>window.catalog.ids)
 const captures=[]
 mkdirSync('public/catalog',{recursive:true})
 mkdirSync('frames',{recursive:true})
 const ids=process.argv[2]==='--pours'?list.filter(id=>id.includes('-hot-')):process.argv.length>2 ? process.argv.slice(2) : list
 const cols=7,size=154
 let i=0
 for(const id of ids){
   const base64=await page.evaluate(id=>window.catalog.photo(id),id)
   const raw=Buffer.from(base64.split(',')[1],'base64')
   const model=sharp(raw)
   const {channels}=await model.stats()
   assert.ok(channels.length===4&&channels[3].mean<225&&channels[3].mean>10,'Expected a visible product with transparent background for '+id)
   console.log(id,Math.round(channels[3].mean))
   await model.resize(256,256).webp({quality:90,effort:5}).toFile('public/catalog/'+id+'.webp')
   captures.push({input:await sharp(raw).resize(size-12).png().toBuffer(),left:(i%cols)*size+6,top:Math.floor(i/cols)*size+6})
   i++
 }
 const sheet=sharp({create:{width:cols*size,height:size*Math.ceil(i/cols),channels:3,background:'#f9f4ea'}})
 await sheet.composite(captures).jpeg({quality:94}).toFile('frames/catalog.jpg')
 assert.deepEqual(errors,[])
}finally{
 await browser.close();await server.close()
 if(errors.length)console.error(errors.slice(-4))
}
