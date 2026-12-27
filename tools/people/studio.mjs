// This file runs in the browser, with Vite resolving the same modules the game uses.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makePerson } from '../../src/world/people.ts'
import { dressGuest } from '../../src/world/wardrobe.ts'
import { lashMotion, relaxedLids } from '../../src/world/expression.ts'
import { light } from '../../src/world/light.ts'
import { readWindows, roomDaylight } from '../../src/world/windowLight.ts'
import { character } from '../../src/sim/dialogue.ts'
import { preferenceRoll } from '../../src/sim/common.ts'

export async function studio() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(32, 1, .05, 55)
  const renderer = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true})
  renderer.setSize(384, 384)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const {sun, bounce} = await light(scene)
  const windows = await readWindows()
  if (!windows) throw Error('Missing daylight field')
  const grid = roomDaylight(windows, {cloud:{value:.2}, night:{value:0}})
  sun.shadow.mapSize.set(512, 512)
  sun.target.position.y = 1.6
  Object.assign(sun.shadow.camera, {left: -.46, bottom: -.46, right: .46, top: .46})
  sun.shadow.camera.updateProjectionMatrix()
  scene.environmentIntensity = .55
  sun.intensity = 5.7
  sun.color.set(0xffd69b)
  bounce.color.set(0xffebd5)
  bounce.intensity = 1.65
  // A diffused patch of light falls across the paper behind the sitter.
  const paper = new T.PlaneGeometry(2, 2, 16, 16)
  const pos = paper.getAttribute('position')
  const colors = new T.BufferAttribute(new Float32Array(3 * pos.count), 3)
  for (let i = 0; i < pos.count; i++) {
    const distance = Math.hypot(pos.getX(i)+.29, pos.getY(i)-.15)
    const brightness = .17 + .85 * Math.exp(-distance * distance * 1.74)
    colors.setXYZ(i, brightness, brightness, brightness)
  }
  paper.setAttribute('color', colors)
  const backdrop = new T.Mesh(paper, new T.MeshBasicMaterial({vertexColors:true}))
  backdrop.position.set(0, 1.56, -1.5)
  scene.add(backdrop)

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  const still = await Promise.all(['f','m'].map(async id => {
    const set = await new GLTFLoader().loadAsync('/people/motions-' + id + '.glb')
    return set.animations.find(action => action.name === 'breath')
  }))

  return async function portrait(id, role, name) {
    const person = await makePerson(id, role)
    try {
      const root = person.root
      const identity = name || role + id
      const roll = salt => preferenceRoll(identity, salt)
      if (name) {
        root.userData.customer = name
        dressGuest(root, id, name, 0)
      }
      grid.apply(root)
      backdrop.material.color.setHex([0xd5b489, 0xaab9b0, 0xe9c8a2, 0xbf9b84][Math.floor(roll(453)*4)])
      scene.add(root)
      person.update(1.1, false, false)
      // Sitters face the light with their hands down, even when their
      // normal working animation would put a hand in front of their face.
      const mixer = new T.AnimationMixer(root.children[0])
      const eye = root.getObjectByName('LEye')
      const rightEye = root.getObjectByName('REye')
      const modelRig = root.userData.rig
      mixer.clipAction(still[modelRig === 'm' ? 1 : 0]).play()
      mixer.update(.1 + roll(730) * 2)
      root.rotation.y = (roll(502)-.5) * .55
      const face = root.getObjectByName('actor_head')
      const shape = face.morphTargetInfluences
      const m = face.morphTargetDictionary
      shape[m.blink] = relaxedLids(modelRig, role + id)
      // Use the guest's dialogue temperament for an open grin, a quick
      // polite smile or a restrained expression around the mouth.
      const tone = character({customer:identity})
      const outgoing = tone === 'chatty' || tone === 'easygoing'
      const warmth = (role === 'staff' ? .53 : outgoing ? .58 : tone === 'reserved' ? .18 : .36)
        + (roll(296)-.5)*.24
      shape[m.smile] = .25 + warmth * .71
      shape[m.bigSmile] = warmth > .52 ? .88*warmth : 0
      const side = roll(149) < .5 ? -1 : 1
      shape[m.cornerLift] = .139 + .51*warmth
      shape[m.cornerBias] = side * (.038+.12*warmth)
      shape[m.arch] = side * (.077+.129*roll(234))
      shape[m.ee] = .085 * shape[m.bigSmile]
      shape[m.cheek] = .08 + .08 * roll(277)
      shape[m.cheeks] = .63 * warmth
      shape[m.squint] = .127 + .154 * warmth
      shape[m.brow] = .04 + .078 * roll(588)
      lashMotion(root,face)?.()
      root.getObjectByName('Head').rotateY((roll(317)-.5)*.15).rotateZ((roll(419)-.5)*.07)
      root.updateMatrixWorld(true)
      const center = eye.getWorldPosition(new T.Vector3())
        .add(rightEye.getWorldPosition(new T.Vector3())).multiplyScalar(.5)
      const hat = role === 'guest' && (id === 10 || id === 13)
      const distance = hat ? .76 : role === 'guest' && (id === 2 || id === 7) ? .735 : .62
      const cap = role === 'guest' && id === 10
      camera.position.set(center.x, center.y + (cap ? -.026 : .01), center.z + distance)
      camera.lookAt(center.x, center.y - (hat ? .024 : .035), center.z)
      // The painted pupils lie about six degrees outside the bone axes.
      // Preserve some optical divergence while aiming at the camera.
      for (const bone of [eye, rightEye]) {
        const gaze = camera.position.clone()
        bone.parent.worldToLocal(gaze).sub(bone.position).normalize()
        const axis = new T.Vector3(1, -.01, bone===eye ? .061 : -.061)
          .normalize().applyQuaternion(bone.quaternion)
        bone.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(axis, gaze))
      }
      renderer.render(scene, camera)
      const size = name ? 112 : 144
      canvas.width = canvas.height = size
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(renderer.domElement, 0, 0, size, size)
      mixer.stopAllAction()
      return canvas.toDataURL('image/webp', name ? .85 : .94).split(',')[1]
    } finally {
      person.dispose()
    }
  }
}
