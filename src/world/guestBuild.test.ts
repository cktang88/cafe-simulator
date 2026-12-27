import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {portraitRoster} from '../sim/customers'
import {fitGuestBuild,guestBuild} from './guestBuild'

// Read the shipped bind transforms and motion targets without decoding any textures.
type Node = {name:string,translation?:number[],rotation?:number[],children?:number[]}
type Clip = {channels:{target:{node:number,path:string}}[]}
function header(id:string):{nodes:Node[],animations?:Clip[]}{
  const bytes=readFileSync('public/people/'+id+'.glb')
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
}

function rig(id:number){
  const {nodes}=header('guest'+id)
  const bones=nodes.map(n=>{
    const bone=new T.Bone()
    bone.name=n.name
    if(n.translation)bone.position.fromArray(n.translation)
    if(n.rotation)bone.quaternion.fromArray(n.rotation)
    return bone
  })
  nodes.forEach((n,i)=>n.children?.forEach(child=>bones[i].add(bones[child])))
  const actor=new T.Group()
  actor.add(bones.find(b=>b.name==='Pelvis')!)
  const root=new T.Group()
  root.add(actor)
  const point=(name:string)=>actor.getObjectByName(name)!.getWorldPosition(new T.Vector3())
  return {root,point,bones,fit:fitGuestBuild(root,actor)}
}

test('the cast varies in standing eye height and shoulder width without moving feet, stretching hands or altering faces',()=>{
  const range=(values:number[])=>Math.max(...values)-Math.min(...values)
  const roster=portraitRoster()
  for(const id of new Set(roster.map(p=>p.portrait))){
    const {root,point,fit}=rig(id)
    const width=(joint:string)=>point('L'+joint).distanceTo(point('R'+joint))
    const length=(part:string,end:string)=>point(part).distanceTo(point(end))
    const floor=()=>['LFoot','RFoot','LToe0','RToe0'].map(point)
    const feet=floor(),eyes=width('Eye'),eyeY=point('LEye').y,shoulders=width('UpperArm')
    const arm=length('RUpperArm','RForearm'),hand=length('LHand','LFinger32')
    const heights:number[]=[],breadths:number[]=[]
    for(const {name} of roster.filter(p=>p.portrait===id)){
      const {height,breadth}=guestBuild(name)
      root.userData.customer=name
      fit(1)
      const y=point('LEye').y
      heights.push(y)
      breadths.push(width('UpperArm'))
      assert(Math.abs(y-eyeY-height)<.002)
      assert(Math.abs(width('UpperArm')-shoulders-breadth)<.003)
      assert.deepEqual(floor(),feet)
      assert(Math.abs(width('Eye')-eyes)<1e-10)
      assert(Math.abs(length('RUpperArm','RForearm')-arm)<1e-10)
      assert(Math.abs(length('LHand','LFinger32')-hand)<1e-10)
    }
    assert(range(heights)>.045)
    assert(range(breadths)>.024)
  }
})

test('sitting restores exact reach, and a returning visitor keeps the same build on a reused actor',()=>{
  const {fit,root,point,bones}=rig(4)
  const rest=bones.map(b=>b.position.clone())
  const eye=()=>point('REye').y
  const base=eye()
  root.userData.customer='Leo'
  fit(1)
  const tall=eye(),rise=root.userData.shoulderRise
  assert(rise>.035)
  fit(.5)
  assert(Math.abs(eye()-(tall+base)/2)<1e-10)
  assert.equal(root.userData.shoulderRise,rise/2)
  fit(0)
  assert.deepEqual(bones.map(b=>b.position),rest)
  assert.equal(root.userData.shoulderRise,0)
  root.userData.member=1
  fit(1)
  assert.notEqual(eye(),tall)
  root.userData.member=0
  fit(1)
  fit(1)
  assert.equal(eye(),tall)
  assert.equal(root.userData.shoulderRise,rise)
  delete root.userData.customer
  fit(1)
  assert.deepEqual(bones.map(b=>b.position),rest)
})

test('none of the motion clips can clobber the fitted bone offsets on the next frame',()=>{
  const {bones,root,fit}=rig(1)
  const rest=bones.map(b=>b.position.clone())
  root.userData.customer='Molly'
  fit(1)
  const adjusted=bones.filter((b,i)=>!b.position.equals(rest[i])).map(b=>b.name)
  for(const id of ['motions-f','motions-m']){
    const {nodes,animations}=header(id)
    for(const {channels} of animations!)for(const {target} of channels){
      if(target.path==='translation')assert(!adjusted.includes(nodes[target.node].name))
    }
  }
})
