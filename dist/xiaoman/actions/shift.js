import { V, sweep, tau } from '../math.js'
import { leaveDuration, returnDuration } from './travel.js'
import { rubPoint } from './idle.js'

const { sin, PI } = Math
const arrive = 5.48, farewell = 3.85, pause = 1.65
export const startDuration = arrive + 3.05
export const stopDuration = farewell + pause + leaveDuration
const pulse = (t,a,b,c,d) => sweep(t,a,b) - sweep(t,c,d)

// 复用原有落脚、抓椅和起跳轨迹。下班时在起跳前放缓动作，留出挥手的时间。
export function shiftFrame(starting, t) {
  if (starting && t < arrive) {
    // 跑近时快，承重上拉、交替收腿时放缓，再顺势转回桌前。
    const u = t/arrive
    const run=Math.min(1,t/1.71)
    return { trip:'return', time:u*returnDuration+.39*sin(tau*u)+1.85*run*(1-run)**2, light:0 }
  }
  if (!starting && t >= farewell) {
    const u = t - farewell, hold = 1.44, ramp = .2
    let time = u
    if (u > hold + pause + ramp) time -= pause
    else if (u > hold + pause - ramp) time = hold + (u-hold-pause+ramp)**2/(4*ramp)
    else if (u > hold + ramp) time = hold
    else if (u > hold - ramp) time = hold - (hold+ramp-u)**2/(4*ramp)
    return { trip:'leave', time, wave:pulse(u,1.04,1.9,2.68,3.32), beat:u-1.9, light:0 }
  }
  const local = starting ? t-arrive : t
  const key = local - (starting ? 0 : 2.25)
  const light = sweep(key,.78,1.14)
  return {
    trip:'', time:0, light:starting ? light : 1-light,
    framing:starting ? pulse(local,0,.66,2.36,3.05) : pulse(t,0,.58,3.25,farewell),
    slide:pulse(key,0,.71,.97,1.6),
    press:pulse(key,.69,.79,.91,1.03),
    stretch:starting ? pulse(local,1.46,2.07,2.29,3.05) : pulse(t,0,.62,.91,1.58),
    rub:starting ? 0 : pulse(t,1.02,1.51,1.92,2.34),
    yawn:starting ? 0 : pulse(t,.43,.89,1.31,1.72),
    shake:starting ? sin(12*(local-2.19))*pulse(local,2.14,2.36,2.65,3.02) : 0
  }
}

export function shiftPose(desk,model,pose,t,right,left) {
  const { chair,wheels,seat,hip,body,powerKey,switchCap,palmShadows } = desk
  const { head,mouth,eyes,nearArm,farArm,touch,reach,motion } = model
  const { slide,stretch,rub,yawn,shake } = pose
  const lift = sin(PI*slide)
  chair.position.x = -.61*slide
  chair.position.z = -.090*slide
  for (const wheel of wheels) wheel.rotation.z = -chair.position.x/.103
  seat.rotation.y = -.062*slide
  hip.rotation.x += .102*slide - .38*stretch - .19*rub
  hip.rotation.y += .116*slide
  hip.rotation.z += .05*slide - .045*rub
  head.position.lerp(V(0,2.384,.022),Math.max(stretch,rub))
  head.position.y += .042*lift
  head.rotation.x += .19*slide + .13*stretch + .43*rub - .14*yawn
  head.rotation.y += -.395*slide - .22*rub + .14*shake
  head.rotation.z += .097*rub + .06*shake
  if(motion){
    head.rotation.z+=motion.lean*(stretch-.744*slide)+motion.swivel*yawn
    head.rotation.y+=motion.swivel*stretch+.08*shake
    head.rotation.x+=motion.lean*.39*shake
  }
  mouth.visible = yawn > .03
  mouth.scale.y = .094*yawn
  for (const eye of eyes) eye.scale.y *= 1-.96*Math.max(stretch,rub,yawn)
  // 爪尖最低点随键帽下行，抬爪跨过鼠标，另一只爪随躯干平移。
  const key = powerKey.localToWorld(V(0,switchCap.position.y+.052,0))
  key.sub(V(-touch.x,touch.y,touch.z))
  right.lerp(key,slide)
  right.y += (.147+(motion?.flick??0)*.21)*lift
  left.x -= .61*slide
  left.y += .046*lift+.046*slide
  left.z -= .148*slide+(motion?.286:0)*rub
  for (const [i,arm] of [nearArm,farArm].entries()) {
    const target = i ? left : right
    const s = arm.side
    const stretchPoint = body.localToWorld(motion?motion.stretch(s,t):V(s*1.17,1.72,.154))
    target.lerp(stretchPoint,stretch)
    target.y += .12*sin(PI*stretch)
    if(i)target.z -= .106*sin(PI*stretch)
    if (!i) {
      const cheek = motion&&rub?rubPoint(desk,model,rub,t):body.localToWorld(V(-.823,1.667+.031*sin(t*16),.44))
      target.lerp(cheek,rub)
    }
    palmShadows[i].material.opacity *= 1-Math.max(stretch,rub,slide)
    reach(arm,target,undefined,.045*Math.max(stretch,rub))
  }
}
