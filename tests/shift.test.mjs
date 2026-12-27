import test from 'node:test'
import assert from 'node:assert/strict'
import { createScene } from '../dist/xiaoman/scene.js'
import { createModel } from '../dist/xiaoman/model.js'
import { createWork } from '../dist/xiaoman/actions/work.js'
import { createTravel } from '../dist/xiaoman/actions/travel.js'
import { shiftPose, shiftFrame, startDuration, stopDuration } from '../dist/xiaoman/actions/shift.js'
import { V } from '../dist/xiaoman/math.js'

test('键鼠跟随优先完成拖动，松开后返回键盘，关闭跟随时清除待执行动作', () => {
  const buttons = Array.from({ length: 40 }, (_, i) => ({ position: V(i, 0, 0) }))
  const work = createWork({ buttons }, {})
  const advance = frames => {
    for (let i = 0; i < frames; i++) work.advance(1 / 30)
  }
  work.motion({ dx: 1, dy: -1, press: true })
  advance(12)
  assert.equal(work.input.phase, 1)
  assert.equal(work.input.down, true)
  assert.ok(work.input.x > .5 && work.input.y < .5)
  work.motion({ left: true, right: true })
  advance(4)
  assert.equal(work.input.phase, 1)
  work.motion({ release: true })
  work.motion({ action: 'enter' })
  advance(10)
  assert.equal(work.input.phase, 0)
  assert.equal(work.input.paws[0].index, 20)
  work.motion({ modifier: true, press: true })
  work.reset()
  assert.equal(work.input.down, false)
  assert.ok(work.input.paws.every(paw => !paw.hold && !paw.next))
})

test('上下班全程定长，爪尖压到电源键，抬爪时避开键盘和鼠标', t => {
  // 使用实际模型和网格，在 Node 中跳过纹理绘制和 GPU 初始化。
  const ctx = new Proxy({ createImageData: () => ({ data: [] }) }, {
    get: (obj, key) => obj[key] || (() => ctx)
  })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  globalThis.Path2D = class {}
  t.after(() => { delete globalThis.document; delete globalThis.Path2D })
  const desk = createScene(null, {})
  const model = createModel(desk)
  const work = createWork(desk, model)
  const travel = createTravel(desk, model)
  const at = obj => obj.getWorldPosition(V())
  const arms = [model.nearArm, model.farArm]
  const sleeves = []
  for (const arm of arms) arm.shoulder.traverse(m => { if (m.geometry) sleeves.push(m) })
  const point = V()
  for (const starting of [true, false]) {
    travel.resetTravel()
    let pressed = false
    for (let i = 0; i <= (starting ? startDuration : stopDuration)*30; i++) {
      const time = i/30, pose = shiftFrame(starting, time)
      const { right, left } = work.livePose(time, 0, false)
      desk.setPower(pose.light, 1, pose.press || 0)
      if (pose.trip) travel.travelPose(right, left, pose.trip, pose.time, pose.wave, pose.beat)
      else shiftPose(desk, model, pose, time, right, left)
      desk.chair.updateMatrixWorld(true)
      const check = (a,b,length) => assert.ok(Math.abs(at(a).distanceTo(at(b))-length)<1e-6, '骨长异常 ' + time)
      for (const arm of arms) {
        check(arm.frame, arm.elbow, .36)
        check(arm.elbow, arm.wrist, .274)
      }
      for (const leg of model.legs) {
        check(leg.thigh, leg.knee, .354)
        check(leg.knee, leg.ankle, .308)
      }
      if (pose.press === 1) {
        const touch = model.touch
        const tip = at(model.nearArm.wrist).add(V(-touch.x,touch.y,touch.z))
        assert.ok(tip.distanceTo(desk.switchCap.localToWorld(V(0,.052,0))) < .001)
        pressed = true
      }
      // 世界坐标下检查袖口和前爪，避免穿进最接近的桌面器件。
      for (const m of sleeves) {
        const vertices = m.geometry.attributes.position
        for (let k=0; k<vertices.count; k++) {
          const {x,y,z} = point.fromBufferAttribute(vertices,k).applyMatrix4(m.matrixWorld)
          if (z < .837 || z > 3.27 || Math.abs(x) > 1.58) continue
          let top = desk.top
          if (x > -.71 && x < .78 && z < 1.26) top += .142
          if (x > -1.17 && x < -.82 && z < 1.21) top += .197
          if (Math.hypot(x-desk.powerKey.position.x,z-desk.powerKey.position.z)<.105) {
            top += desk.switchCap.position.y + .052
          }
          if (y < top-.001) assert.fail('前爪或袖口碰到桌面器件 ' + time)
        }
      }
    }
    assert.ok(pressed)
  }
})
