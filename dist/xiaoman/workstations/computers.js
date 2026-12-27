import * as T from '../../vendor/three.module.js'
import { tau } from '../math.js'
import { aquarium } from './aquarium.js'
import { makePanel } from './screen.js'
import { cabin, greenhouse } from './woodland.js'
import { planets, record } from './nightlife.js'
const { PI, sin, cos }=Math

export const keyboards={
  classic:[0x265351,0x4d9886,0xffedc7,0xf58c48,0xffcd73,0x80d1b2,0xfff8e6],
  garden:[0x32543d,0x76ad60,0xffecbc,0xfa8262,0xffc348,0xb9e586,0xffffde],
  lagoon:[0x143458,0x4d91bf,0x284975,0xffb355,0x629dec,0x7beadd,0xd9f4ff],
  orbit:[0x181c33,0x403861,0x33295b,0x59efed,0xaf71ff,0xc5b4ff,0xeeebff],
  vinyl:[0x482632,0x933f37,0x4d292a,0xdf442a,0xf49137,0xf4be74,0xf9dfb3]
}

function classic({group,box},monitor){
  const tea=0x265351,cream=0xffedc7
  box(monitor,tea,0,.074,0,1.25,.14,.78,.067)
  box(monitor,0xf9db99,0,.326,0,.396,.56,.32,.114)
  const panel=group(monitor,0,1.136,0);panel.rotation.x=-.085
  box(panel,0x38746a,0,0,-.114,2.035,1.49,.655,.212)
  box(panel,cream,0,0,.12,2.095,1.544,.429,.19)
  box(panel,0xc99b66,0,.067,.329,1.828,1.177,.085,.042)
  box(panel,tea,0,.067,.36,1.785,1.135,.092,.043)
  for(let i=0;i<6;i++)box(panel,0xb98d64,-.763+i*.069,-.603,.334,.033,.102,.027,.013)
  box(panel,0xda9955,.57,-.594,.339,.154,.079,.035,.017)
  for(let i=0;i<7;i++)box(panel,0x184844,1.017,.337-i*.073,-.118,.022,.038,.271,.009)
  return {panel,w:1.692,h:1.027,y:.071,z:.408,led:[.752,-.594,.339]}
}

function garden(kit,monitor){
  const {group,box,ball,cyl,pipe}=kit
  const green=0x397455,cream=0xffedbc
  box(monitor,green,0,.066,0,1.175,.13,.793,.063)
  cyl(monitor,0xb17c4e,0,.404,0,.114,.205,.673)
  const panel=group(monitor,0,1.106,0)
  panel.rotation.x=-.098
  box(panel,green,0,0,-.1,2.096,1.443,.547,.267)
  box(panel,0x9fbe5b,0,.143,-.136,1.848,1.417,.47,.224)
  box(panel,cream,0,0,.097,2.119,1.433,.347,.166)
  box(panel,0x294b39,0,.034,.274,1.866,1.119,.063,.03)
  // 绿叶和金蕊绕到机背，默认的侧后视角也能分辨机型。
  for(const s of [-1,1]){
    pipe(panel,0x7fab53,[[s*.06,-.45,-.365],[s*.487,-.17,-.389],[s*.669,.206,-.375]],.028)
    for(let i=0;i<3;i++){
      ball(panel,0x9bd259,s*(.21+.161*i),-.42+.146*i,-.38,.201,.092,.046).rotation.z=s*(.57+.176*i)
    }
    ball(panel,s<0?0x94c351:green,s*.15,.833,-.061,.235,.097,.066).rotation.z=.551*s
  }
  for(let k=0;k<7;k++){
    const petal=group(panel,0,.041,-.367)
    petal.rotation.z=k*tau/7
    ball(petal,cream,0,.192,0,.101,.157,.057)
  }
  ball(panel,0xffaa21,0,.041,-.423,.141,.141,.055)
  return {panel,w:1.768,h:1.036,z:.309,y:.034,led:[.814,-.594,.274]}
}

function lagoon(kit,monitor){
  const {group,box,ball,cyl,ring,pipe}=kit
  const brass=kit.material(0xffb452,{metalness:.43,roughness:.29}),blue=0x196a85,navy=0x142f54
  box(monitor,navy,0,.067,0,1.369,.131,.739,.065)
  for(const s of [-1,1])pipe(monitor,brass,[[.455*s,.115,0],[.49*s,.295,0],[.686*s,.571,.029]],.083)
  const panel=group(monitor,0,1.147,0)
  panel.rotation.x=-.044
  const disc=(color,r,z,h)=>{
    cyl(panel,color,0,0,z,r,r,h,72).rotation.x=PI/2
  }
  disc(navy,1.038,-.085,.511)
  disc(blue,1.071,.051,.211)
  disc(brass,.984,.182,.088)
  disc(navy,.878,.234,.056)
  ring(panel,0xffd47f,0,0,.243,.909,.037).rotation.x=0
  disc(0x1988ab,.878,-.346,.148)
  ring(panel,0x63cec2,0,0,-.436,.626,.052).rotation.x=0
  for(let i=0;i<10;i++){
    const a=tau*i/10
    ball(panel,0xffe3a5,.99*cos(a),.99*sin(a),.198,.038,.038,.044)
  }
  const prop=group(panel,0,0,-.425)
  ball(prop,brass,0,0,0,.145,.145,.063)
  for(let i=0;i<3;i++){
    const vane=group(prop)
    vane.rotation.z=i*tau/3
    ball(vane,0x79efed,.05,.348,0,.134,.24,.032).rotation.z=.325
  }
  return {panel,w:1.684,h:1.684,z:.266,y:0,led:[.742,-.719,.174],prop}
}

function orbit(kit,monitor){
  const {group,box,ring,ball,pipe}=kit
  const shell=0xeae7ff,night=0x272642,iris=0x7265cd
  box(monitor,night,0,.055,0,1.287,.11,.632,.053)
  box(monitor,iris,0,.106,0,1.075,.053,.541,.026)
  box(monitor,shell,0,.502,0,.21,.895,.216,.096).rotation.x=-.174
  const main=group(monitor,-.283,1.15,0)
  main.rotation.x=-.088
  box(main,shell,0,0,0,1.884,1.284,.193,.094)
  box(main,night,0,0,.088,1.862,1.246,.099,.047)
  box(main,iris,0,0,-.094,1.721,1.102,.065,.031)
  ring(main,0x7ffeff,0,0,-.135,.293,.027).rotation.x=0
  const ellipse=ring(main,0xbfb0ff,0,0,-.148,.48,.022)
  ellipse.rotation.set(0,0,-.536);ellipse.scale.y=.315
  ball(main,0x86f5ef,.061,.101,-.121,.166,.166,.047)
  pipe(monitor,night,[[0,.681,0],[.204,.746,-.097],[.82,1.089,-.112],[1,1.12,.064]],.068)
  const side=group(monitor,1.042,1.134,.093)
  side.rotation.y=-.331
  box(side,shell,0,0,0,.681,1.163,.169,.08)
  box(side,night,0,0,.079,.663,1.144,.081,.04)
  for(const y of [-.359,-.227,-.095,.037,.169,.301])box(side,iris,0,y,-.087,.453,.044,.024,.011)
  return {panel:main,w:1.755,h:1.11,z:.14,y:0,led:[.839,-.591,.13],side}
}

function vinyl(kit,monitor){
  const {group,box,ball,cyl}=kit
  const walnut=kit.finish(0x8f402c,'wood'),gold=kit.material(0xf3b761,{metalness:.47,roughness:.24}),black=0x3c2631
  box(monitor,black,0,.061,0,1.645,.121,.629,.06)
  for(const s of [-1,1])box(monitor,gold,s*.49,.25,0,.193,.357,.341,.089).rotation.z=-s*.36
  const panel=group(monitor,0,1.035,0)
  panel.rotation.x=-.089
  box(panel,walnut,0,0,-.055,2.251,1.39,.714,.17)
  box(panel,gold,0,0,.273,2.184,1.324,.116,.054)
  box(panel,0xe68348,0,0,.325,2.111,1.266,.049,.023)
  box(panel,black,-.209,.034,.352,1.621,1.098,.112,.053)
  for(let i=0;i<7;i++)box(panel,black,.818,.535-i*.079,.351,.357,.045,.035,.017)
  for(const y of [-.426,-.124]){
    cyl(panel,black,.814,y,.378,.128,.133,.081).rotation.x=PI/2
    cyl(panel,gold,.814,y,.427,.097,.119,.058).rotation.x=PI/2
    box(panel,walnut,.841,y+.045,.461,.026,.077,.013,.006).rotation.z=-.53
  }
  box(panel,black,0,0,-.393,1.964,1.116,.069,.034)
  for(let i=0;i<15;i++)box(panel,0xb45d3b,-.866+i*.124,0,-.439,.065,1.006,.05,.024)
  box(panel,gold,0,.103,-.47,.729,.253,.028,.013)
  for(let i=0;i<7;i++)box(panel,black,-.234+i*.079,.103,-.49,.032,.061+.113*Math.abs(sin(i)),.014,.007)
  for(const x of [-.777,.777])ball(panel,0xffc84b,x,-.498,-.421,.043)
  return {panel,x:-.209,w:1.49,h:.968,z:.411,y:.034,led:[.493,-.529,.415]}
}

export function createComputer(kit,monitor,id){
  const {panel,x=0,w,h,z,y,led,side,prop}={classic,garden,lagoon,orbit,vinyl}[id](kit,monitor)
  const main=makePanel(kit,panel,w,h,x,y,z,id==='lagoon')
  const {screen}=main
  const aux=side&&makePanel(kit,side,.571,1.047,0,0,.123)
  if(aux)aux.screen.material.color=screen.material.color
  const radius=id==='classic'?.05:.041
  const powerLight=kit.ball(panel,new T.MeshBasicMaterial(),...led,radius,radius,.02)
  const update=id==='lagoon'?aquarium(main,prop):{classic:cabin,garden:greenhouse,orbit:planets,vinyl:record}[id](main,aux)
  return {screen,powerLight,update}
}
