import * as T from '../../vendor/three.module.js'
import { tau } from '../math.js'

export function paint(ctx,color,path){
  ctx.fillStyle=color
  ctx.fill(new Path2D(path))
}
export function dot(ctx,color,x,y,r){
  ctx.fillStyle=color
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
}
export function oval(ctx,color,x,y,rx,ry,angle=0){
  ctx.fillStyle=color
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,tau);ctx.fill()
}
export function stroke(ctx,color,width,path){
  ctx.lineCap=ctx.lineJoin='round'
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(new Path2D(path))
}
export function sky(ctx,w,h,...colors){
  const gradient=ctx.createLinearGradient(0,0,0,h)
  colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color))
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h)
}
export function copy(node){
  const next=node.clone()
  node.parent.add(next)
  return next
}

function texture(w,h){
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(w);canvas.height=Math.round(h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// 画布与活动图层共用左上角原点。图案只栅格化一次，逐帧只移动网格。
export function makePanel({group,mesh},parent,w,h,x,y,z,round=false){
  const map=texture(w*320,h*320)
  const screen=mesh(parent,round?new T.CircleGeometry(w/2,72):new T.PlaneGeometry(w,h),
    new T.MeshBasicMaterial({map,toneMapped:false}),x,y,z,false)
  const root=group(screen,-w/2,h/2,.002)
  root.scale.set(1/320,-1/320,1)
  let order=0
  function layer(width,height,px=width/2,py=height/2,owner=root){
    const node=group(owner)
    node.renderOrder=++order
    const map=texture(width*2,height*2)
    const ctx=map.image.getContext('2d')
    ctx.scale(2,2)
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
    mat.color=screen.material.color
    const part=mesh(node,new T.PlaneGeometry(width,height),mat,width/2-px,height/2-py,0,false)
    part.scale.y=-1
    return {node,ctx}
  }
  return {screen,ctx:map.image.getContext('2d'),group:()=>group(root),layer}
}
