import * as T from '../../vendor/three.module.js'
import { V, clamp, ease, lerp, sweep, tau } from '../math.js'
const { PI, sin, cos }=Math

// 石子在每次接住时短暂停留，下一次出手时双腕和视线同时跟上。
export function toss(t){
  const phase=clamp((t-.51)/.45,0,3)
  const u=ease(.059,.941,phase%1)
  const turn=Math.floor(phase)+u
  return {x:-.79*cos(PI*turn),height:4*u*(1-u),turn}
}

// 小道具绑在躯干坐标里，双手围绕同一根竹子、种子或树枝合拢。
function snack(desk,id) {
  const {body,group,ball,cyl,ring,pipe}=desk
  const prop=group(body)
  if(id==='panda'){
    cyl(prop,0x83be33,0,0,0,.078,.084,1.01)
    for(const y of [-.399,-.092,.244,.484]){
      ring(prop,0x45833b,0,y,0,.082,.013)
      ring(prop,0xc3df4a,0,y+.024,0,.079,.01)
    }
    for(const s of [-1,1])ball(prop,0x52a040,s*.129,.492,0,.195,.065,.034).rotation.z=.516*s
  }else if(id==='koala'){
    cyl(prop,0x916648,0,.136,0,.015,.026,.664)
    for(let i=0;i<6;i++){
      const s=i%2?1:-1
      ball(prop,i%3?0x3a9877:0x94b967,s*.111,.103+i*.065,0,.155,.076,.032).rotation.z=s*.604
    }
  }else if(id==='hamster'){
    ball(prop,0x583128,0,0,0,.149,.241,.101)
    for(const s of [-1,1]){
      pipe(prop,0xffd28a,[[0,-.234,.009],[s*.081,-.125,.069],[s*.056,.136,.078],[0,.242,0]],.014)
    }
  }else if(id==='otter'){
    ball(prop,0x687b9e,0,0,0,.114,.094,.113)
    ring(prop,0xacdfce,0,0,0,.108,.011)
  }
  prop.visible=false
  return prop
}

export function createSignature(desk,model){
  const {body,hip,palmShadows}=desk
  const {id,head,eyes,reach,nearArm,farArm}=model
  const prop=model.snack??=snack(desk,id)
  const hold=['panda','koala','hamster'].includes(id)
  const axis=V(),point=V(),local=new T.Matrix4()
  let closing=0,flight=0
  // 接抛时先求石子在掌心上的落点，再叠加飞行高度，交接时轨迹连续。
  function catchStone(){
    if(flight>=.7)return
    const arm=prop.position.x<0?nearArm:farArm
    const {palm}=arm.hand
    palm.updateWorldMatrix(true,false)
    local.copy(body.matrixWorld).invert().multiply(palm.matrixWorld)
    const spot=axis.setFromMatrixPosition(local)
    spot.z+=.058
    const size=Math.max(.32,prop.scale.x)
    const positions=palm.geometry.attributes.position
    let top=-Infinity
    for(let i=0;i<positions.count;i++){
      const {x,y,z}=point.fromBufferAttribute(positions,i).applyMatrix4(local)
      const d=1-((x-spot.x)/(.114*size))**2-((z-spot.z)/(.113*size))**2
      if(d>0)top=Math.max(top,y+.094*size*Math.sqrt(d))
    }
    const weight=1-sweep(flight,0,.7)
    prop.position.x+=weight*(spot.x-arm.side*.79)
    prop.position.y+=weight*(top+.094*(prop.scale.x-size)+.001-1.606)
    prop.position.z+=weight*(spot.z-.546)
  }
  // 仓鼠从两侧夹住瓜子，熊猫和考拉从后方托住枝干。只在关节到位后微调肩点。
  function support(){
    if(!prop.visible)return
    if(id==='otter')return catchStone()
    if(!closing)return
    const seed=id==='hamster'
    prop.updateWorldMatrix(true,false)
    for(const arm of [nearArm,farArm]){
      if(id==='koala'&&arm===farArm)continue
      const {palm}=arm.hand
      palm.updateWorldMatrix(true,false)
      local.copy(prop.matrixWorld).invert().multiply(palm.matrixWorld)
      const positions=palm.geometry.attributes.position
      let delta=-Infinity
      for(let i=0;i<positions.count;i++){
        const {x,y,z}=point.fromBufferAttribute(positions,i).applyMatrix4(local)
        if(seed){
          const d=1-(y/.241)**2-(z/.101)**2
          if(d>0)delta=Math.max(delta,.149*Math.sqrt(d)-arm.side*x)
        }else{
          const bamboo=id==='panda'
          const radius=bamboo?.081-.006*y:.026-.011*(y+.196)/.664
          if(Math.abs(x)<radius&&y>(bamboo?-.505:-.196))delta=Math.max(delta,z+Math.sqrt(radius*radius-x*x))
          if(bamboo&&Math.abs(x)<.095){
            const dy=Math.min(Math.abs(y+.399),Math.abs(y-.244))
            if(dy<.013){
              const r=.082+Math.sqrt(.013**2-dy*dy)
              if(Math.abs(x)<r)delta=Math.max(delta,z+Math.sqrt(r*r-x*x))
            }
          }
        }
      }
      if(!Number.isFinite(delta))continue
      const correction=prop.scale.x*delta+.001
      if(seed)axis.set(arm.side,0,0).applyQuaternion(prop.quaternion)
      else axis.set(0,0,-1)
      arm.frame.position.addScaledVector(axis,closing*correction)
    }
  }
  function pose(right,left,t,w){
    const beat=sin(t*model.motion.beat*tau),slow=sin(t*4.17)
    let nod=0,turn=0,tilt=0,hush=0,lean=hold?.312:.16
    let hand
    switch(id){
      case 'calico': {
        const wash=.5-.5*cos(10.37*(t-.428))
        turn=-.557;nod=.39-.19*wash;tilt=.216*wash
        hush=.975*wash
        hand=s=>s<0?V(-.628-.216*wash,1.513+.294*wash,.581-.224*wash):V(.674,1.43,.484)
        break
      }
      case 'shiba':
        tilt=-.33*sweep(t,.11,.612)+.636*sweep(t,.748,1.208)-.398*sweep(t,1.594,2.151)
        turn=-.339;nod=-.29+.067*slow;lean=.256
        hand=s=>V(s*.631,1.288+.194*(1+s*sin(t*6.791)),.484)
        break
      case 'rabbit':
        nod=.442+.053*beat;tilt=.119*slow;hush=.982*ease(.472,.813,t)
        head.position.addScaledVector(V(0,.044,-.057),w)
        hand=s=>V(s*(.57+.082*cos(t*10)),1.662+.133*sin(t*10+s*.32),.746)
        break
      case 'panda':
        nod=.497+.028*beat;turn=-.039;hush=.979*ease(.82,1.02,t)*(1-ease(1.461,1.652,t))
        head.position.y+=.058*w
        hand=s=>V(s*.326,1.478+s*.069+.029*beat,.666)
        prop.rotation.z=-1.291+.038*beat
        prop.position.set(.036,1.605+.03*beat,.899+.054*sin(PI*w))
        break
      case 'fox':
        turn=-1.029+.225*slow;tilt=-.173;nod=.035;lean=.295
        hip.rotation.y-=.379*w
        hand=s=>s<0?V(-1.117,1.218,-.323+.075*slow):V(.613,1.467,.381)
        break
      case 'koala':
        turn=-.392;nod=.361+.078*cos(8.63*t);tilt=.251;hush=.941
        hand=s=>s<0?V(-.626,1.392+.042*slow,.697):V(.627,1.476,.524)
        prop.position.set(-.635,1.52+.042*slow,.879+.068*sin(PI*w))
        prop.rotation.z=-.116-.123*slow
        break
      case 'otter':
        // 每一抛起点在一只掌心，终点在另一只，正中时到达最高点。
        const {turn:arc,x,height}=toss(t)
        flight=height
        turn=x*.683;nod=.34-.522*height;tilt=-x*.12;lean=.215
        hand=s=>V(s*.789,1.309+.139*height+.075*s*x,.483)
        prop.position.set(x,1.606+.804*height,.546+.678*height)
        prop.rotation.z=arc*tau
        break
      case 'hamster':
        model.cheeks[0]=model.cheeks[1]=w*sweep(t,.53,1.43)*(.905+.095*beat)
        turn=-.048;nod=.543+.039*beat;tilt=.043*slow
        hand=s=>V(s*.299,1.413+.031*beat,.715)
        prop.position.set(0,1.434+.031*beat,.801)
        prop.rotation.z=.121*slow
        break
      case 'deer':
        turn=-.632+.876*sweep(t,.853,1.394);nod=-.38+.097*cos(5.173*t);tilt=-.193*slow
        lean=.298
        hand=s=>s>0?V(.565,1.336,.528):V(-.871,1.707+.087*slow,.363)
        break
      case 'penguin':
        tilt=-.181*slow;turn=.111*slow;nod=-.213;lean=.298
        hip.rotation.z+=.163*slow*w
        hand=s=>V(s*(1.184+.03*beat),1.353+.311*beat,.067+.094*sin(t*7.1))
        break
    }
    hip.rotation.x-=lean*w
    head.rotation.set(lerp(head.rotation.x,nod,w),lerp(head.rotation.y,turn,w),lerp(head.rotation.z,tilt,w))
    for(const eye of eyes)eye.scale.y*=1-hush*w
    prop.visible=(hold||id==='otter')&&w>.34
    prop.scale.setScalar(ease(hold?.53:.34,.97,w))
    closing=sweep(w,.944,1)
    for(const [i,arm] of [nearArm,farArm].entries()){
      // 抚脸或把食物送到嘴边时，两肩随上臂前送。腕点由肘部定长求解。
      if(id==='rabbit')arm.frame.position.addScaledVector(V(0,.069,.278),w)
      if(hold&&(id!=='koala'||!i))arm.frame.position.addScaledVector(V(-arm.side*.14,.048,id==='panda'?.177:.281),w)
      const target=i?left:right
      target.lerp(body.localToWorld(hand(arm.side)),w)
      target.y+=(hold?.089:.132)*sin(PI*w)
      palmShadows[i].material.opacity*=1-w
      reach(arm,target,undefined,.047*w)
    }
  }
  return {pose,support,hide(){
    prop.visible=false
    if(model.cheeks)model.cheeks.fill(0)
  }}
}
