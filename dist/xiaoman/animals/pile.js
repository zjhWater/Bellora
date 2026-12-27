import * as T from '../../vendor/three.module.js'
import { ease } from '../math.js'

// 爪背与尾巴按环建模。绒毛只存表面坐标和局部偏移，弯爪、摆尾时随同一张网格变形。
const surface=`
uniform sampler2D skinGrid;
uniform float floorY;
vec3 cell(ivec2 ij, int field){
  int cols=textureSize(skinGrid,0).x/2;
  return texelFetch(skinGrid,ivec2(2*(ij.x%cols)+field,ij.y),0).xyz;
}
vec3 rowAt(ivec2 ij, float f, int field){
  return mix(cell(ij,field),cell(ij+ivec2(1,0),field),f);
}
`
const basis=`
  ivec2 ij=ivec2(position.xy);
  vec2 uvCell=fract(position.xy);
  vec3 a=rowAt(ij,uvCell.x,0);
  vec3 b=rowAt(ij+ivec2(0,1),uvCell.x,0);
  vec3 root=mix(a,b,uvCell.y);
  vec3 objectNormal=normalize(mix(rowAt(ij,uvCell.x,1),rowAt(ij+ivec2(0,1),uvCell.x,1),uvCell.y));
  vec3 across=normalize(cross(b-a,objectNormal));
  vec3 along=cross(objectNormal,across);
  vec3 tuft=root+objectNormal*normal.x+along*normal.y+across*normal.z;
  tuft.y=max(floorY,tuft.y);
`

export function pile(desk,source,id,sides,paw=false){
  if(!desk.renderer.isWebGLRenderer)return
  const {position,color}=source.geometry.attributes
  const rows=position.count/sides
  const pixels=new Float32Array(position.count*8)
  const grid=new T.DataTexture(pixels,sides*2,rows,T.RGBAFormat,T.FloatType)
  const count=paw?3800:id==='fox'?29400:id==='otter'?13600:22100
  const length=paw?(id==='hamster'?.009:.019):({fox:.116,calico:.065,otter:.047})[id]||.088
  const points=new Float32Array(9*count),offsets=new Float32Array(9*count)
  const colors=new Float32Array(9*count),uv=new Float32Array(6*count)
  let seed=873419
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let k=0;k<count;k++){
    const u=random(),v=paw?.164+.617*random():.036+.947*random()
    const x=u*(paw?sides-1:sides),y=v*(rows-1)
    const scale=paw?ease(.77,.542,v)*(.193+.807*ease(.21,.42,Math.abs(u-.5))):ease(.99,.927,v)
    const size=length*scale*(.55+.68*random()),height=size*(.37+.42*random())
    const bend=size*(random()-.5)*.64,width=(paw?.0019:.0053)*scale*(.64+.83*random())
    const shade=.742+.488*random(),base=Math.floor(y)*sides+Math.round(x)
    for(let i=0;i<3;i++){
      const j=k*3+i
      points[3*j]=x;points[3*j+1]=y
      offsets[3*j]=i===2?height:-size*.071
      offsets[3*j+1]=i===2?size:0
      offsets[3*j+2]=i===2?bend:i===1?width:-width
      const tint=shade*(i===2?1.35:.79)
      for(let c=0;c<3;c++)colors[3*j+c]=tint*(color?color.array[3*base+c]:1)
      uv[2*j]=Math.abs(2*u-1);uv[2*j+1]=1-v
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data] of Object.entries({position:points,normal:offsets,color:colors,uv})){
    g.setAttribute(name,new T.BufferAttribute(data,name==='uv'?2:3))
  }
  const mat=desk.material(0xffffff,{vertexColors:true,map:source.material.map,roughness:.97,side:T.DoubleSide})
  const floor={value:-10}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.floorY=floor
    shader.uniforms.skinGrid={value:grid}
    shader.vertexShader=surface+shader.vertexShader.replace('#include <beginnormal_vertex>',basis)
      .replace('#include <begin_vertex>','vec3 transformed=tuft;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  mat.addEventListener('dispose',()=>grid.dispose())
  const coat=desk.mesh(source,g,mat,0,0,0,false)
  coat.raycast=()=>{}
  coat.frustumCulled=false
  let version=-1
  coat.onBeforeRender=renderer=>{
    if(!paw)floor.value=.003-source.parent.position.y
    const ratio=renderer.domElement.height<450?.32:1
    g.setDrawRange(0,3*Math.floor(count*ratio))
    if(version===position.version)return
    const normal=source.geometry.attributes.normal
    for(let i=0;i<position.count;i++){
      const k=i*8
      pixels[k]=position.getX(i);pixels[k+1]=position.getY(i);pixels[k+2]=position.getZ(i)
      pixels[k+4]=normal.getX(i);pixels[k+5]=normal.getY(i);pixels[k+6]=normal.getZ(i)
    }
    grid.needsUpdate=true
    version=position.version
  }
}
