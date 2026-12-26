import { V, ease, tau } from '../math.js'

// 道具只跟随手腕，伸手和收回都使用同一套定长骨架。
export function createIdle(desk, model) {
  const { group, cyl, box, body, hip, palmShadows } = desk
  const { head, eyes, nearArm, farArm, reach } = model
  const pen = group(nearArm.wrist, 0, -.14, .06)
  cyl(pen, 0xffb345, 0, 0, 0, .034, .034, .59)
  cyl(pen, 0x354562, 0, .30, 0, .009, .034, .086)
  const phone = group(nearArm.wrist, 0, -.16, .06)
  box(phone, 0x2b4148, 0, 0, 0, .32, .54, .052, .025)
  box(phone, 0x83d7c5, 0, 0, -.026, .27, .46, .012, .005)
  pen.visible = phone.visible = false

  function pose(right, left, action, age, slump) {
    const weight = action ? ease(0, .55, age) * (1 - ease(1.82, 2.55, age)) : 0
    const stretch = action === 'stretch' ? weight : 0
    const rub = action === 'rub' ? weight : 0
    const glance = action === 'phone' ? weight : 0
    pen.visible = action === 'pen' && weight > .15
    phone.visible = glance > .15
    if (pen.visible) pen.rotation.z = age * tau * 1.4
    if (phone.visible) phone.rotation.set(.65, 1.35, .1)
    hip.rotation.x -= .31 * stretch
    head.rotation.x += .055 * slump + .18 * glance + .23 * rub - .18 * stretch
    head.rotation.y -= weight * .18
    if (rub) for (const eye of eyes) eye.scale.y *= 1 - .94 * rub
    for (const [index, arm] of [nearArm, farArm].entries()) {
      const target = index ? left : right
      const blend = index ? stretch : weight
      if (blend) {
        const local = stretch ? V(arm.side * 1.09, 1.72, .19)
          : rub ? V(-.69, 1.65 + .05 * Math.sin(12 * age), .47)
          : V(-.76, 1.38 + .035 * Math.sin(5 * age), .55)
        target.lerp(body.localToWorld(local), blend)
        palmShadows[index].material.opacity *= 1 - blend
      }
      reach(arm, target)
    }
  }
  return { pose, hide() { pen.visible = phone.visible = false } }
}
