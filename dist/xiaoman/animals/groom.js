import * as T from '../../vendor/three.module.js'
import { V, ease } from '../math.js'

// 长度以头部坐标计。水獭的针毛伏贴，考拉和赤狐在耳后、颊侧留长绒。
const lengths={xiaoman:.082,calico:.079,shiba:.088,rabbit:.076,panda:.099,fox:.119,
  koala:.125,otter:.049,hamster:.094,deer:.061,penguin:.046}

// 根部按真实三角面面积取样。每一簇都固定在原始毛色和法线上，镜头转动时不重排。
function fibres(source,count,length,zone){
  const geo=source.geometry,{position,normal,uv,color}=geo.attributes
  const index=geo.index.array,full=geo.morphAttributes.position||[]
  const area=new Float32Array(index.length/3)
  const p=V(),a=V(),b=V(),n=V(),comb=V(),across=V(),delta=V(),dye=V()
  let sum=0
  for(let i=0;i<index.length;i+=3){
    p.fromBufferAttribute(position,index[i])
    a.fromBufferAttribute(position,index[i+1]).sub(p)
    b.fromBufferAttribute(position,index[i+2]).sub(p)
    sum+=a.cross(b).length()
    area[i/3]=sum
  }
  const pts=new Float32Array(count*9),normals=new Float32Array(count*9)
  const colors=new Float32Array(count*9),coords=new Float32Array(count*6)
  const puff=full.map(()=>new Float32Array(pts.length))
  let seed=1237+count
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  // 每个区域共用一次绘制，远景可以直接截取均匀分布的前一部分。
  for(let k=0;k<count;k++){
    const t=rand()*sum
    let lo=0,hi=area.length-1
    while(lo<hi){
      const mid=(lo+hi)>>>1
      if(area[mid]<t)lo=mid+1
      else hi=mid
    }
    const i=index[3*lo],j=index[3*lo+1],r=index[3*lo+2]
    const f=Math.sqrt(rand()),u=1-f,v=f*rand(),w=f-v
    const sample=(attr,target)=>target.fromBufferAttribute(attr,i).multiplyScalar(u)
      .addScaledVector(a.fromBufferAttribute(attr,j),v).addScaledVector(b.fromBufferAttribute(attr,r),w)
    sample(position,p)
    sample(normal,n).normalize()
    for(let m=0;m<full.length;m++){
      sample(full[m],delta).sub(p)
      for(let q=0;q<3;q++)delta.toArray(puff[m],k*9+3*q)
    }
    const x=uv.getX(i)*u+uv.getX(j)*v+uv.getX(r)*w,y=uv.getY(i)*u+uv.getY(j)*v+uv.getY(r)*w
    const cheek=ease(.43,.93,Math.abs(p.x))*ease(.46,-.12,p.y)
    let size=length*(.52+.73*rand()),lift=.43+.43*rand(),width=.004+.007*rand()
    if(zone==='ear'){
      // 内耳留出柔软的浅色皮肤，外周的长毛由耳根梳向耳尖。
      size*=.94-.81*ease(.68,.86,y)
      comb.set(p.x*2,.41+p.y,-.1)
      width*=.66
    }else if(zone==='face'){
      const short=ease(.44,.85,p.z)*(1-ease(.23,.55,Math.abs(p.y)))
      size*=(1-.8*short)*(1+.33*cheek)
      comb.set(1.13*p.x+.034*p.y,-.58-.26*p.y,-1.05-.47*p.y)
      lift*=1-.49*short
      width*=1-.56*short
    }else{
      size*=.63-.34*ease(.43,1,p.z)
      comb.set(p.x,-.76,-.78)
      width*=2.5
    }
    comb.addScaledVector(n,-n.dot(comb)).normalize()
    across.crossVectors(n,comb).normalize()
    const wave=.132*Math.sin(13*p.y+6*p.x-4*p.z)+.089*Math.sin(11*p.x+18*p.z)
    comb.addScaledVector(across,wave+.54*(rand()-.5)).normalize()
    across.crossVectors(n,comb).normalize()
    // 一端埋入底绒，另一端细到单点。两侧使用同一受光法线。
    p.addScaledVector(n,-size*.067)
    a.copy(p).addScaledVector(across,-width*.5).toArray(pts,k*9)
    a.copy(p).addScaledVector(across,width*.5).toArray(pts,k*9+3)
    a.copy(p).addScaledVector(comb,size).addScaledVector(n,size*lift).toArray(pts,k*9+6)
    n.addScaledVector(across,.23*(rand()-.5)).addScaledVector(comb,.083).normalize()
    if(color)sample(color,dye)
    else dye.setScalar(1)
    const shade=.66+.66*rand()
    for(let q=0;q<3;q++){
      const offset=k*3+q
      n.toArray(normals,offset*3)
      a.copy(dye).multiplyScalar(shade*(q===2?1.43:.72)).toArray(colors,offset*3)
      coords[offset*2]=x;coords[offset*2+1]=y
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pts,3))
  g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.setAttribute('uv',new T.BufferAttribute(coords,2))
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  if(full.length){
    g.morphTargetsRelative=true
    g.morphAttributes.position=puff.map(data=>new T.BufferAttribute(data,3))
  }
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:source.material.map,
    color:source.material.color,side:T.DoubleSide,roughness:.94})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  const fluff=new T.Mesh(g,mat)
  if(full.length)fluff.morphTargetInfluences=source.morphTargetInfluences
  fluff.receiveShadow=true
  fluff.raycast=()=>{}
  source.add(fluff)
  return fluff
}

export function groom(desk,id,skull,ears,muzzles){
  const {renderer}=desk
  if(!renderer.isWebGLRenderer)return
  const length=lengths[id]
  const layers=[fibres(skull,66000,length,'face')]
  for(const shell of ears)layers.push(fibres(shell,id==='rabbit'?9800:6600,length*.69,'ear'))
  for(const muzzle of muzzles)layers.push(fibres(muzzle,2850,.181,'snout'))
  return ()=>{
    const ratio=renderer.domElement.height<450?.36:1
    for(const {geometry:g} of layers)g.setDrawRange(0,3*Math.round(g.attributes.position.count/3*ratio))
  }
}
