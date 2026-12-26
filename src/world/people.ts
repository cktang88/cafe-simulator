import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {dispose as disposeAttachments} from './build'

export type Role = 'guest' | 'staff' | 'seated'
export interface Person {
  root: T.Group
  update(dt: number, walking: boolean, talking: boolean): void
  dispose(): void
}

// All 21 rigs use the Rocketbox hierarchy. Motion curves are shared within
// each set of proportions. See docs/people.md for the conversion and license.
const rigs = { guest: 'ffffmmmmffmmfmfm', staff: 'ffmfm' }
const path = (key: string) => (import.meta.env?.BASE_URL ?? 'public/') + 'people/' + key + '.glb'
const loader = new GLTFLoader()
const motions = new Map<string, Promise<Map<string, T.AnimationClip>>>()
type Entry = { ready: Promise<T.Group>, users: number }
const models = new Map<string, Entry>()

function motionSet(rig: string) {
  const ready = motions.get(rig)
  if (ready) return ready
  const clips = loader.loadAsync(path('motions-' + rig))
    .then(file => new Map(file.animations.map(clip => [clip.name, clip])))
    .catch(error => { motions.delete(rig); throw error })
  motions.set(rig, clips)
  return clips
}

function materialOf(mesh: T.SkinnedMesh) {
  return mesh.material as T.MeshStandardMaterial
}

function skinned(object: T.Object3D): object is T.SkinnedMesh {
  return 'isSkinnedMesh' in object
}

// A highlight may cover a whole pupil once the eye is only a few pixels
// across. Filter the two window reflections and conserve their energy as
// the projected footprint of a pixel grows. The upper lid shades the iris.
function cornea(mat: T.MeshStandardMaterial) {
  mat.roughness = .285
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = reflect(-normalize(vViewPosition), normal);
      vec2 windowUV = r.xy - vec2(.36, .31);
      float spread = length(fwidth(r.xy));
      float radius = .13 + .3 * min(.65, spread);
      float glint = 1. - smoothstep(.018, radius, length(windowUV));
      vec2 fillUV = r.xy - vec2(-.47, .22);
      glint += .24 * (1. - smoothstep(.01, .8 * radius, length(fillUV)));
      float cover = .035 / (.035 + spread * spread);
      float lid = .87 - .32 * smoothstep(-.16, .34, normal.y);
      vec3 wet = totalSpecular * (.24 + .46 * cover);
      outgoingLight = max(vec3(0.), outgoingLight - totalSpecular) * lid
        + wet / (1. + wet * 2.4)
        + glint * cover * smoothstep(.4, .73, r.z) * vec3(1.1, 1.04, .98);
      #include <opaque_fragment>
    `)
  }
}

// The original game models share scalp, eyebrows and facial skin on a
// texture. Keep the scalp matte, retaining the painted strands. Approximate
// the wider red scattering lobe of skin with a wrapped direct-light term.
// This reuses the shadowed incident lights and adds no screen-space pass.
function complexion(mat: T.MeshStandardMaterial) {
  mat.normalScale.multiplyScalar(.77)
  mat.onBeforeCompile = shader => {
    const physical = T.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
      `
      float cosTheta = dot(geometryNormal, directLight.direction);
      vec3 scatter = vec3(.40, .19, .105);
      vec3 wrapped = max(vec3(0.), (cosTheta + scatter) / (1. + scatter));
      vec3 softLight = directLight.color * max(vec3(0.), wrapped - max(0., cosTheta));
      reflectedLight.directDiffuse += (irradiance + softLight * faceSkin * .74)
        * diffuseBRDF * (1. - F);
      `
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', 'float faceSkin;\n' + physical)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec3 albedo = diffuseColor.rgb;
        float warmth = (albedo.r - albedo.g) / max(albedo.r, .02);
        faceSkin = smoothstep(.14, .37, warmth) * smoothstep(.018, .093, albedo.r)
                    * smoothstep(.09, .27, albedo.g / max(albedo.r, .02));
        // The color maps already include warm bounce. Leave room for the
        // actual timber, lamps and afternoon sun to tint the skin in-game.
        diffuseColor.rgb *= mix(vec3(1.), vec3(.91, .994, 1.16), faceSkin);
        roughnessFactor = mix(.86, clamp(roughnessFactor, .456, .67), faceSkin);
      `)
      .replace('#include <opaque_fragment>', `
        vec3 skin = max(outgoingLight - totalSpecular, vec3(0.));
        float brightness = dot(skin, vec3(.299,.587,.114));
        // Broaden and compress small highlights on curved cheeks and hands.
        vec3 soft = mix(skin, vec3(brightness), .12)
          / (1. + .29 * smoothstep(.24, 1.1, brightness))
          + totalSpecular / (1. + 1.9 * totalSpecular);
        outgoingLight = mix(outgoingLight, soft, faceSkin);
        #include <opaque_fragment>
      `)
  }
}

function prepare(scene: T.Group) {
  scene.traverse(mesh => {
    if (!skinned(mesh)) return
    mesh.userData.shared = true
    mesh.castShadow = mesh.receiveShadow = true
    // Pose-independent bounds keep sitting and reaching hands from clipping.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.25)
    const mat = materialOf(mesh)
    if (mat.map) mat.map.anisotropy = 4
    if (mat.name === 'head' || mat.name === 'body') complexion(mat)
    if (mat.name === 'eyes') cornea(mat)
    if (mat.name === 'opacity') {
      mat.roughness = .92
      mat.alphaTest = .22
      mat.alphaToCoverage = true
      mat.forceSinglePass = true
    }
    if (mat.name === 'glasses') {
      mat.depthWrite = false
      mesh.castShadow = false
    }
  })
  return scene
}

function acquire(key: string) {
  let model = models.get(key)
  if (!model) {
    const ready = loader.loadAsync(path(key)).then(file => prepare(file.scene)).catch(error => {
      // A later request should retry a transient fetch failure.
      if (models.get(key) === model) models.delete(key)
      throw error
    })
    model = {ready, users: 0}
  }
  model.users++
  models.delete(key)
  models.set(key, model)
  return model
}

// Keep the last few visitors warm without pinning every WebGL texture for
// the lifetime of the tab. Models in use by others are never evicted.
function release(model: Entry) {
  model.users--
  for (const [name, entry] of models) {
    if (models.size <= 5) break
    if (entry.users) continue
    models.delete(name)
    void entry.ready.then(scene => {
      const textures = new Set<T.Texture>()
      scene.traverse(o => {
        if (!skinned(o)) return
        const mat = materialOf(o)
        for (const item of Object.values(mat)) if (item?.isTexture) textures.add(item)
        o.geometry.dispose()
        mat.dispose()
        o.skeleton.dispose()
      })
      for (const map of textures) {
        map.dispose()
        const bitmap = map.image as ImageBitmap | undefined
        bitmap?.close?.()
      }
    }, () => {})
  }
}

export async function makePerson(id: number, role: Role): Promise<Person> {
  const family = role === 'staff' ? 'staff' : 'guest'
  const index = Math.abs(Math.trunc(id)) % rigs[family].length
  const rig = rigs[family][index]
  const key = family + index
  const model = acquire(key)
  const [source, clips] = await Promise.all([model.ready, motionSet(rig)]).catch(error => {
    release(model)
    throw error
  })
  const root = new T.Group()
  root.name = 'person-' + key
  root.userData.rig = rig
  root.userData.patience = 1
  root.userData.ready = false
  root.userData.seated = role==='seated' ? 1 : 0
  root.userData.stride = 1
  const actor = clone(source) as T.Group
  root.add(actor)
  // The GLB primitives have identical bind matrices and joint indices.
  // Use a single bone texture for the person's eyes, hair, skin and clothes.
  const skin = actor.getObjectByName('actor_body') as T.SkinnedMesh
  actor.traverse(o => {
    if (skinned(o)) o.skeleton = skin.skeleton
  })
  const face = actor.getObjectByName('actor_head') as T.SkinnedMesh
  const shape = face.morphTargetInfluences!
  const morph = face.morphTargetDictionary!
  const eyes = [actor.getObjectByName('LEye')!, actor.getObjectByName('REye')!]
  const eyeRest = eyes.map(o => o.quaternion.clone())
  const mixer = new T.AnimationMixer(actor)
  const seed = (Math.sin(1.73 + index * 5.187) + 1) / 2
  const seatClip = ['sit', 'seated', 'listen'][index % 3]
  const base = role === 'seated' ? seatClip
    : role === 'staff' ? ['work', 'prepare'][index % 2]
    : index % 3 === 0 ? 'breath' : 'idle'
  const motion = (name: string) => {
    const clip = clips.get(name)!
    const action = mixer.clipAction(clip)
    action.time = name === 'walk' ? 0 : clip.duration * seed
    return action
  }
  const rest = motion(base).play()
  // Blend directly into the seated capture on the same skeleton. The
  // fixed 'seated' portrait role still starts in its final seated pose.
  const sit = role === 'guest' ? motion(seatClip) : undefined
  const walk = motion('walk')
  const chat = motion('talk')
  const head = actor.getObjectByName('Head')!
  const chain: T.Object3D[] = []
  for (let bone = head.parent; bone && bone !== actor; bone = bone.parent) chain.unshift(bone)
  const restHead = head.getWorldQuaternion(new T.Quaternion())
  const look = new T.Quaternion(), neckInverse = new T.Quaternion()
  const target = new T.Euler()
  const eyeTurn = new T.Quaternion()
  const yaw = new T.Vector3(0, 1, 0)
  const lidInterval = 3.2 + 1.4 * seed
  let age = 0, speech = 0, step = 0, welcome = 1, done = false

  function blend(action: T.AnimationAction, weight: number) {
    if (weight < .001) {
      if (action.isRunning()) action.stop()
      return
    }
    if (!action.isRunning()) action.play()
    action.setEffectiveWeight(weight)
  }

  function update(dt: number, walking: boolean, talking: boolean) {
    if (done) return
    age += dt
    step = T.MathUtils.damp(step, walking && role !== 'seated' ? 1 : 0, 14, dt)
    speech = T.MathUtils.damp(speech, talking ? 1 : 0, 10, dt)
    const gesture = role === 'guest' ? speech * (1 - step) : 0
    const standing = sit ? 1-T.MathUtils.clamp(root.userData.seated,0,1) : 1
    if (sit) blend(sit,1-standing)
    walk.setEffectiveTimeScale(T.MathUtils.clamp(root.userData.stride,.55,1.52))
    blend(rest, Math.max(0, 1 - step - gesture)*standing)
    blend(walk, step*standing)
    blend(chat, gesture*standing)
    mixer.update(dt)
    const time = age + seed * 9
    const blink = Math.max(0, 1 - Math.abs(((time + .19 * Math.sin(time * 1.1)) % lidInterval) - 1.5) / .105)
    shape[morph.blink] = Math.sin(blink * Math.PI / 2)
    const mood = root.userData.ready ? 1 : T.MathUtils.smoothstep(root.userData.patience, .07, .73)
    welcome = T.MathUtils.damp(welcome, mood, 5, dt)
    const smile = root.userData.ready ? .98 : (.47 + .16 * seed + .09 * Math.cos(time * .82))
    const warmth = welcome * smile * (1 - .65 * speech)
    shape[morph.smile] = .11 + .57 * welcome + .06 * Math.sin(time * .76)
    shape[morph.bigSmile] = warmth
    shape[morph.cheeks] = warmth * .48
    shape[morph.cheek] = .09 + .065 * Math.cos(time * .8)
    shape[morph.squint] = (.19 + .07 * (1 - welcome)) * (1 - shape[morph.blink])
    shape[morph.brow] = .06 + (1 - welcome) * .2 + speech * (.12 + .06 * Math.sin(time * 4))
    shape[morph.aa] = speech * .47 * Math.max(0, Math.sin(time * 15.1))
    shape[morph.ee] = speech * .37 * Math.max(0, -Math.sin(time * 15.1)) + warmth * .23
    shape[morph.oh] = speech * .22 * Math.max(0, Math.cos(time * 8))
    // Blend out broad head turns at the point of sale. Work and table
    // motions keep their full recorded range.
    if (role === 'guest') {
      neckInverse.identity()
      for (const bone of chain) neckInverse.multiply(bone.quaternion)
      neckInverse.invert()
      target.set((rig === 'm' ? .051 : -.006) + .013 * Math.sin(time * 1.6),
        .041 * Math.sin(.74 * time), .014 * Math.cos(.86 * time), 'YXZ')
      look.setFromEuler(target).multiply(restHead).premultiply(neckInverse)
      head.quaternion.slerp(look, (.79 + .08 * speech) * (1 - step)*standing)
    }
    eyeTurn.setFromAxisAngle(yaw, .026 * Math.tanh(5 * Math.sin(time * 1.34)))
    for (let i = 0; i < 2; i++) eyes[i].quaternion.copy(eyeRest[i]).multiply(eyeTurn)
  }

  update(0, false, false)
  root.updateMatrixWorld(true)
  return {
    root, update,
    dispose() {
      if (done) return
      done = true
      // Reclaim this visitor’s contact shadow, preserving shared models and maps.
      disposeAttachments(root)
      mixer.stopAllAction()
      mixer.uncacheRoot(actor)
      skin.skeleton.dispose()
      release(model)
    }
  }
}
