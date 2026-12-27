import * as T from '../../vendor/three.module.js'
import { V, Y, tau, clamp, lerp, ease, sweep } from '../math.js'
const { PI, sin, cos, max } = Math
export const leaveDuration=5.3,returnDuration=10.12
export function createTravel(desk, model) {
  const { shade, offset, chair, wheels, seat, pelvis, seatTop, seatShade, hip, body, palmShadows } = desk
  const { head, legs, hipHeight, hipForward, nearArm, farArm, tailShade, handPose, reach, moveTail, solveLeg, sitLegs } = model

  const floorShade=shade(seat,0,.009,0,2.01,1.41,.38)
  const prints=legs.map(()=>shade(seat,0,.01,0,.808,1.035,.52))
  // 相邻支撑阶段用保形三次曲线衔接，平台段的高度严格不动。
  function track(t,keys){
   let i=0
   while(i+1<keys.length-1&&t>keys[i+1][0])i++
   const a=keys[i],b=keys[i+1],dt=b[0]-a[0],u=clamp((t-a[0])/dt)
   return a.slice(1).map((v,j)=>{
     const slope=k=>(keys[k+1][j+1]-keys[k][j+1])/(keys[k+1][0]-keys[k][0])
     const m=k=>{
       if(!k||k===keys.length-1)return 0
       const x=slope(k-1),y=slope(k)
       return x*y>0?2*x*y/(x+y):0
     }
     return lerp(v,b[j+1],u*u*(3-2*u))+dt*u*(1-u)*((1-u)*m(i)-u*m(i+1))
   })
  }
  // 把髋关节的前移量计入步幅，让回程最后一只支撑脚停在起跳点。
  const style=model.motion
  const stepLength=style?.step??.56,stopPhase=.5+hipForward/stepLength
  function travel(t,back){
   const stage=back?returnDuration-t:t
   const free=sweep(stage,0,.56),turn=sweep(stage,.29,1.49)
   const walk=back?max(0,2.68-t):max(0,t-2.62)
   const distance=3.05*(walk-.15*(1-Math.exp(-walk/.15)))+.11*walk**3
   // 回来时剩余距离递减，步态相位仍要随时间前进。
   const stride=back?stopPhase-distance/stepLength:distance/stepLength
   const beat=sin(PI*stride),gait=ease(0,.51,distance)
   // 中段保持抛物线，起跳和触地附近逐渐接上静止的脚掌。
   const u=back?0:clamp((t-1.89)/.61)
   const ramp=.188
   // 对起跳、落地两端的速度积分，端点和匀速段的加速度也连续。
   const blend=x=>(x<ramp?x*(x/ramp)**2*(1-.5*x/ramp):x-ramp*.5)/(1-ramp)
   const air=u<.5?blend(u):1-blend(1-u)
   let h,z,pitch,face=0
   if(back&&t<=7.92){
     // 先压低重心再蹬地。腾空到顶点才抓椅沿，屈肘缓冲后分两次蹬上去。
     ;[h,z,pitch]=track(t,[
       [2.68,.758,1.84,.16],[2.83,.783,1.812,.136],[3.075,.565,1.808,.428],
       [3.28,.986,1.645,.457],[3.46,1.296,1.264,.645],[3.758,1.076,1.21,.46],
       [4.024,1.127,1.16,.508],[4.38,1.39,1.127,.686],[4.6,1.295,1.099,.593],
       [4.96,1.389,1.035,.685],[5.122,1.345,1.018,.67],[5.69,1.566,.846,.868],
       [5.91,1.57,.767,.851],[6.2,1.74,.569,.675],[6.59,1.816,.276,.384],
       [6.91,1.953,.087,.134],[7.92,1.895,.021,.148]])
     face=PI*(1-sweep(t,6.85,7.94))
     z+=distance;h+=(.052*beat*beat-.016)*gait
   }else if(back||stage<=1.89){
     const u=back?stage*1.89/(returnDuration-7.92):stage
     ;[h,z,pitch]=track(u,[
       [0,offset+hipHeight,0,0],[.52,offset+hipHeight,0,.119],
       [1.05,1.601,.106,.256],[1.38,1.721,.082,.349],
       [1.63,1.764,.031,.387],[1.89,1.983,.167,.215]])
     if(back){
       h-=.088*sweep(u,1.64,1.89);z-=.146*sweep(u,1.64,1.89)
       pitch-=.067*sweep(u,1.64,1.89)
     }
   }else{
     h=1.983-1.225*air+2.76*air*(1-air)-.172*(sweep(t,2.5,2.625)-sweep(t,2.625,2.88))+.074*beat*beat*gait
     z=.167+1.528*air+distance
     pitch=.215-.168*sin(PI*air)+.246*(sweep(t,2.37,2.61)-sweep(t,2.61,2.9))-.055*air
   }
   const standing=back?sweep(stage,.95,2.14):sweep(t,.86,1.82)
   // 重心依次移向抵住椅沿的脚和先踏上坐垫的脚。
   const shift=back ? .049*(sweep(t,3.73,4.1)-2*sweep(t,4.28,4.86)+2*sweep(t,5.44,5.97)-sweep(t,6.22,6.67)) : 0
   let roll=0,swing=0
   if(style&&distance>0){
     const p=PI*(style.hop?distance/stepLength:stride)
     const [rise,nod,sway,amplitude]=style.gait(sin(p),p)
     // 地面运动保持脚的支撑相位。兔子用双脚同步蹬地，企鹅重心左右交替。
     const baseRise=back?.052*beat*beat-.016:.074*beat*beat
     h+=gait*(rise-baseRise)
     pitch+=gait*nod
     roll=sway*gait
     swing=amplitude*gait
   }
   return {t,back,stage,free,turn,h,z,pitch,face,gait,stride,air,standing,distance,shift,roll,swing}
  }
  // 脚踝绕中趾旋转，脚趾压地和抵住坐垫侧边时都不随髋部滑动。
  function toePlant(y,z,angle){
   return [max(.159,y+.047*cos(angle)+.387*sin(angle)),
           z+.387*cos(angle)-.047*sin(angle),angle]
  }
  function travelLeg(leg,j,shadow){
   const {s,home,rest}=leg,{back,t,stage,air,gait,stride}=j
   let y=seatTop+.159,z=.03,pitch=0,x=s*.334
   const adopt=values=>{[y,z,pitch]=values}
   if(back&&t<6.91){
     const near=s<0
     const launch=toePlant(.104,1.453,.68*sweep(t,3.114,3.28))
     if(style){
       // 趾垫在滚动中贴着地面，脚尖随蹬地角度变化的最低点由椭圆支撑半径给出。
       const a=launch[2],c=cos(a),b=sin(a)
       const support=(y,z,h,d)=>y*c+z*b+Math.hypot(h*c,d*b)
       const toe=model.id==='penguin'?support(.054,.303,.103,.218)
         :model.id==='deer'?support(.02,.166,.137,.314)
         :max(support(.049,.387,.107,.137),support(.005,.083,.154,style.hop?.404:.355))
       launch[0]=max(.159,toe)
     }
     const contact=near?4.024:4.38,release=near?5.02:5.875
     // 椭圆趾垫随脚踝滚动，补偿接触半径的变化。
     const roll=sweep(t,contact,release)
     const brace=toePlant(1.09,.701+.01*roll*roll,-.96+.75*roll)
     if(t<=3.28)adopt(launch)
     else if(t<contact){
       // 跃起后双脚先拖在身后，前爪承重后再交替收膝找椅沿。
       adopt(track(t,[[3.28,...launch],[3.46,.73,1.557,.884],
         [3.74,.574,near?1.358:1.528,near ? .137 : .76],
         [contact-.13,.674,1.137,-.63],[contact,...brace]]))
     }else if(t<release)adopt(brace)
     else if(near){
       adopt(track(t,[[release,...brace],[5.27,1.206,1.214,-.026],[5.5,1.474,1.037,.215],
         [5.61,1.468,.821,.056],[5.82,1.41,.357,0],[6.38,1.41,.357,0],[6.91,1.385,.056,0]]))
     }else{
       adopt(track(t,[[release,...brace],[6.089,1.478,1.053,.463],[6.31,1.566,.691,.104],[6.61,1.41,.061,0],[6.91,1.385,.061,0]]))
     }
     x-=s*.044*(sweep(t,release,release+.33)-sweep(t,6.24,6.52))
   }else if(!back&&t>=1.89){
     z=.045+1.65*air-.118*sin(air*PI)
     y=1.385-1.226*air+2.63*air*(1-air)+.169*sin(PI*air)
     pitch=.48*sin(air*PI)
   }else{
     // 轮流把垂在椅沿的脚收回，双脚踩稳后起跳。
     const u=back?stage*1.89/(returnDuration-7.92):stage
     const fold=sweep(u,.678+.113*s,1.398+.113*s)
     const target=V(s*.334,seatTop+.159,.045)
     const local=home.clone().add(V(0,offset,0)).lerp(target,fold)
     local.y+=.188*sin(PI*fold)
     const step=back?sin(PI*sweep(t,6.91,7.92)*3):0
     if(back&&t<7.22)local.z+=.07*(1-sweep(t,6.91,7.22))
     local.y+=.121*max(0,step*s)**2+.022*step*step
     local.z-=j.z;local.y-=j.h-hipHeight
     solveLeg(leg,local,rest.clone().slerp(new T.Quaternion(),fold))
     shadow.material.opacity=0
     return
   }
   if(j.distance>0){
     // 支撑脚锁在地面；另一脚抬起摆到下一个落点。
     const phase=T.MathUtils.euclideanModulo(stride+(s>0?1:0),2)
     // 最后半步让摆动脚并到支撑脚旁，支撑脚不跟着身体滑走。
     const closing=back&&s>0&&stride>=0
     const swing=clamp((phase-1)/(closing?stopPhase:1))
     const advance=(closing?1:2)*ease(0,1,swing)
     z=j.z+stepLength*(back?phase-stopPhase-advance:gait*(.5-phase+advance))
     y=.159+(closing?.105:style?.foot??.16)*(back?1:gait)*sin(PI*swing)**2
     if(style?.hop){
       const cycle=j.distance/stepLength,u=cycle%1,air=clamp((u-.165)/.67)
       z=j.z+stepLength*(ease(0,1,air)-u)
       y=.159+style.foot*sin(PI*air)**2
     }
     pitch=0
   }
   const local=V(x+j.shift,y-j.h+hipHeight,(back?-1:1)*(z-j.z))
   solveLeg(leg,local,new T.Quaternion().setFromEuler(new T.Euler(pitch,0,0)),.033*gait+(back?.055*(sweep(t,3.214,3.29)-sweep(t,3.5,3.84)):0))
   const ground=z<.6&&y>1.22?seatTop:0
   shadow.position.set(x*(back?-1:1),ground+.006,z+(back?-.135:.135))
   shadow.material.opacity=.47*(1-ease(.155,.38,y-ground))
  }
  function travelPose(right,left,trip,tripTime,wave=0,beat=0,clock=tripTime){
   const j=travel(tripTime,trip==='return')
   const {back,t,stage,h,z,free,turn,gait,face,standing}=j
   pelvis.visible=floorShade.visible=j.distance<9.5
   for(const p of prints)p.visible=pelvis.visible
   chair.position.set(-.1*turn,0,-1.22*sweep(stage,.218,1.32))
   for(const wheel of wheels)wheel.rotation.z=chair.position.z/.103
   seat.rotation.y=seat.rotation.y*(1-free)-2.16*turn
   pelvis.position.set(j.shift,h-hipHeight,z)
   pelvis.rotation.y=face
   hip.rotation.set(lerp(hip.rotation.x,j.pitch,free),hip.rotation.y*(1-free),hip.rotation.z*(1-free)+j.roll,'ZXY')
   const chin=back ? .156*(sweep(t,3.85,4.67)-sweep(t,6.03,6.77)) : 0
   head.rotation.set(lerp(head.rotation.x,-.7*j.pitch+.07-chin+.125*(1-standing)+.024*gait*cos(PI*j.stride*2),free),
     lerp(head.rotation.y,-.24*(1-turn)-.354*(back?sweep(t,6.5,6.94)-sweep(t,7.45,7.97):0),free),head.rotation.z*(1-free))
   // 肩以下向椅沿俯身时抬头，头颈沿脊柱转动。
   const neck=1.16*ease(.18,.49,j.pitch)
   // 先转身回望，再从肩带动前爪，挥动时手腕比肘晚半拍。
   const swingBack=sin(tau*2*beat)
   hip.rotation.y+=.46*wave
   hip.rotation.z-=.062*wave
   head.rotation.y+=.83*wave
   head.rotation.z+=(.1+.032*swingBack)*wave
   if(style){
     head.rotation.z+=wave*style.lean-.281*j.roll
     head.rotation.y+=wave*.085*cos(tau*style.beat*beat)
     head.rotation.x+=style.lean*sin(PI*j.air)
   }
   const brace=back?sweep(t,3.12,3.54)-sweep(t,5.81,6.51):0
   head.position.lerp(V(0,2.384+neck*(cos(head.rotation.x)-1)-.051*brace,
     .086+neck*sin(head.rotation.x)-.41*brace*ease(.14,.89,j.pitch)),free)
   for(let i=0;i<legs.length;i++)travelLeg(legs[i],j,prints[i])
   for(const arm of [nearArm,farArm]){
     const s=arm.side
     const swing=style?(style.hop?1:s)*j.swing:s*gait*.275*(back?cos(PI*j.stride):sin(PI*j.stride))
     const raised=sin(PI*j.air)
     const hang=V(s*(.763+.27*raised),1.006-.178*standing+.205*raised,.422-.225*standing+swing+.217*raised)
     if(style){
       hang.x+=s*(model.id==='penguin'?.284*standing:style.flick*raised)
       hang.y+=.085*s*raised*style.lean
       if(style.hop)hang.y+=.147*gait
     }
     // 起跳时绕肩向前摆臂，再从椅沿上方向下扣住，避免腕点穿过肩膀。
     if(back&&t>=2.49&&t<3.52){
       const angle=.358-.655*sweep(t,2.73,3.04)+2.18*ease(3.04,3.36,t-.012*s)
       hang.lerp(V(s*.763,1.355-.563*cos(angle),.563*sin(angle)),sweep(t,2.49,2.955))
     }
     body.localToWorld(hang)
     const support=back?sweep(t,3.282+.02*s,3.49+.02*s)-sweep(t,5.69+.082*s,6.27+.082*s):0
     // 左右腕点以椅面为基准，不随重心上移；脚蹬直后才依次松开。
     const shift=s<0?sweep(t,4.58,5.15):0
     const grip=seat.localToWorld(V(-s*(.569+.043*shift),seatTop-model.touch.y+.002+.01*shift+.105*sin(PI*shift),.349-.32*shift))
     hang.lerp(grip,support)
     const target=(s<0?right:left).lerp(hang,free)
     // 转椅前先抬爪越过键盘，坐稳后反向落爪。
     target.y+=.212*sin(PI*free)
     if (s>0 && wave) {
       const greet=body.localToWorld(style?style.wave(tau*beat*style.beat):V(1.107+.132*swingBack,1.777-.116*swingBack,.212))
       target.lerp(greet,wave)
     }
     const yaw=seat.rotation.y+face
     const pose=new T.Quaternion().setFromEuler(new T.Euler(-.36-.413*(1-standing)-swing*1.25,s*yaw,0,'YXZ'))
     const grasp=new T.Quaternion().setFromAxisAngle(Y,s*(seat.rotation.y+PI)).multiply(handPose)
     pose.slerp(grasp,support)
     if (s>0 && wave) {
       const greeting=new T.Quaternion().setFromEuler(new T.Euler(-2.7,yaw+.46,.42*sin(tau*(style?.beat??2)*beat-.5),'YXZ'))
       pose.slerp(greeting,wave)
     }
     reach(arm,target,handPose.clone().slerp(pose,free),.062*free*(1-support),support)
   }
   const floor=back?1-.55*sweep(t,3.19,3.5)-.45*sweep(t,4.83,5.68):sweep(t,1.88,2.48)
   const tailUp=back?1-sweep(t,7.67,8.84):sweep(t,1.07,2.21)
   moveTail(tailUp,back?1-sweep(t,7.26,7.91):sweep(z,2.76,5.3),clock,back,0,0,t)
   tailShade.material.opacity=.46*(1-tailUp)
   floorShade.position.z=z;floorShade.material.opacity=.41*floor
   seatShade.material.opacity=.45*(1-floor)*(1-.68*standing)
   for(const shadow of palmShadows)shadow.material.opacity*=1-free
  }
  function resetTravel(){
   chair.position.set(0,0,0)
   for(const wheel of wheels)wheel.rotation.z=0
   pelvis.visible=true;pelvis.position.set(0,offset,0);pelvis.rotation.y=0
   head.position.set(0,2.384,.086)
   seatShade.material.opacity=.45;tailShade.material.opacity=.46
   floorShade.material.opacity=0
   for(const p of prints)p.material.opacity=0
   sitLegs()
  }
  resetTravel()

  return { travelPose, resetTravel }
}
