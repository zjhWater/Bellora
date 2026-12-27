import * as T from '../../vendor/three.module.js'
import { createSignature } from './signature.js'
import { V, ease, tau } from '../math.js'

// 揉眼时先把头靠向肩膀，按每只动物眼窝的实际位置求爪心，肩肘保持定长。
export function rubPoint(desk,model,weight,t){
  const {head,eyes,motion}=model
  const phase=motion.beat*5.7*t,stroke=Math.sin(phase)
  const rotation=new T.Quaternion().setFromEuler(new T.Euler(
    .708+.043*motion.lean+.029*stroke,-.323+motion.swivel*.44,.158+motion.lean*.28,'YXZ'))
  const center=V(-.067,2.356,.015)
  // 揉眼时沉肩，让袖口停在脸颊下方。
  model.nearArm.frame.position.addScaledVector(V(-.04,-.081,.036),weight)
  const eye=eyes[0].parent.position
  const target=eye.clone().setLength(eye.length()+.205)
  target.x+=.047*stroke
  target.y+=.039*Math.cos(phase)
  head.position.lerp(center,weight)
  head.quaternion.slerp(rotation,weight)
  target.multiply(head.scale).applyQuaternion(rotation).add(center)
  return desk.body.localToWorld(target)
}

// 道具只跟随手腕，伸手和收回都使用同一套定长骨架。
export function createIdle(desk, model) {
  const { group, cyl, box, body, hip, palmShadows } = desk
  const { head, eyes, nearArm, farArm, reach, motion } = model
  const signature=motion&&createSignature(desk,model)
  const pen = group(desk.world)
  cyl(pen, 0xffb345, 0, 0, 0, .034, .034, .59)
  cyl(pen, 0x354562, 0, .30, 0, .009, .034, .086)
  const phone = group(desk.world)
  box(phone, 0x2b4148, 0, 0, 0, .32, .54, .052, .025)
  box(phone, 0x83d7c5, 0, 0, -.026, .27, .46, .012, .005)
  if(motion){
    // 屏幕朝向角色，机背保留镜头、闪光灯和一枚小爪印。
    const {ball}=desk
    box(phone,0x526978,-.074,.186,.028,.119,.107,.021,.01)
    ball(phone,0x132838,-.092,.19,.043,.035,.035,.011)
    ball(phone,0x80d9e3,-.102,.199,.054,.009,.009,.004)
    ball(phone,0xffedc8,-.041,.189,.042,.011)
    ball(phone,0xffdc8b,0,-.059,.027,.052,.043,.005)
    for(const i of [-1,0,1])ball(phone,0xffdc8b,.046*i,.016-.019*i*i,.026,.018,.024,.005)
    for(let i=0;i<3;i++){
      box(phone,i%2?0xffe0b8:0xf3fffb,(i%2?1:-1)*.03,.127-i*.105,-.034,.169,.069,.008,.004)
    }
  }
  pen.visible = phone.visible = false

  // 转笔和托手机时，用弯曲后的真实掌面找支点。只沿道具法线移动，屏幕仍正对视线。
  const axis=V(),v=V(),local=new T.Matrix4()
  function support(){
    signature?.support()
    if(!pen.visible&&!phone.visible)return
    const prop=phone.visible?phone:pen,scale=prop.scale.x
    if(!scale)return
    // 刚取出的小道具比两个掌面顶点还窄，用同一小片掌面做连续支撑。
    const contact=Math.max(.4,scale)
    const {palm}=nearArm.hand
    palm.updateWorldMatrix(true,false)
    prop.updateWorldMatrix(true,false)
    local.copy(prop.matrixWorld).invert().multiply(palm.matrixWorld)
    const pos=palm.geometry.attributes.position
    let shift=-Infinity
    for(let i=0;i<pos.count;i++){
      const {x,y,z}=v.fromBufferAttribute(pos,i).applyMatrix4(local).multiplyScalar(scale/contact)
      if(phone.visible){
        const dx=Math.max(0,Math.abs(x)-.135),dy=Math.max(0,Math.abs(y)-.245)
        const rr=.025**2-dx*dx-dy*dy
        if(rr>=0)shift=Math.max(shift,z+.001+Math.sqrt(rr))
        if(Math.abs(x)<.135&&Math.abs(y)<.23)shift=Math.max(shift,z+.032)
      }else if(Math.abs(y)<=.295&&Math.abs(x)<.034){
        shift=Math.max(shift,z+Math.sqrt(.034**2-x*x))
      }
    }
    if(Number.isFinite(shift))prop.position.addScaledVector(axis.set(0,0,1).applyQuaternion(prop.quaternion),contact*shift-(contact-scale)*(phone.visible?.032:.034)+.0008)
  }

  function pose(right, left, action, age, slump, blendOut=1) {
    const weight = action ? blendOut * ease(0, .55, age) * (1 - ease(1.82, 2.55, age)) : 0
    head.position.lerp(V(0,2.384,-.042),weight)
    signature?.hide()
    if(signature && action==='signature'){
      pen.visible = phone.visible = false
      return signature.pose(right,left,age,weight)
    }
    const stretch = action === 'stretch' ? weight : 0
    const rub = action === 'rub' ? weight : 0
    const glance = action === 'phone' ? weight : 0
    pen.visible = action === 'pen' && weight > .15
    phone.visible = glance > .15
    if (pen.visible) pen.rotation.set(.147*Math.sin(4.2*age),.19,age*tau*(motion?.spin??1.4))
    hip.rotation.x -= .31 * stretch
    if(motion)hip.rotation.x-=.244*rub
    if(action==='pen')hip.rotation.x-=.227*weight
    head.rotation.x += .055 * slump + .18 * glance + .23 * rub - .18 * stretch
    head.rotation.y -= weight * .18
    if (motion) {
      head.rotation.z+=motion.lean*(stretch+rub)+motion.phone*glance
      head.rotation.y+=motion.swivel*weight
      if(action==='pen')head.rotation.x+=.053*weight*Math.sin(tau*age*motion.spin)
    }
    const dab=motion&&rub?rubPoint(desk,model,rub,age):null
    if (rub) for (const eye of eyes) eye.scale.y *= 1 - .94 * rub
    for (const [index, arm] of [nearArm, farArm].entries()) {
      const target = index ? left : right
      const blend = index ? stretch : weight
      if (blend) {
        const local = stretch ? (motion?motion.stretch(arm.side,age):V(arm.side * 1.09, 1.72, .19))
          : rub ? V(-.69, 1.65 + .05 * Math.sin(12 * age), .47)
          : glance ? V(-.971,1.63+.026*Math.sin(3*(motion?.spin??1.4)*age),.47)
          : V(-1.087, 1.632 + .038 * Math.sin(3*(motion?.spin??1.4)*age), .357)
        target.lerp(dab||body.localToWorld(local), blend)
        target.y+=.118*Math.sin(blend*Math.PI)
        if(index)target.z-=.106*Math.sin(blend*Math.PI)
        palmShadows[index].material.opacity *= 1 - blend
      }
      if(index&&motion&&rub)target.z-=.29*rub
      reach(arm,target,undefined,.042*weight)
    }
    if(action==='pen'||glance){
      const prop=glance?phone:pen
      nearArm.wrist.getWorldPosition(prop.position)
      const size=ease(.18,.76,weight)
      prop.position.add(glance?V(-.147,.174,.193).multiplyScalar(size):V(-.027,.035,.14).multiplyScalar(size))
      if(glance){
        const dir=phone.position.clone().sub(head.getWorldPosition(V()))
        const yaw=Math.atan2(dir.x,dir.z),pitch=Math.atan2(-dir.y,Math.hypot(dir.x,dir.z))
        phone.rotation.set(pitch,yaw,motion?.phone??0,'YXZ')
        const watch=new T.Quaternion().setFromEuler(new T.Euler(pitch-.067,yaw+.108,.56*(motion?.phone??0),'YXZ'))
        watch.premultiply(body.getWorldQuaternion(new T.Quaternion()).invert())
        head.quaternion.slerp(watch,glance)
      }
      prop.scale.setScalar(size)
    }
  }
  return { pose, pen, phone, support, hide() { signature?.hide(); pen.visible = phone.visible = false } }
}
