import * as T from '../../vendor/three.module.js'
import { tau, clamp } from '../math.js'
import { texture } from './fur.js'

// 以鼻侧为 -1、眼尾为 1。上下眼睑分别塑形，闭眼时沿各自的笑弧收拢。
const designs={
  calico:{
    center:[.448,.012],size:[.231,.213],rim:.017,lash:1,
    edge:(u,a)=>[.143*u+a**1.23,.143*u-.91*a**1.08],closed:u=>.26-.61*u*u+.2*u,
    iris:['#144343','#20a786','#befbc3'],radius:[1.015,1.21],pupil:[.415,.851],shine:'pane'
  },
  shiba:{
    center:[.461,-.018],size:[.185,.159],rim:.015,
    edge:(u,a)=>[.07*u+1.09*a**1.51,.07*u-.367*a+.441*a**3],closed:u=>.31-.79*u*u+.16*u,
    iris:['#321d23','#623326','#e59141'],radius:[1.21,1.23],pupil:[.721,.608],shine:'smile'
  },
  rabbit:{
    center:[.467,-.009],size:[.169,.219],rim:.015,lash:2,
    edge:(u,a)=>[-.18*u+.986*a*(1-.112*u),-.18*u-a*.86],closed:u=>-.16+.45*u*u-.12*u,
    iris:['#552637','#aa4956','#ffac80'],radius:[1,1.15],pupil:[.698,.83],shine:'petal'
  },
  panda:{
    center:[.455,-.048],size:[.151,.16],rim:.014,
    edge:(u,a)=>[-.19*u+.935*a**1.18,-.136*u-.82*a],closed:u=>.34-.68*u*u-.13*u,
    iris:['#1a121a','#683624','#fcbd79'],radius:[1.04,1.11],pupil:[.704,.724],shine:'panda'
  },
  fox:{
    center:[.431,-.05],size:[.235,.172],rim:.024,lash:1,
    edge:(u,a)=>[.29*u+.866*a**1.76,.29*u-.859*a**1.432],closed:u=>.42*u+.14-.63*u*u,
    iris:['#682211','#ed7817','#ffe374'],radius:[.955,1.27],pupil:[.323,.885],shine:'sliver'
  },
  koala:{
    center:[.497,-.039],size:[.162,.133],rim:.019,
    edge:(u,a)=>[-.19*u+.568*a**1.64,-.139*u-.847*a],closed:u=>-.27+.583*u*u,
    iris:['#2a2330','#534259','#957c9c'],radius:[1.06,1.15],pupil:[.731,.853],shine:'sleepy'
  },
  otter:{
    center:[.471,-.009],size:[.136,.139],rim:.009,
    edge:(u,a)=>[a,-a],closed:u=>.33-.649*u*u,
    iris:['#251521','#4b2520','#9e5130'],radius:[1.11,1.13],pupil:[.912,.843],shine:'dot'
  },
  hamster:{
    center:[.504,.018],size:[.186,.182],rim:.011,
    edge:(u,a)=>[a*1.071,-a*.81],closed:u=>.42-.73*u*u,
    iris:['#3b1a28','#7f304a','#f78e78'],radius:[1.14,1.24],pupil:[.848,.88],shine:'star'
  },
  deer:{
    center:[.443,-.053],size:[.208,.219],rim:.02,lash:3,
    edge:(u,a)=>[.094*u+a**1.079*(1.024+.113*u),.101*u-.906*a],closed:u=>-.25+.413*u*u+.26*u,
    iris:['#30231a','#8a4a23','#ffd789'],radius:[1.079,1.112],pupil:[.779,.571],shine:'fawn'
  },
  penguin:{
    center:[.405,-.031],size:[.119,.184],rim:.009,
    edge:(u,a)=>[.07*u+1.022*a,.07*u-a*.973],closed:u=>.245-.578*u*u+.105*u,
    iris:['#18253d','#203452','#4b94b2'],radius:[1.1,1.2],pupil:[.866,.984],shine:'ice'
  }
}

function lens(d,s){
  return texture(512,512,ctx=>{
    ctx.translate(256,256);ctx.scale(190,-190)
    const oval=(color,x,y,w,h,angle=0)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,tau);ctx.fill()
    }
    const [rx,ry]=d.radius,[w,h]=d.pupil
    const [dark,tone,bright]=d.iris
    const pearl='#fffdf1'
    ctx.fillStyle='#fff0ce';ctx.fillRect(-2,-2,4,4)
    const g=ctx.createLinearGradient(0,.71,0,-.91)
    for(const [p,c] of [[0,'#161222'],[.44,dark],[.71,tone],[.942,bright],[1,tone]])g.addColorStop(p,c)
    const variable=d.shine==='pane'||d.shine==='sliver'
    const x=-.019,y=d.shine==='sleepy'?-.248:d.shine==='smile'?.324:.059
    oval(dark,x,y,rx+.026,ry+.021)
    oval(g,x,y,rx,ry)
    // 瞳孔外围的放射纹、虹膜隐窝和角膜缘。镜面反光由光照和视角单独计算。
    ctx.save()
    ctx.clip()
    if(variable){
      const depth=ctx.createRadialGradient(0,0,.025,0,0,1)
      depth.addColorStop(0,dark);depth.addColorStop(.49,tone+'a1');depth.addColorStop(.97,tone+'00')
      oval(depth,0,0,1,1)
    }
    for(let i=0;i<520;i++){
      const a=i*tau/520+.004*Math.sin(i*11),r=.802+.096*Math.cos(i*7)-(variable?.291*(i%2):0)
      const c=Math.cos(a),b=Math.sin(a)
      const tone=i%3===1?'#ffdc914f':i%3?'#260e194a':'#fff0cc2b'
      oval(tone,x+rx*r*c,y+ry*r*b,.158+.094*Math.cos(i),.0038+.003*Math.sin(5*i),a)
    }
    ctx.translate(x,y)
    ctx.scale(rx,ry)
    const ring=ctx.createRadialGradient(0,0,.455,0,0,1)
    ring.addColorStop(0,variable?'#14071845':'#140718bb');ring.addColorStop(.46,'#16091b00')
    ring.addColorStop(.73,'#2d100c20');ring.addColorStop(1,'#180e1beb')
    oval(ring,0,0,1,1)
    ctx.restore()
    const pupil=ctx.createLinearGradient(0,.45,0,-.49)
    pupil.addColorStop(0,'#251725');pupil.addColorStop(.69,'#0e0a16');pupil.addColorStop(1,'#251021')
    if(!variable)oval(pupil,x,y+.077,w,h)
    ctx.scale(s,1)
    const sky=ctx.createLinearGradient(0,.955,0,-.43)
    sky.addColorStop(0,'#a6d5ff56');sky.addColorStop(.57,'#5975a414');sky.addColorStop(1,'#d9edff00')
    oval(sky,0,.15,.99,.974)
    ctx.globalAlpha=.79
    switch(d.shine){
      case 'smile':oval(pearl,-.231,.431,.138,.157);break
      case 'petal':
        oval('#ffccb3',.041,-.656,.346,.066,.244)
        oval(pearl,-.317,.35,.202,.173,-.218)
        oval(pearl,.293,-.235,.09,.082)
        break
      case 'panda':
        oval(pearl,-.249,.312,.204,.216)
        oval('#ffecb5',.308,-.193,.095,.089)
        break
      case 'dot':oval(pearl,-.312,.25,.219,.226);break
      case 'sleepy':oval('#eff4fe',-.247,-.296,.138,.113);break
      case 'star':
        ctx.fillStyle=pearl
        ctx.fill(new Path2D('M-.36 .78 Q-.32 .43 0 .41 Q-.32 .36 -.36 .052 Q-.418 .344 -.73 .41 Q-.39 .44 -.36 .78'))
        oval(pearl,.258,.472,.122,.122)
        oval('#ffd9bb',.429,-.348,.074,.068)
        break
      case 'fawn':
        oval(pearl,-.31,.354,.234,.18,.434)
        oval(pearl,.326,.291,.083,.098)
        oval('#ffedc9',-.05,-.648,.246,.038,.279)
        break
      case 'ice':
        oval(pearl,-.225,.357,.261,.198,-.409)
        oval('#9bd7ee',.218,-.65,.196,.062,.46)
    }
  })
}

// 虹膜保持原始宽高，眼皮遮挡时只露出两条睑缘之间的区域。
// 角膜反射随视线移动，柔光窗在世界坐标中固定。
function cornea(shader){
  shader.uniforms.pupil={value:this.userData.pupil}
  shader.fragmentShader='uniform vec3 pupil;\n'+shader.fragmentShader
  shader.vertexShader='attribute vec2 closedUv;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vMapUv=(mapTransform * vec3(mix(uv,closedUv,morphTargetInfluences[0]),1.)).xy;
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(pupil.x>0.){
      vec2 xy=(vMapUv-.5)*(256./95.);
      vec2 p=(xy-vec2(-.019,.046))/pupil.xy;
      float r=length(p);
      float aa=max(.009,fwidth(r)*.74);
      vec3 pupilInk=mix(vec3(.004,.002,.009),vec3(.026,.017,.041),smoothstep(-.24,.97,xy.y));
      diffuseColor.rgb=mix(pupilInk,diffuseColor.rgb,smoothstep(1.-aa,1.+aa,r));
      xy.x*=pupil.z;
      bool cat=pupil.y>.89;
      vec2 glint=cat?vec2(.17,.131):vec2(.204,.073);
      vec2 gleamAt=cat?vec2(-.292,.382):vec2(-.21,.204);
      float sparkle=1.-smoothstep(.91,1.09,length((xy-gleamAt)/glint));
      sparkle+=.77*(1.-smoothstep(.046,.086,length(xy-vec2(.356,-.326))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.974,.856),sparkle);
    }
    vec3 incident=normalize(vViewPosition);
    vec3 ray=inverseTransformDirection(reflect(-incident,normal),viewMatrix);
    float fresnel=pow(1.-max(0.,dot(normal,incident)),3.);
    vec2 spot=ray.xy-vec2(-.41,.56);
    vec2 edge=smoothstep(vec2(.133,.19),vec2(.19,.256),abs(spot));
    float pane=(1.-edge.x)*(1.-edge.y)*smoothstep(.22,.47,ray.z);
    pane*=.72+.28*smoothstep(.0,.018,abs(spot.x+.022));
    float gleam=pow(max(0.,dot(ray,normalize(vec3(.52,.17,.78)))),187.);
    float sky=smoothstep(.12,.93,ray.y);
    outgoingLight=mix(diffuseColor.rgb,outgoingLight,.34)
      +vec3(.46,.67,.91)*(.102*sky+.26*fresnel+.47*gleam)
      +vec3(1.,.974,.84)*.427*pane;
    #include <opaque_fragment>
  `)
}

// 曲面镜片随头骨弯曲，眼角和睫毛根部贴在毛皮表面。
export function createEyes(desk,head,id,front) {
  const {mesh,group}=desk
  const eyes=[],lids=[],lenses=[],d=designs[id]
  const [x,y]=d.center,[w,h]=d.size,origin=front(x,y)
  const ink=new T.MeshBasicMaterial({color:0x291824,side:T.DoubleSide})
  for(const s of [-1,1]){
    const anchor=group(head,x*s,y,origin)
    anchor.scale.x=s
    const eye=group(anchor),lid=group(anchor)
    eyes.push(eye);lids.push(lid);lid.visible=false
    const outline=u=>d.edge(u,Math.sqrt(Math.max(0,1-u*u)))
    function surface(o,mat,coords,rows,lash=false){
      const pos=[],uv=[],idx=[],closed=[],closedUv=[]
      for(let i=0;i<=40;i++){
        const u=-Math.cos(Math.PI*i/40)
        for(let j=0;j<=rows;j++){
          const [px,py,z]=coords(u,j/rows)
          pos.push(px,py,front(x+px,y+py)-origin+z)
          uv.push(.5+px/w*95/256,.5+py/h*95/256)
          if(o===eye){
            const fx=.91*(lash?w*.86:px),fy=h*d.closed(Math.min(1,px/w))+(mat.map||lash?0:(j/rows-.5)*.028)
            closed.push(fx,fy,front(x+fx,y+fy)-origin+(mat.map?.012:.019))
            closedUv.push(.5+fx/w*95/256,.5+fy/h*95/256)
          }
          const k=i*(rows+1)+j
          if(i<40&&j<rows)idx.push(k,k+rows+1,k+1,k+1,k+rows+1,k+rows+2)
        }
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(idx);g.computeVertexNormals()
      if(closed.length){
        g.morphAttributes.position=[new T.Float32BufferAttribute(closed,3)]
        if(mat.map)g.setAttribute('closedUv',new T.Float32BufferAttribute(closedUv,2))
      }
      mesh(o,g,mat,0,0,0).castShadow=false
    }
    const glass=new T.MeshStandardMaterial({map:lens(d,s),roughness:.29,toneMapped:false})
    const pupil=new T.Vector3(0,0,s)
    glass.userData.pupil=pupil
    glass.onBeforeCompile=cornea
    lenses.push({s,map:glass.map,pupil})
    surface(eye,glass,(u,t)=>{
      const [high,low]=outline(u)
      return [w*u,h*(low+(high-low)*t),.014+.069*(1-u*u)*4*t*(1-t)]
    },18)
    // 眼角的内衬跨接上下睑，侧脸和半闭眼也不露底色。
    surface(eye,ink,(u,t)=>{
      const [high,low]=outline(u)
      return [(w+.009)*u,h*(low+(high-low)*t)+(t-.5)*.011,.01]
    },6)
    for(const side of [0,1]){
      surface(eye,ink,(u,t)=>{
        const r=(t-.39)*d.rim*(side?-.67:1.42)
        return [w*u+Math.abs(r)*u,h*outline(u)[side]+r,.019]
      },1)
    }
    if(id==='panda')surface(lid,desk.material(0x89574b),(u,t)=>[w*.91*u,h*d.closed(u)+(t-.42)*.072*Math.sqrt(1-u*u),.012],1)
    surface(lid,ink,(u,t)=>[w*.91*u,h*d.closed(u)+(t-.5)*.056*Math.sqrt(1-u*u),.016],1)
    for(let k=0;k<d.lash;k++){
      const start=.93-.131*k,height=outline(start)[0]
      surface(eye,ink,(u,t)=>{
        const q=(u+1)/2
        return [w*start+.081*q,h*height+(.077+.012*k)*q*q+(t-.5)*.049*(1-q),.021]
      },1,true)
    }
  }
  // 眼睑保持贴合脸颊，只有虹膜在眼眶内追视目标。两侧镜片的纹理方向相反。
  function gaze(x,y,dilation=0){
    const range=id==='shiba'||id==='koala'?.023:id==='fox'||id==='calico'?.046:.036
    for(const {s,map,pupil} of lenses){
      map.offset.set(-s*x*range,-y*range*.76)
      if(id==='calico')pupil.set(.101+.801*dilation,.943+.061*dilation,s)
      if(id==='fox')pupil.set(.205+.394*dilation,.852+.026*dilation,s)
    }
  }
  function blink(i,openness){
    const eye=eyes[i],amount=clamp((1-openness)/.946)
    eye.scale.y=1
    for(const part of eye.children)part.morphTargetInfluences[0]=amount
    lids[i].visible=amount>.963
    eye.visible=!lids[i].visible
  }
  return {eyes,lids,gaze,blink}
}
