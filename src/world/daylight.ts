import * as T from 'three'
import type {Weather} from '../sim'
import type {light} from './light'
import type {Stage} from './lens'

type Lamps=Awaited<ReturnType<typeof light>>
const {smoothstep}=T.MathUtils
const honey=new T.Color(0xffcf91),noon=new T.Color(0xfff1d9),dusk=new T.Color(0xff9952)
const shower=new T.Color(0xc0d6ff)
const daylight=new T.Color(0xffe5c3),overcast=new T.Color(0xc6d3ed),blueHour=new T.Color(0x364666)

// The double frontage is on a corner. Light reaches further across the
// service counter in the morning, then sweeps onto the window tables. Keep
// the sun direction constant in shadow space between clock updates.
export function relight(l:Pick<Stage,'scene'|'config'>,lamps:Lamps,hour:number,weather:Weather,back=false){
  const {sun,sky}=lamps
  const day=smoothstep(Math.min(hour-4.65,20.1-hour),0,2.62)
  const high=Math.max(0,Math.sin((hour-6)*Math.PI/12))
  const rain=weather==='Rain',clouded=rain||weather==='Overcast'
  const clouds=rain?.075:clouded?.28:1
  const warm=hour>12?dusk:honey
  sun.intensity=(back?9.21:12.7)*day*clouds
  sun.color.copy(warm).lerp(noon,high).lerp(shower,clouded?.86:0)
  if(!back){
    sun.position.set(5,1.38+high*1.32,-3.48+(hour-7)*.638).multiplyScalar(3.8)
  }
  sky.color.copy(daylight).lerp(overcast,clouded?.94:weather==='Cold'?.53:.14).lerp(blueHour,1-day)
  sky.intensity=(back?.34:clouded?.77:.565)*(.39+.61*day)
  const {scene,config}=l
  config.cloud.value=clouded?1:0
  config.night.value=1-day
  config.rain.value=rain?1:0
  scene.environmentIntensity=(back?.48:clouded?.61:.662)*(.55+.45*day)
  const fog=scene.fog instanceof T.FogExp2?scene.fog:new T.FogExp2(0xffffff)
  fog.color.copy(clouded?overcast:daylight).lerp(blueHour,1-day)
  fog.density=back?.021:clouded?.018:.016
  scene.fog=fog
  if(scene.background instanceof T.Color)
    scene.background.copy(fog.color).multiplyScalar(.42+3.18*day)
}
