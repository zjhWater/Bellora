import * as T from '../../vendor/three.module.js'
import { V, tau } from '../math.js'
import { texture } from './fur.js'
import { motions, earMotion } from './motions.js'
import { createPaw } from './paws.js'
import { createHead } from './head.js'
import { createTail } from './tail.js'
const {PI,sin,cos}=Math

// 服装配色、爪色及胸廓宽深。分别塑造毛衣、背带裤、披肩和企鹅的绒羽。
const wardrobe={
  calico: {cloth:0x3765a2,edge:0x193f6c,trim:0xffedcf,paw:0xfff3df,legs:0xd27432,size:[.69,.578],badge:'fish'},
  shiba: {cloth:0xe88827,edge:0x904025,trim:0xffcf57,paw:0xffe2af,legs:0xc96c28,size:[.724,.604],badge:'bolt'},
  rabbit: {cloth:0xdb6985,edge:0x9d425e,trim:0xffdbc0,paw:0xfff8f5,legs:0xf6eeec,size:[.68,.571],badge:'carrot'},
  panda: {cloth:0x449f89,edge:0x19584f,trim:0xffce55,paw:0x342c39,legs:0x342c39,size:[.773,.636],badge:'bamboo'},
  fox: {cloth:0x704683,edge:0x402a54,trim:0xffb93b,paw:0x4a2b34,legs:0x53313a,size:[.694,.556],badge:'moon'},
  koala: {cloth:0x7d83c4,edge:0x484d88,trim:0xffdda3,paw:0x9399af,legs:0x8e92a5,size:[.739,.613],badge:'leaf'},
  otter: {cloth:0x225376,edge:0x173553,trim:0xfff1cb,paw:0x75402d,legs:0x74402e,size:[.699,.565],badge:'anchor'},
  hamster: {cloth:0xf1a629,edge:0x96421f,trim:0xffe5ac,paw:0xffc0ad,legs:0xffcc83,size:[.775,.633],badge:'seed'},
  deer: {cloth:0x337551,edge:0x1b4638,trim:0xfee29f,paw:0x4e2e33,legs:0xad6038,size:[.669,.558],badge:'acorn'},
  penguin: {cloth:0x868e9f,edge:0x363c56,trim:0xf8c040,paw:0x32334d,legs:0x6e788b,size:[.746,.654]}
}

function patchMap({cloth,edge,trim,badge}){
  const hex=c=>'#'+c.toString(16).padStart(6,'0')
  return texture(352,352,ctx=>{
    const c=ctx.createLinearGradient(0,0,0,352)
    c.addColorStop(0,hex(cloth));c.addColorStop(.67,hex(cloth));c.addColorStop(1,hex(edge))
    ctx.fillStyle=c;ctx.fillRect(0,0,352,352)
    ctx.translate(176,156)
    const dot=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=color;ctx.fill()}
    const path=(d,color)=>{ctx.fillStyle=color;ctx.fill(new Path2D(d))}
    dot(0,0,68,hex(edge));dot(0,0,62,hex(trim));dot(0,0,54,'#fff4cf')
    switch(badge){
      case 'fish':
        path('M-45 0 Q-23 -40 20 -9 L43 -29 L41 27 L21 9 Q-20 37 -45 0','#3976ab')
        dot(-23,-4,5,'#fffceb');break
      case 'bolt':path('M9 -46 L-31 7 L-7 7 L-14 46 L32 -8 L9 -8 Z','#cf4c27');break
      case 'carrot':
        path('M11 -23 Q6 -58 21 -32 Q44 -47 33 -22 L28 -12Z','#309764')
        path('M-29 39 Q-13 -45 20 -22 Q47 0 -29 39','#ef7727');break
      case 'bamboo':
        path('M-7 41L-7 -31H4V41M0 -6Q8 -38 42 -34 Q32 -5 0 -6M0 10 Q-22 -20 -40 3 Q-31 19 0 10','#328055');break
      case 'moon':
        dot(0,0,43,'#5a386a');dot(6,-4,36,'#ffd378');dot(19,-15,29,'#5a386a');dot(16,-9,7,'#ffe8ab');break
      case 'leaf':
        path('M-33 31Q-41 -21 32 -34Q43 27 -33 31M-34 32L23 -26L-25 38Z','#309476');break
      case 'anchor':
        dot(0,-26,15,'#24587e');dot(0,-26,6,'#fff4cf')
        path('M-6 -21H6V-8H22V2H6V24Q24 21 27 3L43 7Q38 33 0 43Q-40 30 -41 6L-26 4Q-24 24 -6 24V2H-22V-8H-6Z','#24587e');break
      case 'seed':
        for(let i=0;i<8;i++){ctx.rotate(PI/4);dot(0,28,15,'#ffa61a')}
        dot(0,0,22,'#803c26');break
      case 'acorn':
        path('M-25 -10H26Q31 22 0 40Q-33 20 -25 -10','#db7322')
        path('M-35 -6Q-32 -34 -5 -32L6 -46L13 -42L7 -31Q32 -29 35 -6Z','#753e29')
    }
  })
}

function jacket(desk,id,suit,loft){
  const {body,group,ring,ball,pipe,box,profile,finish}=desk
  const {cloth,edge,trim,size:[w,d]}=suit
  const hem=group(body)
  const overall=id==='panda'||id==='hamster'
  const base=overall?(id==='panda'?0xfff4dd:0x67b7ad):cloth
  loft(body,finish(base,overall?'twill':'knit',2),[[.639,.18,.16],[.703,w-.09,d-.08],[.884,w,d],[1.079,w-.01,d-.007],
    [1.294,w-.057,d-.064],[1.516,.544,.462],[1.657,.412,.373],[1.711,.061,.052]])
  if(id==='penguin'){
    ball(body,0xfff7e7,0,1.045,.406,.532,.511,.298)
  }else{
    loft(hem,finish(overall?cloth:edge,'rib',3),[[.634,.52,.44],[.66,w-.071,d-.05],[.735,w-.034,d-.027],[.799,w-.008,d-.006]])
    ring(hem,trim,0,.752,0,w-.021,.012).scale.y=(d-.012)/(w-.021)
  }
  function band(y,r,h,color){
    const k=group(body,0,y,0)
    k.scale.set(1,1,.881)
    profile(k,finish(color,'rib',4,1),[[.303,-h],[r*.866,-h],[r*.985,-h*.56],[r,0],[r*.967,h*.67],[r*.852,h],[.303,h]])
    return k
  }
  function button(x,y,z,r,color){
    ball(body,edge,x,y,z,r*1.14,r*1.14,.032)
    ball(body,color,x,y,z+.024,r,r,.028)
    ball(body,0xfff3c9,x-r*.26,y+r*.39,z+.05,r*.32,r*.157,.009)
  }
  if(overall){
    loft(body,finish(cloth,'twill',2),[[.751,w-.017,d-.007],[.87,w+.018,d+.017],[1.033,w+.015,d+.015],[1.216,w-.026,d-.024]])
    for(const s of [-1,1]){
      const strap=box(body,finish(cloth,'twill',.4,1),s*.293,1.36,.466,.143,.493,.121,.049)
      strap.rotation.set(-.36,0,-s*.238)
      button(s*.264,1.142,d-.054,.062,trim)
      pipe(body,trim,[[s*.195,1.079,d+.001],[s*.175,.931,d+.022],[0,.892,d+.038]],.013)
    }
    band(1.61,.619,.118,base)
  }else if(id==='deer'){
    for(const s of [-1,1]){
      const cape=ball(body,0xa32f35,s*.297,1.495,.112,.439,.239,.477)
      cape.rotation.z=s*.251
    }
    band(1.595,.667,.12,0xdb4343)
    pipe(body,trim,[[0,1.444,.567],[0,1.198,d],[0,.865,d+.011]],.022)
    button(0,1.375,.549,.081,0xe79f39)
    button(0,1.04,d,.059,0xf9ce71)
  }else if(id==='fox'||id==='penguin'){
    const scarf=id==='fox'?0xffae28:0x1f94c1, border=id==='fox'?0xc95827:0x275180
    band(1.474,.674,.11,border).rotation.z=.093
    band(1.608,.701,.139,scarf).rotation.z=-.066
    for(const s of [-1,1]){
      const flap=group(body,.248*s,1.387,.545)
      flap.rotation.set(-.309,0,s*.43)
      box(flap,finish(scarf,'knit',.45,.53),0,-.142,0,.192,.402,.082,.04)
      box(flap,border,0,-.259,.042,.187,.044,.015,.006)
      for(let i=0;i<5;i++)ball(flap,trim,(i-2)*.038,-.358,0,.018,.05,.026)
    }
  }else if(id==='shiba'||id==='koala'){
    const accent=id==='shiba'?0x128880:0xaba7df
    ball(body,finish(edge,'knit',2),0,1.493,-.306,.612,.319,.431)
    band(1.596,.691,.154,accent)
    pipe(body,edge,[[0,1.49,.496],[0,1.277,d-.024],[0,1.079,d+.011],[0,.761,d-.008]],.02)
    for(let i=0;i<3;i++)button(0,1.302-.169*i,d-(i===0?.044:0),.044,trim)
    for(const s of [-1,1]){
      pipe(body,trim,[[s*.21,1.501,.546],[s*.208,1.426,.567],[s*.245,1.221,.564]],.017)
      ball(body,edge,s*.245,1.204,.564,.035,.056,.033)
    }
  }else{
    const accent=id==='rabbit'?0xffe6c6:0xfff5d6
    band(1.605,.645,.111,accent)
    for(const s of [-1,1]){
      const collar=ball(body,accent,s*.235,1.432,.401,.3,.164,.114)
      collar.rotation.set(-.36,s*.246,s*.392)
      const bow=ball(body,id==='rabbit'?0xbb405d:0xcc3a31,s*.143,1.382,.557,.166,.089,.065)
      bow.rotation.z=s*.294
    }
    button(0,1.344,.58,.086,0xffbf42)
    if(id==='otter'||id==='calico'){
      for(let i=0;i<2;i++)ring(body,trim,0,.865+i*.079,0,w,.015).scale.y=d/w
    }
  }
  return hem
}

export function createAnimal(desk,id){
  const {pelvis,body,group,ball,ring,profile,material,mesh,finish}=desk
  const suit=wardrobe[id],{paw,legs:fur,edge,trim,cloth}=suit
  const face=createHead(desk,id)
  const hipHeight=.656,hipForward=.092
  const upperLength=.36,foreLength=.274
  const sleeve=suit.badge?finish(material(0xffffff,{map:patchMap(suit),roughness:.94}),'knit',.79,.83):null
  // 由椭圆断面扫出衣服和手掌，袖章跟随上臂一起转动。
  function loft(o,color,rings){
    const sections=32,verts=[],uv=[],indices=[]
    const spline=new T.CatmullRomCurve3(rings.map(([y,x,z])=>V(x,y,z)))
    const steps=(rings.length-1)*5
    for(let i=0;i<=steps;i++){
      const p=spline.getPoint(i/steps)
      for(let k=0;k<sections;k++){
        const angle=k*tau/sections,j=i*sections+k,h=i*sections+(k+1)%sections
        verts.push(p.x*cos(angle),p.y,p.z*sin(angle))
        if(color===sleeve)uv.push(.5+sin(angle)*.5,Math.max(0,p.y*1.45+.746+Math.min(0,cos(angle))))
        else if(color.isMaterial)uv.push(Math.abs(2*k/sections-1),p.y)
        if(i<steps)indices.push(j,j+sections,h,h,j+sections,h+sections)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices);g.computeVertexNormals()
    return mesh(o,g,color,0,0,0)
  }
  loft(pelvis,fur,[[.419,0,0],[.49,.413,.357],[.661,.613,.483],[.826,.609,.492],[.963,.175,.134]])
  const hem=jacket(desk,id,suit,loft)
  const legs=[]
  for(const s of [-1,1]){
    const thigh=group(pelvis,s*.334,hipHeight,hipForward)
    const knee=group(thigh,0,-.354,0),ankle=group(knee,0,-.308,0)
    const foot=group(ankle,0,-.159,0)
    const rest=new T.Quaternion().setFromEuler(new T.Euler(.38,s*.113,0))
    legs.push({s,thigh,knee,ankle,rest,home:V(s*.344,.339,.649).add(V(0,.159,0).applyQuaternion(rest))})
    ball(thigh,fur,0,-.15,0,.233,.306,.211)
    ball(knee,fur,0,-.114,.014,.205,.262,.172)
    if(id==='penguin'){
      ball(foot,0xd98231,0,.104,.094,.246,.101,.347)
      for(let k=-1;k<=1;k++)ball(foot,0xf39d24,k*.14,.105,.303-.039*k*k,.115,.103,.218).rotation.y=.254*k
    }else if(id==='deer'){
      ball(foot,fur,0,.183,.014,.189,.143,.214)
      for(const u of [-1,1])ball(foot,paw,u*.096,.139,.166,.117,.137,.314).rotation.y=.077*u
    }else{
      const wide=id==='rabbit'?.218:id==='hamster'?.265:.248
      ball(foot,paw,0,.154,.083,wide,.154,id==='rabbit'?.404:.355)
      for(let k=-1;k<=1;k++)ball(foot,paw,.125*k,.11,.387-.032*k*k,.102,.107,.137)
    }
  }

  function arm(side){
    const frame=group(body,side*.687,1.355,0)
    frame.scale.x=side
    const shoulder=group(frame),elbow=group(shoulder,0,-upperLength,0),wrist=group(elbow,0,-foreLength,0)
    let patch
    if(id==='penguin'){
      ball(shoulder,edge,0,-.122,0,.172,.319,.249)
      ball(elbow,edge,0,-.065,0,.139,.238,.213)
    }else{
      patch=loft(shoulder,sleeve,[[-.522,0,0],[-.473,.118,.121],[-.359,.171,.168],[-.23,.176,.174],[-.062,.225,.23],[.079,.203,.216],[.19,.094,.092],[.21,0,0]])
      ball(elbow,finish(cloth,'knit',1.4,.7),0,-.033,0,.171,.177,.173)
      profile(elbow,finish(edge,'rib',2,.4),[[.136,-.205],[.159,-.193],[.175,-.154],[.178,-.099],[.16,-.064]])
      ring(elbow,trim,0,-.125,0,.177,.009)
      if(id==='calico'||id==='otter')ring(elbow,trim,0,-.164,0,.174,.008)
    }
    const hand=createPaw(desk,wrist,id,paw)
    return {frame,shoulder,elbow,wrist,side,patch,hand}
  }
  const nearArm=arm(-1),farArm=arm(1)
  return {id,motion:motions[id],animateEars:earMotion(id,face.ears),...face,...createTail(desk,id),hipHeight,hipForward,legs,hem,nearArm,farArm}
}
