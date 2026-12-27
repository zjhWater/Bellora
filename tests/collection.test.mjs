import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { animals, appearance, instincts, suites, petName } from '../dist/xiaoman/catalog.js'
import { createStage } from '../dist/xiaoman/stage.js'
import { createPicker } from '../dist/xiaoman/interaction.js'
import { clips, previewFrame } from '../dist/xiaoman/preview.js'
import { V } from '../dist/xiaoman/math.js'
import { shiftFrame } from '../dist/xiaoman/actions/shift.js'
import { travelTime, motions } from '../dist/xiaoman/animals/motions.js'
import { Box3, Matrix4, Line3 } from '../dist/vendor/three.module.js'

const ids=Object.keys(animals),pieces=Object.keys(suites)
const at=obj=>obj.getWorldPosition(V())
const sample={
  settings:{waterOn:true,waterGoal:8,interval:30},
  runtime:{pcOn:true,away:false,nextDueAt:1234567},
  day:{waterMs:1800000,drinks:4,standAcks:3,workedMs:5700000}
}

// 在 Node 运行实际网格和关节，绘图和着色由 Windows 界面测试覆盖。
before(()=>{
  globalThis.document={createElement:()=>{
    const labels=[]
    const ctx=new Proxy({labels,fillText:text=>labels.push(text)}, {get:(o,k)=>o[k]??(()=>ctx)})
    return {getContext:()=>ctx}
  }}
  globalThis.Path2D=class {}
})
after(()=>{delete globalThis.document;delete globalThis.Path2D})

test('新伙伴、四套部件和原版均有缩略图，未知款式按部件回退',()=>{
  assert.equal(ids.length,11)
  assert.equal(pieces.length,5)
  const assets=ids.concat(pieces.flatMap(id=>['suite','table','chair','computer'].map(p=>p+'-'+id)))
  for(const file of assets)assert.ok(existsSync(new URL('../dist/portraits/'+file+'.webp',import.meta.url)),file)
  assert.deepEqual(appearance({pet:'unknown',table:'garden',chair:'__proto__',computer:'vinyl'}),
    {pet:'xiaoman',table:'garden',chair:'classic',computer:'vinyl'})
  assert.equal(petName({appearance:{pet:'rabbit'}},'zh'),'团子')
  assert.equal(petName({appearance:{pet:'rabbit'},petName:'云朵'},'en'),'云朵')
  assert.equal(petName({},'en'),'Xiaoman')
  assert.deepEqual(appearance(null),appearance())
  assert.deepEqual(appearance({pet:['shiba'],chair:42,computer:null}),appearance())
})

test('十只新伙伴完整动作保持定长，杯沿、握把与开关键对齐',()=>{
  const signatures=new Set()
  for(const pet of ids.slice(1)){
    const st=createStage(null,{}, {pet,table:'orbit',chair:'lagoon',computer:'garden'})
    const {desk,model}=st
    for(const [clip,[,,duration]] of Object.entries(clips)){
      st.work.reset();st.idle.hide()
      let presses=0
      for(let k=0;k<=Math.ceil(duration*30);k++){
        const t=Math.min(duration,k/30)
        previewFrame(st,clip,t,sample)
        const note=pet+'/'+clip+'/'+t
        const fixed=(a,b,n)=>assert.ok(Math.abs(at(a).distanceTo(at(b))-n)<1e-6,note)
        for(const arm of [model.nearArm,model.farArm]){
          fixed(arm.frame,arm.elbow,.36)
          fixed(arm.elbow,arm.wrist,.274)
          if(clip==='drink'&&t>=1.72&&t<=4.68){
            const grip=desk.mug.localToWorld(V(arm.side*.406,.086,-.457))
            assert.ok(grip.distanceTo(at(arm.wrist))<.001,note+' 握把')
          }
        }
        for(const leg of model.legs){
          fixed(leg.thigh,leg.knee,.354)
          fixed(leg.knee,leg.ankle,.308)
        }
        if(clip==='drink'&&t>=2.86&&t<=3.58){
          const lip=model.head.localToWorld(model.lip.clone())
          const rim=desk.mug.localToWorld(V(0,.264,-.224))
          assert.ok(lip.distanceTo(rim)<.00001,note+' 杯沿')
        }
        if(clip==='start'||clip==='stop'){
          if(shiftFrame(clip==='start',t).press===1){
            const {x,y,z}=model.touch
            const tip=at(model.nearArm.wrist).add(V(-x,y,z))
            assert.ok(tip.distanceTo(desk.switchCap.localToWorld(V(0,.052,0)))<.001,note+' 开关')
            presses++
          }
        }
        if(clip==='signature'&&k===35)signatures.add(at(model.nearArm.wrist).toArray().map(x=>x.toFixed(3)).join('/'))
      }
      if(clip==='start'||clip==='stop')assert.ok(presses>0)
      if(clip==='drink')assert.ok(desk.mug.position.distanceTo(desk.coaster)<1e-7)
    }
    st.dispose()
  }
  assert.equal(signatures.size,10)
})

test('十款眼廓不同，竖耳兔、柴犬收舌和金丝熊鼓腮在切换动作后正确复位',()=>{
  const outlines=new Set()
  for(const pet of ids.slice(1)){
    const st=createStage(null,{}, {pet})
    const {model}=st
    const eye=model.eyes[0].children.find(part=>part.material.map)
    const p=eye.geometry.attributes.position
    const size=new Box3().setFromBufferAttribute(p).getSize(V())
    // 归一化尺寸后比较眼睑曲线，避免仅换颜色或放缩眼睛。
    const curve=[]
    for(let k=0;k<p.count;k++)curve.push((p.getY(k)/size.y).toFixed(3))
    outlines.add(curve.join('/'))
    previewFrame(st,'idle',.2,sample)
    st.desk.world.updateMatrixWorld(true)
    if(pet==='rabbit')for(const ear of model.ears){
      const box=new Box3().setFromObject(ear,true)
      assert.ok(box.max.y-at(model.head).y>1.43,'耳高 '+(box.max.y-at(model.head).y))
      assert.ok(box.max.y-box.min.y>box.max.x-box.min.x)
    }
    if(pet==='shiba'){
      assert.ok(model.tongue.visible)
      previewFrame(st,'drink',3,sample)
      assert.ok(!model.tongue.visible)
      previewFrame(st,'idle',1,sample)
      assert.ok(model.tongue.visible)
    }
    if(pet==='hamster'){
      previewFrame(st,'signature',1.54,sample)
      assert.ok(model.cheeks[0]>.6)
      previewFrame(st,'leave',.4,sample)
      assert.equal(model.cheeks[0],0)
    }
    for(let i=18;i<=54;i++){
      previewFrame(st,'rub',i/30,sample)
      const gap=at(model.eyes[0]).distanceTo(at(model.nearArm.wrist))
      assert.ok(gap>.1&&gap<.24,pet+' 揉眼 '+gap)
      previewFrame(st,'phone',i/30,sample)
      const phone=st.idle.phone,center=at(model.head),point=at(phone)
      const gaze=model.head.localToWorld(V(0,0,1)).sub(center)
      const display=phone.localToWorld(V(0,0,-1)).sub(point)
      const axis=point.clone().sub(center)
      assert.ok(gaze.angleTo(axis)<.15,pet+' 注视手机')
      assert.ok(display.angleTo(axis.negate())<.01,pet+' 手机朝向')
    }
    st.dispose()
  }
  assert.equal(outlines.size,10)
})

test('天性动作可以来回拖动，瞳孔随目标与光线变化，两侧颊囊能独立运动',()=>{
  assert.deepEqual(Object.keys(instincts),ids.slice(1))
  const signatures=new Set()
  for(const pet of ids.slice(1)){
    const st=createStage(null,{}, {pet}),m=st.model
    const pupil=()=>m.eyes[0].children.find(o=>o.material.map).material.userData.pupil.x
    const pose=()=>[...m.head.quaternion.toArray(),...m.ears[0].quaternion.toArray(),pupil(),...(m.cheeks||[])]
    previewFrame(st,'instinct',1.385,sample)
    const first=pose()
    signatures.add(first.map(n=>n.toFixed(3)).join('/'))
    previewFrame(st,'signature',1.4,sample)
    previewFrame(st,'instinct',1.385,sample)
    assert.deepEqual(pose(),first,pet+' 倒拖')
    if(pet==='calico'){
      const large=pupil()
      previewFrame(st,'instinct',.565,sample)
      assert.ok(large-pupil()>.54,'三花猫扩瞳')
      st.pose({time:1})
      const light=pupil()
      st.pose({time:1,night:true})
      assert.ok(pupil()>light+.21,'夜间放大')
    }
    if(pet==='hamster'){
      previewFrame(st,'instinct',1,sample)
      assert.ok(m.cheeks[0]>.95&&m.cheeks[1]<.05)
      previewFrame(st,'instinct',2.48,sample)
      assert.ok(m.cheeks[1]>.95&&m.cheeks[0]<.05)
    }
    const t=clips.instinct[2]
    previewFrame(st,'instinct',t,sample)
    const end=pose()
    previewFrame(st,'idle',t,sample)
    assert.ok(pose().every((value,i)=>Math.abs(value-end[i])<1e-9),pet+' 收势')
    st.dispose()
  }
  assert.equal(signatures.size,10)
})

// 直接取变形后的掌面，避免只检查骨架坐标时漏掉爪尖悬空或穿过道具。
function palmGap(arm,object,distance){
  const palm=arm.hand.palm,p=palm.geometry.attributes.position,v=V()
  object.updateWorldMatrix(true,false)
  palm.updateWorldMatrix(true,false)
  const local=new Matrix4().copy(object.matrixWorld).invert().multiply(palm.matrixWorld)
  let gap=Infinity
  for(let i=0;i<p.count;i++)gap=Math.min(gap,distance(v.fromBufferAttribute(p,i).applyMatrix4(local)))
  return gap
}

test('圆爪只有一张掌面，按键、长按、滚动和释放都实际接触',()=>{
  for(const pet of ids){
    const st=createStage(null,{}, {pet}),{desk:d,model:m,work}=st
    for(const arm of [m.nearArm,m.farArm]){
      assert.equal(arm.wrist.children.length,1)
      assert.equal(arm.wrist.children[0],arm.hand.palm)
    }
    work.motion({modifier:true,right:true})
    work.advance(.119);st.pose()
    for(const [i,arm] of [m.nearArm,m.farArm].entries()){
      const key=d.buttons[work.input.paws[i].index]
      assert.ok(Math.abs(palmGap(arm,key,p=>p.y-.03))<.001,pet+' 键帽')
    }
    work.advance(.182);st.pose({time:.301})
    assert.ok(Math.abs(palmGap(m.farArm,d.buttons[8],p=>p.y-.03))<.001,pet+' 长按')
    work.motion({modifier:false,dx:1,dy:-1})
    work.advance(.49);work.motion({wheel:-1})
    work.advance(.055);st.pose({time:.846})
    assert.equal(d.roller.rotation.x,0)
    work.advance(.146);st.pose({time:.992})
    assert.ok(d.roller.rotation.x<0)
    const gap=palmGap(m.nearArm,d.roller,p=>Math.max(Math.abs(p.x)-.03,Math.hypot(p.y,p.z)-.047))
    assert.ok(Math.abs(gap)<.001,pet+' 滚轮 '+gap)
    work.advance(.6);work.advance(.2);st.pose({time:1.792})
    assert.ok(palmGap(m.nearArm,d.roller,p=>Math.hypot(p.y,p.z)-.047)>.015,pet+' 移开')
    st.dispose()
  }
})

test('前爪抵达才按鼠标，释放滚轮和长按后平滑回到键盘',()=>{
  const st=createStage(null,{}, {pet:'calico'}),{desk,model,work}=st
  work.motion({modifier:true,press:true,dx:1,dy:-1})
  for(let i=1;i<=24;i++){
    work.advance(1/120);st.pose({time:i/120})
    assert.equal(desk.clicker.position.y,.14)
  }
  work.advance(.106);st.pose({time:.306})
  assert.ok(desk.clicker.position.y<.122)
  work.motion({release:true,wheel:1})
  work.advance(.201);st.pose({time:.507})
  assert.equal(work.input.rolling,1)
  const prev=at(model.nearArm.wrist)
  work.release();st.pose({time:.507})
  assert.ok(prev.distanceTo(at(model.nearArm.wrist))<1e-6)
  assert.ok(!work.resting())
  for(let i=1;i<=72;i++){
    work.advance(1/120);st.pose({time:.507+i/120})
    const now=at(model.nearArm.wrist)
    assert.ok(now.distanceTo(prev)<.04)
    prev.copy(now)
  }
  assert.ok(work.resting())
  assert.equal(work.input.rolling,0)
  assert.ok(work.input.paws.every(p=>!p.next&&!p.hold))
  st.dispose()
})

test('沿杯把真曲线检查合掌、握持和松手，掌面不穿过把手',()=>{
  for(const pet of ids){
    const st=createStage(null,{}, {pet})
    for(const [i,arm] of [st.model.nearArm,st.model.farArm].entries()){
      const handle=st.desk.handles[i]
      const {path,radius,tubularSegments}=handle.geometry.parameters
      const points=path.getSpacedPoints(tubularSegments),q=V()
      const spans=points.slice(1).map((p,k)=>new Line3(points[k],p))
      const distance=p=>{
        let d=Infinity
        for(const span of spans)d=Math.min(d,span.closestPointToPoint(p,true,q).distanceToSquared(p))
        return Math.sqrt(d)-radius
      }
      for(const t of [1.49,1.54,1.61,1.71,2.56,3.184,4.68,4.76,4.81,4.85,4.92]){
        previewFrame(st,'drink',t,sample)
        const gap=palmGap(arm,handle,distance)
        assert.ok(gap>=-.001,pet+' 杯把穿透 '+t+' '+gap)
        if(t>=1.71&&t<=4.68)assert.ok(gap<.002,pet+' 杯把悬空 '+gap)
      }
    }
    st.dispose()
  }
})

test('预览和姿态接口会钳制无效时间，避免异常输入污染三维变换',()=>{
  const st=createStage(null,{}, {pet:'rabbit',table:'orbit',chair:'lagoon',computer:'garden'})
  previewFrame(st,'missing',Infinity,sample)
  previewFrame(st,'idle',NaN,sample)
  st.pose({time:Infinity,clock:NaN,tripTime:NaN,shiftTime:Infinity,sipTime:NaN,
    sipLevel:Infinity,age:NaN,blend:Infinity,slump:NaN,bounce:NaN,state:sample})
  const finite=[]
  st.desk.world.traverse(node=>{
    for(const value of [node.position.x,node.position.y,node.position.z,
      node.rotation.x,node.rotation.y,node.rotation.z,
      node.scale.x,node.scale.y,node.scale.z])finite.push(Number.isFinite(value))
  })
  assert.ok(finite.every(Boolean))
  st.dispose()
})

test('少量水倾斜至露出杯底时，水面闭合并保持体积',()=>{
  const st=createStage(null,{}, {pet:'otter'}),d=st.desk
  const g=d.water.geometry,p=g.attributes.position,a=V(),b=V(),c=V()
  function volume(level,pitch){
    d.mug.rotation.x=pitch;d.fillCup(level)
    let sum=0
    for(let i=0;i<g.index.count;i+=3){
      a.fromBufferAttribute(p,g.index.getX(i))
      b.fromBufferAttribute(p,g.index.getX(i+1))
      c.fromBufferAttribute(p,g.index.getX(i+2))
      sum+=a.dot(b.cross(c))/6
    }
    return sum
  }
  const full=volume(1,0)
  assert.ok(full>0)
  for(const level of [.002,.02,.08,.18,.7]){
    const flat=volume(level,0)
    for(const tilt of [-.541,-.26,.42])assert.ok(Math.abs(volume(level,tilt)-flat)<full*.001)
  }
  d.fillCup(0)
  assert.equal(d.water.visible,false)
  st.dispose()
})

test('十种步态独立调速，支撑阶段保持连续且不倒放',()=>{
  for(const trip of ['leave','return']){
    const duration=clips[trip][2],paths=new Set()
    for(const [id,motion] of Object.entries(motions)){
      let last=0
      const path=[]
      for(let i=1;i<=Math.round(duration*100);i++){
        const t=i/100,at=travelTime(motion,trip,t)
        assert.ok(at>last&&at-last<.022,id+'/'+trip+'/'+t)
        last=at
        path.push(at.toFixed(3))
      }
      assert.ok(Math.abs(last-duration)<1e-6)
      paths.add(path.join(','))
    }
    assert.equal(paths.size,10)
  }
})

test('按住修饰键、轮换键位和拖动鼠标时，实际爪尖抵到对应的按键',()=>{
  const moves=[{right:true},{left:true},{right:true,left:true},{modifier:true},{modifier:true,action:'erase'},
    ...['enter','pad','space','erase','arrow'].map(action=>({action}))]
  for(const pet of ids.slice(1)){
    const st=createStage(null,{}, {pet})
    const {work,model,desk}=st
    function contact(arm,point,note){
      const {x,y,z}=model.touch
      const tip=at(arm.wrist).add(V(arm.side*x,y,z))
      assert.ok(tip.distanceTo(point)<.0001,pet+' '+note)
    }
    for(const move of moves){
      work.reset()
      for(let i=0;i<56;i++){
        work.motion(move);work.advance(.119)
        st.pose({time:i*.184+.119})
        for(const [j,arm] of [model.nearArm,model.farArm].entries()){
          const paw=work.input.paws[j]
          if(!paw.hold&&paw.age>.13)continue
          const key=desk.buttons[paw.index]
          assert.equal(key.material,desk.pressed)
          contact(arm,key.localToWorld(V(paw.index===3?-.254:0,.03,0)),paw.index+' 键')
        }
        work.advance(.065)
      }
    }
    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
      work.reset();work.motion({dx,dy,press:true});work.advance(.25);work.advance(.04)
      st.pose({time:.29})
      contact(model.nearArm,desk.mouse.localToWorld(V(.033,desk.clicker.position.y+.028,-.058)),'鼠标')
    }
    st.dispose()
  }
})

test('视角旋转时保留长耳、鹿角和尾尖，手脚不穿过桌面和地面',()=>{
  const vertex=V(),matrix=new Matrix4(),view=new Matrix4()
  function meshes(...roots){
    const list=[]
    for(const o of roots)o?.traverse(m=>{if(m.geometry&&!m.material.transparent)list.push(m)})
    return list
  }
  for(const pet of ids.slice(1)){
    const st=createStage(null,{}, {pet,table:'vinyl',chair:'garden',computer:'orbit'})
    const {model,desk}=st
    const outline=meshes(model.head,model.tail)
    const feet=meshes(...model.legs.map(leg=>leg.ankle))
    const arms=meshes(model.nearArm.shoulder,model.farArm.shoulder)
    for(const [clip,[,,duration]] of Object.entries(clips)){
      st.work.reset();st.idle.hide()
      for(let k=0;k<=duration*12;k++){
        const t=k/12,note=pet+'/'+clip+'/'+t
        previewFrame(st,clip,t,sample)
        desk.world.updateMatrixWorld(true)
        // 走出画面和跑进画面的片段本来就在镜头外。
        if(clip==='leave'&&t>3||clip==='return'&&t<2.68||clip==='start'&&t<1.28||clip==='stop'&&t>8.03)continue
        if(k%4===0){
          for(let angle=0;angle<360;angle+=45){
            st.camera(angle,140/109)
            desk.cam.updateMatrixWorld()
            view.multiplyMatrices(desk.cam.projectionMatrix,desk.cam.matrixWorldInverse)
            for(const part of outline){
              if(!part.visible)continue
              matrix.multiplyMatrices(view,part.matrixWorld)
              const p=part.geometry.attributes.position
              for(let i=0;i<p.count;i+=29){
                const {x,y}=vertex.fromBufferAttribute(p,i).applyMatrix4(matrix)
                if(!(Math.abs(x)<1&&Math.abs(y)<1))assert.fail(note+' 超出画面 '+angle+'°')
              }
            }
          }
        }
        for(const foot of feet){
          const p=foot.geometry.attributes.position
          for(let i=0;i<p.count;i+=9){
            const {y}=vertex.fromBufferAttribute(p,i).applyMatrix4(foot.matrixWorld)
            if(y<-.004)assert.fail(note+' 脚穿过地面')
          }
        }
        for(const part of arms){
          const p=part.geometry.attributes.position
          for(let i=0;i<p.count;i+=9){
            const {x,y,z}=vertex.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld)
            if(z<.837||z>3.27||Math.abs(x)>1.58)continue
            let bottom=desk.top
            if(x>-.71&&x<.78&&z<1.26)bottom+=.142-(clip==='type'?.016:0)
            if(Math.abs(x-desk.mouse.position.x)<.166&&Math.abs(z-desk.mouse.position.z)<.166){
              bottom+=.197-(clip==='mouse'?.019:0)
            }
            if(Math.hypot(x-desk.powerKey.position.x,z-desk.powerKey.position.z)<.105){
              bottom+=desk.switchCap.position.y+.052
            }
            if(y<bottom-.001)assert.fail(note+' 袖口或爪子碰到桌面器件')
          }
        }
      }
    }
    st.dispose()
  }
})

test('取杯、放杯与坐姿切换时，脚掌不碰原版桌腿和星轨底板',()=>{
  const point=V()
  for(const table of ['classic','orbit']){
    const st=createStage(null,{}, {pet:'calico',table})
    const legs=[],panels=[]
    st.desk.table.updateWorldMatrix(true,true)
    st.desk.table.traverse(o=>{
      const g=o.geometry
      if(g?.type==='CylinderGeometry'&&g.parameters.height>1)legs.push([at(o),g.parameters.radiusTop])
      if(g?.type==='ExtrudeGeometry')panels.push(new Box3().setFromObject(o))
    })
    assert.ok(table==='classic'?legs.length===4:panels.length>=1)
    for(const t of [0,.97,1.05,1.11,1.24,5.17,5.29,5.33,5.41]){
      previewFrame(st,'drink',t,sample)
      st.desk.world.updateMatrixWorld(true)
      for(const {ankle} of st.model.legs)ankle.traverse(o=>{
        if(!o.geometry||o.material.transparent)return
        const p=o.geometry.attributes.position
        for(let k=0;k<p.count;k++){
          const {x,z}=point.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld)
          for(const [leg,r] of legs)if(Math.hypot(leg.x-x,leg.z-z)<r+.004)assert.fail('碰桌腿 '+t)
          for(const panel of panels)if(panel.distanceToPoint(point)<.004)assert.fail('碰星轨底板 '+t)
        }
      })
    }
    st.dispose()
  }
})

test('五款电脑的主副屏都播放无文字动画，复用纹理，与时间和提醒数据无关',()=>{
  const now=new Date(2026,5,1,9,30).getTime()
  for(const computer of pieces){
    const st=createStage(null,{}, {pet:'panda',table:'orbit',chair:'lagoon',computer})
    const d=st.desk,state=structuredClone(sample)
    try{
      const panels=[]
      d.monitor.traverse(o=>{
        if(o.material?.isMeshBasicMaterial&&o.material.map?.isCanvasTexture&&!o.material.transparent)panels.push(o)
      })
      assert.equal(panels.length,computer==='orbit'?2:1,computer)
      function read(panel){
        const pose=[],versions=[]
        panel.traverse(o=>{
          if(o.material){
            assert.deepEqual(o.material.map.image.getContext('2d').labels,[],computer+' 画面不显示数字和文字')
            versions.push(o.material.map.version)
          }
          pose.push(...o.position,...o.rotation.toArray().slice(0,3),...o.scale,o.visible)
        })
        return {pose,versions}
      }
      state.runtime.nextDueAt=now+720000
      d.updateStation(state,.28,0,now)
      const before=panels.map(read)
      for(const offset of [719000,1000,0,-1000,null]){
        state.runtime.nextDueAt=offset===null?null:now+offset
        d.updateStation(state,.28,0,now)
        assert.deepEqual(panels.map(read),before,computer+' 提醒时间不影响屏幕')
      }
      state.runtime.pausedUntil=now+5000
      state.day.drinks++;state.day.standAcks++;state.day.workedMs+=3600000
      state.settings.waterOn=false
      d.updateStation(state,.28,.6,now+120000)
      assert.deepEqual(panels.map(read),before,computer+' 暂停、时钟和统计不影响屏幕')
      d.updateStation(state,1.36,0,now)
      panels.map(read).forEach(({pose,versions},i)=>{
        assert.notDeepEqual(pose,before[i].pose,computer+' 播放动画')
        assert.deepEqual(versions,before[i].versions,computer+' 复用绘制好的纹理')
      })
      d.updateStation(state,.28,0,now)
      assert.deepEqual(panels.map(read),before,computer+' 可回放')
      for(const light of [.4,0,1]){
        d.setPower(light,1)
        for(const panel of panels)panel.traverse(o=>{
          if(o.material)assert.deepEqual(o.material.color.toArray(),[light,light,light],computer+' 所有图层同步亮灭')
        })
      }
    }finally{
      st.dispose()
    }
  }
})

test('四套工位分别响应喝水、计时、落座与键盘状态，屏幕动画复用纹理',()=>{
  const now=new Date(2026,5,1,9,30).getTime()
  const state=structuredClone(sample)
  state.runtime.nextDueAt=now+600000
  const signature=group=>{
    const values=[]
    group.traverse(obj=>{
      values.push(...obj.position,...obj.rotation.toArray().slice(0,3),...obj.scale,obj.visible)
      if(obj.material)values.push(obj.material.color.getHex())
    })
    return values.join('/')
  }
  for(const suite of pieces.slice(1)){
    const st=createStage(null,{}, {pet:'rabbit',table:suite,chair:suite,computer:suite})
    const d=st.desk
    d.fillCup(.2)
    st.pose({state,now})
    const map=d.screen.material.map
    const first=map.version,table=signature(d.table),seat=signature(d.seat),screen=signature(d.screen)
    d.updateStation(state,0,0,now)
    assert.equal(map.version,first,suite+' 屏幕无变化')
    d.fillCup(.86)
    d.seatShade.material.opacity=0
    const next=structuredClone(state)
    next.day.drinks=8;next.day.workedMs+=60000;next.day.standAcks++
    d.updateStation(next,1,.95,now+120000)
    assert.equal(map.version,first,suite+' 屏幕背景复用纹理')
    assert.notEqual(signature(d.screen),screen,suite+' 动画图层移动')
    assert.notEqual(signature(d.table),table,suite+' 桌面')
    assert.notEqual(signature(d.seat),seat,suite+' 靠背')
    st.dispose()
  }
})

test('换工位保留同一只伙伴，释放旧工位后仍可正确抓握，再换角色时释放掌面',()=>{
  const renderer={}
  let st=createStage(null,renderer,{pet:'hamster'})
  const actor=st.model,geometry=actor.nearArm.hand.palm.geometry
  let disposed=0
  geometry.addEventListener('dispose',()=>disposed++)
  for(const id of pieces){
    previewFrame(st,'signature',1.27,sample)
    const next=createStage(null,renderer,{pet:'hamster',table:id,chair:id,computer:id},st)
    st.dispose();st=next
    assert.equal(disposed,0)
    assert.equal(st.model,actor)
    assert.equal(st.desk.pelvis.parent,st.desk.seat)
    assert.equal(actor.tailShade.parent,st.desk.seat)
    assert.equal(actor.snack.parent,st.desk.body)
    assert.equal(actor.snack.visible,false)
    previewFrame(st,'signature',1.044,sample)
    for(const arm of [actor.nearArm,actor.farArm]){
      const gap=palmGap(arm,actor.snack,p=>Math.hypot(p.x/.149,p.y/.241,p.z/.101)-1)
      assert.ok(Math.abs(gap)<.015,id+' 瓜子 '+gap)
    }
    checkTargets(st,id,false)
  }
  const next=createStage(null,renderer,{pet:'fox'},st)
  st.dispose()
  assert.equal(disposed,1)
  assert.notEqual(next.model,actor)
  next.dispose()
})

function checkTargets(st,note,away){
  const {desk}=st
  const {pick}=createPicker(desk,{getBoundingClientRect:()=>({width:280,height:218,left:0,top:0})})
  st.pose(away?{trip:'away',tripTime:5.3,state:sample}:{time:.81,state:sample})
  st.camera(0,140/109)
  desk.scene.updateMatrixWorld(true);desk.cam.updateMatrixWorld()
  function hit(object,type){
    const p=at(object).project(desk.cam)
    assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,note+' '+type+' 超出画面')
    for(const dx of [0,5,-5,9,-9])for(const dy of [0,4,-4]){
      if(pick((1+p.x)*140+dx,(1-p.y)*109+dy)===type)return true
    }
    return false
  }
  assert.ok(hit(desk.screen,'pc'),note+' 显示器')
  assert.ok(hit(desk.switchCap,'pc'),note+' 电源')
  if(away)assert.ok(hit(desk.seatShade,'chair'),note+' 空椅')
  else{
    assert.ok(hit(desk.mug,'cup'),note+' 水杯')
    assert.ok(hit(st.model.head,'pet'),note+' 伙伴')
  }
}

test('各款桌椅电脑保留点击目标，离座后能点空椅返回',()=>{
  for(const suite of pieces){
    const st=createStage(null,{}, {pet:'rabbit',table:suite,chair:suite,computer:suite})
    checkTargets(st,suite,false)
    checkTargets(st,suite,true)
    st.dispose()
  }
})

// 全量组合单独开关，便于日常修改动作时只跑上面的帧级断言。
test('完整搭配矩阵逐组建立和销毁，工位坐标与实物一致',{skip:!process.env.RUN_ALL_LOOKS},()=>{
  let count=0
  for(const pet of ids)for(const table of pieces)for(const chair of pieces)for(const computer of pieces){
    const st=createStage(null,{}, {pet,table,chair,computer})
    const d=st.desk
    const note=[pet,table,chair,computer].join('/')
    checkTargets(st,note,false)
    checkTargets(st,note,true)
    assert.equal(d.buttons.length,40)
    assert.equal(d.seatTop,1.226)
    assert.equal(d.top,1.697)
    assert.equal(d.mug.position.distanceTo(d.coaster),0)
    st.dispose()
    count++
  }
  assert.equal(count,1375)
})
