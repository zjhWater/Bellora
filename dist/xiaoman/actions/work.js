import { V, tau, clamp, lerp, ease, sweep } from '../math.js'
const { sin, cos, sqrt, min, max } = Math

export function createWork(desk, model) {
  const { top, seat, hip, pad, board, buttons, pressed, mouse, clicker, palmShadows } = desk
  const { head, eyes, touch } = model

  function keyPoint(index){
   const p=buttons[index].position.clone()
   if(index===3||index===6)p.x=index===3?-.254:.254
   return p
  }
  function newInput(){
   const paw=home=>({home,index:home,from:keyPoint(home),age:1,next:null,hold:false,pad:false})
   return {paws:[paw(10),paw(18)],energy:0,rhythm:0,mouse:false,phase:0,x:.45,y:.5,aimX:.45,aimY:.5,
           travel:1,clickAge:1,clickPending:false,down:false}
  }
  let input=newInput()
  // 按动作类别轮换同侧的落点，连续输入只排队下一拍。
  const row=[[12,21,31,22],[18,28,39,17]]
  const step=[0,0],keys={erase:30,enter:20,space:3,arrow:11,pad:10}
  function tap(side,index,hold=false,pad=false){
   const p=input.paws[side]
   const action={index,hold,pad}
   if(p.age<.165||(!side&&input.phase>0))p.next=action
   else startTap(p,action)
  }
  function motion(m){
   if(m.dx||m.dy){
     pointMouse(.5+.46*m.dx,.5+.46*m.dy)
   }
   if(m.press){
     mousePress(input.aimX,input.aimY)
     input.down=true
   }
   if(m.release)input.down=false
   const left=input.paws[1]
   if(m.modifier===true)tap(1,8,true)
   if(m.modifier===false){
     if(left.next?.hold)left.next.hold=false
     if(left.hold){left.hold=false;left.age=min(left.age,.119)}
   }
   if(m.left||m.right||m.action){
     const busy=input.down||input.clickPending
     if(!busy)input.mouse=false
     const held=left.hold||left.next?.hold
     if(!held&&(m.left||busy))tap(1,row[1][step[1]++%4])
     if(!busy&&(m.right||m.action||held)){
       tap(0,keys[m.action]??row[0][step[0]++%4],false,m.action==='pad')
     }
   }
  }
  function pawPoint(p){
   const point=p.from.clone().lerp(keyPoint(p.index),sweep(p.age,0,.105))
   if(!p.hold)point.lerp(keyPoint(p.home),sweep(p.age,.215,.525))
   return point
  }
  function startTap(p,tap){
   p.from=pawPoint(p)
   Object.assign(p,tap,{age:0,next:null})
   input.energy=min(1,input.energy+.36)
  }
  function pointMouse(x,y){
   input.aimX=clamp(x);input.aimY=clamp(y)
   input.travel=0;input.mouse=true
  }
  function mousePress(x,y){
   pointMouse(x,y)
   input.clickPending=true
  }
  function advance(dt){
   const m=input
   m.energy*=Math.exp(-dt*3.1)
   m.rhythm+=(m.energy-m.rhythm)*(1-Math.exp(-dt*14))
   for(const [i,p] of m.paws.entries()){
     p.age+=dt
     if(p.age>=.165&&p.next&&(i||!m.phase))startTap(p,p.next)
   }
   // 回键盘后才落爪，按住鼠标拖动时优先完成鼠标动作。
   const toMouse=m.clickPending||m.clickAge<.115||m.down||m.mouse&&!m.paws[0].next
   const move=toMouse&&m.paws[0].age>.165
   m.phase=clamp(m.phase+(move?dt:-dt)/.245)
   const k=1-Math.exp(-dt*23)
   m.x+=k*(m.aimX-m.x);m.y+=k*(m.aimY-m.y)
   m.travel+=dt
   m.clickAge+=dt
   if(m.clickPending&&m.phase===1){m.clickPending=false;m.clickAge=0}
  }
  function liveKey(p){
   const cap=buttons[p.index],t=p.age
   const down=sweep(t,.084,.11)*(p.hold?1:1-sweep(t,.129,.169))
   const lift=.026+(p.index===20 ? .102 : .048)*(sweep(t,0,.046)-sweep(t,.046,.102))+
     .035*(sweep(t,.13,.185)-sweep(t,.185,.38))
   cap.position.y-=.016*down
   if(down>.18)cap.material=pressed
   const point=pawPoint(p)
   point.y=cap.position.y+.03+lift*(1-down)
   return point.add(board.position).add(pad.position)
  }
  function livePose(time,typing,drinking){
   const m=input,swap=sweep(m.phase,0,1)
   const click=sweep(m.clickAge,0,.033)*(m.down?1:1-sweep(m.clickAge,.057,.118))
   const glide=m.x*swap,look=sweep(m.phase,0,.82)
   const side=m.x,forward=.5-m.y
   mouse.position.x=-.904-.187*side
   mouse.position.z=1.027-.021*side+.086*forward
   const right=liveKey(m.paws[0]),left=liveKey(m.paws[1])
   if(!m.paws[1].hold)left.y-=.019*swap*sweep(m.paws[1].age,.22,.35)
   const p=m.paws[0]
   const num=p.pad?sweep(p.age,0,.12)-sweep(p.age,.21,.5):0
   return placeArms({t:time,typing,drinking,swap,use:swap,glide,click,look,right,left,num,
     lean:swap*(.022+.08*max(0,forward)),gaze:forward*look})
  }
  function placeArms({t,typing,drinking,swap,use,glide,click,look,right,left,lean=0,gaze=0,num=0}){
   clicker.position.y=.14-.019*click
   seat.rotation.y=-.016*use
   for(const eye of eyes)eye.scale.y=1-.945*([1.49,3.61,6.71,9.11].reduce((v,a)=>v+Math.exp(-((t-a)**2)/.004),0))
   const onMouse=V(.033,clicker.position.y+.028,-.058).add(mouse.position).add(pad.position)
   right.lerp(onMouse,swap)
   right.y+=.089*4*swap*(1-swap)
   // 阴影落在键帽和鼠标按键上，抬高时变淡。
   for(const [i,p] of [right,left].entries()){
     const shadow=palmShadows[i],onPad=i===0?swap:0
     shadow.position.set(p.x,lerp(top+.144,onMouse.y+.002,onPad),p.z)
     shadow.material.opacity=.44-.36*ease(0,.11,p.y-shadow.position.y)
   }
   // 按键目标是指尖，捧杯目标是腕点。先统一到腕点，再交给同一套定长骨架。
   right.sub(V(-touch.x,touch.y,touch.z))
   left.sub(touch)
   // 根据两腕的落点算出肩部最少要前移多少，单侧够远键时由躯干转动分担。
   const need=(p,x)=>p.z-sqrt(max(0,.614**2-(p.x-x)**2))
   const r=need(right,-.687),l=need(left,.687)
   const forward=max(.28,(r+l)/2,max(r,l)-.075)
   const pitch=max(.309+.043*glide+.039*use+lean,.31+.135*typing,Math.asin(clamp(forward/.895)))
   const yaw=clamp((r-l)/2,-.075,.075)/(.687*cos(pitch))
   hip.rotation.set(pitch+.006*sin(t*tau*.7)+.006*typing*sin(t*tau*4),yaw,.085*use+.062*num,'ZXY')
   const glance=typing*(.13+.2*max(0,sin(t*tau*.6)))
   head.rotation.set(-hip.rotation.x+.108+glance+.036*sin(t*tau*.4)+.012*sin(t*tau*2.6)*(1-use)-gaze*.17,
     .126-.214*look-.14*(glide-.5*swap)-.11*num,-.06*use+.013*sin(t*tau*.5))
   // 前探时稍收下巴，抑制高频切换键区带来的点头。
   const tuck=drinking?0:max(0,hip.rotation.x-.35)
   head.position.set(0,2.384-.23*tuck,.086-.82*tuck)
   return {right,left}
  }

  return { motion, advance, livePose, reset(){input=newInput()}, get input(){return input} }
}
