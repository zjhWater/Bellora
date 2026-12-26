import * as T from '../vendor/three.module.js'
import { V, tau } from './math.js'
const { PI, sin, cos } = Math
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'

export function createScene(canvas, renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'})) {
  const scene=new T.Scene(), cam=new T.OrthographicCamera(-5,5,4,-4,.1,80)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.02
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
  function mesh(o,g,m,x,y,z,casts=true){
    const item=new T.Mesh(g,material(m));item.position.set(x,y,z)
    item.castShadow=casts;item.receiveShadow=true;o.add(item);return item
  }
  const sph=new T.SphereGeometry(1,72,50), tiny=new T.SphereGeometry(1,36,26)
  function ball(o,m,x,y,z,a,b=a,c=a){
    const k=mesh(o,a>.34?sph:tiny,m,x,y,z);k.scale.set(a,b,c);return k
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
  const hemi=new T.HemisphereLight(0xfff4e4,0xffcfb1,1.76);scene.add(hemi)
  function sun(x,y,z,c,i){const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);return l}
  const key=sun(-4,7,5,0xfff0db,2.42),rim=sun(3,4,-5,0xffe5bb,3.2),fill=sun(4,3,2,0xe3f4ff,.88)
  const ink=0x392831,tea=0x265351,jade=0x3a9682,cream=0xffedc7,fur=0x98745d,coffee=0x534042,black=0x2d2227,apricot=0xffac4d
  const shine=material(0x2b1720,{roughness:.23}),chalk=new T.MeshBasicMaterial({color:0xfff9e6})

  const geo=new Map()
  function box(o,m,x,y,z,w,h,d,r=.05){
    const key=[w,h,d,r].join(',')
    if(!geo.has(key))geo.set(key,r?new RoundedBoxGeometry(w,h,d,3,r):new T.BoxGeometry(w,h,d))
    return mesh(o,geo.get(key),m,x,y,z)
  }
  function cyl(o,m,x,y,z,a,b,h,n=44){
    return mesh(o,new T.CylinderGeometry(a,b,h,n),m,x,y,z)
  }
  // 椅面与骨盆同步转动，桌上的输入设备固定在世界坐标中。
  const offset=.81,top=1.697
  const chair=group(world,0,0,0),wheels=[]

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
  const seat=group(chair),pelvis=group(seat,0,offset,0)
  const seatTop=1.226
  const cushion=group(seat)
  cushion.scale.set(1.16,1,.87);cushion.position.z=-.084
  profile(cushion,tea,[[0,.824],[.23,.824],[.55,.907],[.663,.938],[.692,.99],[.66,1.04],[0,1.04]])
  profile(cushion,0xee9146,[[0,.96],[.63,.963],[.706,.989],[.742,1.039],[.752,1.118],[.729,1.183],[.67,1.225],[.48,1.247],[0,1.251]])
  ring(cushion,0xffcd73,0,1.096,0,.746,.019)
  const seatShade=shade(cushion,0,1.255,0,1.41,1.41,.45)
  const back=group(seat,0,1.705,-.935)
  back.rotation.x=-.154
  box(back,0xad6135,0,0,-.044,1.765,1.064,.255,.125)
  box(back,0xf7a24b,0,.012,.042,1.796,1.076,.297,.146)
  box(back,0xffbf67,0,.027,.116,1.654,.924,.217,.107)
  for(const s of [-1,1]){
   pipe(seat,tea,[[s*.526,.953,-.293],[s*.526,.956,-.676],[s*.526,1.071,-.857],[s*.526,1.456,-.947]],.065)
   ball(back,0xcf7631,s*.735,-.242,.202,.047,.047,.016)
  }
  const hip=group(pelvis,0,.46,0),body=group(hip,0,-.46,0)
  shade(chair,0,.01,0,2.68,2.36,.39)
  const table=group(world,0,0,2.055)
  for(const x of [-1.31,1.31])for(const z of [-.81,.81]){
   const leg=group(table,x,0,z)
   cyl(leg,0xd99a58,0,.836,0,.095,.095,1.408)
   cyl(leg,tea,0,.084,0,.098,.098,.168)
   cyl(leg,apricot,0,.18,0,.099,.099,.031)
   shade(table,x,.01,z,.696,.61,.46)
  }
  shade(table,0,.002,0,4.2,3.5,.185)
  box(table,0xb9713f,0,1.548,0,3.13,.145,2.44,.068)
  box(table,0xf3bd78,0,1.627,0,3.165,.14,2.47,.069)
  const monitor=group(world,.538,top,2.79);monitor.rotation.y=PI+.167;monitor.scale.setScalar(.835)
  shade(monitor,0,.003,0,2.58,1.29,.43)
  box(monitor,tea,0,.074,0,1.25,.14,.78,.067)
  box(monitor,0xf9db99,0,.326,0,.396,.56,.32,.114)
  const display=group(monitor,0,1.136,0);display.rotation.x=-.085
  box(display,0x38746a,0,0,-.114,2.035,1.49,.655,.212)
  box(display,cream,0,0,.12,2.095,1.544,.429,.19)
  box(display,0xc99b66,0,.067,.329,1.828,1.177,.085,.042)
  box(display,tea,0,.067,.36,1.785,1.135,.092,.043)
  const screenCanvas=document.createElement('canvas');screenCanvas.width=448;screenCanvas.height=270
  const ctx=screenCanvas.getContext('2d'),screenMap=new T.CanvasTexture(screenCanvas)
  screenMap.colorSpace=T.SRGBColorSpace
  const screen=mesh(display,new T.PlaneGeometry(1.692,1.027),new T.MeshBasicMaterial({map:screenMap}),0,.071,.408,false)
  for(let i=0;i<6;i++)box(display,0xb98d64,-.763+i*.069,-.603,.334,.033,.102,.027,.013)
  const powerLight=ball(display,new T.MeshBasicMaterial({color:0x8dffc1}),.752,-.594,.339,.05,.05,.02)
  box(display,0xda9955,.57,-.594,.339,.154,.079,.035,.017)
  for(let i=0;i<7;i++)box(display,0x184844,1.017,.337-i*.073,-.118,.022,.038,.271,.009)
  const screenGlow=new T.PointLight(0x9fffe5,.22,3.5);screenGlow.position.set(.2,2.8,1.74);world.add(screenGlow)
  // 保留小满的天气示例，离线演示不请求定位。
   const day=true,code=2
  const g=ctx.createLinearGradient(0,0,0,270)
   g.addColorStop(0,day?'#12657b':'#202955');g.addColorStop(1,day?'#27877c':'#36446d')
   ctx.fillStyle=g;ctx.fillRect(0,0,448,270)
  const dot=(x,y,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()}
      ctx.strokeStyle='#ffcf5a';ctx.lineWidth=12;ctx.lineCap='round'
      const x=code?87:107,y=code?97:130
      for(let i=0;i<8;i++){
        const a=i*tau/8
        ctx.beginPath();ctx.moveTo(x+61*cos(a),y+61*sin(a));ctx.lineTo(x+75*cos(a),y+75*sin(a));ctx.stroke()
      }
      dot(x,y,47,'#ffda5c')
  const cloudY=167
     dot(59,cloudY,32,'#e5f9ff');dot(105,cloudY-25,47,'#e5f9ff');dot(156,cloudY-4,36,'#e5f9ff')

  ctx.fillStyle='#fff8df';ctx.textAlign='center'
  ctx.font='bold 40px "Microsoft YaHei"';ctx.fillText('天气示例',320,60)
  ctx.font='bold 100px Arial';ctx.fillText('23°',321,164)
  ctx.font='bold 47px "Microsoft YaHei"';ctx.fillText('多云',318,233)

  const pad=group(world,0,top,0)
  box(pad,tea,-.135,.013,1.214,2.434,.026,.77,.013)
  box(pad,0x4d9886,-.135,.026,1.209,2.41,.012,.754,.006)
  const board=group(pad,.038,.032,1.046)
  box(board,0xb6824c,0,.021,0,1.492,.043,.448,.021)
  box(board,cream,0,.041,0,1.494,.043,.446,.021)
  const buttons=[],pressed=material(0xffad4a,{emissive:0xff8822,emissiveIntensity:.26})
  // 从小满右手边开始编号。空格占四格，敲击点分布在两端。
  const legends={0:'→',1:'↓',2:'←',3:'␣',7:'Alt',8:'⇧',9:'Ctrl',10:'#',11:'↑',20:'↵',29:'⇥',30:'⌫'}
  for(let i=0;i<40;i++){
   if(i>3&&i<7){buttons.push(buttons[3]);continue}
   const row=Math.floor(i/10),col=i%10,wide=i===3
   const width=(wide?4:1)*.143-.012,label=legends[i]
   const color=i===20||i===30?0xf58c48:wide?0xffcd73:label?0x80d1b2:0xfff8e6
   const cap=box(board,color,wide?0:(col-4.5)*.143,.08,(row-1.5)*.096,width,.06,.085,.014)
   cap.userData.rest=cap.material
   if(label){
     const c=document.createElement('canvas');c.width=wide?512:128;c.height=80
     const ctx=c.getContext('2d')
     ctx.fillStyle='#264e49';ctx.textAlign='center';ctx.textBaseline='middle'
     ctx.font='bold '+(label.length>1?44:70)+'px "Segoe UI Symbol",Arial'
     ctx.fillText(label,c.width/2,38)
     const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
     const mark=mesh(cap,new T.PlaneGeometry(width*.9,.068),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),0,.031,0,false)
     mark.rotation.set(-PI/2,0,PI)
   }
   buttons.push(cap)
  }
  const mouse=group(pad,-.948,.032,1.088)
  shade(mouse,0,.001,0,.53,.72,.49)
  box(mouse,tea,0,.037,0,.35,.073,.461,.036)
  box(mouse,0xffe8bd,0,.078,0,.364,.129,.465,.064)
  const clicker=box(mouse,0xfff3ce,0,.14,0,.327,.056,.333,.027)
  ball(mouse,0xe58842,0,.144,.176,.035,.04,.058)

  // 显示器底座离座椅太远，电源键通过细线延伸到鼠标旁，让爪子够得着。
  const powerKey=group(world,-1.41,top,1.02)
  pipe(world,tea,[[-1.41,top+.045,1.13],[-1.42,top+.023,1.75],[-1.12,top+.023,2.41],[.2,top+.023,2.62]],.018)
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
  cyl(monitor,indicator,.505,.15,.24,.077,.077,.024)
  const keyboardLight=box(board,new T.MeshBasicMaterial(),.685,.068,.203,.08,.014,.018,.006)
  const green=new T.Color(0x51ffa2), amber=new T.Color(0xff9a32)
  function setPower(light,pulse,press){
    switchCap.position.y=.117-.033*press
    screen.material.color.setScalar(light)
    keyboardLight.material.color.copy(green).multiplyScalar(light)
    screenGlow.intensity=.22*light
    indicator.color.copy(amber).lerp(green,light).multiplyScalar(pulse)
    powerLight.material.color.copy(indicator.color)
  }
  const palmShadows=[-1,1].map(()=>shade(world,0,0,0,.46,.38,.4))

  // 双耳杯的把手向小满身前弯，握杯时腕点始终固定在杯子的局部坐标中。
  const mug=group(world),enamel=material(0x53b6c1,{roughness:.36})
  const coaster=V(1.248,top+.318,1.125)
  cyl(world,0xb36e43,coaster.x,top+.017,coaster.z,.295,.292,.034)
  ring(world,0xffd495,coaster.x,top+.031,coaster.z,.269,.009)
  const cupShadow=shade(world,coaster.x,top+.036,coaster.z,.73,.73,.43)
  const glass=material(0xcdefff,{roughness:.24,transparent:true,opacity:.25})
  profile(mug,glass,[[0,-.283],[.154,-.283],[.201,-.27],[.225,-.229],[.235,.237],[.23,.265],[.213,.266],[.205,.23],[.195,-.218],[0,-.218]])
  ring(mug,cream,0,.26,0,.223,.017)
  ring(mug,0x368791,0,-.245,0,.21,.012)
  const water=cyl(mug,material(0xffffff,{roughness:.32,toneMapped:false}),0,-.216,0,.2,.193,1)
  // 底面贴住杯底。倾杯时只调整水面一圈的高度，避免整柱水穿出杯壁。
  const vertices=water.geometry.attributes.position
  const surface=[]
  for(let i=0;i<vertices.count;i++){
    if(vertices.getY(i)>0)surface.push(i)
    else vertices.setY(i,0)
  }
  function fillCup(level){
    water.visible=level>0
    if(!water.visible)return
    const slope=Math.tan(mug.rotation.x)
    const height=Math.min(.396*level,.45-.2*Math.abs(slope))
    for(const i of surface)vertices.setY(i,Math.max(0,height+vertices.getZ(i)*slope))
    vertices.needsUpdate=true
  }
  for(const s of [-1,1]){
   pipe(mug,enamel,[[s*.17,.151,-.132],[s*.29,.165,-.227],[s*.35,.123,-.315],
     [s*.35,-.038,-.323],[s*.303,-.112,-.24],[s*.168,-.126,-.131]],.043,32)
  }
  const flower=group(mug,-.069,0,.215)
  flower.rotation.y=-.31
  for(let i=0;i<6;i++)ball(flower,cream,.065*cos(i*PI/3),.065*sin(i*PI/3),0,.041,.041,.013)
  ball(flower,apricot,0,0,.011,.044,.044,.018)
  mug.position.copy(coaster)
  return { world, group, material, mesh, ball, ring, pipe, profile, shape, shade, box, cyl, ink, tea, jade, cream, fur, coffee, black, apricot, shine, chalk, offset, top, chair, wheels, seat, pelvis, seatTop, seatShade, hip, body, monitor, pad, board, buttons, pressed, mouse, clicker, palmShadows, scene, cam, renderer, mug, coaster, cupShadow, water, fillCup, hemi, powerKey, switchCap, setPower }
}
