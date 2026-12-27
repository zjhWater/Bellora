import { tau } from '../math.js'
import { paint, dot, oval, stroke, sky, copy } from './screen.js'
const {sin,cos}=Math

function pine(c,x,y,size,shade,light){
  c.save();c.translate(x,y);c.scale(size,size)
  paint(c,shade,'M-7 0V-43H7V0Z M0-182L-42-90L-24-96L-59-37Q0-10 59-37L23-96L42-90Z')
  paint(c,light,'M0-182L-42-90L-24-96L-59-37Q-27-28-9-36L0-89L-17-80Z')
  c.restore()
}

// 原木小屋。炊烟在烟囱口生成，缩小消失后再回到起点。
export function cabin({ctx:c,layer}){
  sky(c,542,329,'#45b9d2','#ffedb4','#f3ae62')
  dot(c,'#fff2b968',93,95,65);dot(c,'#fff49a',93,95,49)
  paint(c,'#6299a0','M0 179L72 116L112 143L190 69L294 175L404 87L465 145L541 100V250H0Z')
  paint(c,'#f9f2d7','M131 125L190 69L252 132L209 114L197 124L174 106Z M357 125L404 87L453 134L420 124L403 130L389 112Z')
  paint(c,'#3b8380','M0 154Q103 118 222 187Q440 129 542 161V258H0Z')
  for(let i=0;i<16;i++)pine(c,9+36*i,218+13*cos(i),.37+.12*sin(4*i),'#2e7370','#45937b')
  paint(c,'#a9ca64','M0 224Q124 182 280 221Q444 176 542 211V329H0Z')
  paint(c,'#6fa744','M0 286Q208 205 542 266V329H0Z')
  oval(c,'#527f49',276,247,176,19)
  paint(c,'#fbd474','M249 253C325 279 161 295 211 329H318C235 298 373 278 280 253Z')
  // 屋脊两侧的板材与窗沿依次压在墙面上。
  paint(c,'#9e4828','M311 111H351V258H307Z M167 182L247 102L326 181V257H167Z')
  paint(c,'#703832','M326 177L390 168V245L326 257Z')
  for(let i=0;i<5;i++)stroke(c,'#d17939',13,'M173 '+(184+16*i)+'h147')
  paint(c,'#f4a54b','M163 185L245 102L333 185Z')
  paint(c,'#803e38','M321 86H348V146H321Z')
  paint(c,'#ffdda5','M315 81H354V93H315Z')
  paint(c,'#7f3333','M139 181L243 86L316 86L410 174L406 190L338 198L245 117L149 201Z')
  paint(c,'#e04a30','M243 86H315L411 175L339 184Z')
  for(let i=0;i<3;i++)stroke(c,'#f26b32',6,'M'+(262+19*i)+' 94l79 77')
  stroke(c,'#ffba5e',12,'M142 185L245 90L343 189')
  dot(c,'#713831',245,152,19);dot(c,'#ffdf75',245,152,12)
  paint(c,'#613232','M241 258V217Q241 190 264 190Q287 190 287 217V258Z')
  paint(c,'#275b55','M247 257V217Q247 197 264 197Q281 197 281 217V257Z')
  dot(c,'#ffc853',272,230,4)
  for(const x of [182,341]){
    c.fillStyle='#703531';c.fillRect(x-5,187,48,49)
    c.fillStyle='#ffed8c';c.fillRect(x,192,38,37)
    c.fillStyle='#b05b31';c.fillRect(x+16,192,6,37);c.fillRect(x,207,38,6)
  }
  for(const [x,y,k] of [[46,251,.83],[114,265,.63],[451,253,.92],[502,257,1.2]])
    pine(c,x,y,k,'#11534a','#268063')
  paint(c,'#215c44','M0 217Q59 191 78 257Q140 238 149 292Q184 284 193 329H0Z M542 209Q477 219 467 273Q393 233 364 329H542Z')
  for(const [x,y,r] of [[48,266,8],[73,283,5],[110,270,7],[137,300,4],[436,294,6],[477,304,6],[499,262,9]])
    dot(c,'#ffbb42',x,y,r)
  const {node:cloud,ctx:a}=layer(129,43)
  paint(a,'#fff9e1','M3 39Q2 11 33 19C47-6 82-3 89 22Q117 14 126 39Z')
  const far=copy(cloud)
  far.scale.setScalar(.68)
  const {node:puff,ctx:b}=layer(47,34)
  oval(b,'#ffffede0',23,17,20,14)
  const smoke=[puff,copy(puff),copy(puff)]
  const {node:bird,ctx:g}=layer(42,20)
  paint(g,'#24576a','M1 1Q14 1 21 9Q29 1 41 1Q29 7 21 19Q12 6 1 1Z')
  const chick=copy(bird)
  return t=>{
    cloud.position.set(425+45*sin(t*.36),45+5*sin(t*.68),0)
    far.position.set(99+51*sin(t*.28+.5),28+6*cos(t*.7),0)
    for(let i=0;i<3;i++){
      const u=(t*.316+i/3)%1
      smoke[i].position.set(334+42*u*u+4*sin(7*u),82-70*u,0)
      smoke[i].scale.setScalar((.55+.61*u)*sin(Math.PI*u))
    }
    bird.position.set(232+31*sin(t*.54),47+11*cos(t*1.03),0)
    bird.scale.y=.68+.38*sin(t*5)
    chick.position.set(bird.position.x+38,bird.position.y+12,0)
    chick.scale.set(.64,.48+.26*sin(t*5+1.2),1)
  }
}

function daisy(layer,x,y,color){
  const {node,ctx:c}=layer(174,176)
  c.translate(87,88)
  for(let k=0;k<10;k++){
    c.rotate(tau/10)
    oval(c,color,0,-44,23,40)
    oval(c,'#fffde88c',1,-51,13,26)
  }
  dot(c,'#ed8a27',0,0,37);dot(c,'#ffcb35',0,-4,33)
  for(let k=0;k<7;k++)dot(c,'#fff08e',21*cos(k*tau/7),20*sin(k*tau/7)-4,4)
  node.position.set(x,y,0)
  return node
}

// 花房。花盘围绕花心轻摇，翅膀以靠近身体的一端为轴拍动。
export function greenhouse({ctx:c,group,layer}){
  sky(c,566,332,'#39bba7','#ace17c','#40773e')
  stroke(c,'#ffffc64f',11,'M-5 181Q-14-12 283-12Q580-12 571 181 M103 173Q116 29 265-12 M463 173Q450 29 301-12 M0 80H566')
  for(let i=0;i<27;i++)dot(c,'#fcffc95c',i*123%566,16+i*59%220,3+i%8)
  for(let i=0;i<12;i++)oval(c,'#3d9b58',i*53,251+41*sin(i*4),58,83)
  for(const side of [-1,1]){
    c.save();c.translate(283,332);c.scale(side,1)
    stroke(c,'#23634a',18,'M126 12Q176-67 144-125 M212 15Q261-101 263-206')
    for(const [x,y,s,a] of [[231,-169,.64,-.06],[256,-69,.84,1],[91,-21,.93,.25],[178,-25,.74,1.8],[28,1,.7,.76]]){
      c.save();c.translate(x,y);c.rotate(a);c.scale(s,s)
      paint(c,'#16634d','M24 30Q-57 31-72-74Q26-70 24 30Z')
      paint(c,'#5ec361','M24 30L-72-74Q26-70 24 30Z')
      c.restore()
    }
    c.restore()
  }
  const rose=daisy(layer,128,227,'#ff8c9c'),white=daisy(layer,437,221,'#fffadd')
  const bee=group()
  const {node:left,ctx:w}=layer(82,72,78,64,bee)
  paint(w,'#62adb2','M79 66C24 70-8 34 9 12C28-12 70 13 79 66Z')
  paint(w,'#eafffe','M75 61C24 62 2 34 15 15C33-1 66 21 75 61Z')
  stroke(w,'#aeeaea',5,'M35 29Q52 33 67 57')
  const right=copy(left)
  left.position.set(-36,-8,0);right.position.set(36,-8,0)
  right.scale.x=-1
  const {ctx:b}=layer(156,160,78,87,bee)
  const dark='#493038'
  stroke(b,dark,6,'M57 41Q57 19 40 12 M99 41Q99 19 116 12 M51 133L42 148 M105 133L114 148')
  dot(b,dark,39,11,8);dot(b,dark,117,11,8)
  const body=new Path2D('M12 81C12 8 144 8 144 81C144 166 12 166 12 81Z')
  b.fillStyle='#ffbc24';b.fill(body)
  b.save();b.clip(body)
  oval(b,'#ffe35b',78,62,64,43)
  stroke(b,dark,17,'M3 83Q77 144 153 83 M21 117Q78 159 135 117')
  b.restore()
  b.strokeStyle=dark;b.lineWidth=6;b.stroke(body)
  for(const x of [52,104]){
    oval(b,dark,x,70,9,13)
    dot(b,'#fffef3',x+2,66,3)
    oval(b,'#ff9760',x<78?36:120,84,10,6)
  }
  stroke(b,dark,5,'M68 79Q78 92 88 79')
  return t=>{
    rose.rotation.z=.15*sin(t*1.4)
    white.rotation.z=-.17*cos(t*1.15)
    const travel=sin(.9*t-.32)
    bee.position.set(283+132*travel,106+32*travel**4+5*sin(t*4.5),0)
    bee.rotation.z=.16*cos(.9*t-.32)+.055*sin(t*3)
    left.rotation.z=.27*sin(t*29)
    right.rotation.z=-left.rotation.z
    left.scale.y=right.scale.y=.72+.26*cos(t*29)
  }
}
