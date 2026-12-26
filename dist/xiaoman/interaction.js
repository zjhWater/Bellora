import * as T from '../vendor/three.module.js'

export function createPicker(desk,canvas) {
  const { world, chair, pelvis, monitor, powerKey, cam, mug } = desk

  const ray=new T.Raycaster()
  function pick(x,y){
   const rect=canvas.getBoundingClientRect()
   ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},cam)
   for(const hit of ray.intersectObject(world,true)){
     if(hit.object.material.transparent && hit.object.parent!==mug)continue
     for(let o=hit.object;o;o=o.parent){
       if(!o.visible)break
       if(o===mug)return 'cup'
       if(o===monitor||o===powerKey)return 'pc'
       if(o===pelvis&&pelvis.visible)return 'pet'
       if(o===chair)return 'chair'
     }
   }
   return null
  }

  return { pick }
}

// 只在布局或坐姿切换后采样一次透明度，给呼吸、打字和尾尖留出两格余量。
// 大幅移动、弹卡、预览缩放时暂时恢复矩形，避免裁掉动作或操作按钮。
export function createRegion(canvas) {
  const sample = document.createElement('canvas')
  sample.width = 48
  sample.height = 36
  const ctx = sample.getContext('2d', { willReadFrequently: true })
  let previous = ''
  return function update(layout) {
    if (layout === previous) return
    previous = layout
    const rects = []
    const add = (l,t,r,b) => rects.push([l,t,r,b].map(v => Math.round(v * devicePixelRatio)))
    if (layout) {
      const { width, height } = sample
      const bounds = canvas.getBoundingClientRect()
      const dx = bounds.width / width, dy = bounds.height / height
      ctx.clearRect(0,0,width,height)
      ctx.drawImage(canvas,0,0,width,height)
      const data = ctx.getImageData(0,0,width,height).data
      for (let y = 0; y < height; y++) {
        let start = -1
        for (let x = 0; x <= width; x++) {
          if (x < width && data[4 * (y * width + x) + 3]) {
            if (start < 0) start = x
          } else if (start >= 0) {
            add(bounds.left + (start-2)*dx, bounds.top + (y-2)*dy,
              bounds.left + (x+2)*dx, bounds.top + (y+3)*dy)
            start = -1
          }
        }
      }
      if (!rects.length || rects.length > 250) rects.length = 0
    }
    window.__TAURI__.core.invoke('widget_region', { rects }).catch(console.error)
  }
}
