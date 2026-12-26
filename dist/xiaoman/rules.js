// 时间单位为毫秒，随机源由调用者传入，便于重现动作的边界时刻。
export const animationRules = {
  slump(elapsed, interval, previous = elapsed) {
    if (elapsed < interval * 1.5) return '0'
    if (elapsed < interval * 2) return '1'
    // 后端约每 15 秒推送一次，可能跳过整段四秒动作。
    const age = elapsed - interval * 2
    const latest = elapsed - age % 45000
    return elapsed - latest < 4000 || previous < latest ? 'rub' : '2'
  },
  night(hour) {
    return hour >= 19 || hour < 7
  },
  gestureDelay(random = Math.random) {
    return 180000 + Math.floor(random() * 300001)
  }
}

// 只用累计在座时间推进姿态。自动重排提醒期限不代表用户起身。
export function createSittingClock() {
  let date, acknowledgements, baseline
  return function ({ day, runtime, settings }, now) {
    if (date !== day.dayKey) {
      // 重启时没有上一帧，按现有期限估算，最多计入当天已记录的工时。
      const due = runtime.nextDueAt
      const elapsed = due ? Math.max(0, now - due + settings.interval * 60000) : 0
      baseline = Math.max(0, day.workedMs - elapsed)
    } else if (acknowledgements !== day.standAcks) {
      baseline = day.workedMs
    }
    if (!runtime.pcOn || runtime.away) baseline = day.workedMs
    date = day.dayKey
    acknowledgements = day.standAcks
    return Math.max(0, day.workedMs - baseline)
  }
}
