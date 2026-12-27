import { V, tau, sweep } from '../math.js'
const {sin,cos,PI}=Math
const up=(t,a,b)=>sin(PI*sweep(t,a,b))

// 每只动物有独立的工作节奏、伸展轨迹、啜饮节拍、步态和告别手势。
// 头部三分量依次为俯仰、转向、侧倾，腕点在躯干坐标中给出。
export const motions={
  calico:{
    blink:[1.77,3.99,4.28,8.58],lift:1.45,flick:.15,
    watch:(t,keys,mouse,tap)=>[.037*keys*sin(5*t)-.093*tap,-.13*up(t%10,5.05,6.65)-.11*mouse,.056*cos(tau*t*.4)+.076*mouse],
    stretch:(s,t)=>V(s*(1.074+.058*cos(4*t)),1.728+s*.121*sin(3*t),.214+.143*sin(2.7*t)),
    carry:s=>V(s*.565,2.147,.484),
    sip:t=>up(t,2.83,3.227)+.82*up(t,3.24,3.63),
    lean:-.156,swivel:.074,
    climb:[.06,.158,.087,.03],
    step:.521,foot:.154,
    gait:(beat,p)=>[.064*beat**2,.026*cos(p),.054*beat,.209*cos(p+.24)],
    wave:q=>V(1.02+.09*sin(q),1.794+.072*cos(2*q),.267),
    beat:1.83,spin:1.78,phone:-.16
  },
  shiba:{
    blink:[.88,2.94,5.21,7.81,9.28],lift:1.27,flick:.268,
    watch:(t,keys,mouse,tap)=>[.047*keys*sin(16*t)+.065*tap,-.159*up(t%10,1,2.72),.158*up(t%10,1.28,2.91)-.121*mouse],
    stretch:(s,t)=>V(s*1.185,1.596+.126*sin(t*6),.113+.091*cos(t*6)),
    carry:s=>V(s*.714,2.149,.419),
    sip:t=>.7*up(t,2.82,3.07)+up(t,3.07,3.36)+.74*up(t,3.36,3.65),
    lean:.172,swivel:-.034,
    climb:[-.079,.133,-.077,-.047],
    step:.548,foot:.193,
    gait:(beat,p)=>[.108*beat**2,.038*sin(2*p),.077*cos(p),.313*cos(p)],
    wave:q=>V(1.063+.131*sin(q),1.695-.116*sin(q),.325+.04*cos(q)),
    beat:2.56,spin:2.04,phone:.21
  },
  rabbit:{
    blink:[1.36,2.62,2.93,5.85,8.17],lift:1.1,flick:.237,
    watch:(t,keys,mouse,tap)=>[.031*sin(t*tau*1.4)+.094*keys,.147*up(t%10,4,4.88)-.082*mouse,-.123*up(t%10,4.33,5.58)+.043*tap],
    stretch:(s,t)=>V(s*1.132,1.694+.049*cos(t*5),.174+.088*s*sin(t*4)),
    carry:s=>V(s*.53,2.223,.43),
    sip:t=>.76*up(t,2.82,3.19)+.97*up(t,3.19,3.66),
    lean:-.209,swivel:-.047,
    climb:[-.118,.244,.056,.073],
    step:.697,foot:.266,hop:true,
    gait:(beat,p)=>[.247*beat**2,.086*cos(2*p),0,.16-.226*cos(2*p)],
    wave:q=>V(1.115+.083*sin(q),1.711+.053*cos(q),.274),
    beat:2.19,spin:1.35,phone:.108
  },
  panda:{
    blink:[1.92,5.333,8.74],lift:.825,flick:.084,
    watch:(t,keys,mouse,tap)=>[.019+.079*up(t%10,2.3,4.17)+.022*tap,-.082*cos(t*.2*tau),.085*sin(.2*tau*t)-.028*keys],
    stretch:(s,t)=>V(s*1.164,1.521+.125*sin(2.2*t),.119),
    carry:s=>V(s*.746,2.04,.526),
    sip:t=>up(t,2.82,3.69)**.65,
    lean:.074,swivel:.118,
    climb:[.112,-.278,-.141,-.095],
    step:.449,foot:.104,
    gait:(beat,p)=>[.036*beat**2,.047*beat**2,.125*beat,.197*cos(p-.32)],
    wave:q=>V(1.109+.103*sin(q),1.61+.107*cos(q),.242),
    beat:1.23,spin:.88,phone:.286
  },
  fox:{
    blink:[1.053,2.561,5.368,6.582,9.16],lift:1.53,flick:.189,
    watch:(t,keys,mouse,tap)=>[-.056*up(t%10,2.41,3.9)+.046*keys,-.21*up(t%10,6.6,7.71)+.053*mouse,.062*keys-.087*tap],
    stretch:(s,t)=>V(s*1.102,1.66+s*.164*cos(2.96*t),.155+s*.094*sin(2.96*t)),
    carry:s=>V(s*.635,2.148,.514),
    sip:t=>up(t,2.809,3.425)+.56*up(t,3.43,3.66),
    lean:-.128,swivel:.103,
    climb:[.06,.302,-.081,.067],
    step:.583,foot:.169,
    gait:(beat,p)=>[.093*beat**2,-.038*sin(p),.066*beat,.322*cos(p+.31)],
    wave:q=>V(1.112+.13*sin(q),1.714-.062*sin(q),.196+.081*cos(q)),
    beat:1.61,spin:1.56,phone:-.278
  },
  koala:{
    blink:[1.066,4.844,8.017],lift:.77,flick:.068,
    watch:(t,keys,mouse,tap)=>[.113*up(t%10,2.28,4.82)-.045*tap,-.125*mouse,-.091*up(t%10,2,5)-.055*keys],
    stretch:(s,t)=>V(s*(1.074+.137*up(t,.66,1.9)),1.617,.337-.11*sin(3*t)),
    carry:s=>V(s*.679,2.073,.467),
    sip:t=>.881*up(t,2.79,3.65),
    lean:.214,swivel:.036,
    climb:[.058,-.219,.145,-.121],
    step:.412,foot:.119,
    gait:(beat,p)=>[.055*beat**2,.026*beat,.086*cos(p+.02),.161*cos(p-.45)],
    wave:q=>V(1.087+.114*sin(q),1.685+.073*cos(q),.315),
    beat:1.04,spin:.73,phone:.149
  },
  otter:{
    blink:[1.223,3.156,4.854,7.341,9.511],lift:1.303,flick:.213,
    watch:(t,keys,mouse,tap)=>[-.063*mouse+.038*sin(t*tau*.9),.111*sin(t*tau*.4)*keys,-.11*tap+.12*up(t%10,2.3,3.64)],
    stretch:(s,t)=>V(s*(1.03+.115*cos(t*5)),1.656+.151*sin(t*5),.237-s*.102*cos(t*5)),
    carry:s=>V(s*.496,2.193,.563),
    sip:t=>.493*up(t,2.832,3.037)+up(t,3.039,3.64),
    lean:-.169,swivel:-.078,
    climb:[-.037,.114,.156,-.092],
    step:.491,foot:.177,
    gait:(beat,p)=>[.081*beat**2,.057*cos(2*p),.112*beat,.273*cos(p+.51)],
    wave:q=>V(1.061+.135*cos(q),1.66+.157*sin(q),.236),
    beat:2.01,spin:2.24,phone:-.202
  },
  hamster:{
    blink:[.952,2.23,2.655,5.85,6.11,8.992],lift:1.77,flick:.131,
    watch:(t,keys,mouse,tap)=>[.03*sin(2*tau*t)+.102*keys,.083*cos(t*tau*.7)-.111*tap,.071*mouse],
    stretch:(s,t)=>V(s*1.164,1.574+.075*sin(7*t+s),.224+.086*cos(t*7)),
    carry:s=>V(s*.495,2.243,.415),
    sip:t=>.67*up(t,2.82,3.064)+.78*up(t,3.064,3.249)+up(t,3.249,3.473)+.46*up(t,3.473,3.66),
    lean:.152,swivel:.06,
    climb:[-.073,.28,-.121,.095],
    step:.353,foot:.157,
    gait:(beat,p)=>[.072*beat**2,.027*sin(2*p),.06*beat,.223*cos(p-.55)],
    wave:q=>V(.939+.075*sin(q),1.773+.063*sin(q*2),.328),
    beat:2.81,spin:2.36,phone:.068
  },
  deer:{
    blink:[1.481,3.712,5.162,7.702],lift:1.4,flick:.274,
    watch:(t,keys,mouse,tap)=>[-.074*up(t%10,2.81,3.77)+.07*keys,.154*up(t%10,2.11,3.46)-.087*mouse,-.131*up(t%10,2.81,4.02)+.042*tap],
    stretch:(s,t)=>V(s*1.065,1.705+.163*s*sin(t*2.91),.217-.106*s*cos(t*2.91)),
    carry:s=>V(s*.687,2.168,.467),
    sip:t=>up(t,2.797,3.399)+.38*up(t,3.409,3.66),
    lean:-.113,swivel:-.056,
    climb:[.071,.079,.126,.112],
    step:.549,foot:.251,
    gait:(beat,p)=>[.124*beat**2,-.041*cos(2*p),.041*beat,.278*cos(p+.081)],
    wave:q=>V(.985+.107*sin(q),1.655+.171*cos(q),.35-.138*sin(q)),
    beat:1.468,spin:1.21,phone:-.099
  },
  penguin:{
    blink:[.771,3.211,5.741,6.096,8.241],lift:.97,flick:.071,
    watch:(t,keys,mouse,tap)=>[.042*keys-.087*tap,-.108*sin(tau*t*.2),.145*sin(.4*tau*t)*(.387+keys)+.102*mouse],
    stretch:(s,t)=>V(s*1.237,1.388+.221*sin(7.2*t),.109+.045*cos(t*7.2)),
    carry:s=>V(s*.853,2.053,.384),
    sip:t=>.84*up(t,2.782,3.188)+up(t,3.19,3.713),
    lean:.117,swivel:-.089,
    climb:[-.106,-.148,-.097,-.09],
    step:.382,foot:.099,
    gait:(beat,p)=>[.039*beat**2,.042*beat,.137*cos(p),.109*cos(p)],
    wave:q=>V(1.226-.102*sin(q),1.464+.234*sin(q),.172),
    beat:2.29,spin:1.17,phone:.25
  }
}

// 蓄力、抓稳上拉、落座和离椅分别调速。两端速度与原轨迹相同，支撑点和道具同帧到达。
export function travelTime(motion,trip,t){
  if(!motion)return t
  const [launch,pull,settle,dive]=motion.climb
  if(trip==='leave')return t+dive*up(t,1.44,2.48)**2
  if(trip!=='return')return t
  return t+launch*up(t,2.68,3.49)**2+pull*up(t,3.49,6.91)**2+settle*up(t,6.91,9.77)**2
}

// 耳根和头顶绒毛用各自建模时的朝向复位，落地时比身体晚半拍。
export function earMotion(id,ears){
  const rest=ears.map(ear=>ear.rotation.clone())
  const {flick}=motions[id]
  return (time,typing,flight,drink,gesture,age,blend=1)=>{
    const pulse=gesture?blend*up(age,0,2.55):0
    ears.forEach((ear,i)=>{
      const s=i?1:-1,t=time*tau
      const listening=up(time%10,2+.19*i,2.47+.19*i)+up(time%10,7.13+.22*i,7.51+.22*i)
      const beat=flick*(listening+.57*typing*sin(t*3.3+i)+.78*flight+.47*drink)
      ear.rotation.copy(rest[i])
      ear.rotation.x+=beat
      ear.rotation.z-=s*(.235*beat+.04*pulse)
      if(id==='rabbit'){
        ear.rotation.x+=.09*sin(t*.6+i)-.38*flight+.212*drink
        ear.rotation.z+=s*(.167*pulse-.069*sin(t*.4+i))
      }else if(id==='deer'){
        ear.rotation.y+=s*(.49*listening+.41*pulse*sin(7*age+i))
      }else if(id==='shiba'||id==='fox'){
        ear.rotation.z-=s*.23*pulse*sin(6*age+i)
      }else if(id==='penguin')ear.rotation.z+=.383*sin(t*.9)*typing
    })
  }
}
