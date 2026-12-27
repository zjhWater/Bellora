import test from 'node:test'
import assert from 'node:assert/strict'
import { createQualityGovernor } from '../dist/xiaoman/quality.js'

test('渲染质量根据连续耗时降档，并在恢复后逐步升档',()=>{
  const governor=createQualityGovernor(1.5,1.5)
  assert.equal(governor.observe(Infinity),false)
  for(let i=0;i<30;i++)governor.observe(24)
  assert.equal(governor.ratio,1.4)
  for(let i=0;i<240;i++)governor.observe(24)
  assert.equal(governor.ratio,.75)
  governor.reset(1)
  for(let i=0;i<30;i++)governor.observe(4)
  assert.equal(governor.ratio,1.1)
  assert.ok(governor.average<8)
})

test('极低像素比不会被质量调度器继续降到无效值',()=>{
  const governor=createQualityGovernor(.5,.1)
  assert.equal(governor.ratio,.5)
  for(let i=0;i<120;i++)governor.observe(40)
  assert.equal(governor.ratio,.5)
})
