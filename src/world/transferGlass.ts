import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {canPaint} from '../paint'
import {shade,shape,mat} from './build'
import {spin} from './barGeometry'
import {localReflections} from './barLight'

const {sin,cos}=Math

// Transfer glass. The column is in front of the counter's frozen glass
// pass, so this vessel carries its own thin highlight at the lip.
export function thinGlass(){
  const glass=localReflections(mat(0xd0dad7,.094,.049),'glass')
  const glaze=glass.onBeforeCompile
  glass.onBeforeCompile=(shader,renderer)=>{
    glaze.call(glass,shader,renderer)
    // A straight, thin tumbler has less reflected energy across the
    // middle than the thick molded standing glasses along the ice bin.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight*=.36;diffuseColor.a*=.59;\n#include <opaque_fragment>')
  }
  glass.customProgramCacheKey=()=>'bar-glass-beaker'
  glass.transparent=true
  glass.depthWrite=false
  glass.opacity=.139
  return glass
}

export function transferGlass(root:T.Group,height:number,lane:number,standing=true){
  // Slight tool marks on the glass, most visible as the overhead strip
  // refracts along the heavier foot and under the rolled edge.
  const r=.04,glass=thinGlass()
  const seed=4.43*lane
  const warp=(p:T.Vector3,a:number)=>{
    const d=1+.0023*cos(a*3+seed)+.0017*sin(a*6-seed+p.y*42)
    p.x*=d;p.z*=d
    if(p.y>height-.008)p.y+=.00047*sin(a*2+seed)+.00023*cos(a*5-seed)
  }
  const shell=shape(root,spin([[0,0],[r-.009,0],[r-.005,.0003],[r-.003,.0025],[r-.0027,.005],
    [r-.0025,.011],[r,height-.003],[r,height],[r-.002,height],[r-.002,height-.006],
    [r-.0047,.014],[r-.006,.009],[0,.009]],40,warp),glass)
  shell.renderOrder=6
  const thick=thinGlass()
  thick.opacity=.42
  const lip=spin([[r-.0006,height-.0019],[r+.00034,height-.0014],
    [r+.0002,height-.00019],[r-.00071,height+.00058],[r-.00153,height+.00045],
    [r-.0022,height-.0002],[r-.0022,height-.0015]],40,warp)
  // The thickened edges share one transparent draw after the liquid.
  const foot=spin([[.029,.0002],[.034,.0002],[.037,.0024],[.03743,.005],
    [.03621,.0067],[.0348,.0085],[.0324,.009],[.028,.009]],36,warp)
  const roll=shape(root,mergeGeometries([foot,lip]),thick)
  foot.dispose();lip.dispose()
  roll.name='Rolled rim'
  roll.renderOrder=7
  if(standing&&canPaint())shade(root,.0012,0,-.002,r*2.74,r*2.48,.44,.54)
}
