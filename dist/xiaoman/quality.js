const MIN_RATIO = .75
const MAX_RATIO = 1.5
const WINDOW = 30

function finite(value, fallback){
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function rounded(value){
  return Math.round(value * 100) / 100
}

// 依据连续渲染耗时微调像素比，长时间运行时优先保持动作和交互稳定。
export function createQualityGovernor(maxRatio=1, initial=maxRatio){
  const ceiling=Math.min(MAX_RATIO,Math.max(.1,finite(maxRatio,1)))
  const floor=Math.min(MIN_RATIO,ceiling)
  let ratio=Math.min(ceiling,Math.max(floor,finite(initial,ceiling)))
  let average=0
  let samples=0
  let lastAdjustment=0

  function observe(milliseconds){
    const value=finite(milliseconds,0)
    if(value<=0)return false
    average=samples?average*.9+value*.1:value
    samples++
    if(samples<WINDOW||samples-lastAdjustment<WINDOW)return false
    const before=ratio
    if(average>18&&ratio>floor)ratio=Math.max(floor,rounded(ratio-.1))
    else if(average<8&&ratio<ceiling)ratio=Math.min(ceiling,rounded(ratio+.1))
    if(before===ratio)return false
    lastAdjustment=samples
    return true
  }

  function reset(next=ceiling){
    ratio=Math.min(ceiling,Math.max(floor,finite(next,ceiling)))
    average=0
    samples=0
    lastAdjustment=0
  }

  return {
    get ratio(){return ratio},
    get average(){return average},
    observe,
    reset
  }
}
