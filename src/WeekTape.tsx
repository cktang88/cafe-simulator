import {useMemo,useState} from 'react'
import {money,type Game} from './sim'
import {weekly} from './sim/weekly'

export function WeekTape({game}:{game:Game}){
  const week=useMemo(()=>weekly(game),[game])
  const [day,select]=useState<number|null>(null)
  if(!week)return null
  const {profit,shifts,delta,zero,range,note}=week
  const active=day==null?week.weakest:shifts[day]
  const difference=delta===undefined?'':delta===0?'Even with last week':
    money(Math.abs(delta))+(delta>0?' up':' down')+' from last week'
  return <details className="reconcile week-tape">
    <summary>Week {week.week} profit <b className={profit<0?'issue':''}>{money(profit)}</b></summary>
    {difference&&<small>{difference}</small>}
    <div className="week-chart" role="group" aria-label="Daily trading profit">
      {shifts.map((l,i)=>{
        const height=Math.abs(l.profit)/range
        const start=l.profit>0?zero-height:zero
        return <button type="button" key={i}
          aria-label={l.name+' '+money(l.profit)} aria-pressed={active===l}
          onClick={()=>select(i)}>
          <span aria-hidden>
            <i className="week-zero" style={{top:zero*100+'%'}}/>
            <i className={l.profit<0?'week-loss':'week-gain'} style={{top:start*100+'%',height:height*100+'%'}}/>
          </span>
          {l.name.slice(0,2)}
        </button>
      })}
    </div>
    <div className="week-legend" aria-live="polite">
      <span>{active.name} · {active.served} served</span>
      <b className={active.profit<0?'issue':''}>{money(active.profit)}</b>
    </div>
    {note&&<p>{note}</p>}
  </details>
}
