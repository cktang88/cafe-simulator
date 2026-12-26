import {strict as assert} from 'node:assert'
import {readFileSync,readdirSync} from 'node:fs'
import {test} from 'node:test'
import sharp from 'sharp'
import {guestPhoto} from './guestPhoto'
import {portraitRoster} from './sim/customers'

test('known sitters get a unique small WebP while event-only names use a model fallback',async()=>{
  const roster=portraitRoster()
  const paths=new Set<string>()
  let total=0
  for(const {portrait,name} of roster){
    const path=guestPhoto(portrait,name)
    assert.equal(path,'/people/neighbors/'+name+'.webp')
    paths.add(path)
    const image=readFileSync('public'+path)
    const {format,width,height}=await sharp(image).metadata()
    assert.equal(format,'webp')
    assert.equal(width,112)
    assert.equal(height,width)
    assert(image.length<4500)
    total+=image.length
  }
  assert.equal(paths.size,roster.length)
  assert.equal(readdirSync('public/people/neighbors').length,paths.size)
  assert(total<600000)
  assert.equal(guestPhoto(2,'Book club'),'/people/portrait2.webp')
  assert.equal(guestPhoto(3,'../../Ivy'),'/people/portrait3.webp')
  assert.equal(guestPhoto(5,'Nia'),'/people/portrait5.webp')
  assert(paths.has(guestPhoto(4,'Eli B.')))
})
