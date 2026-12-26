import * as T from '../vendor/three.module.js'
import { V, Y, tau, clamp, lerp, ease, sweep } from './math.js'
const { PI, sin, cos, sqrt, min, max, abs } = Math

export function createModel(desk) {
  const { group, material, mesh, ball, ring, pipe, profile, shape, shade, cream, fur, coffee, apricot, shine, chalk, offset, seat, pelvis, body } = desk

  const head=group(body,0,2.384,.086)
  head.scale.set(.86,.875,.935)
  const tuft=group(head,0,.807,.149)
  // 椭球表面的连续毛色，眼罩和白眉包到两侧，随头部转动。
  const faceCanvas=document.createElement('canvas')
  faceCanvas.width=1536;faceCanvas.height=768
  const faceCtx=faceCanvas.getContext('2d')
  const pixels=faceCtx.createImageData(1536,768)
  let seed=1201
  function noise(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  for(let row=0;row<768;row++){
    const a=PI*(row+.5)/768,y=cos(a),width=sin(a)
    for(let col=0;col<1536;col++){
      const angle=tau*(col+.5)/1536,x=abs(cos(angle)*width),z=sin(angle)*width
      const tint=clamp((y+.81)*.63),dark=[78,64,61],ivory=[255,236,203]
      const offset=(noise()-.5)*.021
      const lightArea=ease(.213,.13,y-.162*sin(3.4*x)**2+.47*x**6+offset)*ease(-.18,.39,z)
      const mid=.024*x-.085+.09*x*x
      const radius=.206+.148*sin(3.12*x)**2-.136*ease(.77,1,x)
      const darkArea=ease(.026,-.012,abs(y-mid)-radius+offset)*ease(.017,.388,z)
      const blush=ease(1,.48,((x-.69)/.145)**2+((y+.32)/.082)**2)*ease(.17,.365,z)
      const texture=(noise()-.5)*17
      for(let j=0;j<3;j++){
        let v=lerp([130,95,77][j],[177,148,123][j],tint)
        v=lerp(v,ivory[j],lightArea);v=lerp(v,dark[j],darkArea)
        v=lerp(v,[255,144,107][j],blush*.927)
        pixels.data[(row*1536+col)*4+j]=v+texture
      }
      pixels.data[(row*1536+col)*4+3]=255
    }
  }
  faceCtx.putImageData(pixels,0,0)
  const faceMap=new T.CanvasTexture(faceCanvas);faceMap.colorSpace=T.SRGBColorSpace
  const skull=new T.SphereGeometry(1,88,64)
  const pos=skull.attributes.position
  for(let i=0;i<pos.count;i++){
   const y=pos.getY(i)
   pos.setXYZ(i,pos.getX(i)*1.104*(1-.16*y),.887*y,pos.getZ(i)*.949*(1-.075*y))
  }
  skull.computeVertexNormals()
  mesh(head,skull,material(0xffffff,{map:faceMap}),0,0,0)
  const eyes=[],lids=[],ears=[]
  const eyeMat=material(0x271820,{roughness:.16})
  for(const s of [-1,1]){
    const ear=group(head,s*.714,.567,.013)
    ball(ear,fur,0,.078,0,.364,.395,.166)
    ball(ear,cream,0,.108,.055,.329,.35,.148)
    ball(ear,coffee,0,.124,.106,.265,.281,.112)
    ball(ear,0xe59a82,0,.094,.145,.191,.182,.096)
    ear.rotation.set(-.077,-s*.12,-s*.449)
    ears.push(ear)
    const mask=group(head,s*.44,-.046,.802)
    mask.rotation.y=s*.368;mask.rotation.z=.044*s
    const brow=ball(head,cream,s*.468,.289,.749,.126,.072,.101)
    brow.rotation.y=s*.456;brow.rotation.z=-.33*s
    const eye=group(mask,0,.011,.026);eyes.push(eye)
    // 闭眼弧线沿脸颊曲面贴合，从侧面看也不悬空。
    const lid=pipe(head,0x24171c,[-1,-.5,0,.5,1].map(u=>{
      const x=.455+u*.139,y=-.048+.064*u*u
      const z=.949*(1-.075*y)*sqrt(1-y*y-(x/(1.104*(1-.16*y)))**2)
      return [s*x,.887*y,z+.006]
    }),.018)
    lids.push(lid)
    ball(eye,0x87573c,0,-.009,.015,.202,.211,.092)
    const pupil=group(eye)
    ball(pupil,eyeMat,0,0,.039,.18,.197,.105)
    ball(pupil,chalk,-.053,.069,.131,.05,.05,.022)
    ball(pupil,chalk,.054,-.04,.138,.019)
    pupil.position.y=-.006
    for(const dx of [-.037,.033])ball(head,0xc08768,s*(.219+dx),-.318+dx*.56,1.043,.013)
    ball(head,cream,s*.131,-.294,.893,.265,.194,.173)
  }
  ball(head,cream,0,-.391,.839,.298,.192,.171)
  const nose=shape(head,shine,[[-.12,.036],[0,.065],[.12,.036],[0,-.073]],.033,.019)
  nose.position.set(0,-.238,1.054)
  for(const s of [-1,1])pipe(head,0x502521,[[0,-.277,1.057],[0,-.338,1.061],[s*.067,-.369,1.064],[s*.132,-.336,1.059]],.013)

  const mouth=ball(head,0x47252b,0,-.415,1.024,.088,.094,.021)
  mouth.visible=false

  // 一对嫩叶。
  pipe(tuft,0x496b37,[[0,0,0],[.01,.16,0],[.057,.25,0]],.025)
  for(const s of [-1,1]){
   const leaf=ball(tuft,s<0?0x98bc49:0x548f49,s*.148+.014,.253+.037*s,0,.194,.073,.098)
   leaf.rotation.z=s*.466
  }


  // 用连续的横截面塑形，肩的位置和双脚的落点固定。
  function loft(parent,color,rings){
   const sides=48,verts=[],indices=[]
   const path=new T.CatmullRomCurve3(rings.map(([y,x,z])=>V(x,y,z)))
   const radii=new T.CatmullRomCurve3(rings.map(([,x,z,rx,rz],i)=>V(rx,i,rz)))
   const steps=(rings.length-1)*6
   for(let i=0;i<=steps;i++){
     const p=path.getPoint(i/steps),r=radii.getPoint(i/steps)
     for(let k=0;k<sides;k++){
       const a=k*tau/sides,j=i*sides+k,h=i*sides+(k+1)%sides
       verts.push(p.x+r.x*cos(a),p.y,p.z+r.z*sin(a))
       if(i<steps)indices.push(j,j+sides,h,h,j+sides,h+sides)
     }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals()
   return mesh(parent,g,color,0,0,0)
  }
  const sweater=0x429883, trim=0x286d61,cord=0xffedcb
  loft(pelvis,coffee,[[.423,0,-.02,.012,.01],[.472,0,-.021,.39,.329],[.577,0,-.015,.536,.428],[.763,0,-.012,.628,.492],[.868,0,-.022,.61,.5],[.961,0,0,.054,.05]])
  loft(body,sweater,[[.649,0,0,.016,.02],[.68,0,0,.532,.481],[.747,0,.01,.681,.563],[.89,0,.023,.736,.615],[1.084,0,.026,.733,.599],[1.305,0,.006,.677,.542],[1.509,0,-.016,.56,.475],[1.666,0,-.023,.406,.382],[1.73,0,-.024,.042,.037]])
  const hem=group(body)
  loft(hem,trim,[[.641,0,0,.558,.466],[.663,0,0,.635,.537],[.733,0,.009,.667,.566],[.767,0,.01,.654,.55]])
  ring(hem,0x63b69b,0,.715,.006,.662,.0085).scale.y=.847
  // 卫衣帽和领口
  ball(body,0x2c806f,0,1.501,-.252,.636,.331,.483)
  ball(body,0x56ad92,0,1.633,-.052,.685,.192,.606)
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
   ball(thigh,coffee,0,-.15,0,.255,.326,.233)
   ball(knee,coffee,0,-.114,0,.221,.289,.202)
   const leg=group(ankle,0,-.159,0)
   const rest=new T.Quaternion().setFromEuler(new T.Euler(.38,s*.113,0))
   legs.push({s,thigh,knee,ankle,rest,home:V(s*.344,.321,.634).add(V(0,.159,0).applyQuaternion(rest))})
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
   loft(shoulder,sweater,[
     [-.547,0,0,0,0],[-.525,0,0,.084,.088],[-.47,0,0,.157,.162],
     [-.405,0,0,.187,.194],[-.36,0,0,.197,.204],[-.245,0,0,.218,.223],
     [-.122,0,0,.236,.247],[-.012,0,0,.237,.25],[.09,0,0,.211,.222],
     [.169,0,0,.141,.143],[.21,0,0,.07,.07],[.22,0,0,0,0]])
   ball(elbow,sweater,0,0,0,.198,.198,.199)
   profile(elbow,sweater,[[.144,-.179],[.18,-.132],[.197,-.055],[.198,0],[.192,.044]])
   const cuff=group(elbow,0,-.144,0)
   profile(cuff,trim,[[.131,-.064],[.172,-.062],[.189,-.046],[.197,.033],[.195,.056],[.184,.062]])
   ring(cuff,0x68b99c,0,.016,0,.197,.007)
   // 爪尖和腕部刚性连接，屈伸时不改变手掌长度。
   loft(wrist,coffee,[[-.17,0,0,0,0],[-.135,0,0,.103,.131],[-.045,0,0,.144,.17],
       [.047,0,0,.147,.165],[.118,0,0,.135,.149],[.16,0,0,0,0]])
   for(let i=0;i<4;i++){
     const q=i-1.5
     const finger=ball(wrist,coffee,.012*q,-.116+.018*q*q,.078*q,.078,.102-.012*q*q,.071)
     finger.rotation.z=-.32;finger.rotation.x=-.15
   }
   ball(wrist,coffee,-.071,-.027,.134,.081,.111,.076).rotation.x=-.32
   return {frame,shoulder,elbow,wrist,side}
  }
  const nearArm=makeArm(-1), farArm=makeArm(1)


  // 环纹从尾根沿曲线连续分布，尾尖上翘，最低点贴地。
  const curve=new T.CatmullRomCurve3([
   [-.24,.756,-.319],[-.695,.804,-.324],[-1.147,.62,-.303],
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
  function shapeTail(){
   const frames=curve.computeFrenetFrames(n,false),v=V(),p=V()
   for(let i=0;i<=n;i++){
     const a=i/n
     curve.getPointAt(a,p)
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
  const bands=[0,17,34,49,64,78,93,107,n]
  for(let i=0;i<bands.length-1;i++)tailGeo.addGroup(bands[i]*sides*6,(bands[i+1]-bands[i])*sides*6,i%2)
  const tail=new T.Mesh(tailGeo,[material(0xc1a389),material(0x51403e)])
  tail.castShadow=tail.receiveShadow=true;pelvis.add(tail)
  const tailShade=shade(seat,-1.38,.008,-.91,1.49,2.05,.46)
  // 手掌朝下，取原网格的最低点作为接触点，爪长和指形都沿用站姿。
  const handPose=new T.Quaternion().setFromEuler(new T.Euler(-.70,-.32,0,'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(Y,1.70))
  const touch=V(0,1,0),vertex=V()
  for(const part of nearArm.wrist.children){
   part.updateMatrix()
   const pos=part.geometry.attributes.position
   for(let i=0;i<pos.count;i++){
      vertex.fromBufferAttribute(pos,i).applyMatrix4(part.matrix).applyQuaternion(handPose)
      if(vertex.y<touch.y)touch.copy(vertex)
   }
  }
  // 腕点在肩的局部坐标内求解，肩只旋转，肘只绕局部 X 轴弯曲。
  const axes=new T.Matrix4(),torsoRotation=new T.Quaternion()
  function reach({frame,shoulder,elbow,wrist,side},target,rotation=handPose){
   const dir=frame.worldToLocal(target)
   const base=body.getWorldQuaternion(torsoRotation)
   base.y*=side;base.z*=side
   base.invert()
   const d=dir.length()
   dir.normalize()
   const pole=V(.58,-1,0)
   pole.addScaledVector(dir,-pole.dot(dir)).normalize()
   const a=upperLength,b=foreLength
   const c=clamp((a*a+d*d-b*b)/(2*a*d),-1,1),s=sqrt(1-c*c)
   const y=dir.clone().multiplyScalar(-c).addScaledVector(pole,-s)
   const z=dir.multiplyScalar(s).addScaledVector(pole,-c)
   axes.makeBasis(V().crossVectors(y,z),y,z)
   shoulder.quaternion.setFromRotationMatrix(axes)
   elbow.rotation.x=-Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
   wrist.quaternion.copy(elbow.quaternion).invert().multiply(shoulder.quaternion.clone().invert()).multiply(base).multiply(rotation)
  }
  const restTail=curve.points.map(p=>p.clone())
  const tailLength=curve.getLength()
  function moveTail(weight,trail,t,climbing=false,typing=0,sip=0){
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
       const u=t-.18*a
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
  function solveLeg({s,thigh,knee,ankle},target,q){
   const d=target.clone().sub(thigh.position),r=d.length()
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

  return { head, mouth, eyes, lids, ears, hem, legs, hipHeight, hipForward, nearArm, farArm, tailShade, handPose, touch, reach, moveTail, solveLeg, sitLegs }
}
