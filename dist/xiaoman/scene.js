import { fillGlass } from './workstations/cup.js'
import { keycaps } from './workstations/keycaps.js'
import { finishes } from './surfaces.js'
import { createChair } from './workstations/chairs.js'
import { createTable } from './workstations/tables.js'
import { createComputer, keyboards } from './workstations/computers.js'
import { appearance } from './catalog.js'
import * as T from '../vendor/three.module.js'
import { V, tau } from './math.js'
const { PI, sin, cos } = Math
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'

export function createScene(canvas, renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'}), look, actor) {
  const style=appearance(look)
  const scene=new T.Scene(), cam=new T.OrthographicCamera(-5,5,4,-4,.1,80)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.995
  function group(parent,x=0,y=0,z=0){
    const o=new T.Group(); parent.add(o);o.position.set(x,y,z);return o
  }
  const world=group(scene), mats=new Map()
  function material(c,opts){
    if(c.isMaterial)return c
    if(!opts&&mats.has(c))return mats.get(c)
    const m=new T.MeshStandardMaterial({color:c,roughness:.77,...opts})
    if(!opts)mats.set(c,m)
    return m
  }
  const finish=finishes(material)
  function mesh(o,g,m,x,y,z,casts=true){
    const item=new T.Mesh(g,material(m));item.position.set(x,y,z)
    item.castShadow=casts;item.receiveShadow=true;o.add(item);return item
  }
  const sph=new T.SphereGeometry(1,72,50), tiny=new T.SphereGeometry(1,36,26)
  // 小型饰件和衣扣使用较疏的球面，头脸与 Bellora 原版仍保留原有精度。
  const bead=new T.SphereGeometry(1,16,12),detail=new T.SphereGeometry(1,24,18)
  function ball(o,m,x,y,z,a,b=a,c=a){
    const size=style.pet==='xiaoman'?1:Math.max(a,b,c)
    const geometry=size<=.119?bead:size<=.23?detail:a>.34?sph:tiny
    const k=mesh(o,geometry,m,x,y,z);k.scale.set(a,b,c);return k
  }
  function ring(o,m,x,y,z,r,t){
    const k=mesh(o,new T.TorusGeometry(r,t,12,52),m,x,y,z)
    k.rotation.x=PI/2;return k
  }
  function pipe(o,m,points,r,n=20){
    const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    return mesh(o,new T.TubeGeometry(path,n,r,9,false),m,0,0,0)
  }
  function profile(o,m,points,x=0,y=0,z=0){
    return mesh(o,new T.LatheGeometry(points.map(([a,b])=>new T.Vector2(a,b)),56),m,x,y,z)
  }
  function shape(o,m,points,depth,round){
    const s=new T.Shape(),p=points.at(-1)
    s.moveTo((p[0]+points[0][0])/2,(p[1]+points[0][1])/2)
    points.forEach(([x,y],i)=>{const [a,b]=points[(i+1)%points.length];s.quadraticCurveTo(x,y,(x+a)/2,(y+b)/2)})
    const g=new T.ExtrudeGeometry(s,{depth,bevelSegments:5,bevelThickness:round,bevelSize:round,curveSegments:8})
    g.translate(0,0,-depth/2)
    return mesh(o,g,m,0,0,0)
  }
  const shadeTex=(()=>{
    const c=document.createElement('canvas');c.width=c.height=128
    const ctx=c.getContext('2d'), g=ctx.createRadialGradient(64,64,0,64,64,64)
    for(const [x,a] of [[0,1],[.32,.78],[.64,.31],[1,0]]) g.addColorStop(x,'rgba(255,255,255,'+a+')')
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c)
  })()
  function shade(o,x,y,z,w,d,a=.36,c=0x57271c){
    const m=new T.MeshBasicMaterial({map:shadeTex,color:c,transparent:true,opacity:a,depthWrite:false})
    const p=mesh(o,new T.PlaneGeometry(w,d),m,x,y,z,false)
    p.rotation.x=-PI/2;p.receiveShadow=false;return p
  }
  const hemi=new T.HemisphereLight(0xfff6ec,0xf6d4c5,1.51);scene.add(hemi)
  function sun(x,y,z,c,i){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);return l}
  const key=sun(-3.8,7.7,4.2,0xffeed6,2.57)
  sun(2,3,-5,0xffe6c5,2.87)
  sun(3,2,4,0xc8ddff,1.21)
  if(renderer.shadowMap){
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    key.castShadow=true
    key.target.position.set(0,1.57,.68)
    scene.add(key.target)
    const shadow=key.shadow
    Object.assign(shadow.camera,{left:-3.67,right:3.67,bottom:-3.66,top:3.66,near:2,far:15})
    shadow.camera.updateProjectionMatrix()
    shadow.mapSize.set(1024,1024)
    shadow.normalBias=.009
    shadow.bias=-.00031
    shadow.intensity=.73
    // 透明地面只接收轮脚阴影，不遮住桌面，不参与点击。
    const floor=mesh(scene,new T.PlaneGeometry(9,9),new T.ShadowMaterial({opacity:.084,color:0x432e32,depthWrite:false}),0,0,.5,false)
    floor.rotation.x=-PI/2
  }
  const ink=0x392831,tea=0x265351,jade=0x3a9682,cream=0xffedc7,fur=0x98745d,coffee=0x534042,black=0x2d2227,apricot=0xffac4d
  const shine=material(0x2b1720,{roughness:.23}),chalk=new T.MeshBasicMaterial({color:0xfff9e6})

  const geo=new Map()
  function box(o,m,x,y,z,w,h,d,r=.05){
    const key=[w,h,d,r].join(',')
    if(!geo.has(key)){
      const segments=style.pet!=='xiaoman'&&r<=.041?2:3
      geo.set(key,r?new RoundedBoxGeometry(w,h,d,segments,r):new T.BoxGeometry(w,h,d))
    }
    return mesh(o,geo.get(key),m,x,y,z)
  }
  function cyl(o,m,x,y,z,a,b,h,n=44){
    return mesh(o,new T.CylinderGeometry(a,b,h,n),m,x,y,z)
  }
  // 椅面与骨盆同步转动，桌上的输入设备固定在世界坐标中。
  const offset=.81,top=1.697
  const chair=group(world,0,0,0),wheels=[]

  const seat=group(chair),pelvis=actor?.pelvis||group(seat,0,offset,0)
  if(actor)seat.add(pelvis)
  const seatTop=1.226
  // 靠背以椅底支架为轴，承重时向后让出手肘经过的空间。
  const backPivot=group(seat,0,.96,-.612),backrest=group(backPivot,0,-.96,.612)
  const kit={finish,group,mesh,ball,box,pipe,cyl,ring,shape,profile,shade,material,top}

  function classicChair(){
    for(let i=0;i<5;i++){
     const p=group(chair);p.rotation.y=i*tau/5
     box(p,tea,.38,.264,0,.85,.11,.112,.051)
     cyl(p,tea,.74,.183,0,.055,.055,.17)
     const wheel=group(chair,.74*cos(p.rotation.y),.121,-.74*sin(p.rotation.y))
     wheels.push(wheel)
     cyl(wheel,ink,0,0,0,.103,.103,.139,24).rotation.x=PI/2
     ball(wheel,0x8da094,0,0,.071,.051,.051,.017)

    }
    cyl(chair,tea,0,.62,0,.116,.142,.79)
    cyl(chair,0xffba56,0,.76,0,.149,.149,.17)
    const cushion=group(seat)
    cushion.scale.set(1.16,1,.87);cushion.position.z=-.084
    profile(cushion,tea,[[0,.824],[.23,.824],[.55,.907],[.663,.938],[.692,.99],[.66,1.04],[0,1.04]])
    profile(cushion,finish(0xee9146,'twill',3,1),[[0,.96],[.63,.963],[.706,.989],[.742,1.039],[.752,1.118],[.729,1.169],[.67,1.203],[.48,1.223],[0,seatTop]])
    ring(cushion,0xffcd73,0,1.096,0,.746,.019)
    const seatShade=shade(cushion,0,seatTop+.004,0,1.41,1.41,.45)
    const back=group(backrest,0,1.705,-.935)
    back.rotation.x=-.154
    box(back,0xad6135,0,0,-.044,1.765,1.064,.255,.125)
    box(back,0xf7a24b,0,.012,.042,1.796,1.076,.297,.146)
    box(back,finish(0xffbf67,'twill',2,1),0,.027,.116,1.654,.924,.217,.107)
    for(const s of [-1,1]){
     pipe(backrest,tea,[[s*.526,.953,-.293],[s*.526,.956,-.676],[s*.526,1.071,-.857],[s*.526,1.456,-.947]],.065)
     ball(back,0xcf7631,s*.735,-.242,.202,.047,.047,.016)
    }
    return {seatShade}
  }
  const chairParts=style.chair==='classic'?classicChair():createChair(kit,chair,seat,wheels,style.chair,backrest)
  const {seatShade}=chairParts
  const hip=actor?.hip||group(pelvis,0,.46,0),body=actor?.body||group(hip,0,-.46,0)
  shade(chair,0,.01,0,2.68,2.36,.39)
  const table=group(world,0,0,2.055),decor=group(table)
  function classicTable(){
    for(const x of [-1.31,1.31])for(const z of [-.749,.749]){
     const leg=group(table,x,0,z)
     cyl(leg,finish(0xd99a58,'wood',1,1),0,.836,0,.095,.095,1.408)
     cyl(leg,tea,0,.084,0,.098,.098,.168)
     cyl(leg,apricot,0,.18,0,.099,.099,.031)
     shade(table,x,.01,z,.696,.61,.46)
    }
    box(table,finish(0xb9713f,'wood'),0,1.548,0,3.13,.145,2.44,.068)
    box(table,finish(0xf3bd78,'wood'),0,1.627,0,3.165,.14,2.47,.069)
  }
  const updateTable=style.table==='classic'?classicTable():createTable(kit,table,style.table,decor)
  shade(table,0,.002,0,4.2,3.5,.185)
  const monitor=group(world,.538,top,2.79);monitor.rotation.y=PI+.167;monitor.scale.setScalar(.835)
  shade(monitor,0,.003,0,2.58,1.29,.43)
  const computer=createComputer(kit,monitor,style.computer)
  const {screen,powerLight}=computer
  const screenGlow=new T.PointLight(0x9fffe5,.097,3.5);screenGlow.position.set(.2,2.8,1.74);world.add(screenGlow)

  const [matEdge,mat,caseColor,hotKey,,,keyColor]=keyboards[style.computer]
  const pad=group(world,0,top,0)
  box(pad,matEdge,-.135,.013,1.214,2.434,.026,.77,.013)
  box(pad,finish(mat,'twill',2,1),-.135,.026,1.209,2.41,.012,.754,.006)
  const board=group(pad,.038,.032,1.046)
  box(board,0xb6824c,0,.021,0,1.492,.043,.448,.021)
  box(board,caseColor,0,.041,0,1.494,.043,.446,.021)
  const pressed=material(0xffad4a,{emissive:0xff8822,emissiveIntensity:.26})
  const {buttons,updateLabels}=keycaps(kit,board,keyboards[style.computer])
  const mouse=group(pad,-.948,.032,1.088)
  shade(mouse,0,.001,0,.53,.72,.49)
  const mouseBody=style.computer==='classic'?0xffe8bd:caseColor
  const shell=profile(mouse,mouseBody,[[.098,.006],[.149,.013],[.174,.034],[.182,.069],
    [.177,.098],[.15,.125],[.113,.14],[0,.141]])
  shell.scale.z=1.286
  ring(mouse,matEdge,0,.036,0,.172,.009).scale.y=1.286
  const clicker=group(mouse,0,.14,0)
  const cap=style.computer==='classic'?0xfff3ce:keyColor
  for(const s of [-1,1]){
    box(clicker,cap,.08*s,0,-.01,.155,.056,.321,.027)
    box(clicker,matEdge,.135*s,-.012,.038,.012,.026,.117,.006)
  }
  // 滚轮与按键分轴，胎面上的浅槽随滚轮一起运动。
  const roller=group(mouse,0,.148,.161)
  const rubber=finish(matEdge,'rib',1,1)
  cyl(roller,rubber,0,0,0,.047,.047,.061,48).rotation.z=PI/2
  for(const side of [-1,1])ring(roller,hotKey,side*.029,0,0,.041,.006).rotation.set(0,0,PI/2)
  box(roller,hotKey,0,.045,0,.047,.004,.009,.002)

  // 显示器底座离座椅太远，电源键通过细线延伸到鼠标旁，让爪子够得着。
  const powerKey=group(world,-1.41,top,1.02)
  const cable=pipe(world,tea,[[-1.41,top+.045,1.13],[-1.42,top+.023,1.75],[-1.12,top+.023,2.41],[.2,top+.023,2.62]],.018)
  cyl(powerKey,tea,0,.05,0,.14,.148,.095)
  const switchCap=group(powerKey,0,.117,0)
  cyl(switchCap,cream,0,0,0,.125,.126,.058)
  const indicator=new T.MeshBasicMaterial({toneMapped:false})
  cyl(switchCap,indicator,0,.032,0,.105,.105,.013)
  ring(powerKey,indicator,0,.074,0,.143,.012)
  const mark=new T.MeshBasicMaterial({color:0x184844})
  const arc=new T.TorusGeometry(.060,.011,8,32,1.6*PI)
  mesh(switchCap,arc,mark,0,.042,0).rotation.set(-PI/2,0,.7*PI)
  box(switchCap,mark,0,.042,-.05,.022,.014,.079,.006)
  if(style.computer==='classic')cyl(monitor,indicator,.505,.15,.24,.077,.077,.024)
  const keyboardLight=box(board,new T.MeshBasicMaterial(),.685,.068,.203,.08,.014,.018,.006)
  const green=new T.Color(0x51ffa2), amber=new T.Color(0xff9a32)
  function setPower(light,pulse,press=0){
    switchCap.position.y=.117-.033*press
    screen.material.color.setScalar(light)
    keyboardLight.material.color.copy(green).multiplyScalar(light)
    screenGlow.intensity=.097*light
    indicator.color.copy(amber).lerp(green,light).multiplyScalar(pulse)
    powerLight.material.color.copy(indicator.color)
  }
  const palmShadows=[-1,1].map(()=>shade(world,0,0,0,.46,.38,.4))

  // 双耳杯的把手向 Bellora 身前弯，握杯时腕点始终固定在杯子的局部坐标中。
  const mug=group(world),enamel=material(0x53b6c1,{roughness:.36})
  const coaster=V(1.282,top+.318,1.125)
  cyl(world,finish(0xb36e43,'grain'),coaster.x,top+.017,coaster.z,.295,.292,.034)
  ring(world,0xffd495,coaster.x,top+.031,coaster.z,.269,.009)
  const cupShadow=shade(world,coaster.x,top+.036,coaster.z,.73,.73,.43)
  const {water,fill}=fillGlass(mug,{mesh,material,profile})
  ring(mug,cream,0,.26,0,.223,.017)
  ring(mug,0x368791,0,-.245,0,.21,.012)
  let cupLevel=0
  function fillCup(level){
    cupLevel=level
    fill(level)
  }
  const handles=[]
  for(const s of [-1,1]){
   for(const y of [-.126,.151])ball(mug,enamel,s*.18,y,-.14,.065,.061,.024).rotation.y=-s*.908
   handles.push(pipe(mug,enamel,[[s*.18,.151,-.14],[s*.273,.168,-.237],[s*.314,.133,-.278],
     [s*.317,-.046,-.292],[s*.289,-.112,-.243],[s*.18,-.126,-.14]],.043,32))
  }
  const flower=group(mug,-.069,0,.215)
  flower.rotation.y=-.31
  for(let i=0;i<6;i++)ball(flower,cream,.065*cos(i*PI/3),.065*sin(i*PI/3),0,.041,.041,.013)
  ball(flower,apricot,0,0,.011,.044,.044,.018)
  mug.position.copy(coaster)
  function updateStation(state,time,typing,now=Date.now()){
    const {settings,day,runtime}=state
    const {waterGoal,waterOn}=settings
    const working=screen.material.color.r>0&&!runtime.away&&pelvis.visible
    // 本轮进度只给星轨桌的灯带和卫星。任何电脑屏幕都不接收提醒时间或进度。
    let interval=0
    if(style.table==='orbit'&&runtime.pcOn&&!runtime.away&&runtime.nextDueAt&&!(runtime.pausedUntil>now)){
      const left=Math.max(0,Math.ceil((runtime.nextDueAt-now)/1000))
      interval=Math.max(0,1-left/(settings.interval*60))
    }
    updateTable?.({time,working,interval,level:waterOn?cupLevel:0,goal:waterOn?Math.min(1,day.drinks/waterGoal):0})
    chairParts.update?.({time,working,typing,seated:Math.min(1,seatShade.material.opacity/.45)})
    computer.update(time,working)
  }
  return { finish, table, decor, screen, screenGlow, updateStation, world, group, material, mesh, ball, ring, pipe, profile, shape, shade, box, cyl, ink, tea, jade, cream, fur, coffee, black, apricot, shine, chalk, offset, top, chair, wheels, seat, backPivot, pelvis, seatTop, seatShade, hip, body, monitor, pad, board, buttons, updateLabels, pressed, mouse, clicker, roller, palmShadows, scene, cam, renderer, mug, handles, coaster, cupShadow, water, fillCup, hemi, powerKey, switchCap, cable, setPower }
}
