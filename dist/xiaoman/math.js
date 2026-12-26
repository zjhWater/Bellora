import * as T from '../vendor/three.module.js'
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Y=V(0,1,0)
const tau=Math.PI*2
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t
function ease(a,b,t){const x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
function sweep(t,a,b){
 const x=clamp((t-a)/(b-a))
 return x*x*x*(10+x*(-15+6*x))
}
export { V, Y, tau, clamp, lerp, ease, sweep }
