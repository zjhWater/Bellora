import * as T from '../../vendor/three.module.js'
import { pile } from './pile.js'
import { V, clamp, ease, sweep, tau } from '../math.js'
const {sin,cos,PI,exp}=Math

export const grip=V(.406,.086,-.457)
export const gripPose=new T.Quaternion().setFromEuler(new T.Euler(-1.34,-.38,0,'YXZ'))

// 在与杯把一起运动的坐标里预先算好握姿。掌面沿把手外壁弯曲，掌侧留一处对握的突起。
function handleSurface(desk,angle){
  const {path,radius,tubularSegments}=desk.handles[1].geometry.parameters
  const inverse=gripPose.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),-angle)).invert()
  const curve=path.getSpacedPoints(tubularSegments).map(p=>p.sub(grip).applyQuaternion(inverse))
  // 沿合掌方向把杯把压印到掌面。即使爪尖伸得很长，也只会贴上朝向掌心的半侧。
  const axis=V(.49,0,-.87).normalize().applyQuaternion(inverse)
  const flat=curve.map(c=>c.clone().addScaledVector(axis,-c.dot(axis)))
  const lines=flat.slice(1).map((p,i)=>new T.Line3(flat[i],p))
  const base=V(),hit=V(),r=radius+.026
  return p=>{
    const height=p.dot(axis)
    base.copy(p).addScaledVector(axis,-height)
    let lift=0
    for(const [i,line] of lines.entries()){
      const u=line.closestPointToPointParameter(base,true)
      const gap=r*r-line.at(u,hit).distanceToSquared(base)
      if(gap>0){
        const h=hit.lerpVectors(curve[i],curve[i+1],u).dot(axis)
        lift=Math.max(lift,h+Math.sqrt(gap)-.025-height)
      }
    }
    p.addScaledVector(axis,lift)
  }
}

// 整只爪只使用一张连续的外皮。前端是一道浅趾缝，鹿蹄有深缝，企鹅的鳍保持光滑。
export function createPaw(desk,wrist,id,coat){
  const hoof=id==='deer',fin=id==='penguin'
  const tilt=fin?.954:hoof?1.192:1.085
  const fit=handleSurface(desk,tilt)
  const g=new T.BufferGeometry().copy(new T.SphereGeometry(1,44,32))
  const pos=g.attributes.position.setUsage(T.DynamicDrawUsage)
  const neutral=new Float32Array(pos.array.length),wrap=new Float32Array(neutral.length)
  const bend=new Float32Array(neutral.length),spread=new Float32Array(neutral.length)
  const press=new Float32Array(neutral.length),colors=new Float32Array(neutral.length)
  const fur=new T.Color(coat),shade=fur.clone(),tip=new T.Color(fin?0x818699:0x291e26)
  const width=fin?.114:hoof?.139:id==='hamster'?.135:.148
  const depth=fin?.178:hoof?.159:id==='panda'?.178:id==='hamster'?.15:.168
  const v=V()
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),k=3*i
    const distal=ease(.043,.96,-y)
    const seam=fin?0:exp(-((z+.056)**2)/(hoof?.014:.031))*distal
    const a=width*x*(1-.053*y)-.019*distal
    const b=-.024+y*(fin?.205:.189)+(hoof?.039:.013)*seam
    const c=z*depth*(1-.073*y)
    v.set(a,b,c).toArray(neutral,k)
    shade.copy(fur)
    if(hoof)shade.lerp(tip,.64*ease(.09,.83,-y))
    if(fin)shade.lerp(tip,.43*ease(.1,.88,x))
    shade.multiplyScalar(1-seam*(hoof?.73:.21)).toArray(colors,k)
    // 屈伸由腕侧向前缘递增。落键时只提起非受力侧，接触点始终保持原位。
    const curl=distal*(fin?.36:hoof?.17:1)
    const theta=.642*curl
    v.set(a*cos(theta)-b*sin(theta)-a,b*cos(theta)+a*sin(theta)-b,-.036*c*curl).toArray(bend,k)
    v.set(-.023*distal,.012*distal,c*.133*distal).toArray(spread,k)
    const lift=ease(.003,-.092,c)*distal
    v.set(-.023*lift,.037*lift,-.011*lift).toArray(press,k)
    const thumb=fin||hoof?0:ease(.008,.107,a)*ease(-.025,.05,b)*ease(.112,.044,b)*ease(-.031,.097,c)
    v.set(a+.069*distal+.074*thumb,b+.021*distal-.048*thumb,c-.027*thumb)
    fit(v)
    v.x-=a;v.y-=b;v.z-=c
    v.toArray(wrap,k)
  }
  pos.array.set(neutral)
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.computeVertexNormals()
  g.boundingSphere=new T.Sphere(V(),.34)
  const mat=desk.material(0xffffff,{vertexColors:true,roughness:hoof?.5:.91})
  const palm=desk.mesh(wrist,g,mat,0,0,0)
  if(!fin&&!hoof)pile(desk,palm,id,45,true)
  let lastCurl=0,lastOpen=0,lastGrip=0,lastLoad=0
  function deform(curl,open,grasp,load){
    if(curl===lastCurl&&open===lastOpen&&grasp===lastGrip&&load===lastLoad)return
    lastCurl=curl;lastOpen=open;lastGrip=grasp;lastLoad=load
    for(let i=0;i<neutral.length;i++){
      pos.array[i]=neutral[i]+curl*bend[i]+open*spread[i]+grasp*wrap[i]+load*press[i]
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
  }
  return {tilt,deform,palm}
}

// 腕关节先确定作业平面，抬腕、落爪、回弹依次错开。
// 抓握和承重在腕点附近完成，肘腕间距保持不变。
export function articulate(arm,index,cue){
  const {hand,wrist}=arm
  const {input,time,trip,tripTime,action,age,blend,shift,drinking,sipTime,id}=cue
  const {load:down,lift}=input.paws[index]
  const mouse=index?0:sweep(input.phase,0,1)
  const gesture=action&&action!=='instinct'?blend*(sweep(age,0,.52)-sweep(age,1.82,2.55)):0
  let curl=0,fan=0,roll=0,flex=0,grip=0,load=0,flutter=0
  if(drinking){
    const u=sipTime
    grip=sweep(u,.997,1.539)-sweep(u,4.858,5.397)
    fan=sweep(u,.48,1.03)-sweep(u,1.03,1.539)+sweep(u,4.858,5.28)-sweep(u,5.28,5.91)
    roll=-.22*fan
    flex=-.119*fan-hand.tilt*grip
  }else if(trip){
    const back=trip==='return',u=tripTime
    const free=sweep(back?10.12-u:u,0,.56)
    load=back?sweep(u,3.282+.02*arm.side,3.49+.02*arm.side)-sweep(u,5.69+.082*arm.side,6.27+.082*arm.side):0
    const greet=index?shift?.wave||0:0
    const open=back?sweep(u,2.96,3.28)-sweep(u,3.29,3.49):sin(PI*sweep(u,1.84,2.52))
    curl=(.57+.1*sin(time*tau*2.2))*free*(1-load)*(1-greet)*(1-open)
    fan=greet+.83*open+.49*load
    flutter=.2*greet*sin((shift?.beat||0)*tau*2)
    roll=.27*curl-.46*greet
    flex=.24*curl
  }else if(shift){
    fan=shift.stretch
    curl=index?0:shift.rub
    roll=-.54*fan-.213*curl
    flex=-.32*fan+.326*curl
    if(!index)load=shift.slide
  }else if(gesture&&(!index||action==='stretch'||action==='signature')){
    const wave=sin(age*tau*1.4)
    if(action==='stretch'){fan=gesture;roll=-.58*gesture;flex=-.304*gesture}
    if(action==='rub'){curl=.94*gesture;roll=-.226*gesture;flex=.36*gesture}
    if(action==='phone'){curl=.746*gesture;roll=.441*gesture;flex=-.097*gesture}
    if(action==='pen'){
      curl=(.495+.13*wave)*gesture
      flutter=.297*gesture
      roll=(.261+.25*wave)*gesture
      flex=.158*gesture*cos(age*tau*1.4)
    }
    if(action==='signature'){
      const washing=id==='calico'||id==='rabbit'
      const hold=id==='panda'||id==='hamster'||id==='koala'
      curl=gesture*(washing?.66+.247*wave:hold?.676:id==='otter'?.52+.381*wave:.142)
      fan=gesture*(washing?.178:hold?0:.638)
      roll=(washing?-.658:hold?.62:-.353)*gesture
      flex=gesture*(washing?.31:hold?.17:.28*wave)
    }
  }else{
    const crossing=4*mouse*(1-mouse)
    roll=.226*crossing+.125*lift*(1-mouse)
    flex=-.227*lift*(1-mouse)-.106*crossing
    fan=.65*lift*(1-mouse)+.34*crossing
    load=down*(1-mouse)+mouse
  }
  wrist.rotateY(roll)
  wrist.rotateZ(flex)
  hand.deform(clamp(curl+flutter*sin(time*7.6+index),-.16,1),fan*(1-load),grip,load)
}
