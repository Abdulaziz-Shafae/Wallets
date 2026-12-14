import { defaults, limits, type Settings } from './model.ts'

export function gridMargins(s: Pick<Settings,'width'|'height'|'walletWidth'|'walletHeight'|'columns'|'rows'|'gapX'|'gapY'>) {
  const width=+(s.columns*s.walletWidth+(s.columns-1)*s.gapX).toFixed(8)
  const height=+(s.rows*s.walletHeight+(s.rows-1)*s.gapY).toFixed(8)
  return {x:(s.width-width)/2,y:(s.height-height)/2,fits:width<=s.width&&height<=s.height}
}

export function suggestArrangements(settings: Settings) {
  const s={...settings,gapX:defaults.gapX,gapY:defaults.gapY}
  const candidates=[]
  for(let columns=1;columns<=limits.columns[1];columns++) {
    for(let rows=1;rows<=limits.rows[1];rows++) {
      const margins=gridMargins({...s,columns,rows})
      if(margins.fits) candidates.push({
        columns,rows,count:columns*rows,
        imbalance:Math.abs(margins.x/s.width-margins.y/s.height),
      })
    }
  }
  if(!candidates.length)return []
  const maximum=Math.max(...candidates.map(item=>item.count))
  const used=new Set<number>()
  const result=[]
  for(const [label,target] of [['Maximum capacity',1],['Balanced arrangement',.8],['Spacious arrangement',.45]] as const) {
    const best=candidates.filter(item=>!used.has(item.count)).sort((a,b)=>
      Math.abs(a.count/maximum-target)-Math.abs(b.count/maximum-target)||a.imbalance-b.imbalance
    )[0]
    if(best){
      used.add(best.count)
      result.unshift({label,columns:best.columns,rows:best.rows})
    }
  }
  return result
}
