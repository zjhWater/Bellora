import { instinctDuration } from './animals/instinct.js'
import { createStage } from './stage.js'
import { startDuration, stopDuration } from './actions/shift.js'
import { leaveDuration, returnDuration } from './actions/travel.js'
import { sipDuration } from './actions/drink.js'

export const clips={
  idle:['坐姿','Seated',10],signature:['招牌动作','Special',2.55],instinct:['天性','Instinct',instinctDuration],
  type:['敲键盘','Type',4.9],mouse:['点击与滚轮','Click & scroll',4.9],
  drink:['喝水','Drink',sipDuration],stretch:['伸展','Stretch',2.55],
  rub:['揉眼','Rub eyes',2.55],pen:['转笔','Twirl pen',2.55],phone:['看手机','Phone',2.55],
  leave:['离座','Leave',leaveDuration],return:['爬回椅子','Climb back',returnDuration],
  start:['上班','Clock in',startDuration],stop:['下班','Clock out',stopDuration]
}

// 每次取样只驱动预览场景，不发送计时、喝水或键鼠事件到主窗口。
export function previewFrame(stage,clip,t,state){
  if(!clips[clip])clip='idle'
  const duration=clips[clip][2]
  t=Math.min(duration,Math.max(0,Number.isFinite(t)?t:0))
  const {desk,work}=stage
  const options={time:t,state}
  stage.idle.hide()
  work.reset()
  if(clip==='type'||clip==='mouse'){
    // 从片段起点还原键位和鼠标拖动，正向或逆向拖动时间条都可重放。
    const count=Math.floor(t/.184)
    for(let i=0;i<=count;i++){
      if(clip==='type')work.motion({left:i%2===1,right:i%2===0,action:i%9===3?'space':i%9===6?'enter':''})
      else if(i>=10&&i<=12)work.motion({wheel:i===12?-1:1})
      else work.motion({dx:Math.cos(i*.5),dy:Math.sin(i*.5),press:i%5===2,release:i%5===3})
      work.advance(i===count?t-count*.184:.184)
    }
  }else if(clip==='drink'){
    options.drinking=true;options.sipTime=t
  }else if(clip==='start'||clip==='stop'){
    options.shift=true;options.working=clip==='start';options.shiftTime=t
  }else if(clip==='return'||clip==='leave'){
    options.trip=clip;options.tripTime=t
  }else if(clip!=='idle'){
    options.action=clip;options.age=t
  }
  stage.resetTravel()
  desk.mug.position.copy(desk.coaster);desk.mug.rotation.set(0,0,0)
  desk.cupShadow.material.opacity=.43
  if(clip!=='drink')desk.fillCup(.76)
  stage.pose(options)
}

export function createPreview(canvas,reportTime){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let stage,renderer,state
  let angle=0,portrait='',clip='idle',time=0,frame=0,stamp=0,speed=1,playing=false
  const duration=()=>clips[clip][2]
  function renderScreen(w,h){
    const {world,monitor,cam,scene,setPower,updateStation}=stage.desk
    // 特写只渲染电脑，切回整套工位时保留各部件原有的可见状态。
    const rest=world.children.filter(o=>o!==monitor&&o.visible&&!o.isLight)
    monitor.visible=true
    setPower(1,1)
    updateStation(state,time,0)
    // 设置窗口的画布较矮，给顶部的视角按钮留出空间。
    const compact=h<300
    const center=monitor.localToWorld(cam.position.clone().set(0,compact?1.26:1.106,0))
    const a=monitor.rotation.y+angle*Math.PI/180-.14
    cam.position.copy(center)
    cam.position.x+=12*Math.sin(a);cam.position.y+=1.94;cam.position.z+=12*Math.cos(a)
    cam.lookAt(center)
    cam.top=Math.max(compact?1.24:1.17,1.346*h/w)
    cam.right=cam.top*w/h;cam.bottom=-cam.top;cam.left=-cam.right
    cam.updateProjectionMatrix()
    for(const o of rest)o.visible=false
    try{renderer.render(scene,cam)}finally{for(const o of rest)o.visible=true}
  }
  function render(){
    if(!stage||!canvas.clientWidth||!canvas.clientHeight)return
    const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
      renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
    }
    if(portrait==='screen')renderScreen(w,h)
    else renderDesk(w,h)
    reportTime((clip==='idle'&&time>duration()?time%duration():time)/duration(),playing)
  }
  function renderDesk(w,h){
    previewFrame(stage,clip,time,state)
    const {scene,cam,monitor,cable,decor,screenGlow}=stage.desk
    const close=portrait&&!['leave','return','start','stop'].includes(clip)
    // 攀爬时回到可以看清椅沿的角度，近景则让出显示器和桌面摆件的位置。
    monitor.visible=cable.visible=decor.visible=!close
    if(!close)stage.camera(angle,w/h)
    else{
      screenGlow.intensity=0
      const center=cam.position.clone()
      let extent,width,up=4.3,turn=35
      if(portrait==='face'){
        const tall=({rabbit:.526,deer:.279,fox:.204,koala:.182})[stage.model.id]||.126
        stage.model.head.getWorldPosition(center)
        center.y+=tall-.407
        extent=width=1.527+tall
        up=1.89;turn=11
      }else if(clip==='drink'){
        // 取杯前把两只爪和杯子一起框住，椅子滑近杯垫后再跟随杯心。
        const {mug,coaster,chair}=stage.desk
        const gap=Math.max(0,(mug.position.x-chair.position.x)/coaster.x)
        mug.getWorldPosition(center)
        center.x-=.069+.95*gap;center.y+=.11;center.z-=.204+.28*gap
        extent=.775;width=.95+.56*gap;up=3.1
      }else if(clip==='mouse'){
        center.set(-.826,2.078,.957)
        extent=.568;width=.649
      }else if(clip==='pen'||clip==='phone'){
        center.set(-.94,2.28,.708)
        extent=.756;width=.77;turn=28
      }else if(clip==='stretch'||clip==='signature'&&['fox','penguin'].includes(stage.pet)){
        center.set(-.071,2.344,.293)
        extent=1.176;width=1.605;up=2.88
      }else if(clip==='signature'||clip==='rub'){
        center.set(0,2.281,.674)
        extent=.904;width=1.181;up=2.88
      }else{
        // 镜头固定在键盘上，左右换键不会跟着爪尖来回晃动。
        center.set(0,2.082,.976)
        extent=.638;width=1.02
      }
      const a=(angle-turn)*Math.PI/180
      cam.position.copy(center)
      cam.position.x+=12*Math.sin(a);cam.position.y+=up;cam.position.z+=12*Math.cos(a)
      cam.lookAt(center)
      cam.top=Math.max(extent,width*h/w)
      cam.right=cam.top*w/h;cam.bottom=-cam.top;cam.left=-cam.right
      cam.updateProjectionMatrix()
    }
    renderer.render(scene,cam)
  }
  function tick(now){
    frame=0
    if(!playing||document.hidden||!stage)return
    if(stamp)time+=speed*Math.min(Math.max(0,now-stamp)/1000,.05)
    stamp=now
    if(clip!=='idle'&&time>=duration()){time=duration();playing=false}
    render()
    if(playing)frame=requestAnimationFrame(tick)
  }
  function play(active){
    playing=active
    if(playing&&time>=duration()&&clip!=='idle')time=0
    stamp=0
    cancelAnimationFrame(frame)
    if(playing&&!document.hidden)frame=requestAnimationFrame(tick)
    render()
  }
  function show(name,active=!reduced.matches){
    if(portrait==='screen'&&name!=='idle')portrait=''
    clip=name;time=0
    play(active)
  }
  function change(look,waterColor,sameClip){
    const next=createStage(canvas,renderer,look,stage)
    const previous=stage
    stage=next
    renderer=stage.desk.renderer
    stage.desk.water.material.color.set(waterColor)
    state={
      settings:{waterOn:true,waterGoal:8,interval:30},
      day:{drinks:6,waterMs:2736000},
      runtime:{pcOn:true,away:false,nextDueAt:Date.now()+720000}
    }
    // 换角色时保留暂停点，可以逐帧比较同一动作。
    if(sameClip===clip)play(playing)
    else show('idle')
    // 新材质先使用已有的着色器程序，旧场景随后释放引用。
    previous?.dispose()
  }
  const observer=new ResizeObserver(render)
  observer.observe(canvas)
  document.addEventListener('visibilitychange',()=>{if(stage&&playing)play(true)})
  reduced.addEventListener('change',()=>{if(stage&&reduced.matches)play(false)})
  let drag
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,angle}
  })
  canvas.addEventListener('pointermove',e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return
    angle=drag.angle+(drag.x-e.clientX)*254/canvas.clientWidth
    render()
  })
  canvas.addEventListener('lostpointercapture',()=>{drag=null})
  return {
    change,show,rotate(mode){
      portrait=mode||''
      angle=0
      if(mode==='screen'&&clip!=='idle')show('idle')
      else render()
    },
    seek(value){time=duration()*value;play(false)},
    rate(s){speed=s},toggle(){play(!playing)},
    hide(){
      playing=false;cancelAnimationFrame(frame)
      stage?.dispose();stage=null;angle=0;portrait=''
      renderer?.renderLists.dispose()
    }
  }
}
