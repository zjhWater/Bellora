import test from 'node:test'
import assert from 'node:assert/strict'
import { createWork, normalizeMotion } from '../dist/xiaoman/actions/work.js'
import { V } from '../dist/xiaoman/math.js'

test('键鼠输入归一化会屏蔽未知动作和非有限数值',()=>{
  assert.deepEqual(normalizeMotion(null),{
    left:false,right:false,action:'',modifier:undefined,dx:0,dy:0,wheel:0,press:false,release:false
  })
  assert.deepEqual(normalizeMotion({
    left:1,right:true,action:'drop',modifier:'yes',dx:4,dy:-8,wheel:Infinity,press:1,release:true
  }),{
    left:false,right:true,action:'',modifier:undefined,dx:1,dy:-1,wheel:0,press:false,release:true
  })
  assert.deepEqual(normalizeMotion({
    left:true,action:'space',modifier:false,dx:-.4,dy:.7,wheel:-3,press:true,release:false
  }),{
    left:true,right:false,action:'space',modifier:false,dx:-.4,dy:.7,wheel:-1,press:true,release:false
  })
})

test('鼠标增量按比例累加并缓慢回中，停止跟随时松开按键与修饰键', () => {
  const buttons = Array.from({ length: 40 }, (_, i) => ({ position: V(i, 0, 0) }))
  const work = createWork({ buttons }, {})
  work.motion({ dx: 0.1, dy: -0.1 })
  assert.ok(work.input.aimX > 0.45 && work.input.aimX < 0.5, '小幅移动不应跳到右边缘')
  assert.ok(work.input.aimY < 0.5 && work.input.aimY > 0.45)
  for (let i = 0; i < 5; i++) work.motion({ dx: 0.1 })
  const moved = work.input.aimX
  assert.ok(moved > 0.45 + 0.09, '连续移动应累加位移')
  for (let i = 0; i < 90; i++) work.advance(1 / 30)
  assert.ok(Math.abs(work.input.aimX - 0.45) < 0.02, '停止移动后应回到默认鼠标位置')

  work.motion({ modifier: true, press: true, dx: 0.2 })
  assert.equal(work.input.down, true)
  work.release()
  assert.equal(work.input.down, false)
  assert.ok(work.input.paws.every(paw => !paw.hold && !paw.next))
})
