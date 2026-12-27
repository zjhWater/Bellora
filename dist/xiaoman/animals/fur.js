import * as T from '../../vendor/three.module.js'
import { tau } from '../math.js'

export function texture(w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  draw(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function gradient(ctx,top,bottom,colors) {
  const g=ctx.createLinearGradient(0,top,0,bottom)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}

// 经纬度原点在鼻梁正上方，图案跨过面颊延伸到耳后。
const masks={
  calico({fill,spot}){
    fill('#382c39','M-180 -90H180V-28C163 -28 137 -43 124 -30Q111 -16 100 -19Q65 -26 53 -14L57 -13Q39 -6 24 -13Q8 -19 3 -38Q-26 -12 -46 -13C-105 -32 -128 -24 -145 -24Q-160 -28 -180 -28Z')
    fill('#e88a38','M-156 -44Q-118 -78 -39 -64Q-5 -53 4 -37C-13 -30 -16 -6 -35 -3L-30 -7Q-44 -1 -57 -10Q-74 -16 -82 6Q-108 14 -134 -4Z')
    fill('#b35327','M-44 -53Q-27 -52 -24 -34Q-31 -34 -44 -53M-69 -42Q-57 -41 -49 -26Q-60 -26 -69 -42')
    spot('#f3aa54',77,1,10,8,.3)
    spot('#362d39',-109,25,12,10)
    spot('#e98b3c',143,13,25,31,.5)
  },
  shiba({fill,spot}){
    fill('#d56626ad','M-180 -90H180V-49C107 -49 79 -38 48 -44Q18 -42 -2 -33Q-39 -47 -70 -41C-119 -39 -144 -49 -180 -49Z')
    for(const s of [-1,1]){
      spot('#fff4ce',s*25,-14,6.4,3.8,s*.35)
      spot('#ffc561',s*24,-19,4.1,1.1,s*.44)
    }
    fill('#fff0cd','M-115 27C-80 35 -76 -7 -54 -4L-59 0C-46 -2 -39 20 -24 17Q-10 15 0 7Q10 15 24 17C39 20 46 -2 59 0L54 -4C76 -7 80 35 115 27L97 82H-97Z')
  },
  rabbit({spot}){
    for(const s of [-1,1])spot('#ebbcac',s*29,-15,5,1.28,s*.238)
  },
  panda({mirror,fill}){
    mirror(()=>{
      fill('#736164','M10 1 C11 -22 33 -21 42 -5 C57 22 46 32 35 26 Q8 17 10 1Z')
      fill('#292538','M11 1 C13 -20 33 -20 41 -4 C55 23 44 30 35 25 Q11 17 11 1Z')
    })
  },
  fox({fill,mirror,spot}){
    fill('#aa361e','M-180 -90H180V-48L96 -22L108 -37L70 -31L73 -39L26 -35L28 -42L0 -30L-28 -42L-26 -35L-73 -39L-70 -31L-108 -37L-96 -22L-180 -48Z')
    mirror(()=>{
      fill('#ffecbf','M-1 12C19 13 29 27 60 -7L57 -2Q67 -7 80 -18L76 -10Q88 -14 96 -25Q92 6 81 13L86 12Q67 24 60 35L46 30Q36 55 -1 66Z')
      fill('#69232a','M15 1Q29 -12 45 -6L53 -9Q45 -2 37 2Z')
      spot('#fff2cd',24,-12,5.5,2.2,-.27)
    })
  },
  koala({spot,mirror,fill}){
    mirror(()=>{
      fill('#dfe4e5','M-1 22Q17 11 41 24Q61 43 70 79H-1Z')
      spot('#e2e6e8',29,-14,7,2.8,.17)
    })
  },
  otter({fill,spot}){
    fill('#eac090','M-92 18Q-61 18 -50 10L-50 13Q-31 14 -11 6Q0 1 11 6Q31 14 50 13L50 10Q61 18 92 18Q53 53 24 77H-24Q-53 53 -92 18Z')
    for(const s of [-1,1]){
      spot('#eeb47d',s*28,-11,6.2,2.4,s*.17)
      spot('#ffd697',s*48,-4,2.4,1.7)
    }
  },
  hamster({mirror,fill,spot}){
    mirror(()=>{
      fill('#fff5dd','M-1 5C12 10 20 24 40 9L38 13Q57 7 67 -4L66 0Q84 -12 105 -3L116 33Q53 62 -1 76Z')
      fill('#aa582c','M49 -51Q63 -18 81 -18L76 -22L94 -20Q79 -24 49 -51Z')
      spot('#fff3da',26,-10,4.7,2.8)
    })
  },
  deer({spot,mirror,fill}){
    mirror(()=>{
      fill('#ffe8c7','M-1 8Q13 30 48 12Q55 37 14 68L-1 69Z')
      fill('#6f392a','M17 0Q28 -13 42 -8L48 -11Q46 -5 36 3Z')
      spot('#fff1cd',25,-13,7.2,2.6,.24)
      for(const [x,y,r] of [[47,-26,3.1],[61,-18,3.7],[76,-21,5],[79,-8,2.8],[92,-12,3.1],[109,-6,3.8],[126,-15,4.6],[142,-5,3.5]])spot('#ffdf9e',x,y,r,r*.85)
    })
  },
  penguin({mirror,fill,spot}){
    mirror(()=>{
      fill('#fffbee','M-1 -5C9 -10 12 -43 37 -40Q74 -40 81 6Q77 48 41 55Q25 56 -1 70Z')
      spot('#84746a',25,-14,5.4,1.8,-.22)
      spot('#ffcc62',71,19,10,14,.4)
    })
  }
}

// 固定随机种子，近景能看清短绒，换装和旋转不会让毛色闪动。
export function fur(ctx,w,h) {
  let seed=319
  for(let i=0;i<w*h*.0032;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const x=(seed&65535)*w/65536,y=(seed>>>16)*h/65536
    const flow=Math.atan2(y-.19*h,.58*(x-w/2))+.22*Math.sin(seed)
    ctx.fillStyle=i%2?'#ffefcd14':'#4821350b'
    ctx.beginPath();ctx.ellipse(x,y,1.4+3.7*(seed%103)/103,.67,flow,0,tau);ctx.fill()
  }
}

export function faceMap(id,colors) {
  const map=texture(1440,720,ctx=>{
    ctx.save();ctx.translate(720,360);ctx.scale(4,4)
    const spot=(color,x,y,w,h,r=0)=>{
      ctx.fillStyle=color
      ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,tau);ctx.fill()
    }
    function fill(color,path) { ctx.fillStyle=color;ctx.fill(new Path2D(path)) }
    function mirror(draw) {
      for(const s of [-1,1]){ctx.save();ctx.scale(s,1);draw();ctx.restore()}
    }
    ctx.fillStyle=gradient(ctx,-75,75,colors)
    ctx.fillRect(-180,-90,360,180)
    masks[id]({mirror,fill,spot})
    // 眼窝、鼻梁下方和耳根处的底毛略深。
    mirror(()=>{
      for(const [x,y,w,h,opacity] of [[26,2,20,18,'#5e2c3b55'],[6,21,22,18,'#823f353a'],
        [id==='rabbit'?34:66,id==='otter'?-14:-43,25,18,'#6a34373e']]){
        ctx.save();ctx.translate(x,y);ctx.scale(w,h)
        const shade=ctx.createRadialGradient(0,0,.23,0,0,1)
        shade.addColorStop(0,opacity);shade.addColorStop(1,'#52263900')
        spot(shade,0,0,1,1);ctx.restore()
      }
    })
    mirror(()=>{
      ctx.translate(id==='panda'?53:47,id==='panda'?16:15)
      ctx.rotate(-.23);ctx.scale(1,.58)
      const blush=ctx.createRadialGradient(0,0,0,0,0,16)
      blush.addColorStop(0,'#ff7a69a2'); blush.addColorStop(.46,'#ff8e837e');blush.addColorStop(1,'#ff8a7a00')
      spot(blush,0,0,16,16)
      for(const x of [-3,2])spot('#fff0d1a9',x,x*.35,1.28,2.24)
    })
    ctx.restore()
    fur(ctx,1440,720)
  })
  map.wrapS=T.RepeatWrapping; map.offset.x=.25
  return map
}
