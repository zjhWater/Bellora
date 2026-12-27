import { tau } from '../math.js'
import { paint, dot } from './screen.js'
const {sin,cos}=Math

// 海水、光束和前景只绘制一次，圆形屏幕本身裁切舷窗边界。
function reef(ctx){
  const sea=ctx.createLinearGradient(0,0,0,540)
  sea.addColorStop(0,'#70f3d6');sea.addColorStop(.38,'#079eca')
  sea.addColorStop(.76,'#114780');sea.addColorStop(1,'#152453')
  ctx.fillStyle=sea;ctx.fillRect(0,0,540,540)
  paint(ctx,'#cbfff733','M171 0H235L64 369H0ZM258 0H288L192 286H158ZM331 0H383L305 196H237Z')
  paint(ctx,'#c1fff853','M0 77Q65 19 207 48T540 39V0H0Z')
  for(const [x,y,s] of [[123,145,1],[182,112,.7],[99,103,.55],[247,154,.5]]){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s)
    paint(ctx,'#186490aa','M-29 0Q-9-19 17-4L28-12V12L17 4Q-9 19-29 0')
    ctx.restore()
  }
  paint(ctx,'#126692','M0 235Q42 233 71 323Q144 284 202 399Q340 440 386 346Q446 301 468 315Q482 263 540 248V540H0Z')
  paint(ctx,'#103561','M0 307Q54 284 120 397Q175 366 238 445Q363 406 397 427Q469 338 540 330V540H0Z')
  for(const [x,y,s] of [[176,492,-.62],[38,425,.87],[477,427,-1.04],[366,515,-.65]]){
    ctx.save();ctx.translate(x,y);ctx.scale(s,Math.abs(s))
    paint(ctx,'#0d9d99','M0 0Q-78-121-20-188Q-24-129 11-88Q31-43 19 0Z')
    paint(ctx,'#65efb9','M6 0Q-8-91 64-140Q63-104 40-69Q12-34 20 0Z')
    ctx.restore()
  }
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=17
  ctx.strokeStyle='#ff7866'
  ctx.stroke(new Path2D('M135 477Q135 423 113 401L105 348M116 404Q72 396 71 366M125 418Q161 402 156 363M105 383Q130 377 130 344'))
  paint(ctx,'#0b254d','M0 362Q156 465 192 453Q278 427 353 475Q478 362 540 393V540H0Z')
  for(const [x,y,r] of [[201,451,10],[232,463,17],[262,443,8],[386,409,11],[407,398,6]]){
    dot(ctx,'#ffbd54',x,y,r)
  }
  for(const [x,y,r] of [[452,225,11],[429,186,19],[449,137,8],[76,237,9],[96,211,6]]){
    ctx.strokeStyle='#b6fff6bb';ctx.lineWidth=3
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.stroke()
    dot(ctx,'#eaffff',x-.32*r,y-.43*r,.23*r)
  }
}

// 鱼身与尾鳍各用一张小纹理，游动时只更新位置与转角，避免逐帧重传整块屏幕。
export function aquarium({screen,group,layer,ctx},prop){
  reef(ctx)
  const fish=group()
  const center=screen.geometry.parameters.radius*320
  const {node:tail,ctx:fin}=layer(106,114,53+.127*320,57,fish)
  tail.position.x=-.328*320
  paint(fin,'#342d45','M101 55Q4-54 6 56Q6 164 101 55')
  paint(fin,'#ff9434','M101 55Q15-35 17 56Q16 146 101 55')
  const {ctx:body}=layer(274,192,137,96,fish)
  paint(body,'#392940','M68 50Q89 2 140 10Q181 3 207 51L180 144Q152 179 105 180Q64 172 60 137Z')
  paint(body,'#fd6a2c','M74 55Q100 3 147 20Q180 11 200 54L170 137Q88 208 64 121Z')
  const outline=new Path2D('M9 96Q69 13 162 28Q237 28 268 94Q243 158 165 164Q65 172 9 96')
  const orange=body.createLinearGradient(0,31,0,166)
  orange.addColorStop(0,'#ffd550');orange.addColorStop(.54,'#ff741e');orange.addColorStop(1,'#e8441e')
  body.fillStyle=orange;body.fill(outline)
  body.save();body.clip(outline)
  body.strokeStyle='#482f42';body.lineWidth=48
  const bands=new Path2D('M49 37Q27 93 51 153M119 5Q69 95 116 182M188 7Q144 95 192 184')
  body.stroke(bands)
  body.strokeStyle='#fffae0';body.lineWidth=33;body.stroke(bands)
  body.restore()
  paint(body,'#a73927','M162 100Q91 83 114 124Q137 140 162 100')
  paint(body,'#ffab33','M159 101Q104 89 118 119Q140 127 159 101')
  dot(body,'#fff7d7',214,82,24);dot(body,'#1c2133',216,82,18);dot(body,'#ffffff',222,75,6)
  body.strokeStyle='#842620';body.lineWidth=5;body.lineCap='round'
  body.stroke(new Path2D('M234 116Q245 123 255 111'))
  return (time,working)=>{
    prop.rotation.z=working?time*.71:0
    fish.position.x=center+320*(.091+.139*sin(.91*time))
    fish.position.y=center-320*(.026+.052*sin(1.82*time+.54))
    fish.rotation.z=-.088*cos(1.82*time+.54)
    tail.rotation.z=-.25*sin(5.8*time)
    tail.scale.x=.90+.10*cos(11.6*time)
  }
}
