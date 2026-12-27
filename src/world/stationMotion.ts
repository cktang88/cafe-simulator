import * as T from 'three'
import {coffeeAnchors} from './barLayout'
import {registerPosition} from './places'
import {packingHeight,PackingMotion} from './packingMotion'
import {ColdMotion} from './coldMotion'
import {SetupMotion,jugAngle} from './setupMotion'
import {jugSize,pitcherBase} from './milkLevel'
import {barX,barY,teaX,teaY,teaZ,type ToolTask} from './servicePoints'

// Pitcher motion in the machine's frame. The same small rocking motion
// drives the visible steel jug, its milk surface and the operator's grip.
export const pitcherZ=.206
export const pitcherYaw=(x:number)=>x<0?Math.PI+.78:-.78
export const pitcherX=(x:number,t:number)=>x+.002*Math.cos(t*Math.PI*8)
export const pitcherRoll=(t:number)=>.025*Math.sin(t*Math.PI*8)

const {smoothstep}=T.MathUtils
const {cos,sin}=Math
export type Grip='rest'|'support'|'cup'|'handle'|'shot'|'point'|'wood'|'carry'|'clamp'
export class Palm{
  target=new T.Vector3()
  along=new T.Vector3()
  normal=new T.Vector3()
  grip:Grip='rest'
  constructor(readonly sign:number){}
  place(grip:Grip,x:number,y:number,z:number){
    this.grip=grip
    this.target.set(x,y,z)
    return this
  }
  // A gripped shaft should run across the palm, parallel to the
  // knuckle line. Project the fingers onto its perpendicular plane.
  shaft(x:number,y:number,z:number,ax:number,ay:number,az:number){
    this.normal.set(ax,ay,az).normalize()
    this.along.set(x,y,z).projectOnPlane(this.normal)
    this.normal.cross(this.along)
  }
  axes(x:number,y:number,z:number,nx:number,ny:number,nz:number){
    this.along.set(x,y,z)
    this.normal.set(nx,ny,nz)
  }
}

export class StationMotion{
  readonly left=new Palm(1)
  readonly right=new Palm(-1)
  readonly gaze=new T.Vector3()
  readonly pastry=new PackingMotion()
  readonly cold=new ColdMotion()
  readonly setup=new SetupMotion()
  private origin=new T.Vector3()
  private inverse=new T.Quaternion()
  private point=new T.Vector3()

  // Work in the worker's local frame, following the final few degrees
  // of the turn. Hands should stay on the fixed controls during a pivot.
  private local(x:number,y:number,z:number){
    return this.point.set(x,y,z).sub(this.origin).applyQuaternion(this.inverse)
  }
  private rest(hand:Palm,t:number){
    const s=hand.sign
    hand.place('rest',s*(.171+.008*cos(t)),1.166+.007*sin(t),.318)
      .axes(-.47*s,-.41,.81,-s,-.58,-.31)
  }

  lean=0
  lateral=0
  at(root:T.Group,task:ToolTask,t:number,time:number){
    this.origin.copy(root.position)
    this.inverse.copy(root.quaternion).invert()
    const {left,right,gaze}=this
    this.lean=.28
    this.lateral=0
    this.rest(left,time)
    this.rest(right,time+2)
    const {tool,level,lane}=task
    if(tool==='stage'&&task.setup){
      const {milk,target}=task.setup
      const {grip,cup,axis,pivot}=this.setup
      if(milk){
        this.setup.pour(t,milk)
        if(target){
          // Set out the row where the jugs will be measured. Keep the
          // bottle, its spout and the pouring hand over this pitcher.
          const shift=this.local(target.x,target.y,target.z).sub(cup)
          cup.add(shift)
          pivot.add(shift)
          grip.add(shift)
        }
        this.lean=.32
        const size=this.setup.size
        left.place('handle',cup.x+.061*size*cos(jugAngle),cup.y+.064*size,cup.z-.061*size*sin(jugAngle))
          .shaft(-.28,-.22,1,0,-1,0)
        right.place('shot',grip.x,grip.y,grip.z).shaft(.24,.25,1,axis.x,axis.y,axis.z)
        gaze.set(cup.x,cup.y+.12,cup.z)
      }else{
        this.setup.check(t,root.position.z<2,target?this.local(target.x,target.y,target.z):undefined)
        const set=smoothstep(t,.37,.867)
        this.lean=.165+.266*set
        left.place('cup',cup.x,cup.y+.079,cup.z).axes(-.24,-.26,1,-1,-.29,-.24)
        right.place('carry',grip.x,grip.y,grip.z).axes(.24,-axis.z,axis.y,axis.x,axis.y,axis.z)
        gaze.copy(pivot).lerp(cup,set)
        gaze.y+=set*.112
      }
    }else if(tool==='pack'&&task.pack){
      this.pastry.at(t,packingHeight(task.pack.base),task.pack.slot>=3)
      const {tray,food,jaws,shaft}=this.pastry
      this.lean=.321-.17*smoothstep(t,.22,.57)
      const grip=this.point.copy(jaws).addScaledVector(shaft,-.14)
      const curl=task.pack.slot>=3?.347*(1-smoothstep(t,.47,.684)):0
      right.place('clamp',grip.x,grip.y,grip.z)
        .axes(shaft.x,.025+shaft.y+curl,.37+shaft.z,shaft.z,-.18,-shaft.x)
      left.place('carry',tray.x+.057,tray.y,tray.z-.033)
        .axes(-.36,-.06,.87,.057,.96,.23)
      gaze.copy(food)
    }else if(tool==='grind'){
      const x=barX+coffeeAnchors(level).grinder
      // The fork bears the weight. Hold the wood behind the metal
      // ferrule and look at the mound forming under the chute.
      const p=this.local(x+.094,barY+.1166,.19)
      this.lean=level===1?.806:.712
      this.lateral=level===1?.32:.151
      left.place('wood',p.x,p.y,p.z).shaft(-.66,-.11,.75,.754,.008,.657)
      gaze.copy(this.local(x,barY+.14,.065))
    }else if(tool==='group'){
      const {group}=coffeeAnchors(level,lane)
      const x=barX+group,side=group>0?1:-1
      const filter=side<0?right:left,key=side<0?left:right
      const a=side*(group===0?.39:.25),r=.134*cos(.195)
      const p=this.local(x+side*.002+r*sin(a),barY+.265-.134*sin(.195),.16+r*cos(a))
      this.lateral=T.MathUtils.clamp(.41*p.x,-.22,.22)
      this.lean=level===1&&lane===1?.558:.49
      // Firm the handle, touch the illuminated key, then watch the
      // streams. A distant head can run unattended on a wide machine.
      if(Math.abs(p.x)<.4){
        filter.place('wood',p.x,p.y,p.z).shaft(-side*cos(a),.126,Math.abs(sin(a)),
          Math.abs(sin(a))*cos(.195),side*sin(.195),side*cos(a)*cos(.195))
        const lift=.062*smoothstep(t,.37,.78)
        const button=this.local(x-.0145,barY+.3775,.2101+lift)
        key.place('point',button.x,button.y-.71*lift,button.z)
          .axes(-key.sign*.29,.33,1,-key.sign*.32,-1,0)
      }
      gaze.copy(this.local(x,barY+.33-.182*smoothstep(t,.11,.59),.162))
    }else if(tool==='steam'){
      const side=lane?-1:1,x=coffeeAnchors(level).jug*side
      const jug=side>0?right:left,dial=side>0?left:right
      const yaw=pitcherYaw(x),a=pitcherRoll(t),dx=.061*cos(yaw)
      const size=task.steam?jugSize(task.steam.ml):1,base=task.steam?pitcherBase(task.steam,t):.084
      const p=this.local(barX+pitcherX(x,t)+size*(dx*cos(a)-.064*sin(a)),
        barY+base+size*(.064*cos(a)+dx*sin(a)),pitcherZ-size*.061*sin(yaw))
      this.lateral=T.MathUtils.clamp(.77*p.x,-.49,.49)
      this.lean=.488
      jug.place('handle',p.x,p.y,p.z).shaft(.35*side,-.12,1,-side*sin(a),side*cos(a),0)
      const valve=this.local(barX+x-side*.058,barY+.381,.219)
      const turn=.26*(smoothstep(t,0,.18)-smoothstep(t,.79,1))
      if(Math.abs(valve.x)<.39){
        dial.place('shot',valve.x,valve.y,valve.z+.004)
          .axes(-side*.43,.29,1,-side*(.66+turn),-.78,-.18)
      }
      gaze.copy(this.local(barX+x,barY+base+size*.1,pitcherZ))
    }else if(tool==='blend'){
      const x=teaX-.961,z=teaZ+.088
      this.lean=.531
      const lid=this.local(x-.002,teaY+.501,z-.013)
      right.place('support',lid.x,lid.y,lid.z)
        .axes(.24,.05,1,.11,-1,.08)
      const dial=this.local(x+.006,teaY+.102,z-.146)
      left.place('point',dial.x,dial.y,dial.z)
        .axes(-.43,-.33,1,-.51,-1,-.11)
      gaze.copy(this.local(x,teaY+.338,z-.069))
    }else if(tool==='till'){
      // Read a line, tap to confirm and move down one row on the
      // tilted display. The fingertip retracts between two taps.
      const a=-.42,b=-.32,[x,y,z]=registerPosition
      const u=.082-.031*smoothstep(t,.37,.53),v=.015-.041*smoothstep(t,.37,.53)
      const contact=smoothstep(t,.08,.28)*(1-smoothstep(t,.74,.9))
      const miss=.052*(1-contact)+.027*smoothstep(t,.3,.45)*(1-smoothstep(t,.45,.6))
      const d=.011+v*sin(b)+miss*cos(b)
      const tap=this.local(x+u*cos(a)+d*sin(a),y+.211+v*cos(b)-miss*sin(b),z-u*sin(a)+d*cos(a))
      this.lean=.568
      this.lateral=-.105
      right.place('point',tap.x,tap.y,tap.z).axes(.083,.015,1,.52,-1,-.28)
      gaze.copy(this.local(x,y+.222,z+.012))
    }else if(tool==='assemble'&&task.tap){
      // The upgraded rail has three buttons along each spout. Press
      // the leading preset, then withdraw and watch the metered fill.
      const x=teaX-(task.tap==='hot'?.242:.122)
      const retreat=.065*(1-smoothstep(t,0,.21))+.132*smoothstep(t,.49,.93)
      const button=this.local(x,teaY+.445+.36*retreat,teaZ+.187-retreat)
      this.lean=.783-.2*smoothstep(t,.57,.92)
      this.lateral=-.182
      right.place('point',button.x,button.y,button.z).axes(.074,-.129,1,.056,-1,-.129)
      gaze.copy(this.local(x,teaY+.424-.213*smoothstep(t,.17,.565),teaZ+.185))
    }else if(tool==='assemble'&&task.cup){
      const {x,y,z}=task.cup
      const p=this.local(x,y+.084,z)
      this.lean=.439
      this.lateral=T.MathUtils.clamp(.69*p.x,-.27,.27)
      left.place('cup',p.x,p.y,p.z).axes(-.24,-.26,1,-1,-.29,-.24)
      gaze.set(p.x,p.y+.038,p.z)
      p.y-=.084
      this.cold.at(p,t,task.ice??0)
      const {grip,axis}=this.cold
      if(task.ice)right.place('wood',grip.x,grip.y,grip.z)
        .shaft(.29,.15,1,-axis.x,-axis.y,-axis.z)
      else right.place('handle',grip.x,grip.y,grip.z)
        .shaft(1,.968,.71,axis.x,axis.y,axis.z)
    }else return false
    return true
  }
}
