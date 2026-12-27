import * as T from '../../vendor/three.module.js'
import { clamp } from '../math.js'
const {PI,abs,cos,sin,sqrt,min,max,acos}=Math

// 杯底只剩一小口水时，水面会切过杯底。按圆截面上的液柱体积反求水面位置。
function surfaceHeight(depth,tilt){
  if(depth>=tilt)return min(depth,.451-tilt)
  let low=-1,high=1
  for(let i=0;i<15;i++){
    const u=(low+high)*.5,v=sqrt(1-u*u)
    const volume=tilt*(u*(acos(-u)+u*v)+2*v*v*v/3)/PI
    if(volume<depth)low=u
    else high=u
  }
  return tilt*(low+high)*.5
}

export function fillGlass(mug,kit){
  const {mesh,material,profile}=kit
  const glass=material(0xd3f4fc,{roughness:.145,transparent:true,opacity:.173,depthWrite:false})
  // 杯边的斜入射反射比正视杯壁时亮，转动视角时高光沿着杯壁移动。
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=1.0-abs(dot(normal,normalize(vViewPosition)));
      float shine=pow(max(0.,dot(normal,normalize(vec3(-.83,.12,.55)))),96.);
      diffuseColor.a+=.52*rim*rim+.38*shine;
      outgoingLight+=vec3(.71,.91,1.)*(.37*rim+shine);
      #include <opaque_fragment>`)
  }
  const shell=profile(mug,glass,[[0,-.283],[.154,-.283],[.201,-.27],[.225,-.229],[.235,.237],
    [.23,.265],[.213,.266],[.205,.23],[.195,-.218],[0,-.218]])
  shell.castShadow=false
  shell.renderOrder=3
  const n=72,stride=n+1,center=4*stride
  const g=new T.BufferGeometry(),tri=[]
  const pos=new T.BufferAttribute(new Float32Array((center+2)*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new Float32Array(pos.array.length)
  for(let i=0;i<=n;i++){
    for(const [k,c] of [.527,.899,1.52,1.04].entries())tint.fill(c,(k*stride+i)*3,(k*stride+i+1)*3)
    if(i===n)continue
    for(let k=0;k<3;k++){
      const a=k*stride+i,b=a+stride
      tri.push(a,a+1,b,b,a+1,b+1)
    }
    tri.push(center,3*stride+i,3*stride+i+1,center+1,i+1,i)
  }
  // 少量水倾斜时，圆弧两端在杯底相交成弦。补齐弦到扇心间的水面和底面。
  tri.push(center,3*stride+n,3*stride,center+1,0,n)
  tint.fill(1.197,center*3)
  tint.fill(.7,(center+1)*3)
  g.setAttribute('position',pos)
  g.setAttribute('color',new T.BufferAttribute(tint,3))
  g.setIndex(tri)
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.222,0),.33)
  const water=mesh(mug,g,material(0xffffff,{roughness:.234,vertexColors:true,transparent:true,opacity:.87,
    toneMapped:false,depthWrite:false,side:T.DoubleSide}),0,-.216,0,false)
  water.renderOrder=2
  let previousLevel=-1,angle=0
  function fill(level){
    level=clamp(level)
    if(level===previousLevel&&angle===mug.rotation.x)return
    previousLevel=level
    angle=mug.rotation.x
    water.visible=level>0
    if(!water.visible)return
    const slope=Math.tan(angle),radius=.194,tilt=radius*abs(slope)
    const height=surfaceHeight(.396*level,tilt)
    const span=height<tilt?acos(-height/tilt):PI
    const sign=slope<0?-1:1
    const mid=sign*radius*(1+cos(span))/2
    pos.setXYZ(center,0,height+mid*slope,mid)
    pos.setXYZ(center+1,0,0,mid)
    for(let i=0;i<=n;i++){
      const a=(2*i/n-1)*span
      const x=sign*radius*sin(a),z=sign*radius*cos(a)
      const y=max(0,height+z*slope)
      const inset=.056*clamp(y/.007)
      const dx=inset*x,dz=inset*(z-mid)
      pos.setXYZ(i,x,0,z)
      pos.setXYZ(i+stride,x,max(0,y-.009),z)
      pos.setXYZ(i+2*stride,x,y+min(.004,y*.27),z)
      pos.setXYZ(i+3*stride,x-dx,max(0,y-dz*slope),z-dz)
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
  }
  return {water,fill}
}
