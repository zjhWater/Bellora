import { V, tau, clamp, lerp, ease, sweep } from '../math.js'
const { sin, cos, sqrt, min, max } = Math

const allowedActions=new Set(['erase','enter','space','arrow','pad'])
const finiteNumber=value=>typeof value==='number'&&Number.isFinite(value)?value:0
const boundedDirection=value=>max(-1,min(1,finiteNumber(value)))

export function normalizeMotion(value){
  const event=value&&typeof value==='object'?value:{}
  const action=typeof event.action==='string'&&allowedActions.has(event.action)?event.action:''
  const number=finiteNumber(event.wheel)
  return {
    left:event.left===true,
    right:event.right===true,
    action,
    modifier:typeof event.modifier==='boolean'?event.modifier:undefined,
    dx:boundedDirection(event.dx),
    dy:boundedDirection(event.dy),
    wheel:number>0?1:number<0?-1:0,
    press:event.press===true,
    release:event.release===true
  }
}

export function createWork(desk, model) {
  const { top, seat, hip, pad, board, buttons, pressed, mouse, clicker, roller, palmShadows } = desk
  const { head, eyes, touch, motion:style } = model

  function keyPoint(index){
   const p=buttons[index].position.clone()
   if(index===3||index===6)p.x=index===3?-.254:.254
   return p
  }
  function newInput(){
   const paw=home=>({home,index:home,from:keyPoint(home),velocity:V(),age:1,next:null,hold:false,pad:false,rebound:0,tilt:0,lift:0,load:0})
   return {paws:[paw(10),paw(18)],energy:0,beat:0,rhythm:0,mouse:false,phase:0,x:.45,y:.5,vx:0,vy:0,aimX:.45,aimY:.5,
           mouseIdle:1,wheel:0,wheelAim:0,rolling:0,scrollAge:1,clickAge:1,nodAge:1,clickPending:false,down:false}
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
  function motion(value){
   const m=normalizeMotion(value)
   if(m.dx||m.dy){
     // 后端传来的 dx/dy 是 32ms 内相对位移比例，叠加到当前鼠标目标而非跳到极端位置。
     pointMouse(input.aimX+m.dx*.16,input.aimY+m.dy*.16)
     input.mouseIdle=0
   }
   if(m.wheel){
     input.mouse=true
     input.scrollAge=0
     input.wheelAim+=Math.sign(m.wheel)*.76
   }
   if(m.press){
     mousePress(input.aimX,input.aimY)
     input.down=true
   }
   if(m.release&&input.down){
     if(!input.clickPending){
       input.clickAge=min(input.clickAge,.057)
       input.nodAge=min(input.nodAge,.149)
     }
     input.down=false
   }
   const left=input.paws[1]
   if(m.modifier===true&&!left.hold)tap(1,8,true)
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
   if(p.age<.105){
     const u=p.age/.105
     point.addScaledVector(p.velocity,p.age*(1-u)**3*(1+3*u))
   }
   if(!p.hold)point.lerp(keyPoint(p.home),sweep(p.age,.215,.525))
   return point
  }
  function startTap(p,tap){
   p.from=pawPoint(p)
   // 回到基准键的途中接到下一拍时，保留此刻的横向速度，逐渐转向新的落点。
   const u=p.hold?0:clamp((p.age-.215)/.31)
   p.velocity.subVectors(keyPoint(p.home),keyPoint(p.index)).multiplyScalar(30*u*u*(1-u)**2/.31)
   // 连敲时从上次的回弹高度接到下一次抬爪，切换键区时保留躯干余势。
   const rebound=liftAt(p),tilt=padLean(p)
   Object.assign(p,tap,{age:0,next:null,rebound,tilt})
   input.energy=min(1,input.energy+.36)
  }
  function pointMouse(x,y){
   input.aimX=clamp(x);input.aimY=clamp(y)
   input.mouse=true
  }
  function mousePress(x,y){
   pointMouse(x,y)
   input.clickPending=true
  }
  // 停止跟随后只撤销尚未开始的操作，按下的键和滚轮由现有轨迹自然回弹。
  function release(){
   motion({modifier:false,release:true})
   input.mouse=input.clickPending=false
   input.energy=0
   input.scrollAge=1
   input.wheelAim=input.wheel
   for(const paw of input.paws)paw.next=null
  }
  function resting(){
   return !input.phase&&input.rhythm<.001&&input.beat<.001&&input.paws.every(p=>p.age>=.525)
  }
  function advance(dt){
   const m=input
   // 同时积分输入强度的衰减和身体跟随，快慢刷新率下相位一致。
   const decay=Math.exp(-dt*3.1),response=Math.exp(-dt*23),gain=23/19.9
   m.rhythm=(m.rhythm+23*dt*m.beat)*response+m.energy*gain**2*(decay-response*(1+19.9*dt))
   m.beat=m.beat*response+m.energy*gain*(decay-response)
   m.energy*=decay
   for(const [i,p] of m.paws.entries()){
     p.age+=dt
     if(p.age>=.165&&p.next&&(i||!m.phase))startTap(p,p.next)
   }
   // 回键盘后才落爪，按住鼠标拖动时优先完成鼠标动作。
   const toMouse=m.clickPending||m.clickAge<.115||m.down||m.rolling>0||m.mouse&&!m.paws[0].next
   const move=toMouse&&m.paws[0].age>.165
   const previous=m.phase
   m.phase=clamp(m.phase+(move?dt:-dt)/.245)
   const near=m.paws[0]
   if(!m.phase&&near.age>=.165&&near.next)startTap(near,near.next)
   // 停止移动鼠标一段时间后缓慢回中，避免光标停在垫子边缘。
   m.mouseIdle+=dt
   if(m.mouseIdle>.5){
     const settle=1-Math.exp(-dt*2.2)
     m.aimX+=(.45-m.aimX)*settle;m.aimY+=(.5-m.aimY)*settle
   }
   // 鼠标改向时保留原速度，临界阻尼让手腕和视线一起收稳。
   const freq=41,fade=Math.exp(-dt*freq)
   const ax=m.x-m.aimX,ay=m.y-m.aimY
   const vx=m.vx+freq*ax,vy=m.vy+freq*ay
   m.x=m.aimX+(ax+dt*vx)*fade;m.y=m.aimY+(ay+dt*vy)*fade
   m.vx=(m.vx-freq*dt*vx)*fade;m.vy=(m.vy-freq*dt*vy)*fade
   // 轮子在爪子搭上以后才转。连续滚动保持抬腕，改按鼠标时先放下爪子。
   const elapsed=move&&m.phase===1?max(0,dt-(1-previous)*.245):0
   const rolling=m.mouse&&!m.down&&!m.clickPending&&!near.next
   const scroll=rolling?min(elapsed,max(0,.322-m.scrollAge)):0
   const contact=max(0,scroll-(1-m.rolling)*.142)
   const pressAge=max(0,elapsed-m.rolling*.142)
   m.rolling=clamp(clamp(m.rolling+scroll/.142)-(elapsed-scroll)/.142)
   if(contact)m.wheel+=(m.wheelAim-m.wheel)*(1-Math.exp(-contact*19))
   m.scrollAge+=elapsed
   m.clickAge+=dt;m.nodAge+=dt
   if(m.clickPending&&m.phase===1&&m.rolling===0){m.clickPending=false;m.clickAge=m.nodAge=pressAge}
  }
  function liftAt(p){
   const t=p.age
   const high=(p.index===20?.062:.044)*(.41+.59*(style?.lift??1))
   return lerp(p.rebound,high,sweep(t,0,.046))*(1-sweep(t,.046,.109))+
     .024*(sweep(t,.127,.186)-sweep(t,.186,.373))
  }
  function padLean(p){
   return lerp(p.tilt,p.pad?1:0,sweep(p.age,0,.12))*(1-sweep(p.age,.21,.5))
  }
  const support=new Map()
  function liveKey(p,side){
   const cap=buttons[p.index],t=p.age
   const up=p.hold?1:1-sweep(t,.126,.165)
   const down=sweep(t,.078,.111)*up
   const lift=liftAt(p)*(1-down)
   p.load=sweep(t,.062,.106)*up
   p.lift=lift/.065
   cap.position.y=.08-.016*down
   if(down){
     const slot=side*(p.index+1)
     if(!support.has(slot))support.set(slot,model.keySupport(side,p.index))
     for(const {key,gap} of support.get(slot))key.position.y=min(key.position.y,cap.position.y+gap)
   }
   if(down>.18)cap.material=pressed
   const point=pawPoint(p)
   point.y=cap.position.y+.03+.026*(1-p.load)+lift
   return point.add(board.position).add(pad.position)
  }
  function livePose(time,typing,drinking){
   const m=input,swap=sweep(m.phase,0,1)
   const click=sweep(m.clickAge,0,.033)*(m.down&&!m.clickPending?1:1-sweep(m.clickAge,.057,.118))
   const glide=m.x*swap,look=sweep(m.phase,0,.82)
   const side=m.x,forward=.5-m.y
   mouse.position.x=-.904-.187*side
   mouse.position.z=1.027-.021*side+.086*forward
   const right=liveKey(m.paws[0],-1),left=liveKey(m.paws[1],1)
   if(!m.paws[1].hold)left.y-=.019*swap*sweep(m.paws[1].age,.22,.35)
   const p=m.paws[0]
   const num=padLean(p)
   return placeArms({t:time,typing,drinking,swap,use:swap,glide,click,look,right,left,num,
     lean:swap*(.022+.08*max(0,forward)),gaze:forward*look})
  }
  function placeArms({t,typing,drinking,swap,use,glide,click,look,right,left,lean=0,gaze=0,num=0}){
   clicker.position.y=.14-.019*click
   seat.rotation.y=-.016*use
   for(const eye of eyes)eye.scale.y=1-.945*((style?.blink||[1.49,3.61,6.71,9.11]).reduce((v,a)=>v+Math.exp(-((t%10-a)**2)/(model.id==='koala'?.018:.004)),0))
   const roll=sweep(input.rolling,0,1)
   roller.rotation.x=input.wheel
   const onMouse=V(.033,clicker.position.y+.028,-.058)
   if(roll){
     // 掌垫从按键移到较远的滚轮时，肩胛骨向上、向外转，袖口绕开按键。
     model.nearArm.frame.position.y+=.151*roll
     model.nearArm.frame.position.x-=.044*roll
     onMouse.lerp(V(0,roller.position.y+.047,roller.position.z),roll)
     onMouse.y+=.05*sin(Math.PI*roll)
   }
   onMouse.add(mouse.position).add(pad.position)
   right.lerp(onMouse,swap)
   right.y+=.089*(style?.lift??1)*4*swap*(1-swap)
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
   // 鹿蹄到腕点的前后距离较短，够数字键时额外前倾一点。
   const span=model.id==='deer'?.609:.614
   const need=(p,x)=>p.z-sqrt(max(0,span**2-(p.x-x)**2))
   const r=need(right,-.687)-.083*roll,l=need(left,.687)
   const forward=max(.28,(r+l)/2,max(r,l)-.075)
   const pitch=max(.309+.043*glide+.039*use+lean,.31+.135*typing,Math.asin(clamp(forward/.895)))
   const yaw=clamp((r-l)/2,-.075,.075)/(.687*cos(pitch))
   hip.rotation.set(pitch+.006*sin(t*tau*.7)+.006*typing*sin(t*tau*4),yaw,.085*use-.05*roll+.062*num,'ZXY')
   const glance=typing*(.13+.2*max(0,sin(t*tau*.6)))
   head.rotation.set(-hip.rotation.x+.108+glance+.036*sin(t*tau*.4)+.012*sin(t*tau*2.6)*(1-use)-gaze*.17,
     .126-.214*look-.14*(glide-.5*swap)-.11*num,-.06*use+.013*sin(t*tau*.5))
   // 颈椎反向补偿肩部前探。前爪换排时下巴仍留在腕点后面。
   const a=hip.rotation.x,z=.344+.171*a
   const h=1.907+.009*sin(t*tau*.47)
   head.position.set(0,.46+h*cos(a)+z*sin(a),z*cos(a)-h*sin(a))
   if(style){
     const nodAge=input.nodAge
     const follow=sweep(nodAge,.014,.148)*(input.down&&!input.clickPending?1:1-sweep(nodAge,.15,.332))
     const [nod,turn,tilt]=style.watch(t,typing,look,follow)
     head.rotation.x+=nod;head.rotation.y+=turn;head.rotation.z+=tilt
   }
   return {right,left}
  }

  return { motion, advance, livePose, release, resting, reset(){input=newInput();step.fill(0)}, get input(){return input} }
}
