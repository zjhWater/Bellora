import * as T from '../../vendor/three.module.js'
import { V, ease } from '../math.js'
import { faceMap } from './fur.js'
import { groom } from './groom.js'
import { createEyes } from './eyes.js'
const { PI, abs, cos, sqrt }=Math

// 头骨半径、颊宽与收额量，眼位和耳廓均以各自头部的局部坐标给出。
const faces={
  calico: {skull:[1.126,.879,.952,.099,.093],coat:['#ffe7c4','#fff6e3','#e6b490'],ear:[.714,.536,.36,.43,.58,.35],muzzle:[.224,.169,1.045,0xfff5e0],nose:0xe86f72},
  shiba: {skull:[1.063,.931,.929,.146,.126],coat:['#b44e25','#f3953b','#ffcf75'],ear:[.672,.592,.354,.398,.631,.281],muzzle:[.283,.209,1.12,0xffedc4],nose:0x342228},
  rabbit: {skull:[1.042,.941,.971,.123,.092],coat:['#f4e6e4','#fffcfa','#ebd6d1'],ear:[.394,.68,.245,.71,.12,.254],muzzle:[.189,.161,1.072,0xfff8f5],nose:0xe67c82},
  panda: {skull:[1.14,.979,.948,.081,.086],coat:['#e5d4c1','#fffbeb','#e4ccb6'],ear:[.802,.598,.336,.33,0,.63],muzzle:[.236,.185,1.065,0xfff4dc],nose:0x282333},
  fox: {skull:[1.025,.847,.935,.213,.025],coat:['#b43916','#f4621c','#faac42'],ear:[.655,.485,.365,.521,.637,.474],muzzle:[.218,.174,1.157,0xffeac2],nose:0x311e2c},
  koala: {skull:[1.082,.938,.945,.057,.084],coat:['#838595','#acb4c0','#878190'],ear:[.945,.31,.461,.474,.016,.88],muzzle:[.258,.19,1.04,0xe9e8df],nose:0x292331},
  otter: {skull:[1.089,.814,.935,.044,.114],coat:['#6a3427','#a56439','#c88353'],ear:[.962,.202,.218,.208,.091,1.03],muzzle:[.293,.232,1.108,0xffdfaf],nose:0x40212b},
  hamster: {skull:[1.041,.87,.967,.238,.123],coat:['#de802e','#ffc46b','#fee4bc'],ear:[.717,.573,.27,.26,.08,.65],muzzle:[.206,.166,1.076,0xffefd7],nose:0xff8796},
  deer: {skull:[.98,.942,.94,.096,.092],coat:['#8c4829','#d99055','#f3ca9d'],ear:[.779,.412,.239,.434,.48,1.045],muzzle:[.229,.199,1.111,0xffe5be],nose:0x503139},
  penguin: {skull:[1.017,.945,.95,.057,.086],coat:['#303349','#242236','#464254']}
}

// 耳窝、厚绒边和耳背在同一个闭合网格上。长耳在耳尖向后轻弯。
function pinna(id,s,w,h,point) {
  const palette={
    calico:s<0?[0xf3a041,0xc96a27]:[0x4a3945,0x2c2634],
    shiba:[0xffa839,0xd96327],rabbit:[0xfffaf9,0xeedfdc],panda:[0x342c3e,0x211f2f],
    fox:[0x442736,0xc84d20],koala:[0xc2c7d0,0x898e9f],otter:[0xb0724e,0x714430],
    hamster:[0xfcb56c,0xe08443],deer:[0xdf9452,0x9a4e2b]
  }[id]
  const [rim,outer]=palette
  const [inner,edge,fluff]=id==='panda'?[0x352737,0x241e30,rim]
    :id==='koala'?[0xffc0b0,0xf2baaa,0xffeddc]
    :id==='fox'?[0xffc38f,0x73343b,0xffedc1]
    :id==='rabbit'?[0xffc3ba,0xf3999a,0xfffaf9]
    :id==='otter'?[0xf1a87a,0x863f31,0xf6bf8b]
    :[0xffb6a0,0xe17d63,0xffe5bf]
  const rings=[
    [0,.24,inner],[.34,.24,inner],[.54,.265,edge],[.598,.32,edge],[.63,.45,fluff],
    [.72,.48,fluff],[.772,.454,fluff],[.83,.411,rim],[.91,.338,rim],[.99,.154,rim],
    [1,0,outer],[.976,-.17,outer],[.87,-.31,outer],[.66,-.43,outer],[.35,-.5,outer],[0,-.53,outer]
  ].reverse()
  const shell=new T.LatheGeometry(rings.map(([r,z])=>new T.Vector2(r,z)),72)
  shell.rotateX(PI/2)
  const p=shell.attributes.position,colors=[],tones=rings.map(([,,c])=>new T.Color(c))
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(id==='koala'){
      const wave=1+.034*cos(14*Math.atan2(y,x))
      x*=wave;y*=wave
    }
    if(id==='rabbit')z-=.56*y*y
    x*=1-point*y
    p.setXYZ(i,x*w,h*y,z*w*(id==='rabbit'?1.55:1.1))
    tones[i%rings.length].toArray(colors,i*3)
  }
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shell.computeVertexNormals()
  return shell
}

function antler(desk,head,s){
  const {group,ball,cyl}=desk
  const root=group(head,s*.446,.674,-.06)
  const umber=0x794528,tan=0xb96f37
  function fork(a,b,r,end,color){
    const from=V(...a),to=V(...b)
    const mid=from.clone().lerp(to,.5),segment=cyl(root,color,mid.x,mid.y,mid.z,end,r,from.distanceTo(to),22)
    segment.quaternion.setFromUnitVectors(V(0,1,0),to.sub(from).normalize())
    ball(root,color,...b,end)
  }
  fork([0,0,0],[s*.041,.375,-.025],.106,.085,umber)
  fork([s*.041,.375,-.025],[s*.22,.566,-.051],.085,.073,tan)
  fork([s*.22,.566,-.051],[s*.26,.756,-.031],.073,.056,tan)
  fork([s*.041,.375,-.025],[-s*.028,.591,.089],.078,.058,tan)
  fork([s*.22,.566,-.051],[s*.398,.617,-.134],.068,.051,tan)
}

function beak(desk,head){
  const {ball,mesh,group}=desk
  const bill=group(head,0,-.24,.889)
  const geo=new T.SphereGeometry(1,44,28),p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,.233*x*(1-.59*z),.116*(y>0?y:.19*y)-.038*z,.257*z)
  }
  geo.computeVertexNormals()
  mesh(bill,geo,0xffae36,0,0,0)
  const jaw=group(bill,0,-.032,-.069)
  jaw.name='jaw'
  ball(jaw,0xea692f,0,-.025,.095,.188,.064,.179)
  ball(bill,0x5a3336,0,-.036,.066,.201,.013,.158)
  for(const s of [-1,1])ball(bill,0xaa551d,.102*s,.062,.07,.016,.012,.03)
  return V(0,-.294,1.145)
}

// 根部埋在唇髭中，沿弯曲的中轴逐渐收尖。
function whisker(desk,head,points,color,thick){
  const curve=desk.pipe(head,color,points,thick,18)
  const g=curve.geometry,p=g.attributes.position
  const {path,tubularSegments:n,radialSegments:sides}=g.parameters
  const v=V(),root=V()
  for(let i=0;i<=n;i++){
    const t=i/n
    path.getPointAt(t,root)
    for(let j=0;j<=sides;j++){
      const k=i*(sides+1)+j
      v.fromBufferAttribute(p,k).lerp(root,.94*t)
      p.setXYZ(k,v.x,v.y,v.z)
    }
  }
  curve.castShadow=false
  const [x,y,z]=points[0]
  g.translate(-x,-y,-z)
  curve.position.set(x,y,z)
  curve.userData.whisker=Math.sign(x)
}

function snout(desk,head,id,face,muzzles){
  const {ball,pipe,material,shape}=desk
  if(id==='penguin')return beak(desk,head)
  const [w,h,depth,color]=face.muzzle
  const noseMat=material(face.nose,{roughness:.3})
  const chin=id==='koala'?-.384:-.298
  const wide=id==='otter'||id==='shiba'
  const small=id==='calico'||id==='hamster'||id==='rabbit'
  const rz=id==='fox'?.26:wide?.226:.168
  ball(head,color,0,chin-.102,.845,w*1.13,h*.91,depth-.896)
  for(const s of [-1,1]){
    const x=w*.485
    muzzles.push(ball(head,color,s*x,chin,depth-rz,w,h,rz))
    if(['calico','otter','hamster','rabbit'].includes(id)){
      const tip=({calico:.965,otter:.918,hamster:.778,rabbit:.694})[id]
      const tone=id==='rabbit'?0xc4a6a0:id==='otter'?0xffebce:0x6d4640
      for(const [u,v] of [[.33,-.17],[.54,.02],[.35,.23]]){
        const z=depth-rz+rz*sqrt(1-u*u-v*v)
        ball(head,id==='rabbit'?0xe9b9b5:0x985f4d,s*(x+w*u),chin+h*v,z,.009)
      }
      for(const k of [-1,0,1]){
        const y=chin-.021+k*.036,z=depth-.033
        const end=tip-.027*k*k+.017*k*s
        whisker(desk,head,[[s*(x+w*.5),y,z],[s*.39,y+.018*k+.021,z-.008],
          [s*end*.74,y+.064*k+.032,depth-.088],[s*end,y+.104*k-.051,depth-.173-.034*k]],tone,id==='rabbit'?.0047:.0063)
      }
    }
  }
  if(id==='koala'){
    ball(head,noseMat,0,-.111,.926,.207,.297,.156)
    ball(head,0x816575,-.058,.014,1.059,.049,.026,.009).rotation.z=.6
  }else{
    const nose=shape(head,noseMat,[[-.12,.038],[-.067,.071],[.059,.071],[.126,.032],[0,-.088]],.049,.019)
    nose.position.set(0,chin+.082,depth-.01)
    const size=small?.729:wide?1.128:1
    nose.scale.set(size,size,1)
    const pores=small?0xb74758:0x1e121e
    for(const s of [-1,1]){
      const nostril=ball(head,pores,s*.056*size,chin+.083,depth+.034,.023*size,.011*size,.004)
      nostril.rotation.z=s*.588
    }
    ball(head,small?0xffd4ba:0xb78b80,-.027,chin+.115,depth+.034,.021*size,.007,.004)
  }
  const length=wide?.182:small?.102:.139
  for(const s of [-1,1]){
    const smile=small?0x703947:0x4c2830
    pipe(head,smile,[[0,chin+.062,depth-.019],[0,chin-.021,depth-.007],
      [s*length*.46,chin-.059,depth-.002],[s*length,chin-.028,depth+.003]],.011)
    ball(head,smile,s*length,chin-.028,depth+.003,.011)
    if(id==='rabbit'||id==='hamster')desk.box(head,0xfff8e9,s*.029,chin-.087,depth-.027,.056,.071,.036,.015)
  }
  return V(0,chin-.043,depth+.018)
}

export function createHead(desk,id){
  const {group,body,material,mesh,ball}=desk
  const face=faces[id],head=group(body,0,2.384,.086)
  head.scale.set(.86,.875,.935)
  const [rx,ry,rz,jowl,taper]=face.skull
  const skull=new T.SphereGeometry(1,80,56),p=skull.attributes.position
  const width=(x,y)=>rx*(1-taper*y)+jowl*ease(.56,.91,abs(x))*ease(.43,-.241,y)*ease(-.912,-.4,y)
  const depth=y=>rz*(1-.066*y)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,x*width(x,y),ry*y,z*depth(y))
  }
  skull.computeVertexNormals()
  // 金丝熊的颊囊沿面颊向外鼓起，保持眼窝和鼻梁的位置。
  if(id==='hamster'){
    const left=p.clone(),right=p.clone()
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const weight=ease(.46,.98,abs(x))*ease(-.04,-.31,y)*ease(-.78,-.39,y)
      const side=x<0?left:right
      side.setXYZ(i,x*(1+.152*weight),y-.063*weight,z*(1+.221*weight))
    }
    skull.morphAttributes.position=[left,right]
  }
  const coat=mesh(head,skull,material(0xffffff,{map:faceMap(id,face.coat),roughness:1}),0,0,0)
  const front=(x,y)=>{
    let u=x/rx
    for(let i=0;i<3;i++)u=x/width(u,y/ry)
    return depth(y/ry)*sqrt(1-(y/ry)**2-u*u)
  }
  const {eyes,lids,gaze,blink}=createEyes(desk,head,id,front)
  const earMat=material(0xffffff,{vertexColors:true,roughness:.93})
  const ears=[],shells=[],muzzles=[]
  for(const s of [-1,1]){
    if(id==='deer')antler(desk,head,s)
    if(id==='penguin'){
      const tuft=group(head,s*.049,.89,-.01)
      ball(tuft,0x39394c,.029,.044,0,.064,s<0?.176:.135,.1).rotation.z=s*.56
      ears.push(tuft)
    }else{
      const [x,y,w,h,point,roll]=face.ear
      const ear=group(head,s*x,y,.019)
      ear.rotation.set(-.094,s*(id==='rabbit'?.18:.37),-s*roll+(id==='rabbit'?.089:0))
      shells.push(mesh(ear,pinna(id,s,w,h,point),earMat,0,id==='rabbit'?.57:h*.556,0))
      ears.push(ear)
    }
  }
  if(id==='hamster'||id==='otter'||id==='koala'){
    const tuft=group(head,0,ry-.02,.119)
    for(const s of [-1,1])ball(tuft,id==='hamster'?0xed9b3b:id==='otter'?0x884833:0xabb3c0,s*.067,.017,.006,.074,.135,.086).rotation.z=-s*.81
  }
  const muzzle=group(head)
  const lip=snout(desk,muzzle,id,face,muzzles)
  const jaw=muzzle.getObjectByName('jaw')
  const whiskers=muzzle.children.filter(part=>part.userData.whisker)
  const groomLevel=groom(desk,id,coat,shells,muzzles)
  const mouth=ball(head,0x4a242f,0,lip.y-.051,lip.z-.011,.085,.094,.026)
  ball(mouth,0xff9180,0,-.53,.748,.6,.35,.25)
  mouth.visible=false
  let tongue
  if(id==='shiba'){
    tongue=group(head,0,-.339,1.063)
    ball(tongue,0x4d2330,0,-.057,0,.14,.105,.047)
    ball(tongue,0xf47073,0,-.125,.024,.094,.116,.038)
    desk.pipe(tongue,0xba4455,[[0,-.079,.059],[0,-.119,.063],[0,-.161,.06]],.006,8)
  }
  return {head,eyes,lids,gaze,blink,groomLevel,ears,lip,muzzle,whiskers,jaw,mouth,tongue,cheeks:coat.morphTargetInfluences}
}
