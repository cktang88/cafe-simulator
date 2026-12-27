import {chromium} from 'playwright'
import {createServer} from 'vite'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {packProbe} from '../src/world/probePack.ts'

const verify=process.argv.includes('--check')
const server=await createServer({cacheDir:'node_modules/.vite-probe',server:{port:0,host:'127.0.0.1',watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage()
  page.setDefaultTimeout(180000)
  page.on('console',m=>console.log(m.text().slice(0,240)))
  page.on('pageerror',e=>console.log(e.message.slice(0,260)))
  await page.goto(server.resolvedUrls.local[0]+'tools/probe.html'+(verify?'?compare':''))
  const result=await page.evaluate(()=>window.probe)
  if(verify){
    for(const [i,{error,baked,original,base,out}] of result.entries()){
      console.log({i,error,baked,original})
      writeFileSync('frames/reflection-base-'+i+'.png',Buffer.from(base,'base64'))
      writeFileSync('frames/reflection-loaded-'+i+'.png',Buffer.from(out,'base64'))
      if(error>1)throw Error('The precomputed reflections diverge from the input by '+error)
    }
  }else{
  const data=Buffer.from(result,'base64')
  if(data.length!==2096640)throw Error('Unexpected size '+data.length)
  const compressed=gzipSync(packProbe(data),{level:9})
  writeFileSync('public/mat/cafe.pmrem',compressed)
  console.log('Packed bytes:',compressed.length)
  }
}finally{
  await browser.close()
  await server.close()
}
