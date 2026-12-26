// Run from repository root. MODE=both W=900 H=540 REPEAT=1 node tools/check-fast.mjs floor entry
import {chromium} from 'playwright'
import {createServer} from 'vite'
import fs from 'node:fs/promises'
import sharp from 'sharp'

const scenes=process.argv.slice(2)
if(!scenes.length)scenes.push('floor','entry','bar','tea','kitchen','stock','intro')
const modes=process.env.MODE==='both'||!process.env.MODE?['base','fast']:[process.env.MODE]
const directory=process.env.FRAMES??'frames/fast'
const viewport={width:+process.env.W||900,height:+process.env.H||540}
const server=await createServer({
  cacheDir:'node_modules/.vite-swift',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
try{
  await fs.mkdir(directory,{recursive:true})
  const results=[]
  for(const scene of scenes)for(const mode of modes){
    // A new process avoids reusing the previous pass's shader cache.
    const browser=await chromium.launch({
      executablePath:process.env.CHROME||'/usr/bin/chromium',
      args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader',
        '--disable-gpu-shader-disk-cache','--disable-dev-shm-usage'],
    })
    try{
      const page=await browser.newPage({viewport})
      // SwiftShader's Vulkan work runs in Chromium's GPU process. CPU time is
      // helpful when several browsers share a machine and wall time varies.
      const session=await browser.newBrowserCDPSession()
      await page.exposeFunction('cpu',async()=>{
        const {processInfo}=await session.send('SystemInfo.getProcessInfo')
        return Math.round(processInfo.reduce((total,p)=>total+(p.type==='GPU'?p.cpuTime:0),0)*1000)
      })
      if(process.env.CANVAS)await page.addInitScript(cpu=>{
        const context=HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext=function(type,options){
          return context.call(this,type,type==='2d'?{...options,willReadFrequently:cpu}:options)
        }
      },process.env.CANVAS==='cpu')
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
      const params=new URLSearchParams({scene,mode,probe:process.env.PROBE??'baked',profile:process.env.PROFILE??'0',repeat:process.env.REPEAT??'1',quality:process.env.QUALITY??'1'})
      await page.goto(server.resolvedUrls.local[0]+'tools/check-fast.html?'+params)
      const result=await page.evaluate(()=>window.benchmark)
      if(errors.length||!result)throw Error(errors.join('\n').slice(0,5000)||'Missing result')
      const path=directory+'/'+scene+'-'+mode
      const data=await page.locator('canvas').first().evaluate(c=>c.toDataURL('image/png'))
      const pixels=Buffer.from(data.split(',')[1],'base64')
      if((await sharp(pixels).stats()).channels[0].stdev<4)throw Error('Empty frame')
      await fs.writeFile(path+'.png',pixels)
      await sharp(pixels).jpeg({quality:94}).toFile(path+'.jpg')
      await fs.writeFile(path+'.json',JSON.stringify({scene,mode,...result},null,2))
      const {agent,kinds,assets,...stats}=result
      stats.kib=Math.round(assets.reduce((total,a)=>total+a.transfer,0)/1024)
      if(process.env.FLOW){
        const {stages,previews}=await page.evaluate(surfaces=>window.inspect(surfaces),process.env.FLOW==='surfaces')
        stats.flow=stages
        await fs.writeFile(path+'-flow.json',JSON.stringify(stages,null,2))
        for(const [label,image] of Object.entries(previews)){
          const bytes=Buffer.from(image.split(',')[1],'base64')
          await fs.writeFile(path+'-'+label+'.png',bytes)
          await sharp(bytes).jpeg({quality:94}).toFile(path+'-'+label+'.jpg')
        }
      }
      console.log(scene,mode,JSON.stringify(stats))
      results.push({scene,mode,...stats})
    }finally{await browser.close()}
  }
  if(modes.length>1)await fs.writeFile(directory+'/report.json',JSON.stringify(results,null,2))
}finally{await server.close()}
