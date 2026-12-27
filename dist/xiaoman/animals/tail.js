import * as T from '../../vendor/three.module.js'
import { V, tau, ease, lerp } from '../math.js'
import { pile } from './pile.js'
import { tailFrames } from '../strand.js'
import { texture, fur } from './fur.js'
const { PI, sin, cos, max, abs }=Math

// 尾巴接近地面时逐渐收住，各截面之间保留连续的切线。
const clear=(a,b)=>max(a,b)+max(0,.146-abs(a-b))**2/.584

// 沿坐垫外侧绕开椅背。根部、弯折点、末梢依次列出，最后一列是截面半径。
const paths={
  calico:[[-.31,.718,-.292,.13],[-.681,.822,-.38,.168],[-1.063,.756,-.412,.167],
    [-1.226,.41,-.49,.155],[-1.275,-.303,-.605,.139],[-1.323,-.61,-.982,.124],
    [-1.37,-.54,-1.589,.125],[-1.375,-.158,-1.72,.135],[-1.334,.145,-1.591,.109],[-1.311,.207,-1.47,0]],
  shiba:[[-.31,.698,-.307,.129],[-.806,.79,-.39,.207],[-1.302,.735,-.57,.257],
    [-1.434,.582,-.909,.299],[-1.45,.685,-1.355,.308],[-1.455,1.086,-1.49,.277],
    [-1.422,1.398,-1.135,.257],[-1.399,1.227,-.85,.211],[-1.388,.951,-.972,.15],[-1.391,.996,-1.163,0]],
  fox:[[-.32,.714,-.288,.115],[-.769,.819,-.297,.17],[-1.147,.704,-.348,.25],
    [-1.303,.037,-.437,.347],[-1.43,-.293,-.829,.466],[-1.461,-.249,-1.338,.527],
    [-1.392,.018,-1.78,.468],[-1.282,.39,-1.994,.328],[-1.161,.708,-2.038,.155],[-1.061,.945,-1.983,0]],
  otter:[[-.335,.695,-.232,.186],[-.741,.738,-.368,.238],[-1.059,.523,-.412,.219],
    [-1.083,-.076,-.51,.179],[-1.131,-.604,-.775,.156],[-1.243,-.674,-1.183,.126],
    [-1.113,-.709,-1.716,.101],[-.833,-.745,-1.93,.072],[-.726,-.76,-1.94,0]]
}

function markings(id){
  return texture(192,640,ctx=>{
    ctx.fillStyle={calico:'#fff0d8',shiba:'#e38232',fox:'#ec5c1a',otter:'#855135'}[id]
    ctx.fillRect(0,0,192,640)
    function band(color,y,h,depth){
      ctx.fillStyle=color
      ctx.beginPath();ctx.moveTo(0,y)
      for(let i=0;i<12;i++){
        const p=i*16,d=y+depth*cos(.97*i)
        ctx.lineTo(p+5,d+depth);ctx.lineTo(p+12,d-depth*.3);ctx.lineTo(p+16,d+.2*depth)
      }
      ctx.lineTo(192,y+h);ctx.lineTo(0,y+h);ctx.fill()
    }
    if(id==='calico'){
      band('#352b3c',71,88,8);band('#ec8933',168,103,7)
      band('#322838',330,130,12);band('#ed953d',465,81,13)
    }else if(id==='shiba')band('#ffedca',208,489,17)
    else if(id==='fox')band('#fff2d6',368,280,29)
    else band('#5c3831',491,192,6)
    fur(ctx,192,640)
  })
}

export function createTail(desk,id){
  const {mesh,pelvis,seat,shade,material,ball,group}=desk
  if(!paths[id]){
    const root=group(pelvis,-.516,.722,-.32)
    if(id==='penguin'){
      for(const u of [-1,0,1])ball(root,0x364056,u*.083,.012,-.103,.106,.111,.211).rotation.y=u*.22
    }else if(id==='deer'){
      ball(root,0xac6135,-.074,.134,-.081,.119,.266,.103).rotation.x=-.508
      ball(root,0xffebcf,-.13,.125,-.097,.098,.212,.107).rotation.x=-.49
    }else if(id==='rabbit'){
      for(let i=0;i<7;i++)ball(root,i%2?0xffead9:0xfff7ed,-.104+.079*cos(i),.079*sin(i),-.056,.149)
    }else{
      const colors={panda:0xfff1db,koala:0x8d96a7,hamster:0xfcb7a5}
      ball(root,colors[id],-.047,.043,-.048,id==='panda'?.154:.087)
    }
    const tailShade=shade(seat,0,0,0,.01,.01,0)
    tailShade.visible=false
    return {tailShade,moveTail(weight,trail,t,back,typing=0,sip=0){
      root.rotation.z=(.137+.105*typing+.11*weight)*sin(t*(id==='deer'?9.5:4.4)+sip*tau)
      root.rotation.x=.27*weight+.177*cos(t*3.6+weight)
    }}
  }
  const path=paths[id],rest=path.map(([x,y,z])=>V(x,y,z))
  const spline=new T.CatmullRomCurve3(rest.map(p=>p.clone()))
  const steps=68,sides=22,coords=[],uv=[],indices=[]
  const radii=new T.CatmullRomCurve3(path.map(([,,,r],i)=>V(r,i,0)))
  for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
    const a=i/steps,r=radii.getPoint(a).x
    const k=i*sides+j,b=i*sides+(j+1)%sides
    if(i<steps)indices.push(k,b,k+sides,b,b+sides,k+sides)
    coords.push([r*cos(tau*j/sides),r*sin(tau*j/sides)])
    uv.push(Math.abs(2*j/sides-1),1-a)
  }
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(coords.length*3),3)
  geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices)
  const tail=mesh(pelvis,geo,material(0xffffff,{map:markings(id),roughness:1}),0,0,0)
  pile(desk,tail,id,sides)
  const shiba=id==='shiba'
  const tailShade=shade(seat,-1.29,.009,-1.17,1.5,2.49,.38)
  if(shiba)tailShade.visible=false
  const n=rest.length-1,segment=rest.map((p,i)=>i?p.distanceTo(rest[i-1]):0)
  const frames=tailFrames(spline,steps),v=V()
  function moveTail(weight,trail,t,back=false,typing=0,sip=0,phaseTime=t,flick=0){
    const rate={calico:3.8,shiba:8.4,fox:2.5,otter:3.2}[id]
    for(let i=1;i<=n;i++){
      const a=i/n,p=spline.points[i],phase=t*rate-3*a+sip*2*tau,tip=ease(.54,1,a)
      const floor=-pelvis.position.y+path[i][3]+.018
      p.copy(rest[i])
      p.x+=tip*(shiba?.057+.061*typing:.117+.133*typing)*sin(phase)
      p.y+=tip*(.075+.071*typing)*cos(phase)
      p.x+=tip*.169*flick
      p.z+=tip*.102*flick
      if(shiba){
        p.x+=.066*a*sin(phase)-.124*weight*a
        p.y+=weight*.358*a
        p.lerp(V(rest[i].x*.61,rest[i].y+.29,rest[i].z-.237),trail)
      }else if(weight){
        const along=lerp(1.64*ease(.28,1,a),id==='otter'?2.42:2.84,trail)
        p.lerp(V(lerp(-.33-1.32*sin(a*1.74),-.32-.279*sin(PI*a),trail)+.129*a*cos(phase),
          (.123+path[i][3]*.85)+.507*(1-a)+tip*(.648+.153*sin(phase)+(back?.099:0)),
          -.293-lerp(along,a*along,trail)),weight)
        // 长尾在急停和翻身时顺势挑起，先绕过椅背，再把末段收向身侧。
        if(id!=='otter'){
          const curl=ease(.482,1,a)*trail*weight
          p.z+=1.042*curl*curl
          p.y+=.636*curl
          p.x+=.395*curl
        }
      }
      p.y=clear(floor,p.y)
    }
    // 逐节校长度，尾端方向随动，保持与地面的间隙。
    // 先从尾尖向根部取每段的原始方向，再正向连接，避免长尾在伸直时折回。
    for(let i=n;i>0;i--)spline.points[i].sub(spline.points[i-1]).setLength(segment[i])
    for(let i=1;i<=n;i++){
      const p=spline.points[i],base=spline.points[i-1]
      p.add(base)
      p.y=clear(-pelvis.position.y+path[i][3]+.015,p.y)
    }
    spline.updateArcLengths()
    frames.update()
    for(let i=0;i<=steps;i++){
      const center=frames.points[i]
      for(let j=0;j<sides;j++){
        const k=i*sides+j,[r,b]=coords[k]
        v.copy(center).addScaledVector(frames.normals[i],r).addScaledVector(frames.binormals[i],b)
        pos.setXYZ(k,v.x,clear(.008-pelvis.position.y,v.y),v.z)
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals();geo.computeBoundingSphere()
  }
  return {tailShade,moveTail,tail}
}
