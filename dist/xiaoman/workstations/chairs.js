import * as T from '../../vendor/three.module.js'
import { tau } from '../math.js'
const {PI,sin,cos}=Math

const colors={
  garden:[0x346345,0xf7be6c,0xa9cd6a,0xfef4bb],
  lagoon:[0x19486c,0x8cdedc,0x7194d9,0xf2d3f5],
  orbit:[0x292945,0x8961ee,0x413766,0x75eeff],
  vinyl:[0x71362b,0xe8a455,0xb74437,0xffcb83]
}

function petals(kit,seat,base){
  const {group,ball,pipe}=kit
  const heart=group(seat,0,1.55,-.967)
  for(const s of [-1,1]){
    pipe(seat,base,[[s*.53,.945,-.23],[s*.49,.968,-.717],[s*.231,1.25,-.951],[0,1.53,-.973]],.068)
    ball(heart,0x669e50,.55*s,-.178,-.059,.317,.157,.123).rotation.z=s*.387
  }
  const flowers=[]
  for(let k=0;k<7;k++){
    const petal=group(heart)
    petal.rotation.z=-1.65+k*.55
    const pivot=group(petal)
    ball(pivot,kit.finish(k%2?0xffe8b1:0xfff4cd,'twill'),0,.429,0,.259,.422,.139)
    ball(pivot,0xffcc67,0,.266,-.091,.091,.246,.047)
    flowers.push(pivot)
  }
  ball(heart,kit.finish(0xf59421,'knit',2),0,.076,.013,.398,.348,.185)
  ball(heart,0xffb334,0,.085,-.055,.369,.328,.158)
  for(let i=0;i<7;i++)ball(heart,0xffda65,.195*cos(i*tau/7),.08+.165*sin(i*tau/7),-.175,.041)
  return ({seated})=>{
    flowers.forEach((p,i)=>{p.rotation.x=-.57+.555*seated+.052*cos(i*PI)})
  }
}

function scallop(kit,seat,base){
  const {group,ball,pipe,material}=kit
  const fan=group(seat,0,1.09,-.997)
  const pearl=material(0xffe3cf,{roughness:.27,metalness:.18})
  const flutes=[]
  for(let i=-3;i<=3;i++){
    const fin=group(fan)
    const side=Math.abs(i)
    fin.rotation.z=i*.279
    ball(fin,base,0,.642,-.073,.224, .711-side*.047,.113)
    ball(fin,kit.finish(i%2?0x7bc9ef:0xa1a8eb,'twill'),0,.664,0,.227,.714-side*.047,.145)
    ball(fin,i%2?0x62bacb:0x8276c9,0,.68,-.146,.108,.578-side*.051,.068)
    flutes.push(fin)
  }
  for(const s of [-1,1])pipe(seat,base,[[.267*s,.937,-.223],[.204*s,.905,-.851],[.067*s,1.314,-.949]],.09)
  ball(fan,pearl,0,.323,-.158,.226)
  return ({time,working})=>{
    const breath=working?sin(tau*time/8):0
    flutes.forEach((f,i)=>{f.rotation.z=(i-3)*(.263+.016*breath)})
    fan.rotation.x=-.018+.028*breath
  }
}

function wings(kit,seat,base){
  const {box,group,pipe,ball}=kit
  const shell=0xe9e5ff,accent=new T.MeshBasicMaterial({color:0x61e8fc})
  const parts=[]
  box(seat,base,0,1.33,-.999,.41,.927,.184,.088)
  box(seat,shell,0,1.392,-1.096,.306,.874,.093,.046)
  pipe(seat,base,[[0,.857,-.486],[0,.883,-.95],[0,1.226,-.976]],.115)
  box(seat,0x534480,0,1.753,-.962,.948,.985,.276,.135)
  box(seat,0x8d6bd6,0,2.138,-.971,.797,.296,.322,.122)
  for(const s of [-1,1]){
    const pivot=group(seat,s*.399,1.528,-1.006)
    box(pivot,shell,s*.181,.216,0,.463,1.012,.287,.139)
    box(pivot,kit.finish(0x40376a,'twill',1,2),s*.174,.198,.105,.439,.864,.207,.103)
    for(let i=0;i<3;i++)box(pivot,accent,s*.208,.115+i*.123,-.15,.224,.05,.016,.007).rotation.z=s*.34
    ball(pivot,accent,s*.389,.184,0,.045,.347,.084)
    parts.push([s,pivot])
  }
  return ({seated})=>{
    for(const [s,p] of parts){
      p.rotation.z=-s*(.12+.72*(1-seated))
      p.rotation.x=-.34*(1-seated)
    }
    accent.color.setHex(seated>.2?0x66eaff:0xf0aaff)
  }
}

function radio(kit,seat,base){
  const {group,box,pipe,ball}=kit
  const brass=0xeeb058
  const back=group(seat,0,1.718,-.954)
  back.rotation.x=-.133
  for(const s of [-1,1]){
    pipe(seat,brass,[[s*.469,.946,-.29],[s*.658,.963,-.679],[s*.722,1.104,-.938],[s*.702,1.676,-1.041]],.056)
    ball(back,brass,.821*s,-.136,-.012,.084,.097,.066)
  }
  box(back,base,0,.081,-.018,1.73,1,.285,.136)
  for(let i=-3;i<=3;i++){
    const h=.916-.018*i*i
    box(back,kit.finish(0xc9533b,'grain'),i*.232,.038,.065,.246,h,.277,.123)
    box(back,0x994033,i*.232,.042,-.088,.237,h,.171,.084)
  }
  box(back,base,0,-.026,-.154,1.494,.324,.13,.061)
  const lamps=[]
  for(let i=-4;i<=4;i++){
    const light=new T.MeshBasicMaterial()
    box(back,light,i*.145,-.026,-.221,.081,.16,.011,.005)
    lamps.push(light)
  }
  return ({typing,time,working})=>{
    const n=working?1+Math.round(typing*(6.6+1.4*sin(time*23))):0
    lamps.forEach((m,i)=>m.color.setHex(i>=9-n?(i<3?0xff5741:i<6?0xffbe42:0x81edab):0x482331))
  }
}

// 坐垫的前沿、落脚高度和轮径统一。靠背和装饰各自绕支点开合。
export function createChair(kit,chair,seat,wheels,id,backrest){
  const {group,ball,cyl,profile,ring,pipe,box,shade}=kit
  const [base,accent,tone,piping]=colors[id]
  const cloth=kit.finish(tone,id==='vinyl'?'grain':'twill',2,1)
  const spokes=id==='vinyl'?4:id==='lagoon'?6:5
  for(let i=0;i<spokes;i++){
    const p=group(chair),a=i*tau/spokes
    p.rotation.y=a
    if(id==='orbit'){
      box(p,base,.391,.299,0,.815,.123,.174,.053).rotation.z=-.104
      box(p,0xe9e3ff,.449,.359,0,.579,.05,.138,.022).rotation.z=-.104
    }else{
      pipe(p,base,[[0,.39,0],[.317,.34,0],[.652,.283,0],[.74,.219,0]],.069)
      if(id==='garden')ball(p,0x73af47,.5,.344,0,.208,.056,.093).rotation.z=-.201
    }
    const wheel=group(chair,.74*cos(a),.112,-.74*sin(a))
    wheels.push(wheel)
    cyl(wheel,base,0,0,0,.108,.108,.138,24).rotation.x=PI/2
    for(const s of [-1,1])ball(wheel,accent,0,0,s*.072,.066,.066,.01)
  }
  cyl(chair,base,0,.623,0,.13,.194,.676)
  cyl(chair,accent,0,.627,0,.147,.157,.298)
  for(let i=0;i<3;i++)ring(chair,base,0,.499+i*.048,0,.153,.015)
  const cushion=group(seat,0,0,-.084)
  cushion.scale.set(1.16,1,id==='orbit'||id==='vinyl'?.783:.862)
  if(id==='orbit'||id==='vinyl'){
    box(cushion,base,0,.963,0,1.412,.213,1.331,.103)
    box(cushion,accent,0,1.025,0,1.464,.092,1.439,.045)
    box(cushion,cloth,0,1.128,0,1.473,.196,1.476,.098)
    for(const s of [-1,1])box(cushion,piping,s*.736,1.119,0,.019,.035,1.107,.008)
  }else{
    profile(cushion,base,[[0,.849],[.31,.849],[.576,.909],[.704,.973],[.687,1.069],[0,1.071]])
    profile(cushion,cloth,[[0,.979],[.652,.989],[.743,1.041],[.752,1.119],[.727,1.169],[.667,1.203],[.473,1.223],[0,1.226]])
    ring(cushion,piping,0,1.097,0,.748,.018)
    if(id==='lagoon'){
      for(let k=0;k<13;k++)ball(cushion,piping,.683*cos(k*tau/13),.996,.683*sin(k*tau/13),.037)
    }
  }
  const seatShade=shade(cushion,0,1.23,0,1.41,1.41,.45)
  const build={garden:petals,lagoon:scallop,orbit:wings,vinyl:radio}[id]
  return {seatShade,update:build(kit,backrest,base)}
}
