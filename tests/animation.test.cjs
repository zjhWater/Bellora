const test = require('node:test')
const assert = require('node:assert/strict')
const { animationRules: rules, createSittingClock } = require('../dist/xiaoman/rules.js')

test('忽略提醒后继续累计久坐，确认起身、离座和跨日才重新计算', () => {
  const clock = createSittingClock()
  const minute = 60000
  const state = {
    settings: { interval: 30 },
    runtime: { pcOn: true, away: false, nextDueAt: 30 * minute },
    day: { dayKey: '2026-3-10', workedMs: 0, standAcks: 0 }
  }
  assert.equal(clock(state, 0), 0)
  state.runtime.nextDueAt = 72 * minute
  state.day.workedMs = 45 * minute
  assert.equal(rules.slump(clock(state, 45 * minute), 30 * minute), '1')
  // 睡眠或休眠不会增加后端累计时长。
  assert.equal(clock(state, 75 * minute), 45 * minute)
  state.day.standAcks++
  assert.equal(clock(state, 75 * minute), 0)
  state.day.workedMs += minute
  assert.equal(clock(state, 76 * minute), minute)
  state.runtime.away = true
  assert.equal(clock(state, 76 * minute), 0)
  state.runtime.away = false
  state.day.workedMs += minute
  assert.equal(clock(state, 80 * minute), minute)
  state.day = { dayKey: '2026-3-11', workedMs: 0, standAcks: 0 }
  assert.equal(clock(state, 1440 * minute), 0)
})

test('两次快照跨过四秒的揉眼窗口时，动作仍会触发一次', () => {
  const interval = 30 * 60000
  const start = 2 * interval
  assert.equal(rules.slump(start + 8000, interval, start - 7000), 'rub')
  assert.equal(rules.slump(start + 23000, interval, start + 8000), '2')
})
test('久坐超过 1.5 倍提醒间隔才开始松懈', () => {
  const interval = 30 * 60000
  assert.equal(rules.slump(0, interval), '0')
  assert.equal(rules.slump(interval, interval), '0')
  assert.equal(rules.slump(interval * 1.5 - 1, interval), '0')
  assert.equal(rules.slump(interval * 1.5, interval), '1')
  assert.equal(rules.slump(interval * 2 - 1, interval), '1')
})

test('久坐下沉并周期性揉眼，不持续动作', () => {
  const interval = 30 * 60000
  assert.equal(rules.slump(interval * 2, interval), 'rub')
  assert.equal(rules.slump(interval * 2 + 3999, interval), 'rub')
  assert.equal(rules.slump(interval * 2 + 4000, interval), '2')
  assert.equal(rules.slump(interval * 2 + 44999, interval), '2')
  assert.equal(rules.slump(interval * 2 + 45000, interval), 'rub')
})

test('非整周期的提醒间隔也从两倍间隔开始揉眼', () => {
  const interval = 5 * 60000
  assert.equal(rules.slump(2 * interval, interval), 'rub')
  assert.equal(rules.slump(2 * interval + 4000, interval), '2')
  assert.equal(rules.slump(2 * interval + 45000, interval), 'rub')
})

test('本地时间 19 点至次日 7 点使用夜间微调', () => {
  for (const hour of [19, 23, 0, 6]) assert.equal(rules.night(hour), true)
  for (const hour of [7, 12, 18]) assert.equal(rules.night(hour), false)
})

test('随机小动作间隔在 3–8 分钟且每次重新抽样', () => {
  assert.equal(rules.gestureDelay(() => 0), 180000)
  assert.equal(rules.gestureDelay(() => 0.5), 330000)
  assert.equal(rules.gestureDelay(() => 0.999999999), 480000)
  const values = [0.1, 0.8, 0.4].map(value => rules.gestureDelay(() => value))
  assert.equal(new Set(values).size, 3)
  for (const value of values) assert.ok(value >= 180000 && value <= 480000)
})
