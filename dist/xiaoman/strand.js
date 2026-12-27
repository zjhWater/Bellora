import * as T from '../vendor/three.module.js'
import { V } from './math.js'

// 从尾根向前平行移动截面。始终采用同一个参考方向，转身时纹理不会突然翻转。
// 缓冲区只在创建骨架时分配，逐帧更新不重建曲线或网格。
export function tailFrames(curve,n){
  const points=Array.from({length:n+1},()=>V())
  const normals=points.map(()=>V()),binormals=points.map(()=>V())
  const prev=V(),tangent=V(),rotation=new T.Quaternion()
  function update(){
    for(let i=0;i<=n;i++)curve.getPointAt(i/n,points[i])
    for(let i=0;i<=n;i++){
      tangent.subVectors(points[Math.min(n,i+1)],points[Math.max(0,i-1)]).normalize()
      if(i===0)normals[i].set(0,1,0).addScaledVector(tangent,-tangent.y).normalize()
      else normals[i].copy(normals[i-1]).applyQuaternion(rotation.setFromUnitVectors(prev,tangent))
      binormals[i].crossVectors(tangent,normals[i]).normalize()
      prev.copy(tangent)
    }
  }
  return {points,normals,binormals,update}
}
