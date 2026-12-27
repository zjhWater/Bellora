import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeMotion } from '../dist/xiaoman/actions/work.js'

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
