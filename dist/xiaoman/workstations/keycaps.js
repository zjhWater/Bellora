import * as T from '../../vendor/three.module.js'

const labels=[
  ['→','↓','←','␣','','','','Alt','⇧','Ctrl'],
  ['#','↑','⇥','M','N','B','V','C','X','Z'],
  ['↵','L','K','J','H','G','F','D','S','A'],
  ['P ⌫','O','I','U','Y','T','R','E','W','Q']
]

// 全部键帽共用一张字标图，按压时只改对应四个顶点的高度。
export function keycaps(kit,board,colors){
  const [,,,hotKey,spaceKey,modifier,keyColor]=colors
  const canvas=document.createElement('canvas')
  canvas.width=1440;canvas.height=384
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center';ctx.textBaseline='middle'
  const verts=[],indices=[],uv=[],buttons=[],caps=[]
  for(let i=0;i<40;i++){
    if(i>3&&i<7){buttons.push(buttons[3]);continue}
    const row=Math.floor(i/10),col=i%10,wide=i===3
    const x=wide?0:(col-4.5)*.143,z=(row-1.5)*.096
    const width=(wide?4:1)*.143-.012,label=labels[row][col]
    const color=i===20||i===30?hotKey:wide?spaceKey:i<=12?modifier:keyColor
    const key=kit.box(board,color,x,.08,z,width,.06,.085,.014)
    key.userData.rest=key.material
    buttons.push(key)
    caps.push(key)
    ctx.font='bold '+(label.length>1?47:66)+'px "Segoe UI Symbol",Arial'
    ctx.fillStyle=key.material.color.g<.32?'#fff7da':'#284443'
    ctx.fillText(label,(col+(wide?2:.5))*144,row*96+47)
    const k=verts.length/3
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      verts.push(x+(.5-a)*(width-.015),.111,z+(b-.5)*.071)
      uv.push((col+a*(wide?4:1))/10,1-(row+1-b)/4)
    }
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const g=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',pos)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  const ink=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  kit.mesh(board,g,ink,0,0,0,false).raycast=()=>{}
  function updateLabels(){
    let dirty=false
    for(let i=0;i<caps.length;i++){
      const h=Math.fround(caps[i].position.y+.0312)
      if(pos.getY(4*i)===h)continue
      for(let j=0;j<4;j++)pos.setY(4*i+j,h)
      dirty=true
    }
    if(dirty)pos.needsUpdate=true
  }
  return {buttons,updateLabels}
}
