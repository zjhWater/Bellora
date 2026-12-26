import { V, tau, sweep } from './math.js'
import { createScene } from './scene.js'
import { createModel } from './model.js'
import { createPicker, createRegion } from './interaction.js'
import { createWork } from './actions/work.js'
import { createDrink, sipDuration } from './actions/drink.js'
import { createTravel, leaveDuration, returnDuration } from './actions/travel.js'
import { shiftFrame, shiftPose, startDuration, stopDuration } from './actions/shift.js'
import { createIdle } from './actions/idle.js'

const { sin, cos, min, max } = Math
const rad = Math.PI / 180
export function createXiaoman(canvas) {
  const desk = createScene(canvas)
  const model = createModel(desk)
  const { renderer, cam, scene, buttons, hip, mug, coaster, water, cupShadow } = desk
  const { hem, eyes, lids, ears, moveTail } = model
  const work = createWork(desk, model)
  const idle = createIdle(desk, model)
  const { drinkPose } = createDrink(desk, model)
  const { travelPose, resetTravel } = createTravel(desk, model)
  const { pick } = createPicker(desk, canvas)
  const updateRegion = createRegion(canvas)
  let layout = ''
  let angle = Number(localStorage.getItem('xiaoman.angle')) % 360 || 0
  let rotating = false, viewFrame = 0
  let visible = false, following = false, animate = false, seated = false
  let wasAway = null, drinks = null, working = false, time = 0
  let shift = false, shiftTime = 0, clock = 0
  let framing = 0
  let trip = '', tripTime = 0, drinking = false, sipTime = 0
  let frame = 0, last = 0, action = '', age = 0, slump = 0, wasFull = false
  let bounce = 1, lastScene = ''
  let waterLevel = 0, sipLevel = 0

  // 只移动相机，避免拖动时重复推进骨骼和动作。松手后再更新桌面穿透范围。
  function setAngle(degrees, dragging) {
    // 重置视角和快速拖动也会改变轮廓，即使两次操作之间没有渲染过渡帧。
    updateRegion('')
    angle = degrees % 360
    rotating = dragging
    if (!dragging) localStorage.setItem('xiaoman.angle', String(angle))
    if (!viewFrame) viewFrame = requestAnimationFrame(drawView)
  }

  function setLights(light, press = 0) {
    const pulse = animate && (!light || trip === 'away') ? .72+.28*cos(clock*2.8) : 1
    desk.setPower(light,pulse,press)
  }

  function paint(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!visible||!w||!h)return
   const ratio=min(devicePixelRatio,1.5)
   if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
     renderer.setPixelRatio(ratio)
     renderer.setSize(w,h,false)
   }
   for(const cap of buttons){cap.position.y=.08;cap.material=cap.userData.rest}
   const pose = shift ? shiftFrame(working,shiftTime) : null
   framing = pose?.framing || 0
   if (pose) {
     trip = pose.trip
     tripTime = pose.time
   }
   setLights(pose ? pose.light : Number(working),pose?.press)
   model.mouth.visible=false
   const typing = shift || trip || drinking ? 0 : work.input.rhythm
   const { right, left } = work.livePose(time,typing,drinking)
   if (trip) {
     travelPose(right,left,trip,tripTime,pose?.wave,pose?.beat)
     if (trip === 'away') desk.pelvis.visible=false
   }
   else if (pose) shiftPose(desk,model,pose,shiftTime,right,left)
   else if (drinking) drinkPose(right,left,sipTime)
   else {
     idle.pose(right,left,action,age,slump)
     mug.position.y = coaster.y + .105 * sin(Math.PI*bounce)
   }
   if (drinking) desk.fillCup(sipLevel * (1 - sweep(sipTime, 2.88, 3.54)))
   if (!trip) moveTail(0,0,time,false,typing,sipTime/sipDuration)
   hem.position.z=max(0,-hip.rotation.x)*.24
   for(let i=0;i<eyes.length;i++){
     ears[i].rotation.x=-.077+typing*.105*sin(time*tau*3.4+i)
     lids[i].visible=eyes[i].scale.y<.15
     eyes[i].visible=!lids[i].visible
   }
   drawView()
  }

  function drawView() {
   if (viewFrame) cancelAnimationFrame(viewFrame)
   viewFrame = 0
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!visible||!w||!h)return
   const out=trip?sweep(trip==='return'?returnDuration-tripTime:tripTime,.12,1.64):0
   const a=(-62+angle+16*out)*rad,el=.34-.1*out
   // 扒椅和蹬腿时为身后伸直的尾巴留白，走远后回到完整的空工位。
   const jump = trip === 'return' ? sweep(tripTime, .2, 2.05) - sweep(tripTime, 5.7, 8.12)
     : trip === 'leave' ? sweep(tripTime, .65, 1.97) - sweep(tripTime, 3.41, 5.19) : 0
   const center=V(0,1.77,.65).lerp(V(-.22,1.86,.1),out)
   center.z -= 1.21 * jump
   center.x += .44 * desk.chair.position.x * framing
   center.y += .068 * framing
   cam.position.copy(center).add(V(12*sin(a)*cos(el),12*sin(el),12*cos(a)*cos(el)))
   cam.lookAt(center)
   cam.top=2.56+.5*out+1.02*jump+.16*framing;cam.bottom=-cam.top;cam.right=cam.top*w/h;cam.left=-cam.right
   cam.updateProjectionMatrix()
   renderer.render(scene,cam)
   updateRegion(shift || rotating || drinking || action || (trip && trip !== 'away') ? '' : layout)
  }
  function stopSip(){
   drinking=false;sipTime=0
   mug.position.copy(coaster);mug.rotation.set(0,0,0)
   desk.fillCup(waterLevel)
   cupShadow.material.opacity=.43
   resetTravel()
  }

  function tick(now) {
    frame = 0
    if (!visible || !animate) return
    frame = requestAnimationFrame(tick)
    clock = now / 1000
    // 空工位只刷新呼吸灯，不重算骨骼和尾巴。
    if (trip === 'away') {
      if (now-last >= 100) {
        last=now
        setLights(Number(working))
        drawView()
      }
      return
    }
    const moving = shift || trip || drinking || action || bounce < 1
    const input = work.input
    const busy = moving || input.energy > .08 || input.travel < .4 || input.clickAge < .35 ||
      (input.phase > 0 && input.phase < 1) || input.paws.some(p => p.age < .54)
    if (now - last < (shift ? 15 : busy ? 30 : 96)) return
    const dt = last ? min(.1,(now-last)/1000) : 0
    last = now
    bounce = min(1, bounce + dt * 2)
    if (shift) {
      shiftTime += dt
      time = (time + dt) % 10
      if (shiftTime >= (working ? startDuration : stopDuration)) settle()
    } else if (drinking) {
      sipTime += dt
      if (sipTime >= sipDuration) stopSip()
    } else if (trip) {
      tripTime += dt
      if (trip === 'leave' && tripTime >= leaveDuration) {
        trip = 'away'
        tripTime = leaveDuration
      } else if (trip === 'return' && tripTime >= returnDuration) {
        trip = ''
        tripTime = 0
        resetTravel()
      }
    } else {
      work.advance(dt)
      time = (time + dt) % 10
      if (action && (age += dt) >= 2.55) action = ''
    }
    paint()
  }

  function motion(m) {
    if (!following || shift || trip || drinking) return
    // 用户开始操作时优先响应输入，空闲帧后从抬爪开始。
    if (action) { action = ''; idle.hide() }
    const now = performance.now()
    if (now - last > 60) last = now - 32
    work.motion(m)
  }

  function settle() {
    shift = false
    shiftTime = 0
    resetTravel()
    trip = seated ? '' : 'away'
    tripTime = seated ? 0 : leaveDuration
    bounce = 1
    mug.position.copy(coaster)
  }

  function skipShift() {
    if (!shift) return false
    settle()
    paint()
    return true
  }

  function sync(show, active, state, options) {
    const rt = state.runtime, away = rt.away
    const changed = wasAway !== away
    const resume = show && visible && animate && options.animate
    const powerChanged = working !== rt.pcOn
    const wasSeated = seated
    const enabled = state.settings.waterOn
    const level = min(1, state.day.waterMs / 3600000)
    const full = enabled && !!state.day.fullSince
    const redraw = [show, active, rt.pcOn, away, enabled, options.animate, options.night,
      options.slump, state.settings.waterColor, state.day.drinks, Math.floor(level * 100), full, options.layout].join('/')
    layout = options.layout
    if (!layout) updateRegion('')
    if (!active && following || changed || powerChanged || !resume) work.reset()
    visible = show
    following = active
    working = rt.pcOn
    seated = working && !away
    animate = show && options.animate
    if (!resume || powerChanged || changed || drinking && !enabled) {
      if (drinking) stopSip()
      settle()
      last = 0
      if (resume && powerChanged && (seated || wasSeated)) {
        shift = true
        trip = working ? 'return' : ''
      } else if (resume && working && changed) {
        trip = away ? 'leave' : 'return'
        tripTime = 0
      }
    } else if (enabled && !shift && !trip && !drinking && state.day.drinks > drinks) {
      work.reset()
      sipLevel = waterLevel
      drinking = true
      sipTime = 0
    } else if (full && !wasFull && seated) bounce = 0
    if (!animate || shift || trip || drinking || !seated) {
      action = ''
      idle.hide()
    } else if (options.gesture && (options.gesture === 'stretch' || work.input.energy < .1 && !work.input.down)) {
      action = options.gesture
      age = 0
    }
    slump = animate ? options.slump : 0
    wasFull = full
    wasAway = away
    drinks = state.day.drinks
    mug.visible = cupShadow.visible = enabled
    water.material.color.set(state.settings.waterColor)
    waterLevel = level
    if (!drinking) desk.fillCup(level)
    desk.hemi.color.setHex(options.night ? 0xffdfbb : 0xfff4e4)
    if (visible && (lastScene !== redraw || options.gesture)) paint()
    lastScene = redraw
    if (!animate) {
      cancelAnimationFrame(frame)
      frame = last = 0
    } else if (!frame) {
      last = 0
      frame = requestAnimationFrame(tick)
    }
  }
  new ResizeObserver(paint).observe(canvas)
  return { sync, motion, pick, skipShift, get shifting() { return shift }, setAngle, get angle() { return angle } }
}
