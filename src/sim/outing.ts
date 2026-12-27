import {preferenceRoll} from './common'
import type {Game,Product,Visit} from './types'

// A familiar face needn't be on the same errand every day. A weeknight
// commuter can come back for a leisurely weekend coffee with someone else.
// Decide who set out together *before* looking at recipes or quantities.
export function outing(g:Game,name:string,last:Visit,usual:Visit){
  const role=usual.persona
  if(!role||!usual.party||usual.takeaway===undefined)return
  const roll=(n:number)=>preferenceRoll(name,7300+g.day*37+n)
  const weekend=(g.day-1)%7>=5
  const working=!weekend&&g.time<600
  const officeHours=!weekend&&g.time>=420&&g.time<960
  const choose=roll(1)
  function errand(role:string){
    // Older saves had no separate record of the original conversation.
    if(last.topic!==undefined&&!last.topicAs&&last.persona)return last.persona
    const r=roll(0)
    switch(role){
      case 'Office run':
        if(r<(officeHours?.14:.69))return working?'Commuter':choose<.3?'Family':'Neighbor'
        break
      case 'Commuter':
        if(r<(working?.06:weekend?.65:.45))return working?'Office run':choose<.24?'Foodie':choose<.52?'Family':'Neighbor'
        break
      case 'Family':
        if(r<(working?.41:.18))return working?'Commuter':'Neighbor'
        break
      case 'Shift worker': case 'Freelancer': case 'Student':
        if(r<(weekend?.19:.11))return choose<.25?'Foodie':'Neighbor'
        break
      case 'Cyclist':
        if(r<(g.weather==='Rain'?.58:.13))return 'Neighbor'
        break
      case 'Neighbor':
        if(r<(working?.29:.17))return working?'Commuter':choose<.4?'Family':'Foodie'
        break
      case 'Visitor':
        if(r<.45)return choose<.7?'Foodie':'Neighbor'
        break
      case 'Foodie':
        if(r<.16)return 'Neighbor'
    }
    return role
  }
  const today=last.day===g.day?role:errand(role)
  const switched=today!==role
  const quick=today==='Commuter'||today==='Shift worker'
  const team=today==='Office run'||today==='Family'
  let party=usual.party
  let seat=usual.wantsSeat??!usual.takeaway
  if(switched){
    party=team?(roll(2)<.6?2:3):quick||roll(2)>.19?1:2
    seat=today!=='Office run'&&!quick&&roll(7)<(today==='Family'?.8:.59)
  }else if(last.day!==g.day){
    if(roll(3)<(team?.25:quick?.08:.15)){
      party=team?(party===2?3:2):party===1?2:1
    }
    if(roll(7)<(quick||today==='Office run'?.055:.14))seat=!seat
  }
  const changeWeather=g.weather==='Heat'&&usual.temp==='hot'||(g.weather==='Cold'||g.weather==='Rain')&&usual.temp==='iced'
  const switchTemp=changeWeather&&roll(6)<.38
  const adjust=roll(4)
  function request(p:Product,preferred:string|null){
    // These changes never relax a milk or caffeine request. If a guest
    // wants a second shot, a slower day can be a reason to skip it.
    if(p.id!==usual.favorite||last.day===g.day||preferred===null||
        preferred==='Oat milk'||preferred==='Decaf')return preferred
    if(preferred&&adjust<(preferred==='Extra shot'&&g.time>=840?.37:.15))return ''
    if(!preferred&&adjust<(switched?.27:.11)){
      if(p.temp==='iced')return 'Light ice'
      if(p.ingredients.syrup)return 'Half sweet'
      if(p.temp==='hot'&&p.ingredients.milk&&g.weather!=='Heat')return 'Extra hot'
    }
    return preferred
  }
  return {role:today,party,seat,switched,switchTemp,request}
}
