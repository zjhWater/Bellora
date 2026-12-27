import * as T from '../vendor/three.module.js'
import { tau } from './math.js'

// 用经纬度画脸，以鼻梁为零度。毛流和花纹只在建模时绘制一次。
function paint(width,height,draw){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  draw(ctx)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function wash(ctx,y0,y1,...colors){
  const g=ctx.createLinearGradient(0,y0,0,y1)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  return g
}

function oval(ctx,color,x,y,w,h,angle=0){
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.ellipse(x,y,w,h,angle,0,tau)
  ctx.fill()
}

// 用固定种子的短笔触打散平涂，避免转动或重启时绒毛闪烁。
function fluff(ctx,w,h,tail=false){
  let seed=1201
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<w*h*.0032;i++){
    const x=rand()*w,y=rand()*h
    const a=tail ? 1.57 : Math.atan2(y-h*.22,(x-w/2)*.68)
    oval(ctx,i%2?'#fff5d614':'#39112111',x,y,1.4+rand()*4,.4+rand()*.9,a+(rand()-.5)*.52)
  }
}

export function faceTexture(){
  const map=paint(1440,720,ctx=>{
    ctx.fillStyle=wash(ctx,0,720,'#91583e','#b78061','#99644f','#663d36')
    ctx.fillRect(0,0,1440,720)
    ctx.save()
    ctx.translate(720,360)
    ctx.scale(4,4)
    function fill(color,path){
      ctx.fillStyle=color
      ctx.fill(new Path2D(path))
    }
    for(const side of [-1,1]){
      ctx.save()
      ctx.scale(side,1)
      // 额头的两撮浅毛、奶油色眉弓和上翘的颊毛。
      fill('#85483260','M 3 -85 Q 2 -55 7 -39 Q 12 -53 15 -51 Q 12 -45 12 -40 Q 25 -55 22 -76 Z')
      fill(wash(ctx,-26,56,'#ffdfb0','#fff2d7','#ffebcc','#d99c71'),
        'M -1 -8 C 11 -7 12 -27 30 -27 C 50 -27 57 -5 81 -12 Q 80 -9 76 -7 Q 88 -8 92 -12 Q 90 -4 83 2 L 90 0 Q 88 8 77 12 L 81 13 C 61 32 34 55 -1 60 Z')
      // 眼罩在鼻梁处收紧，眼角的毛尖拉向耳根。
      fill(wash(ctx,-16,22,'#694538','#382731','#51313a','#82493c'),
        'M -1 1 C 9 2 10 -17 26 -18 C 46 -20 50 -2 70 -6 L 65 -2 L 74 -3 Q 69 2 60 4 L 64 5 C 51 10 46 21 29 21 Q 17 21 11 16 L -1 16 Z')
      oval(ctx,'#ffe4b3',24,-13,5.7,2.8,-.29)
      // 晕开的腮红和两颗浅色斑点。
      ctx.translate(48,18)
      ctx.rotate(-.27)
      ctx.scale(1,.56)
      const blush=ctx.createRadialGradient(0,0,1,0,0,15)
      blush.addColorStop(0,'#ff8779')
      blush.addColorStop(.45,'#ff9986e8')
      blush.addColorStop(1,'#ff9d7900')
      oval(ctx,blush,0,0,15,15)
      oval(ctx,'#fff4db',-3,-2,1.55,2.4)
      oval(ctx,'#fff4db',2,1,1.1,1.8)
      ctx.restore()
    }
    ctx.restore()
    fluff(ctx,1440,720)
  })
  map.wrapS=T.RepeatWrapping
  map.offset.x=.25
  return map
}

export function tailTexture(){
  return paint(256,768,ctx=>{
    ctx.fillStyle=wash(ctx,0,768,'#ac775a','#e3b786','#ffe2af')
    ctx.fillRect(0,0,256,768)
    for(const [y,end] of [[96,212],[304,403],[492,586],[670,840]]){
      ctx.fillStyle=wash(ctx,y,end,'#794d40','#49303a','#573337')
      ctx.beginPath()
      ctx.moveTo(0,y)
      for(let x=0;x<256;x+=32){
        const edge=y+7*Math.sin(x*.054)
        ctx.quadraticCurveTo(x+12,edge-8,x+23,edge-10)
        ctx.lineTo(x+20,edge-4)
        ctx.lineTo(x+32,edge-8)
      }
      ctx.lineTo(256,end)
      for(let x=256;x>0;x-=32)ctx.quadraticCurveTo(x-15,end+13,x-32,end+6*Math.cos(x*.062))
      ctx.fill()
    }
    fluff(ctx,256,768,true)
  })
}
// 琥珀色集中在虹膜下缘，眼球压扁眨眼时高光会一起收拢。
export function eyeTexture(){
  return paint(16,128,ctx=>{
    ctx.fillStyle=wash(ctx,51,112,'#211927','#2d1a28','#7e412d','#df904c','#43242a')
    ctx.fillRect(0,0,16,128)
  })
}

// 让袖章和杯子上的小雏菊呼应，直接织入袖面，手臂弯曲时不会悬浮。
export function sleeveTexture(){
  return paint(256,384,ctx=>{
    ctx.fillStyle=wash(ctx,0,320,'#43ac93','#299983','#238472')
    ctx.fillRect(0,0,256,384)
    ctx.translate(128,175)
    for(let i=0;i<6;i++){
      ctx.rotate(tau/6)
      oval(ctx,'#186d63',0,-27,19,32)
      oval(ctx,'#fff6d7',0,-27,16,29)
    }
    oval(ctx,'#f18d22',0,0,24,24)
    oval(ctx,'#ffbf34',0,-3,21,21)
  })
}
