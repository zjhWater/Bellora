import * as T from '../vendor/three.module.js'
import { V, Y, tau, clamp, lerp, ease, sweep } from './math.js'
import { tailFrames } from './strand.js'
import { createPaw } from './animals/paws.js'
import { pile } from './animals/pile.js'
import { groom } from './animals/groom.js'
import { createAnimal } from './animals/body.js'
import { faceTexture, tailTexture, eyeTexture, sleeveTexture } from './coat.js'
const { PI, sin, cos, sqrt, min, max, abs } = Math

// 从柔软的耳窝向外翻到耳背。共用一张连续曲面，侧面也能看到耳沿的厚度。
function earShell(){
  const rings=[
    [0,.144,0xffc8a6],[.126,.136,0xff9a82],[.201,.144,0xdd7366],
    [.232,.164,0xa44a44],[.244,.184,0x713739],[.264,.209,0x713739],
    [.275,.218,0xffdead],[.309,.221,0xffefd3],[.343,.203,0xffdfac],
    [.354,.193,0x925539],[.39,.143,0x704034],[.407,.071,0x603339],
    [.405,0,0x563036],[.38,-.085,0x653932],[.315,-.15,0x834735],
    [.207,-.193,0x99583e],[.096,-.211,0xa06344],[0,-.217,0xa06344]
  ].reverse()
  const shell=new T.LatheGeometry(rings.map(([r,z])=>new T.Vector2(r,z)),64)
  shell.rotateX(PI/2)
  const pos=shell.attributes.position,colors=[]
  const tones=rings.map(([,,color])=>new T.Color(color))
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)
    pos.setX(i,pos.getX(i)*(1-.53*y))
    pos.setY(i,y*1.09)
    tones[i%rings.length].toArray(colors,i*3)
  }
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shell.computeVertexNormals()
  return shell
}

function raccoon(desk) {
  const { group, finish, material, mesh, ball, ring, pipe, profile, shape, shade, cream, coffee, apricot, shine, chalk, offset, seat, pelvis, body } = desk

  const head=group(body,0,2.384,.086)
  head.scale.set(.86,.875,.935)
  const tuft=group(head,0,.807,.149)
  const skull=new T.SphereGeometry(1,88,64)
  const pos=skull.attributes.position
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   // 保留眼眶和鼻口的接触面，沿两侧鼓起脸颊，头顶向耳根圆滑收拢。
   const cheek=ease(.55,.89,abs(x))*ease(.48,-.29,y)*ease(-.93,-.3,y)
   const crown=ease(.12,.73,y)
   pos.setXYZ(i,x*(1.104*(1-.16*y)+.092*cheek+.065*crown),
     .887*y+.042*crown,z*(.949*(1-.075*y)+.052*cheek+.043*crown))
  }
  skull.computeVertexNormals()
  const surface=mesh(head,skull,material(0xffffff,{map:faceTexture(),roughness:1}),0,0,0)
  const eyes=[],lids=[],ears=[],shells=[],muzzles=[]
  const eyeMat=material(0xffffff,{map:eyeTexture(),roughness:.29})
  const shell=earShell(),earMat=material(0xffffff,{vertexColors:true,roughness:.95})
  for(const s of [-1,1]){
    const ear=group(head,s*.76,.593,.082)
    shells.push(mesh(ear,shell,earMat,0,.122,0))
    ear.rotation.set(-.077,s*.39,-s*.555)
    ears.push(ear)
    const mask=group(head,s*.44,-.046,.802)
    mask.rotation.y=s*.368;mask.rotation.z=.044*s
    const eye=group(mask,0,.011,.026);eyes.push(eye)
    // 闭眼弧线沿脸颊曲面贴合，从侧面看也不悬空。
    const lid=pipe(head,0x24171c,[-1,-.5,0,.5,1].map(u=>{
      const x=.455+u*.139,y=-.048+.064*u*u
      const z=.949*(1-.075*y)*sqrt(1-y*y-(x/(1.104*(1-.16*y)))**2)
      return [s*x,.887*y,z+.006]
    }),.018)
    lids.push(lid)
    ball(eye,0x371e29,0,-.006,.019,.216,.231,.098)
    ball(eye,eyeMat,0,-.008,.043,.199,.214,.104)
    ball(eye,chalk,-.063,.066,.139,.056,.058,.019)
    ball(eye,chalk,.065,-.04,.141,.024)
    ball(eye,0xffc278,-.035,-.156,.114,.039,.015,.009)
    for(const dx of [-.037,.033])ball(head,0xc08768,s*(.219+dx),-.318+dx*.56,1.043,.013)
    muzzles.push(ball(head,cream,s*.131,-.294,.893,.265,.194,.173))
  }
  ball(head,cream,0,-.391,.839,.298,.192,.171)
  const nose=shape(head,shine,[[-.12,.036],[0,.065],[.12,.036],[0,-.073]],.033,.019)
  nose.position.set(0,-.238,1.054)
  ball(head,0xd19b8b,-.032,-.216,1.089,.03,.012,.008)
  for(const s of [-1,1])pipe(head,0x502521,[[0,-.277,1.057],[0,-.338,1.061],[s*.067,-.369,1.064],[s*.132,-.336,1.059]],.013)

  const mouth=ball(head,0x47252b,0,-.415,1.024,.088,.094,.021)
  mouth.visible=false

  // 一对嫩叶。
  pipe(tuft,0x496b37,[[0,0,0],[.01,.16,0],[.057,.25,0]],.025)
  for(const s of [-1,1]){
   const leaf=ball(tuft,s<0?0xafd433:0x56a746,s*.148+.014,.253+.037*s,0,.194,.073,.098)
   leaf.rotation.z=s*.466
  }


  // 用连续的横截面塑形，肩的位置和双脚的落点固定。
  function loft(parent,color,rings){
   const sides=48,verts=[],indices=[],uv=[]
   const path=new T.CatmullRomCurve3(rings.map(([y,x,z])=>V(x,y,z)))
   const radii=new T.CatmullRomCurve3(rings.map(([,x,z,rx,rz],i)=>V(rx,i,rz)))
   const steps=(rings.length-1)*6
   for(let i=0;i<=steps;i++){
     const p=path.getPoint(i/steps),r=radii.getPoint(i/steps)
     for(let k=0;k<sides;k++){
       const a=k*tau/sides,j=i*sides+k,h=i*sides+(k+1)%sides
       verts.push(p.x+r.x*cos(a),p.y,p.z+r.z*sin(a))
       // 袖章只落在上臂外侧，内侧向腋下过渡到纹理底部的深色。
       if(color===sleeve)uv.push(.5+.5*sin(a),max(0,p.y+.55+min(0,cos(a))))
       else if(color.isMaterial)uv.push(abs(2*k/sides-1),p.y)
       if(i<steps)indices.push(j,j+sides,h,h,j+sides,h+sides)
     }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals()
   if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   return mesh(parent,g,color,0,0,0)
  }
  const sleeve=finish(material(0xffffff,{map:sleeveTexture(),roughness:.94}),'knit',.76,.8)
  const sweater=finish(0x289982,'knit',2), trim=finish(0x1e605c,'rib',3),cord=0xffedcb
  loft(pelvis,coffee,[[.423,0,-.02,.012,.01],[.472,0,-.021,.39,.329],[.577,0,-.015,.536,.428],[.763,0,-.012,.628,.492],[.868,0,-.022,.61,.5],[.961,0,0,.054,.05]])
  loft(body,sweater,[[.649,0,0,.016,.02],[.68,0,0,.532,.481],[.747,0,.01,.681,.563],[.89,0,.023,.736,.615],[1.084,0,.026,.733,.599],[1.305,0,.006,.677,.542],[1.509,0,-.016,.56,.475],[1.666,0,-.023,.406,.382],[1.73,0,-.024,.042,.037]])
  const hem=group(body)
  loft(hem,trim,[[.641,0,0,.558,.466],[.663,0,0,.635,.537],[.733,0,.009,.667,.566],[.767,0,.01,.654,.55]])
  ring(hem,0x63b69b,0,.715,.006,.662,.0085).scale.y=.847
  // 卫衣帽和领口
  ball(body,finish(0x2c806f,'knit',2),0,1.501,-.252,.636,.331,.483)
  ball(body,finish(0x56ad92,'rib',4),0,1.633,-.052,.685,.192,.606)
  for(const s of [-1,1]){
   const x=s*.162
   ball(body,0x236457,x,1.507,.476,.047,.047,.025)
   ball(body,apricot,x,1.507,.499,.032,.032,.014)
   pipe(body,cord,[[x,1.52,.505],[x,1.479,.521],[x*1.04,1.348,.564],[x*1.18,1.224+s*.021,.619]],.017)
   ball(body,apricot,x*1.18,1.21+s*.021,.619,.029,.047,.03)
  }
  // 衣袋的走线沿着肚皮弧度起伏
  pipe(body,0x327d70,[[-.41,.88,.546],[-.31,.982,.604],[-.236,1.08,.601],[0,1.10,.628],[.236,1.08,.601],[.31,.982,.604],[.41,.88,.546]],.014)
  // 髋、膝和踝通过固定偏移连接，运动时只解关节旋转。
  const legs=[],hipHeight=.656,hipForward=.092,thighLength=.354,shinLength=.308
  for(const s of [-1,1]){
   const thigh=group(pelvis,s*.334,hipHeight,hipForward)
   const knee=group(thigh,0,-thighLength,0),ankle=group(knee,0,-shinLength,0)
   ball(thigh,coffee,0,-.15,0,.221,.299,.205)
   ball(knee,coffee,0,-.114,.016,.206,.263,.173)
   const leg=group(ankle,0,-.159,0)
   const rest=new T.Quaternion().setFromEuler(new T.Euler(.38,s*.113,0))
   legs.push({s,thigh,knee,ankle,rest,home:V(s*.344,.335,.649).add(V(0,.159,0).applyQuaternion(rest))})
   loft(leg,0x433030,[[.002,0,.1,.161,.222],[.02,0,.1,.236,.34],[.084,0,.1,.278,.376],[.159,0,.1,.275,.354],[.232,0,.073,.231,.291],[.293,0,.023,.15,.155],[.31,0,.018,.014,.012]])
   for(let k=-1;k<=1;k++)ball(leg,coffee,.143*k,.112,.387-.038*k*k,.113,.104,.136)
  }
  const upperLength=.36, foreLength=.274
  function makeArm(side){
   // 左右臂共用同一套局部坐标。肩、肘、腕的间距只在建模时设置。
   const frame=group(body,side*.687,1.355,0)
   frame.scale.x=side
   const shoulder=group(frame)
   const elbow=group(shoulder,0,-upperLength,0)
   const wrist=group(elbow,0,-foreLength,0)
   // 袖山包住肩点，肘端做成同心圆弧，屈肘时袖口跟随前臂。
   const patch=loft(shoulder,sleeve,[
     [-.54,0,0,0,0],[-.52,0,0,.081,.085],[-.47,0,0,.148,.15],
     [-.405,0,0,.179,.182],[-.36,0,0,.189,.192],[-.245,0,0,.204,.211],
     [-.122,0,0,.236,.247],[-.012,0,0,.237,.25],[.09,0,0,.211,.222],
     [.169,0,0,.141,.143],[.21,0,0,.07,.07],[.22,0,0,0,0]])
   ball(elbow,sweater,0,0,0,.198,.198,.199)
   profile(elbow,sweater,[[.144,-.179],[.18,-.132],[.197,-.055],[.198,0],[.192,.044]])
   const cuff=group(elbow,0,-.119,0)
   profile(cuff,trim,[[.131,-.064],[.172,-.062],[.189,-.046],[.197,.033],[.195,.056],[.184,.062]])
   ring(cuff,0xffd591,0,.016,0,.197,.009)
   const hand=createPaw(desk,wrist,'xiaoman',coffee)
   return {frame,shoulder,elbow,wrist,side,patch,hand}
  }
  const nearArm=makeArm(-1), farArm=makeArm(1)


  // 环纹从尾根沿曲线连续分布，尾尖上翘，最低点贴地。
  const curve=new T.CatmullRomCurve3([
   [-.24,.756,-.319],[-.724,.824,-.324],[-1.178,.66,-.303],
   [-1.365,.033,-.359],[-1.449,-.366,-.61],[-1.433,-.379,-1.141],
   [-1.239,-.172,-1.542],[-1.034,.184,-1.752],[-.836,.364,-1.811]
  ].map(p=>V(...p)))
  const n=120,sides=32,vertices=new Float32Array((n+1)*sides*3),indices=[]
  const tailGeo=new T.BufferGeometry()
  for(let i=0;i<n;i++)for(let k=0;k<sides;k++){
   const b=i*sides+k,c=i*sides+(k+1)%sides
   indices.push(b,c,b+sides,c,c+sides,b+sides)
  }
  tailGeo.setAttribute('position',new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage))
  tailGeo.setIndex(indices)
  const frames=tailFrames(curve,n),v=V()
  function shapeTail(){
   frames.update()
   for(let i=0;i<=n;i++){
     const a=i/n
     const p=frames.points[i]
     const r=(.141+.231*(1-(1-a)**6)+.021*sin(PI*a))*sqrt(max(0,1-a**9))
     for(let k=0;k<sides;k++){
       const w=tau*k/sides
       v.copy(p).addScaledVector(frames.normals[i],r*cos(w)).addScaledVector(frames.binormals[i],r*sin(w)).toArray(vertices,(i*sides+k)*3)
     }
   }
   tailGeo.attributes.position.needsUpdate=true
   tailGeo.computeVertexNormals()
   tailGeo.computeBoundingSphere()
  }
  // 尾纹绑定在曲线截面上，左右镜像，摆动时没有接缝或滑动。
  const uv=[]
  for(let i=0;i<=n;i++)for(let k=0;k<sides;k++)uv.push(abs(2*k/sides-1),1-i/n)
  tailGeo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const tail=new T.Mesh(tailGeo,material(0xffffff,{map:tailTexture(),roughness:1}))
  tail.castShadow=tail.receiveShadow=true;pelvis.add(tail)
  pile(desk,tail,'xiaoman',sides)
  const tailShade=shade(seat,-1.38,.008,-.91,1.49,2.05,.46)
  const restTail=curve.points.map(p=>p.clone())
  const tailLength=curve.getLength()
  function moveTail(weight,trail,t,climbing=false,typing=0,sip=0,phaseTime=t){
   // 离座时先从椅背外侧提尾，跑离椅子后才朝后展开。
   const ground=.418-pelvis.position.y
   const sway=t*tau*.3+sip*tau*2
   for(let i=0;i<curve.points.length;i++){
     const a=i/(curve.points.length-1),phase=6.2*t-4*a
     const side=-.24-1.42*sin(min(1,a*1.82)*PI/2)-.14*a
     const p=curve.points[i]
     p.set(lerp(side,-.24-.316*sin(PI*a),trail)+.19*a*sin(phase),
           lerp(.729,max(.108,ground),ease(.13,.64,a))+.925*ease(.61,1,a)+.134*a*cos(phase),
           lerp(-.319-1.59*ease(.36,1,a),-.319-2.76*a,trail))
     if(climbing){
       // 尾尖比髋部晚半拍，起跳时下垂，前爪接住身体时再扬起。
       const u=phaseTime-.18*a
       p.y+=.28*a*(2*sweep(u,3.32,3.62)-sweep(u,3.045,3.32)-sweep(u,3.62,4.18))
     }
     p.y=max(p.y,ground)
     p.lerp(restTail[i],1-weight)
     // 坐下后只轻摆翘起的尾尖，贴地的部分保持不动。
     const tip=ease(.64,1,a)*(1-weight),beat=sway-2*a
     p.x+=tip*(.135*sin(beat)+.133*typing*sin(phase))
     p.y+=tip*(.077*cos(beat)+.084*typing*cos(phase))
   }
   // 转向时保持弧长。只修正水平展开量，保留尾根位置和离地高度。
   const root=curve.points[0]
   curve.updateArcLengths()
   for(let i=0;i<3;i++){
     const scale=1+1.25*(tailLength/curve.getLength()-1)
     if(abs(scale-1)<.001)break
     for(const p of curve.points){
       p.x=lerp(root.x,p.x,scale)
       p.z=lerp(root.z,p.z,scale)
     }
     curve.updateArcLengths()
   }
   shapeTail()
  }
  const groomLevel=groom(desk,'xiaoman',surface,shells,muzzles)
  return { head, lip:V(0,-.344,1.092), groomLevel, mouth, eyes, lids, ears, hem, legs, hipHeight, hipForward, nearArm, farArm, tail, tailShade, moveTail }
}

// 所有角色共用定长关节解算，掌垫的接触点由各自的爪形决定。
export function createModel(desk,pet='xiaoman') {
  const parts=pet==='xiaoman'?raccoon(desk):createAnimal(desk,pet)
  const {body,hip,group}=desk
  const {nearArm,farArm,head,legs}=parts
  let {chair,buttons}=desk
  function seatAt(next){
    chair=next.chair
    buttons=next.buttons
    next.seat.add(parts.tailShade)
  }
  // 腰部和肩带分别屈伸。前爪探到远排按键或攀住椅沿时，腹部留在支撑面外。
  const waist=group(hip),coat=group(waist,0,-.46,0)
  const spine=group(coat,0,1.18,0),collar=group(spine,0,-1.18,0)
  for(const child of [...body.children]){
    if(child!==head&&child!==nearArm.frame&&child!==farArm.frame){
      const parent=child.position.y>1.46&&child.position.z<.18?collar:coat
      parent.add(child)
    }
  }
  function drape(climb){
    const forward=max(0,hip.rotation.x)
    const seated=1-sweep(-chair.position.z,.095,.45)
    const arch=seated*sweep(forward,.022,.294)
    const curl=max(0,forward-.127)*arch+max(0,forward-.19)*climb
    waist.rotation.x=-curl
    waist.position.z=-.066*arch-.082*climb
    waist.scale.z=1-.08*arch-.122*climb-.133*sweep(-hip.rotation.x,.017,.117)
    spine.rotation.x=.78*curl
    spine.position.z=.26*curl
  }
  const upperLength=-nearArm.elbow.position.y,foreLength=-nearArm.wrist.position.y
  const thighLength=-legs[0].knee.position.y,shinLength=-legs[0].ankle.position.y
  // 取手掌朝下时的最低点作为接触点，爪长和轮廓都沿用站姿。
  const handPose=new T.Quaternion().setFromEuler(new T.Euler(-.492,-.32,0,'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(Y,1.70))
  const touch=V(0,1,0),vertex=V(),pads=[]
  const pos=nearArm.hand.palm.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    vertex.fromBufferAttribute(pos,i).applyQuaternion(handPose)
    if(vertex.y<touch.y)touch.copy(vertex)
    if(vertex.y<-.14)pads.push(vertex.clone())
  }
  // 预计算贴近指尖的软垫轮廓，宽爪压到相邻键边时只带动键帽，不触发按键灯。
  const contact=pads.filter(v=>v.y<touch.y+.017).map(v=>v.sub(touch))
  function keySupport(side,index){
    const center=buttons[index].position
    const x=center.x+(index===3?-.254:index===6?.254:0)
    const nearby=[]
    for(const key of new Set(buttons)){
      if(key===buttons[index]||abs(center.z-key.position.z)>.194)continue
      const half=key.geometry.parameters.width/2
      if(abs(x-key.position.x)>half+.27)continue
      let gap=.016
      for(const p of contact){
        if(abs(x+side*p.x-key.position.x)<half+.001&&abs(center.z+p.z-key.position.z)<.0435)
          gap=min(gap,p.y)
      }
      if(gap<.016)nearby.push({key,gap})
    }
    return nearby
  }
  // 腕点在肩的局部坐标内求解，肩只旋转，肘只绕局部 X 轴弯曲。
  const axes=new T.Matrix4(),torsoRotation=new T.Quaternion()
  // 非接触手势在即将伸直时渐进减速，避免余弦反解在极限处突然折肘。
  // 按键、握杯和承重阶段使用精确距离。
  function easeReach(distance,limit,margin){
    if(!margin||distance<=limit-margin)return distance
    return limit-margin*Math.exp(-(distance-limit+margin)/margin)
  }
  function reach({frame,shoulder,elbow,wrist,side,patch},target,rotation=handPose,margin=0,support=0){
   const level=ease(.56,.843,target.z)*ease(1.828,1.958,target.y)
   const dir=frame.worldToLocal(target)
   const base=body.getWorldQuaternion(torsoRotation)
   base.y*=side;base.z*=side
   base.invert()
   const d=easeReach(dir.length(),upperLength+foreLength,margin)
   dir.normalize()
   // 打远排按键时向两侧让肘，避免袖口跟随下探的肩点压上键盘。
   const raise=level?ease(.38,.602,hip.rotation.x):0
   const pole=V(.58+.42*level+support,-1+level*((parts.motion?1.68:2.18)+1.52*raise)+1.12*support,0)
   pole.addScaledVector(dir,-pole.dot(dir)).normalize()
   const a=upperLength,b=foreLength
   const c=clamp((a*a+d*d-b*b)/(2*a*d),-1,1),s=sqrt(1-c*c)
   const y=dir.clone().multiplyScalar(-c).addScaledVector(pole,-s)
   const z=dir.multiplyScalar(s).addScaledVector(pole,-c)
   const x=V().crossVectors(y,z)
   axes.makeBasis(x,y,z)
   // 袖山可以绕上臂滚动，徽章始终朝外，肘关节仍严格绕自身的横轴。
   if(patch)patch.rotation.y=Math.atan2(-z.x-.17*z.y,x.x+.17*x.y)
   shoulder.quaternion.setFromRotationMatrix(axes)
   elbow.rotation.x=-Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
   wrist.quaternion.copy(elbow.quaternion).invert().multiply(shoulder.quaternion.clone().invert()).multiply(base).multiply(rotation)
  }
  function solveLeg({s,thigh,knee,ankle},target,q,margin=0){
   const d=target.clone().sub(thigh.position),r=easeReach(d.length(),thighLength+shinLength,margin)
   d.normalize()
   // 收腿时膝盖向两侧让开，避免踝点经过髋点下方时膝盖反折。
   const fold=1-ease(.28,.57,r)
   const pole=V(s*(.41+.59*fold),0,1-.89*fold)
   pole.addScaledVector(d,-d.dot(pole)).normalize()
   const a=thighLength,b=shinLength
   const c=clamp((a*a+r*r-b*b)/(2*a*r),-1,1)
   const upper=d.clone().multiplyScalar(c).addScaledVector(pole,sqrt(1-c*c))
   const lower=d.multiplyScalar(r).addScaledVector(upper,-a).normalize()
   const down=V(0,-1,0)
   thigh.quaternion.setFromUnitVectors(down,upper)
   knee.quaternion.setFromUnitVectors(down,lower).premultiply(thigh.quaternion.clone().invert())
   ankle.quaternion.copy(thigh.quaternion).multiply(knee.quaternion).invert().multiply(q)
  }
  function sitLegs(){
   for(const leg of legs)solveLeg(leg,leg.home,leg.rest)
  }

  return { ...parts, seatAt, drape, keySupport, handPose, touch, reach, solveLeg, sitLegs }
}
