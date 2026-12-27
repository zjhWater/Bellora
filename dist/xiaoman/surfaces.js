import * as T from '../vendor/three.module.js'
import { tau, clamp } from './math.js'
const {sin,cos,abs,exp,floor}=Math
const tiles=new Map()

// 只在首次使用时生成一份像素。各场景持有自己的纹理对象，切换时可独立释放。
function pixels(pattern){
  if(tiles.has(pattern))return tiles.get(pattern)
  const size=pattern==='wood'?768:384
  const data=new Uint8Array(size*size*4)
  let seed=30837
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,i=4*(y*size+x)
    let h,tint=0
    if(pattern==='wood'){
      // 让年轮穿过两处枝节，细孔与长纹采用不同尺度。
      const knot=exp(-((u-.28)**2*24+(v-.67)**2*97))-.7*exp(-((u-.76)**2*31+(v-.23)**2*138))
      const grain=v*37+.223*sin(tau*(u+v*3))+.178*sin(tau*(3*v-u))+.047*cos(6*tau*u)+1.88*knot
      const ring=.5+.5*cos(grain*tau+.51*sin(grain*3*tau))
      h=.923-.072*ring-.093*ring**6-.068*abs(knot)+.037*sin(grain*tau*3)+.077*rand()
      tint=1-h
    }else if(pattern==='knit'){
      // 成对的斜线在中间咬合，形成连续的 V 字针脚。
      const s=u*16,t=v*20,a=s-floor(s)-.5
      const bend=t-.713*abs(a)+.152*cos(a*tau)
      const loop=.5-.5*cos(2*tau*a+.31*sin(t*tau))
      const yarn=.5+.5*sin(tau*bend)
      h=.58+.288*Math.sqrt(loop)+.116*yarn+.096*rand()
    }else if(pattern==='rib'){
      h=.68+.249*(.5-.5*cos(24*u*tau))+.034*sin(37*v*tau)+.087*rand()
    }else if(pattern==='twill'){
      const s=u*64,t=v*64,over=(floor(s)+floor(t))%4
      h=.787+.126*cos(tau*(over<2?s:t))+.107*rand()
    }else{
      h=.878+.163*rand()+.034*sin(23*tau*u)*cos(27*tau*v)
    }
    data[i]=255*clamp(h+.21*tint)
    data[i+1]=255*clamp(h-.16*tint)
    data[i+2]=255*clamp(h-.51*tint)
    data[i+3]=255
  }
  const tile={data,size}
  tiles.set(pattern,tile)
  return tile
}

const finish={
  wood:[.48,.009],knit:[.94,.012],rib:[.92,.017],twill:[.83,.004],grain:[.56,.003]
}

export function finishes(material){
  const maps=new Map(),surfaces=new Map()
  return (c,pattern='knit',x=1,y=1)=>{
    const uv=[pattern,x,y].join('/')
    const key=(c.isMaterial?c.uuid:c)+'/'+uv
    if(surfaces.has(key))return surfaces.get(key)
    if(!maps.has(uv)){
      const {data,size}=pixels(pattern)
      const map=new T.DataTexture(data,size,size)
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.repeat.set(x,y)
      map.generateMipmaps=true
      map.minFilter=T.LinearMipmapLinearFilter
      map.magFilter=T.LinearFilter
      map.anisotropy=4
      map.needsUpdate=true
      maps.set(uv,map)
    }
    const tile=maps.get(uv),[roughness,bumpScale]=finish[pattern]
    const mat=c.isMaterial?c:material(c,{map:tile,roughness})
    if(!c.isMaterial)mat.color.multiplyScalar(pattern==='wood'?1.061:1.12)
    mat.bumpMap=tile
    mat.bumpScale=bumpScale
    surfaces.set(key,mat)
    return mat
  }
}
