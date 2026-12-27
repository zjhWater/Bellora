import { V, tau, sweep, lerp } from './math.js'
import { appearance } from './catalog.js'
import { createScene } from './scene.js'
import { createModel } from './model.js'
import { articulate } from './animals/paws.js'
import { react } from './animals/instinct.js'
import { travelTime } from './animals/motions.js'
import { createWork } from './actions/work.js'
import { createDrink, sipDuration } from './actions/drink.js'
import { createTravel, returnDuration } from './actions/travel.js'
import { shiftFrame, shiftPose } from './actions/shift.js'
import { toss } from './actions/signature.js'
import { createIdle } from './actions/idle.js'
const { sin, cos, max, abs, PI }=Math

const stretchPose=t=>sweep(t,0,.51)-sweep(t,1.82,2.55)

// 主挂件和设置中的试演共用骨架、道具和取景。渲染器一直属于同一张画布。
export function createStage(canvas,renderer,look,previous) {
  const style=appearance(look)
  // 只换工位时整只移座，保留骨架、毛发和已上传的纹理。动作重新绑定新键盘和椅子。
  const reuse=previous?.pet===style.pet&&previous.desk.renderer===renderer
  const desk=createScene(canvas,renderer,style,reuse?previous.desk:null)
  const model=reuse?previous.model:createModel(desk,style.pet)
  if(reuse)model.seatAt(desk)
  const {buttons,hip,mug,coaster,cam,scene}=desk
  const {hem,eyes,lids,ears,moveTail,motion}=model
  const work=createWork(desk,model)
  const idle=createIdle(desk,model)
  if(reuse)idle.hide()
  const {drinkPose}=createDrink(desk,model)
  const {travelPose,resetTravel}=createTravel(desk,model)
  const custom=!!motion||style.table!=='classic'||style.chair!=='classic'||style.computer!=='classic'
  const headroom=({rabbit:.323,deer:.146,fox:.075})[style.pet]||0
  let view={}
  function pose({time=0,clock=time,working=true,animate=true,trip='',tripTime=0,
    shift=false,shiftTime=0,drinking=false,sipTime=0,sipLevel=1,
    action='',age=0,blend=1,night=false,slump=0,bounce=1,state,now}={}){
    const safe=(value,fallback)=>typeof value==='number'&&Number.isFinite(value)?value:fallback
    time=Math.max(0,safe(time,0))
    clock=Math.max(0,safe(clock,time))
    tripTime=Math.max(0,safe(tripTime,0))
    shiftTime=Math.max(0,safe(shiftTime,0))
    sipTime=Math.max(0,safe(sipTime,0))
    sipLevel=Math.max(0,Math.min(1,safe(sipLevel,1)))
    age=Math.max(0,safe(age,0))
    blend=Math.max(0,Math.min(1,safe(blend,1)))
    slump=safe(slump,0)
    bounce=Math.max(0,safe(bounce,1))
    for(const cap of buttons){cap.position.y=.08;cap.material=cap.userData.rest}
    const cue=shift?shiftFrame(working,shiftTime):null
    if(cue){trip=cue.trip;tripTime=cue.time}
    const elapsed=tripTime
    if(trip)tripTime=travelTime(motion,trip,elapsed)
    const light=cue?cue.light:Number(working)
    const pulse=animate&&(!light||trip==='away') ? .72+.28*cos(clock*2.8) : 1
    desk.setPower(light,pulse,cue?.press)
    model.mouth.visible=false
    const typing=shift||trip||drinking?0:work.input.rhythm
    for(const arm of [model.nearArm,model.farArm]){
      arm.frame.position.set(arm.side*.687,1.355+(motion?0:.044*typing),0)
    }
    const {right,left}=work.livePose(time,typing,drinking)
    if(trip){
      travelPose(right,left,trip,tripTime,cue?.wave,cue?.beat,time)
      if(trip==='away')desk.pelvis.visible=false
    }else if(cue)shiftPose(desk,model,cue,shiftTime,right,left)
    else if(drinking)drinkPose(right,left,sipTime)
    else{
      idle.pose(right,left,action==='instinct'?'':action,age,slump,blend)
      mug.position.y=coaster.y+.105*sin(PI*bounce)
    }
    const handCue={input:work.input,time,trip,tripTime,action,age,blend,shift:cue,drinking,sipTime,id:style.pet}
    articulate(model.nearArm,0,handCue)
    articulate(model.farArm,1,handCue)
    idle.support()
    if(model.tongue){
      const sip=drinking?sweep(sipTime,1.94,2.45)-sweep(sipTime,3.9,4.4):0
      const pant=.948+.052*cos(time*tau*1.3)
      model.tongue.scale.y=pant*(1-sip)*(1-(cue?.yawn||0))
      model.tongue.visible=model.tongue.scale.y>.04
    }
    if(drinking)desk.fillCup(sipLevel*(1-sweep(sipTime,2.88,3.54)))
    let flick=0
    const climb=trip==='return'?sweep(tripTime,3.012,3.4)-sweep(tripTime,5.72,6.43):0
    model.drape(climb)
    const pivot=trip==='return'?sweep(tripTime,6.28,6.88)-sweep(tripTime,8.02,8.85):0
    desk.backPivot.rotation.x=-.375*pivot-.102*climb-.218*sweep(-hip.rotation.x,.061,.217)
      -(action==='signature'&&model.id==='fox'?.2*stretchPose(age)*blend:0)
    hem.position.z=max(0,-hip.rotation.x)*.24
    const flight=trip==='leave'?sin(PI*sweep(tripTime,1.82,2.67)):trip==='return'?sin(PI*sweep(tripTime,3.05,3.85)):0
    model.animateEars?.(time,typing,flight,drinking?sin(PI*sipTime/sipDuration):0,action,age,blend)
    if(motion){
      // 视线先找目标，再由头部跟上。空闲时在眨眼间隙短暂移开视线。
      const glance=motion.blink[0],phase=time%10
      const home=(sweep(phase,glance,glance+.14)-sweep(phase,glance+.78,glance+.94))*motion.lean*3.4
      const focusWeight=trip?sweep(trip==='return'?returnDuration-tripTime:tripTime,0,.56):
        cue?cue.framing:drinking?sweep(sipTime,0,.45)-sweep(sipTime,5.86,sipDuration):
        action&&action!=='instinct'?blend*(sweep(age,0,.34)-sweep(age,2.14,2.55)):0
      let x=home,y=-.72*typing
      if(trip){
        x=cue?.wave||0
        y=trip==='return'?.75*sin(PI*sweep(tripTime,2.41,3.68)):-.41
      }else if(cue){x=-.92*cue.slide;y=-.86*cue.slide}
      else if(drinking){x=sweep(sipTime,0,.26)-sweep(sipTime,.42,1.32);y=-.67*x}
      else if(action==='phone'||action==='pen'){
        x=-.98*sin(PI*sweep(age,0,2.55));y=.41*x
      }else if(action==='signature'&&model.id==='otter'){
        const ball=toss(age)
        x=1.109*ball.x;y=.91*ball.height-.62
      }
      const follow=work.input.phase
      const restX=lerp(home,-.82,follow),restY=lerp(-.72*typing,-.72,follow)
      x=lerp(restX,x,focusWeight);y=lerp(restY,y,focusWeight)
      const adaptation=cue?working?sweep(shiftTime,6.37,6.94):1-sweep(shiftTime,3.18,3.82):light
      flick=react(model,{time,action,age,blend,light:adaptation*(night?.48:1),typing,
        mouse:work.input,look:{x,y},focusWeight})
    }
    if(!trip)moveTail(0,0,time,false,typing,sipTime/sipDuration,time,flick)
    for(let i=0;i<eyes.length;i++){
      if(model.blink){model.blink(i,eyes[i].scale.y);continue}
      ears[i].rotation.x=-.077+typing*.105*sin(time*tau*3.4+i)
      lids[i].visible=eyes[i].scale.y<.15
      eyes[i].visible=!lids[i].visible
    }
    desk.updateLabels()
    model.groomLevel?.()
    if(state)desk.updateStation(state,clock,typing,now)
    view={trip,tripTime,framing:cue?.framing||0,action,age,blend,drinking,sipTime}
    return {trip,tripTime:elapsed}
  }
  function camera(angle,aspect){
    const {trip,tripTime,framing,action,age,blend,drinking,sipTime}=view
    const out=trip?sweep(trip==='return'?returnDuration-tripTime:tripTime,.12,1.64):0
    const a=((motion?-53:-62)+angle+16*out)*PI/180,el=.34-.1*out
    const jump=trip==='return'?sweep(tripTime,.2,2.05)-sweep(tripTime,5.7,8.12)
      :trip==='leave'?sweep(tripTime,.65,1.97)-sweep(tripTime,3.41,5.19):0
    const center=V(0,1.77,.65).lerp(V(-.22,1.86,.1),out)
    const sipView=drinking?sweep(sipTime,0,1.45)-sweep(sipTime,sipDuration-1.45,sipDuration):0
    const stretch=action==='stretch'||action==='signature'?sweep(age,0,.55)-sweep(age,1.82,2.55):0
    const rise=trip==='return'?sweep(tripTime,6.2,7.65)-sweep(tripTime,8.05,9.1):0
    center.y+=.21*sipView+.068*framing
    center.z-=1.21*jump
    center.x+=.44*desk.chair.position.x*framing
    let extent=2.56+.5*out+1.02*jump+.16*framing+.28*sipView+.13*stretch*blend+.16*rise
    if(custom){
      // 推开座椅时身体会先抬高，长耳要等离开坐垫后才收掉上沿余量。
      const inSeat=trip==='return'?sweep(tripTime,6.18,7.48):trip==='leave'?1-sweep(tripTime,1.02,1.84):0
      const tall=headroom*(1-out+.57*out*inSeat)
      center.y+=.049+.86*tall
      extent+=.122+tall
      if(style.pet==='calico'||style.pet==='fox')extent+=.149*jump
      if(style.pet==='fox')extent+=.181*out*inSeat
      if(style.pet==='otter')extent+=.098*sipView
      if(trip==='return'){
        const perch=sweep(tripTime,6.21,7.67)-sweep(tripTime,8.951,9.919)
        extent+=(.095+headroom*.626)*perch
      }
      // 转到背面时也要保留桌脚和前沿，避免为单一角度预留过多空白。
      const farX=1.607+abs(center.x),farZ=3.312-center.z
      extent=max(extent,extent*1.27/aspect,(farX*abs(cos(a))+farZ*abs(sin(a))+.094)/aspect,
        center.y*cos(el)+(farX*abs(sin(a))+farZ*max(0,cos(a)))*sin(el)+.082)
    }else extent*=max(1,1.27/aspect)
    cam.position.copy(center).add(V(12*sin(a)*cos(el),12*sin(el),12*cos(a)*cos(el)))
    cam.lookAt(center)
    cam.top=extent;cam.bottom=-extent;cam.right=extent*aspect;cam.left=-cam.right
    cam.updateProjectionMatrix()
  }
  function dispose(){
    const assets=new Set([desk.pressed,...buttons.map(cap=>cap.userData.rest)])
    scene.traverse(o=>{
      if(o.isLight&&o.shadow)assets.add(o.shadow)
      if(o.geometry)assets.add(o.geometry)
      if(o.material)assets.add(o.material)
    })
    const maps=['map','bumpMap','normalMap','roughnessMap']
    for(const asset of assets)if(asset.isMaterial)for(const prop of maps)if(asset[prop])assets.add(asset[prop])
    // 原工位的纽扣、摆件等与角色可能共用几何或材质。移座后等角色真正离场再释放。
    if(desk.pelvis.parent!==desk.seat){
      assets.delete(model.tailShade.material.map)
      desk.pelvis.traverse(o=>{
        if(!o.material)return
        assets.delete(o.geometry);assets.delete(o.material)
        for(const prop of maps)assets.delete(o.material[prop])
      })
    }
    for(const asset of assets)asset.dispose()
  }
  return {pet:style.pet,desk,model,work,idle,resetTravel,pose,camera,dispose}
}
