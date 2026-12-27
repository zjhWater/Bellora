import { tau } from '../math.js'
import { paint, dot, oval, stroke, sky, copy } from './screen.js'
const {sin,cos}=Math

function space(c,w,h){
  sky(c,w,h,'#13143d','#413392','#1d205a')
  const cloud=c.createRadialGradient(w*.6,h*.6,2,w*.6,h*.6,h*.69)
  cloud.addColorStop(0,'#ff73cb91');cloud.addColorStop(1,'#9d50fa00')
  c.fillStyle=cloud;c.fillRect(0,0,w,h)
  for(let i=1;i<w/5;i++){
    const x=4+(w-8)*(i*.618034%1),y=5+(h-10)*(i*i*.414214%1)
    dot(c,i%3?'#cbc2ff':'#fffadb',x,y,1+i%4*.54)
  }
}

function twinkles(layer){
  const {node,ctx:c}=layer(36,46)
  paint(c,'#e7ffff','M18 1Q19 22 35 23Q19 25 18 45Q16 25 1 23Q16 22 18 1')
  return [node,copy(node),copy(node)]
}

function rocket({ctx,group,layer}){
  space(ctx,183,336)
  const stars=twinkles(layer)
  const ship=group()
  const {node:flame,ctx:f}=layer(70,94,35,0,ship)
  flame.position.y=48
  paint(f,'#fb6348','M13 0Q-4 44 35 92Q74 44 57 0Z')
  paint(f,'#ffda4d','M19 0Q11 37 35 72Q59 37 51 0Z')
  paint(f,'#fffad0','M25 0Q19 28 35 50Q51 28 45 0Z')
  const {ctx:b}=layer(140,176,70,99,ship)
  paint(b,'#f34e64','M49 80Q2 110 7 165L70 134L133 165Q138 110 91 80Z')
  paint(b,'#5998c7','M43 135H97L102 156H38Z')
  paint(b,'#fff4ce','M70 4Q8 60 38 139H102Q132 60 70 4Z')
  paint(b,'#b7e9fa','M70 4Q132 60 102 139H73Q107 71 70 4Z')
  paint(b,'#ff5260','M70 4Q50 22 40 46H100Q90 22 70 4Z')
  dot(b,'#373566',70,83,28);dot(b,'#32c5e4',70,83,20)
  oval(b,'#daffff',64,76,9,5,-.68)
  paint(b,'#ec3c4f','M70 111Q53 142 70 171Q87 142 70 111Z')
  return t=>{
    for(let i=0;i<stars.length;i++){
      const u=(.29*t+.37*i)%1
      stars[i].position.set(i===1?158:24+11*i,16+303*u,0)
      stars[i].scale.setScalar((.4+.35*i)*sin(Math.PI*u))
    }
    ship.position.set(92+10*sin(1.35*t),142+11*cos(t*2.47),0)
    ship.rotation.z=.085*cos(t*1.35)
    flame.scale.y=.88+.12*sin(t*23)+.075*cos(t*17)
    flame.scale.x=.92+.09*cos(t*19)
  }
}

export function planets({ctx,layer},aux){
  space(ctx,562,356)
  const stars=twinkles(layer)
  stars[0].position.set(128,70,0);stars[1].position.set(472,239,0);stars[2].position.set(213,307,0)
  const {node:planet,ctx:p}=layer(370,242)
  planet.position.set(281,175,0);planet.rotation.z=-.32
  p.translate(185,121)
  oval(p,'#80e3fa',0,0,181,46)
  oval(p,'#49398d',0,0,143,31)
  const globe=p.createLinearGradient(-28,-105,36,115)
  globe.addColorStop(0,'#fff59b');globe.addColorStop(.48,'#ff9450');globe.addColorStop(1,'#c03779')
  dot(p,globe,0,0,110)
  p.save();p.clip()
  for(const [y,width,col] of [[-75,14,'#ffa45a'],[-48,11,'#ffde87'],[-29,10,'#fc8452'],[0,16,'#ffba59'],[50,28,'#f95b60'],[77,8,'#ff935b']]){
    stroke(p,col,width,'M-117 '+y+'q117 48 234 0')
  }
  paint(p,'#831d6759','M37-110C119-38 40 110-110 47L-80 127H115V-110Z')
  p.restore()
  paint(p,'#bbeafc','M-181 0C-178 71 178 71 181 0H143C143 46-143 46-143 0Z')
  stroke(p,'#57f3e4',6,'M-165 19C-127 67 127 67 165 19')
  const {node:moon,ctx:m}=layer(74,74)
  dot(m,'#57a7ce',37,37,35);dot(m,'#80f4e6',32,31,28)
  dot(m,'#40bdca',20,28,7);dot(m,'#40bdca',40,44,10);dot(m,'#b6fff2',40,15,5)
  const launch=rocket(aux)
  return t=>{
    const a=t*.76+.22
    moon.position.set(281+226*cos(a),175+63*sin(a)+30*cos(a),0)
    moon.scale.setScalar(.93+.21*sin(a))
    // 仅在轨道两端、月球完全离开行星轮廓时切换遮挡关系。
    moon.renderOrder=planet.renderOrder+(sin(a)>0?1:-1)
    for(let i=0;i<stars.length;i++)stars[i].scale.setScalar(.77+.35*sin(t*2.8+i*2))
    launch(t)
  }
}

function palm(c,x,y,scale){
  c.save();c.translate(x,y);c.scale(scale,Math.abs(scale))
  const ink='#492252'
  paint(c,ink,'M-27 4Q6-51 0-113L8-113Q14-61-6 4Z')
  c.translate(4,-112)
  for(const a of [-2.8,-2.05,-1.05,-.26,.49,1.08]){
    c.save();c.rotate(a)
    paint(c,ink,'M-2 1Q32-39 69 12L37-2L42 7L18 1L21 6Z')
    c.restore()
  }
  c.restore()
}

// 落日海岸。唱片转动，唱针留在唱槽上，音符从两侧升起。
export function record({ctx:c,layer}){
  sky(c,477,310,'#dd3e73','#ff9b47','#ffdd6d')
  dot(c,'#fff29b',368,164,88)
  for(let i=0;i<5;i++){
    c.fillStyle='#ffab50';c.fillRect(290,129+i*17,187,2+i)
  }
  paint(c,'#e25b65','M0 199H477V310H0Z')
  for(let i=0;i<14;i++)oval(c,i%2?'#ffba56':'#ffdf80',361+28*sin(i*7),202+i*8,62-i*3,2.5)
  palm(c,29,227,1.04);palm(c,461,222,-.66)
  paint(c,'#492252','M0 201Q53 193 139 239L347 266Q423 206 477 214V310H0Z')
  const {node:lp,ctx:v}=layer(270,270)
  lp.position.set(224,154,0)
  v.translate(135,135)
  dot(v,'#ffce71',0,0,134);dot(v,'#251736',0,0,130)
  for(let r=61;r<128;r+=7){
    v.lineWidth=r===96?4:2;v.strokeStyle='#493955'
    v.beginPath();v.arc(0,0,r,0,tau);v.stroke()
  }
  for(let i=0;i<2;i++){
    v.rotate(Math.PI)
    paint(v,'#e1c0ff45','M-62-109Q-35-124-5-125L0-51L-24-42Z')
    paint(v,'#ffc3ce75','M-90-86L-84-92L-34-37L-37-34Z')
  }
  dot(v,'#ffbb44',0,0,57);dot(v,'#f14a3d',0,0,50)
  paint(v,'#ffdc68','M-45-4Q-8-4 9-45Q-24-53-45-4Z M45 4Q8 4-9 45Q24 53 45 4Z')
  dot(v,'#ffebaf',0,0,13);dot(v,'#251736',0,0,7)
  const {node:arm,ctx:a}=layer(126,179,95,29)
  arm.position.set(383,50,0);arm.rotation.z=-.06
  dot(a,'#462036',95,29,28);dot(a,'#ffcb68',95,29,19)
  stroke(a,'#481d38',20,'M95 29L72 120L27 151')
  stroke(a,'#fff2bf',10,'M95 29L72 120L27 151')
  paint(a,'#f45640','M3 150L43 123L59 148L20 175Z')
  stroke(a,'#ffe190',5,'M22 151L39 140')
  const {node:note,ctx:n}=layer(55,68)
  stroke(n,'#522141',12,'M26 50V7Q28 20 47 22')
  oval(n,'#522141',17,52,17,14,-.51)
  stroke(n,'#fff4b7',7,'M26 49V6Q28 19 47 21')
  oval(n,'#fff4b7',16,51,14,11,-.51)
  const notes=[note,copy(note),copy(note)]
  return t=>{
    lp.rotation.z=t*1.58
    for(let i=0;i<notes.length;i++){
      const u=(t*.26+.36*i)%1
      notes[i].position.set((i===1?431:64)+13*sin(t*2+i),262-224*u,0)
      notes[i].rotation.z=.21*sin(7*u+i)
      notes[i].scale.setScalar((.82+.12*i)*sin(Math.PI*u))
    }
  }
}
