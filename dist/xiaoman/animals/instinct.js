import { clamp, sweep, tau } from '../math.js'
const {sin,cos,PI}=Math

export const instinctDuration=3.84
const pulse=(t,a,b)=>sin(PI*sweep(t,a,b))
const hold=(t,a,b,c,d)=>sweep(t,a,b)-sweep(t,c,d)

// 所有细微反应都由当前时刻求值，倒拖进度、暂停后继续和被键鼠打断时不积累偏移。
export function react(model,{time,action,age,blend,light,typing,mouse,look,focusWeight}){
  const {id,head,ears,eyes,muzzle,whiskers,tongue,jaw,cheeks}=model
  const t=action==='instinct'?age:time
  const show=action==='instinct'?blend:0
  const w=show*hold(t,0,.54,3.16,instinctDuration)
  const rest=(1-focusWeight)*(1-w)*(1-typing)*(1-mouse.phase)
  const cycle=time%10
  const twitch=(hz,offset=0)=>.5-.5*cos(tau*time*hz+offset)
  let pitch=0,yaw=0,roll=0,close=0,sniff=0,fan=0,tail=0
  let dilation=.23+.64*(1-light)
  switch(id){
    case 'calico': {
      // 先用眼追踪，再转头。暗处和快速移动的鼠标引起扩瞳，安静后渐渐缩细。
      const focus=hold(t,.58,1.26,2.24,3.18)
      const track=w*(-.73+1.53*sweep(t,.54,1.39)-1.43*sweep(t,1.82,2.56))
      const glance=pulse(cycle,4.94,6.77)*rest
      dilation+=w*(.88*focus-.191)+.45*glance+.46*mouse.phase+.119*typing
      look.x+=track-.66*glance+mouse.phase*(1-2*mouse.x)
      look.y+=w*(.56-.97*focus)+mouse.phase*(.5-mouse.y)
      yaw=w*(-.154+.396*sweep(t,.72,1.56)-.387*sweep(t,1.97,2.69))
      pitch=.089*focus*w-.063*w
      roll=.118*track
      ears[0].rotation.y+=.36*track-.14*glance
      ears[1].rotation.y+=.236*track+.13*glance
      tail=(w*focus+.42*glance+.47*mouse.phase)*sin(time*12.5)
      fan=w*focus+.27*glance
      break
    }
    case 'shiba': {
      const scent=hold(t,.26,.47,1.29,1.56)
      const pant=hold(t,1.25,1.76,2.98,3.37)*w
      sniff=.019*w*scent*twitch(3.1)
      pitch=w*(-.186*scent+.042*twitch(2.72))
      yaw=w*.22*sin(3.07*t)
      roll=w*.15*cos(3.1*t)
      tongue.scale.y*=1-.73*scent*w+pant*(.06+.31*twitch(2.72))
      tongue.rotation.z=.173*pant*sin(9.02*t)
      ears[0].rotation.z+=.21*scent*w
      ears[1].rotation.z-=.21*scent*w
      tail=w*sin(t*13.49)
      break
    }
    case 'rabbit': {
      const sniffing=rest*(.43+.38*sin(time*2.4))+typing*.37+w
      sniff=(.012+.028*twitch(3.39))*.92*sniffing
      fan=sniffing*twitch(3.39,.46)
      const listen=hold(t,.83,1.27,2.35,3.04)*w
      pitch=-.151*listen+.046*fan*w
      yaw=-.273*listen
      roll=.107*listen
      ears[0].rotation.y-=.566*listen
      ears[0].rotation.x+=.238*listen
      ears[1].rotation.z-=.376*w*pulse(t,1.17,2.84)
      look.x-=.77*listen
      break
    }
    case 'panda': {
      const chew=twitch(1.64)*w
      sniff=-.037*chew
      roll=.132*w*sin(3.81*t)
      pitch=.092*chew-.084*w
      close=w*hold(t,.87,1.43,2.22,2.94)*.93
      ears[1].rotation.z+=.183*chew
      break
    }
    case 'fox': {
      const left=hold(t,.26,.7,1.32,1.81)*w,right=hold(t,1.48,1.97,2.71,3.39)*w
      ears[0].rotation.y-=.92*left
      ears[1].rotation.y+=.872*right
      ears[0].rotation.z+=.213*left
      ears[1].rotation.z-=.23*right
      yaw=.44*(hold(t,1.79,2.13,2.82,3.52)-hold(t,.53,.91,1.57,1.93))*w
      look.x+=.907*(right-left)
      roll=.135*(left-right)
      dilation+=.365*(left+right)
      tail=.7*w*sin(3.2*t)
      break
    }
    case 'koala': {
      const drowse=hold(t,.1,1.66,2.24,2.58)*w
      const startle=w*pulse(t,2.25,2.91)
      close=.999*drowse
      pitch=.303*drowse-.191*startle
      roll=-.23*drowse+.115*startle
      sniff=.021*startle
      ears[0].rotation.z+=.38*(drowse-startle)
      ears[1].rotation.z-=.38*(drowse-startle)
      break
    }
    case 'otter':
      fan=w*(.513+.487*twitch(1.16))+.14*rest*twitch(1.47)
      sniff=.032*fan
      pitch=-.186*w-.048*fan
      yaw=.392*w*sin(3.25*t)
      roll=.135*w*sin(3.25*t-.71)
      look.x+=.614*w*sin(3.25*t+.67)
      break
    case 'hamster':
      if(action==='instinct'){
        cheeks[0]=w*hold(t,.26,.88,1.53,2.29)
        cheeks[1]=w*hold(t,1.17,1.96,2.57,3.18)
        roll=.21*(cheeks[0]-cheeks[1])
      }
      sniff=(w+.31*rest)*.024*twitch(4.38)
      fan=(w+.24*rest)*twitch(4.38,.3)
      pitch=w*.09*twitch(3.33)
      break
    case 'deer': {
      const alert=w*hold(t,.51,.93,2.6,3.3)
      pitch=-.249*alert+.077*w
      yaw=.319*alert*cos(2.62*t)
      sniff=.028*alert*twitch(2.25)
      ears[0].rotation.z-=.384*alert
      ears[1].rotation.z+=.347*alert
      ears[0].rotation.y+=.531*alert*cos(t*4.37)
      ears[1].rotation.y+=.632*alert*cos(t*4.37-.93)
      look.y+=.55*alert
      break
    }
    case 'penguin': {
      const chirp=w*(pulse(t,.38,1.12)+.72*pulse(t,1.18,1.71)+pulse(t,2,3.19))
      pitch=-.32*chirp+.068*w
      roll=.093*w*sin(t*5.36)
      close=.78*chirp
      jaw.rotation.x=.38*chirp
      for(const ear of ears)ear.rotation.x-=.47*chirp
    }
  }
  head.rotation.x+=pitch;head.rotation.y+=yaw;head.rotation.z+=roll
  muzzle.position.set(0,sniff,.28*sniff)
  for(const hair of whiskers){
    const s=hair.userData.whisker
    hair.rotation.y=-s*.264*fan
    hair.rotation.z=s*(.153+hair.position.y*.21)*fan
  }
  for(const eye of eyes)eye.scale.y*=1-close
  model.gaze(clamp(look.x,-1,1),clamp(look.y,-1,1),clamp(dilation))
  return tail
}
