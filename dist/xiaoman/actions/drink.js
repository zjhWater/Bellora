import * as T from '../../vendor/three.module.js'
import { grip, gripPose } from '../animals/paws.js'
import { V, lerp, sweep } from '../math.js'
const { PI, sin } = Math
export const sipDuration=6.4
export function createDrink(desk, model) {
  const { chair, wheels, seat, hip, buttons, palmShadows, mug, coaster, cupShadow } = desk
  const { head, eyes, nearArm, farArm, handPose, reach, motion } = model

  const lip=V(0,.264,-.224)
  function drinkPose(right,left,sipTime){
   const t=sipTime
   const arc=(a,b,c,d)=>sweep(t,a,b)-sweep(t,c,d)
   const free=arc(0,.55,5.84,6.4),roll=arc(.36,1.49,4.9,6.04)
   const grasp=arc(1.06,1.71,4.68,5.33),lift=arc(1.76,2.5,3.9,4.63)
   const close=arc(2.15,2.86,3.58,4.24)
   const tip=motion?motion.sip(t):arc(2.82,3.15,3.32,3.66)
   const swallow=sin(PI*sweep(t,3.04,3.53))
   const watch=arc(.02,.56,5.83,6.31)*(1-roll)
   // 先收爪，再随椅子横移。杯底离开杯垫后才转向。
   const retreat=arc(1.94,2.75,3.7,4.45)
   chair.position.x=coaster.x*roll-.59*retreat
   chair.position.z=-.31*retreat
   for(const wheel of wheels)wheel.rotation.z=-chair.position.x/.103
   seat.rotation.y=seat.rotation.y*(1-free)-(.365+(motion?.swivel??0))*retreat
   hip.rotation.set(lerp(hip.rotation.x,.13+.054*grasp-.214*lift-.114*close-.075*tip,free),
     lerp(hip.rotation.y,.103*watch,free),hip.rotation.z*(1-free),'ZXY')
   head.position.lerp(V(0,2.384,.086),free)
   head.rotation.set(lerp(head.rotation.x,.123-.067*grasp+.659*close-.036*tip+.017*swallow,free),
     lerp(head.rotation.y,.325*watch,free),lerp(head.rotation.z,(motion?.lean??-.04)*watch,free))
   for(const eye of eyes)eye.scale.y=lerp(eye.scale.y,1-.953*arc(2.72,2.95,3.57,3.86),free)
   for(const shadow of palmShadows)shadow.material.opacity*=1-free
   if(free>.4)for(const key of buttons){key.position.y=.08;key.material=key.userData.rest}
   // 从嘴部反算杯心，啜饮时让杯沿围绕接触点转动。
   const pitch=-.066*lift-.254*close-.221*tip
   mug.rotation.set(pitch,seat.rotation.y,0,'YXZ')
   const reference=V(0,-.344,1.064)
   const snout=model.lip||reference
   // 长吻略收下巴、短喙向前探，让两只手腕始终够得到把手。
   if(model.lip)head.position.addScaledVector(reference.clone().sub(snout).multiply(head.scale).applyQuaternion(head.quaternion),close)
   const atMouth=head.localToWorld(snout.clone()).sub(lip.clone().applyQuaternion(mug.quaternion))
   mug.position.copy(coaster)
   if(lift>0){
     const held=seat.localToWorld(V(0,coaster.y+.121*lift+.052*sin(PI*lift),coaster.z-.216*lift))
     mug.position.lerpVectors(held,atMouth,close*close*close)
   }
   cupShadow.material.opacity=.43*(1-lift)
   for(const [i,arm] of [nearArm,farArm].entries()){
     const s=arm.side
     const gathered=motion?motion.carry(s):V(s*.63,2.075,.514)
     gathered.y+=.078*sin(PI*grasp)
     // 合掌前先从杯把正后方靠近，避免腕部横向扫过杯壁。
     gathered.z-=.235*sin(PI*grasp)
     const carry=seat.localToWorld(gathered)
     const hold=mug.localToWorld(V(s*grip.x,grip.y,grip.z))
     const target=(i?left:right).lerp(carry,free).lerp(hold,grasp)
     target.y+=.079*sin(PI*free)
     const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,s*seat.rotation.y,0,'YXZ')).multiply(gripPose)
     reach(arm,target,handPose.clone().slerp(q,free))
   }
  }

  return { drinkPose }
}
