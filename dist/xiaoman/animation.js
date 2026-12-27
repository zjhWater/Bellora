import { instinctDuration } from './animals/instinct.js'
import { createStage } from './stage.js'
import { V, sweep } from './math.js'
import { appearance } from './catalog.js'
import { createPicker, createRegion } from './interaction.js'
import { sipDuration } from './actions/drink.js'
import { leaveDuration, returnDuration } from './actions/travel.js'
import { startDuration, stopDuration } from './actions/shift.js'
import { createQualityGovernor } from './quality.js'

const { cos, min } = Math
export function createXiaoman(canvas) {
  const dpr=Number(globalThis.devicePixelRatio)
  const maxRatio=Number.isFinite(dpr)&&dpr>0?min(dpr,1.5):1
  const quality=createQualityGovernor(maxRatio,maxRatio)
  const renderClock=()=>globalThis.performance?.now?.()??Date.now()
  let stage, previous, desk, work, renderer, pick, snapshot, current = ''
  function changeLook(settings) {
    const look=appearance(settings.appearance)
    const key=[look.pet,look.table,look.chair,look.computer].join('/')
    if (key===current) return false
    const next=createStage(canvas,renderer,look,stage)
    previous=stage
    stage=next
    desk=stage.desk
    work=stage.work
    renderer=desk.renderer
    pick=createPicker(desk,canvas).pick
    current=key
    updateRegion('')
    lastScene=''
    drinking=false; sipTime=0; action=''
    return true
  }
  const updateRegion = createRegion(canvas)
  const sight=V(),front=V()
  let layout = ''
  let angle = Number(localStorage.getItem('xiaoman.angle')) % 360 || 0
  let rotating = false, viewFrame = 0
  let visible = false, following = false, animate = false, seated = false
  let wasAway = null, drinks = null, working = false, time = 0
  let shift = false, shiftTime = 0, clock = 0
  let trip = '', tripTime = 0, drinking = false, sipTime = 0
  let frame = 0, last = 0, action = '', age = 0, release = 0, slump = 0, wasFull = false, night = false
  let bounce = 1, lastScene = ''
  let waterLevel = 0, sipLevel = 0, settling = false, nextAction = ''
  const releaseTime = () => action === 'signature' || action === 'stretch' ? .46 : .32

  // 只移动相机，避免拖动时重复推进骨骼和动作。松手后再更新桌面穿透范围。
  function setAngle(degrees, dragging) {
    // 重置视角和快速拖动也会改变轮廓，即使两次操作之间没有渲染过渡帧。
    updateRegion('')
    angle = degrees % 360
    rotating = dragging
    if (!dragging) localStorage.setItem('xiaoman.angle', String(angle))
    if (!viewFrame) viewFrame = requestAnimationFrame(drawView)
  }

  function paint(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!visible||!w||!h||!stage)return
   const ratio=quality.ratio
   if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
     renderer.setPixelRatio(ratio)
     renderer.setSize(w,h,false)
   }
   const base={time,clock,working:settling||working,animate,action,age,night,
     blend:1-sweep(release,0,releaseTime()),slump,bounce,state:snapshot}
   if(settling)stage.pose(base)
   else{
     const view=stage.pose({...base,trip,tripTime,shift,shiftTime,drinking,sipTime,sipLevel})
     trip=view.trip
     tripTime=view.tripTime
   }
   drawView()
  }

  function drawView() {
   if (viewFrame) cancelAnimationFrame(viewFrame)
   viewFrame = 0
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!visible||!w||!h)return
   stage.camera(angle,w/h)
   const started=renderClock()
   renderer.render(desk.scene,desk.cam)
   if(quality.observe(renderClock()-started)){
     renderer.setPixelRatio(quality.ratio)
     renderer.setSize(w,h,false)
   }
   updateRegion(shift || rotating || drinking || action || (trip && trip !== 'away') ? '' : layout)
  }
  function stopSip(){
   drinking=false;sipTime=0
   desk.mug.position.copy(desk.coaster);desk.mug.rotation.set(0,0,0)
   desk.fillCup(waterLevel)
   desk.cupShadow.material.opacity=.43
   stage.resetTravel()
  }

  function tick(now) {
    frame = 0
    if (!visible || !animate) return
    frame = requestAnimationFrame(tick)
    clock = now / 1000
    // 离座后仅在能看到屏幕时全速播放。为向内偏转的星轨副屏多留约 19 度。
    if (trip === 'away') {
      const watching = working && desk.cam.getWorldDirection(sight).dot(desk.screen.getWorldDirection(front)) < .33
      if (watching || now-last >= 100) {
        last=now
        desk.setPower(Number(working),.72+.28*cos(clock*2.8),0)
        desk.updateStation(snapshot,clock,0)
        drawView()
      }
      return
    }
    // 用显示器的刷新时钟推进所有可见动作。后台恢复时不一次跨过抓握或落脚。
    const dt = last ? min(.05,Math.max(0,(now-last)/1000)) : 0
    last = now
    time += dt
    bounce = min(1, bounce + dt * 2)
    if (settling || !shift && !drinking && !trip) {
      // 手中有道具时先收爪，保留队列中的下一拍，避免隔空按键。
      if (settling || !action || !release || action === 'instinct') work.advance(dt)
      if (action) {
        age += dt
        if (release > 0) release += dt
        if (age >= (action === 'instinct' ? instinctDuration : 2.55) || release >= releaseTime()) {
          action = ''
          release = 0
        }
      }
      if (settling && !action && work.resting()) ready()
    } else if (shift) {
      shiftTime += dt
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
        stage.resetTravel()
      }
    }
    paint()
  }

  function motion(m) {
    if (!following || shift || trip || drinking) return
    // 新输入优先于还没开始的空闲动作。
    nextAction = ''
    settling = false
    if (action && !release) release = Number.EPSILON
    work.motion(m)
  }

  // 先沿原轨迹放开按键、收回道具，再从同一坐姿进入取杯、离座或下班。
  function freeHands(next = '') {
    work.release()
    if (action && !release) release = Number.EPSILON
    nextAction = next
    settling = !!action || !work.resting()
    if (!settling) ready()
  }
  function ready() {
    settling = false
    action = nextAction
    age = release = 0
    nextAction = ''
  }

  function settle() {
    nextAction = ''
    settling = false
    shift = false
    shiftTime = 0
    stage.resetTravel()
    trip = seated ? '' : 'away'
    tripTime = seated ? 0 : leaveDuration
    bounce = 1
    desk.mug.position.copy(desk.coaster)
  }

  function skipShift() {
    if (!shift) return false
    action = ''
    stage.idle.hide()
    work.reset()
    settle()
    paint()
    return true
  }

  function sync(show, active, state, options) {
    const rt = state.runtime, away = rt.away
    snapshot = state
    const swapped = changeLook(state.settings)
    const changed = wasAway !== away
    const resume = !swapped && show && visible && animate && options.animate
    const powerChanged = working !== rt.pcOn
    const wasSeated = seated
    const enabled = state.settings.waterOn
    const level = min(1, state.day.waterMs / 3600000)
    const full = enabled && !!state.day.fullSince
    const redraw = [show, active, rt.pcOn, away, enabled, options.animate, options.night,
      options.slump, state.settings.waterColor, state.day.drinks, Math.floor(level * 100), full, options.layout, state.settings.waterGoal,
      rt.nextDueAt,rt.pausedUntil,Math.floor(Date.now()/60000)].join('/')
    layout = options.layout
    if (!layout) updateRegion('')
    if (!resume) work.reset()
    else if (!active && following && !changed && !powerChanged) work.release()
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
      if (resume && wasSeated && !seated && (shift || trip === 'leave')) freeHands()
    } else if (enabled && !shift && !trip && !drinking && state.day.drinks > drinks) {
      freeHands()
      sipLevel = waterLevel
      drinking = true
      sipTime = 0
    } else if (full && !wasFull && seated) bounce = 0
    if (shift || trip || drinking || !animate || !seated) {
      if (!settling) {
        action = ''
        stage.idle.hide()
      }
    } else if (options.gesture && (options.gesture === 'stretch' || work.input.energy < .1 && !work.input.down)) {
      if (action !== options.gesture) freeHands(options.gesture)
    }
    slump = animate ? options.slump : 0
    wasFull = full
    wasAway = away
    drinks = state.day.drinks
    desk.mug.visible = desk.cupShadow.visible = enabled
    desk.water.material.color.set(state.settings.waterColor)
    waterLevel = level
    if (!drinking) desk.fillCup(level)
    night = options.night
    desk.hemi.color.setHex(night ? 0xffdfbb : 0xfff6ec)
    if (visible && (lastScene !== redraw || options.gesture)) paint()
    previous?.dispose()
    previous=null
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
  return { sync, motion, pick: (x,y) => pick?.(x,y), skipShift, get shifting() { return shift }, setAngle, get angle() { return angle } }
}
