// This file runs in the browser, with Vite resolving the same modules the game uses.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makePerson } from '../../src/world/people.ts'
import { lashMotion, relaxedLids } from '../../src/world/expression.ts'
import { light } from '../../src/world/light.ts'

export async function studio() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(32, 1, .05, 55)
  const renderer = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true})
  renderer.setSize(438, 438)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const {sun, bounce} = await light(scene)
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {left: -1.7, bottom: -1.7, right: 1.7, top: 1.7})
  sun.shadow.camera.updateProjectionMatrix()
  scene.environmentIntensity = .55
  sun.intensity = 5.7
  sun.color.set(0xffd69b)
  bounce.color.set(0xffd8b1)
  bounce.intensity = 1.47
  const backdrop = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({color: 0xe9d6b0}))
  backdrop.position.set(0, 1.46, -1.5)
  scene.add(backdrop)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 144
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const still = await Promise.all(['f','m'].map(async id => {
    const set = await new GLTFLoader().loadAsync('/people/motions-' + id + '.glb')
    return set.animations.find(action => action.name === 'breath')
  }))

  return async function portrait(id, role) {
    const person = await makePerson(id, role)
    try {
      const root = person.root
      scene.add(root)
      person.update(1.1, false, false)
      // Sitters face the light with their hands down, even when their
      // normal working animation would put a hand in front of their face.
      const mixer = new T.AnimationMixer(root.children[0])
      const eye = root.getObjectByName('LEye')
      const rightEye = root.getObjectByName('REye')
      const modelRig = root.userData.rig
      mixer.clipAction(still[modelRig === 'm' ? 1 : 0]).play()
      mixer.update(.1 + (id * .319) % 2)
      root.rotation.y = .145 * Math.sin(1.8 * id + 1.3)
      const face = root.getObjectByName('actor_head')
      const shape = face.morphTargetInfluences
      const m = face.morphTargetDictionary
      shape[m.blink] = relaxedLids(modelRig, role + id)
      shape[m.smile] = .52
      shape[m.bigSmile] = .54 + .22 * Math.cos(1.17 * id)
      shape[m.ee] = .125
      shape[m.cheek] = .14
      shape[m.cheeks] = .36
      shape[m.squint] = .19
      shape[m.brow] = .07
      lashMotion(root,face)?.()
      root.getObjectByName('Head').rotateY(.038 * Math.sin(1.2 * id + .3))
      root.updateMatrixWorld(true)
      const center = eye.getWorldPosition(new T.Vector3())
        .add(rightEye.getWorldPosition(new T.Vector3())).multiplyScalar(.5)
      const hat = role === 'guest' && (id === 10 || id === 13)
      const distance = hat ? .797 : role === 'guest' && (id === 2 || id === 7) ? .771 : .649
      camera.position.set(center.x, center.y + .005, center.z + distance)
      camera.lookAt(center.x, center.y - (hat ? .024 : .043), center.z)
      // The Rocketbox eye axes are local +X. Use the final camera, after
      // the capture, head turn and crop, as each iris's fixation point.
      for (const bone of [eye, rightEye]) {
        const gaze = camera.position.clone()
        bone.parent.worldToLocal(gaze).sub(bone.position).normalize()
        const axis = new T.Vector3(1, 0, 0).applyQuaternion(bone.quaternion)
        bone.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(axis, gaze))
      }
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, 0, 144, 144)
      mixer.stopAllAction()
      return canvas.toDataURL('image/webp', .95).split(',')[1]
    } finally {
      person.dispose()
    }
  }
}
