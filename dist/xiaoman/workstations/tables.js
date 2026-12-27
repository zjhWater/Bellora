import * as T from '../../vendor/three.module.js'
import { tau, clamp } from '../math.js'
const {PI,sin,cos}=Math

// 主桌面宽度、深度与防滑垫高度固定，装饰放在键盘和取杯路径后方。
function greenhouse(kit,table,decor){
  const {box,cyl,group,ball,ring,pipe,shade,top}=kit
  const wood=kit.finish(0xcc8a4e,'wood'),green=0x347357
  box(table,green,0,1.513,0,3.093,.171,2.362,.083)
  box(table,0xe5a15c,0,1.59,0,3.18,.117,2.464,.058)
  box(table,kit.finish(0xf9d99b,'wood'),0,top-.054,0,3.195,.108,2.477,.053)
  for(const s of [-1,1]){
    const side=group(table,1.31*s,0,0)
    for(const z of [-1,1]){
      const post=group(side,0,.714,z*.779)
      post.rotation.x=-z*.234
      box(post,wood,0,.035,0,.168,1.533,.203,.068)
      box(post,green,0,-.594,0,.19,.243,.223,.062)
      box(post,0xfec453,0,-.434,0,.177,.041,.218,.018)
      shade(side,0,.009,z*.93,.693,.596,.43)
    }
    box(side,green,0,.439,0,.135,.11,1.697,.035)
    pipe(side,green,[[s*.077,1.449,.795],[s*.103,1.061,.696],[s*.103,.879,.46],[s*.105,.899,.2]],.025)
    for(let k=0;k<6;k++){
      const leaf=ball(side,k%2?0x589e45:0x86b946,s*.118,1.361-.093*k,.737-k*k*.019,.055,.133,.091)
      leaf.rotation.x=k%2?-.821:.868
    }
  }
  // 每喝一杯推进花序，目标达成时三朵花完全开放。
  const pot=group(decor,-1.081,top,.516)
  shade(pot,0,.002,0,1.06,.92,.55)
  cyl(pot,0xc65e3e,0,.163,0,.298,.232,.32)
  cyl(pot,0x673827,0,.314,0,.284,.278,.027)
  ring(pot,0xed905d,0,.298,0,.286,.045)
  ring(pot,0xffdaa2,0,.133,0,.26,.015)
  const blooms=[]
  for(let i=0;i<3;i++){
    const x=(i-1)*.208,y=i===1?.986:i?.758:.707,z=i===1?.073:-.069
    pipe(pot,green,[[x*.25,.286,0],[x*.516,y*.669,0],[x,y,z]],.026,12)
    const flower=group(pot,x,y,z)
    flower.rotation.set(-.567,-1.075+.58*(i-1),0,'YXZ')
    const petals=group(flower)
    for(let j=0;j<7;j++){
      const petal=group(petals)
      petal.rotation.z=tau*j/7
      ball(petal,[0xff8c75,0xfff5da,0xffc34c][i],0,.119,0,.066,.098,.047)
    }
    ball(flower,0xff9e1c,0,0,.052,.08,.08,.048)
    blooms.push(petals)
  }
  for(let i=0;i<7;i++){
    const side=group(pot,0,.383,0)
    side.rotation.y=i*tau/7
    ball(side,i%2?green:0x9ebd47,.162,.081,0,.222,.064,.098).rotation.z=.49
  }
  return ({goal})=>{
    for(const [i,flower] of blooms.entries()){
      const open=clamp(goal*3-i)
      flower.scale.set(.31+.69*open,.31+.69*open,1)
      flower.position.z=.044*(1-open)
    }
  }
}

function reef(kit,table,decor){
  const {box,cyl,pipe,group,ball,ring,profile,shade,material,top}=kit
  const navy=0x1d4463,foam=0xb3f4db,turquoise=0x329ba9
  box(table,navy,0,1.51,0,3.17,.252,2.44,.125)
  box(table,turquoise,0,1.594,0,3.206,.126,2.495,.061)
  box(table,kit.finish(foam,'grain',1.2,1),0,top-.039,0,3.174,.078,2.465,.039)
  for(const s of [-1,1]){
    const side=group(table,1.291*s,0,0)
    pipe(side,navy,[[0,.109,-.903],[0,.094,.119],[0,.121,.864],[0,.246,.974],[0,.913,.779],[0,1.358,.201],[0,1.436,-.889]],.09)
    pipe(side,turquoise,[[0,.1,-.807],[0,.186,-.785],[0,.583,-.55],[0,1.305,-.536],[0,1.432,-.498]],.104)
    pipe(side,foam,[[s*.092,.153,.84],[s*.092,.335,.961],[s*.092,.928,.732],[s*.092,1.367,.175]],.023)
    shade(side,0,.009,0,.666,2.813,.48)
    for(let k=0;k<4;k++){
      const p=group(side,s*.011,.816+(k%2)*.063,-.274+k*.249)
      ring(p,turquoise,0,0,0,.129,.042).rotation.set(0,PI/2,0)
      ball(p,0x5dd1d1,0,0,0,.045,.114,.114)
    }
    pipe(side,navy,[[0,.943,-.524],[0,.711,-.058],[0,.775,.306],[0,1.232,.381]],.047)
  }
  const gauge=group(decor,-1.129,top,.56)
  shade(gauge,0,.002,0,.969,.936,.47)
  profile(gauge,navy,[[0,0],[.337,0],[.351,.036],[.34,.093],[.292,.131],[.266,.154],[0,.154]])
  cyl(gauge,foam,0,.123,0,.287,.29,.056)
  const glass=material(0xabf4fd,{transparent:true,opacity:.254,roughness:.19,depthWrite:false})
  cyl(gauge,glass,0,.476,0,.255,.255,.694)
  const fluid=cyl(gauge,material(0x1899dc,{roughness:.36}),0,.16,0,.243,.24,1)
  const bubble=material(0xb1fffc,{roughness:.21})
  const bubbles=Array.from({length:6},(_,i)=>ball(gauge,bubble,.137*cos(i*4),0,.152*sin(i*4),.017+i*.004))
  for(let i=0;i<6;i++)box(gauge,foam,-.245,.218+i*.099,0,.043,.024,i%2?.103:.184,.009)
  ring(gauge,0xf7af43,0,.809,0,.251,.037)
  cyl(gauge,navy,0,.858,0,.206,.277,.061)
  ball(gauge,0xffae34,0,.895,0,.111,.081,.111)
  return ({level,time,working})=>{
    const h=.647*level
    fluid.visible=h>.004;fluid.scale.y=h;fluid.position.y=.155+h/2
    for(const [i,b] of bubbles.entries()){
      b.visible=h>.13
      b.position.y=.201+(h-.088)*((i*.382+(working?time*.263:0))%1)
    }
  }
}

function orbital(kit,table,decor){
  const {box,group,ring,ball,cyl,shape,shade,top}=kit
  const night=0x292741,ice=0xe7e4ff,iris=0x755bde
  for(const [width,thick,y,color] of [[1.538,.082,1.49,night],[1.562,.064,1.573,iris],[1.558,.07,top-.056,ice]]){
    const corners=[[-width,-1.09],[-width,-1.18],[-width+.082,-1.18],[width-.082,-1.18],
      [width,-1.18],[width,-1.09],[width,.921],[width-.28,1.187],[width-.38,1.187],
      [-width+.38,1.187],[-width+.28,1.187],[-width,.921]]
    const panel=shape(table,kit.finish(color,'twill',.7,.66),corners,thick,.021)
    panel.position.y=y;panel.rotation.x=PI/2
  }
  for(const s of [-1,1]){
    const side=group(table,1.277*s,0,0)
    box(side,night,0,.132,0,.313,.238,1.99,.109)
    box(side,iris,0,.193,0,.32,.059,1.871,.024)
    box(side,night,0,.789,0,.196,1.333,.571,.087).rotation.x=.193
    box(side,ice,.043*s,.769,.038,.205,1.174,.457,.087).rotation.x=.193
    box(side,iris,.149*s,.753,.047,.046,.658,.176,.019).rotation.x=.193
    for(const z of [-1,1])box(side,night,0,1.124,z*.362,.173,.79,.18,.071).rotation.x=.713*z
    shade(side,0,.008,0,.934,2.587,.46)
  }
  const lights=[]
  for(let i=0;i<12;i++){
    const light=new T.MeshBasicMaterial()
    box(table,light,-1.582,1.565,-.917+i*.147,.034,.051,.125,.014)
    box(table,light,-1.028+i*.187,1.563,1.206,.154,.064,.037,.016)
    lights.push(light)
  }
  const scope=group(decor,-1.117,top,.454)
  shade(scope,0,.003,0,.988,.992,.59)
  cyl(scope,night,0,.053,0,.269,.314,.106)
  cyl(scope,iris,0,.11,0,.234,.267,.05)
  cyl(scope,ice,0,.253,0,.041,.076,.269)
  ball(scope,iris,0,.52,0,.193)
  ring(scope,0x79eff6,0,.52,0,.229,.028).rotation.x=.42
  const orbit=group(scope,0,.52,0)
  orbit.rotation.z=-.64
  ring(orbit,0xfebf6c,0,0,0,.358,.012)
  const moon=ball(orbit,0xffbd4b,0,0,0,.076)
  return ({interval,working})=>{
    lights.forEach((m,i)=>m.color.setHex(working&&i<interval*12?i>=10?0xff9973:0x62fbff:0x514386))
    moon.position.set(.358*cos(interval*tau),0,.358*sin(interval*tau))
  }
}

function record(kit,table,decor){
  const {group,box,ball,cyl,pipe,ring,shade,top}=kit
  const walnut=kit.finish(0x8f3b26,'wood'),mahogany=kit.finish(0x57282a,'wood')
  const gold=kit.material(0xecab50,{metalness:.49,roughness:.31})
  box(table,mahogany,0,1.472,0,3.07,.157,2.347,.053)
  box(table,gold,0,1.553,0,3.16,.053,2.439,.026)
  box(table,kit.finish(0xc7643d,'wood'),0,top-.068,0,3.193,.136,2.474,.061)
  for(const s of [-1,1]){
    const cabinet=group(table,s*1.166,0,.107)
    box(cabinet,walnut,0,.944,0,.627,1.026,1.966,.081)
    for(const z of [-1,1]){
      const foot=group(cabinet,0,.253,.81*z)
      foot.rotation.x=-z*.206
      cyl(foot,mahogany,0,0,0,.137,.072,.452)
      cyl(foot,gold,0,-.186,0,.091,.084,.13)
      shade(cabinet,0,.008,z*.843,.894,.808,.42)
    }
    for(let i=0;i<3;i++){
      box(cabinet,i===1?0xbc5b3f:0x9b432d,0,.621+.297*i,.965,.566,.274,.118,.05)
      box(cabinet,gold,0,.621+.297*i,1.045,.316,.049,.102,.023)
    }
    box(cabinet,mahogany,s*.297,.946,-.014,.067,.81,1.76,.032)
    for(let k=0;k<9;k++)box(cabinet,0xb25937,s*.337,.942,k*.178-.711,.067,.708,.099,.031)
    for(const z of [-1,1])ball(cabinet,gold,s*.367,.947,z*.764,.017,.044,.044)
  }
  const deck=group(decor,-1.102,top,.514)
  shade(deck,0,.002,0,1.236,1.259,.52)
  box(deck,mahogany,0,.071,0,.931,.142,1.013,.068)
  box(deck,0xf0ad68,0,.147,0,.902,.074,.996,.036)
  const disc=group(deck,0,.196,.059)
  cyl(disc,0x292034,0,0,0,.39,.396,.04)
  for(let i=0;i<5;i++)ring(disc,0x493949,0,.019,0,.189+i*.045,.006)
  cyl(disc,0xc74636,0,.022,0,.147,.147,.008)
  ball(disc,gold,0,.037,0,.038,.026,.038)
  box(disc,0xf5d6ae,0,.029,-.079,.121,.004,.034,.001)
  cyl(deck,mahogany,-.327,.218,-.372,.069,.081,.091)
  const tonearm=group(deck,-.327,.277,-.372)
  pipe(tonearm,gold,[[0,0,0],[.066,0,.272],[.141,-.016,.359]],.026)
  box(tonearm,0xffe49c,.142,-.009,.359,.103,.07,.119,.026)
  return ({time,working})=>{
    disc.rotation.y=working?-time*2.31:0
    tonearm.rotation.y=working?0:-.543
  }
}

export function createTable(kit,table,id,decor) {
  return {garden:greenhouse,lagoon:reef,orbit:orbital,vinyl:record}[id](kit,table,decor)
}
