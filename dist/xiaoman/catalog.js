// 名字和品种分开，自定义名字在切换搭档时仍然保留。
export const animals = {
  xiaoman: ['Bellora','Bellora','浣熊','Raccoon','伸展','Stretch'],
  calico: ['杏子','Apricot','三花猫','Calico cat','舔爪洗脸','Wash whiskers'],
  shiba: ['麦麦','Wheat','柴犬','Shiba Inu','歪头讨摸','Ask for a pat'],
  rabbit: ['团子','Dango','大白兔','White rabbit','竖耳洗脸','Perk up and groom'],
  panda: ['竹宝','Bamboo','大熊猫','Giant panda','咔嚓嚼竹','Crunch bamboo'],
  fox: ['枫糖','Maple','赤狐','Red fox','回头寻尾','Chase tail'],
  koala: ['桉桉','Gumdrop','考拉','Koala','闻桉树叶','Sniff eucalyptus'],
  otter: ['泡泡','Bubbles','小爪水獭','Small-clawed otter','抛接卵石','Juggle a pebble'],
  hamster: ['米粒','Millet','金丝熊','Syrian hamster','捧籽鼓腮','Nibble a seed'],
  deer: ['呦呦','Yoyo','梅花鹿','Sika deer','侧耳听风','Listen to the wind'],
  penguin: ['阿冰','Frost','帝企鹅幼崽','Emperor chick','拍翅平衡','Balance on ice']
}

export const instincts = {
  calico:['追视扩瞳','Focus and dilate'],shiba:['嗅闻喘气','Sniff and pant'],
  rabbit:['抽鼻探听','Nose twitch'],panda:['眯眼慢嚼','Slow chew'],
  fox:['双耳寻声','Track a sound'],koala:['打盹惊醒','Nod off'],
  otter:['探头张须','Fan whiskers'],hamster:['左右藏粮','Fill cheek pouches'],
  deer:['抬头警觉','Alert ears'],penguin:['仰头轻鸣','Chirp']
}

export const suites = {
  classic: ['原木小屋','Classic','原木桌与雏菊杯','Wood and daisy mug','橙色软垫转椅','Tangerine swivel','林间小屋飘起炊烟，飞鸟掠过流云','Chimney smoke, birds and drifting clouds'],
  garden: ['春日花房','Greenhouse','花苞随饮水进度绽放','Blooms with your cup goal','花瓣靠背随落座舒展','Petals open as you sit','小蜜蜂在花间采蜜','Bumblebee visiting the flowers'],
  lagoon: ['深海探测','Lagoon','潮位计跟随杯中水位','Tide tracks cup level','贝壳靠背随呼吸起伏','Breathing shell back','小丑鱼在珊瑚间游动','Clownfish and coral'],
  orbit: ['星轨实验室','Orbit','灯带显示本轮在座进度','Lights track this interval','离座时收起卫星翼','Wings fold when away','主屏卫星绕行，副屏火箭升空','Orbiting moon and rocket in flight'],
  vinyl: ['落日唱片行','Vinyl','在座时唱片旋转','Record spins as you work','节拍灯响应敲键','Lights react to typing','海边落日下，黑胶转动，音符飘起','Spinning vinyl and notes at sunset']
}

export function appearance(value) {
  const known=(list,id)=>typeof id==='string'&&Object.hasOwn(list,id)
  const piece=key=>known(suites,value?.[key])?value[key]:'classic'
  return {
    pet:known(animals,value?.pet)?value.pet:'xiaoman',
    table: piece('table'), chair: piece('chair'), computer: piece('computer')
  }
}

export function petName(settings,lang) {
  return settings.petName || animals[appearance(settings.appearance).pet][lang === 'en' ? 1 : 0]
}

export function portrait(pet) {
  return pet === 'xiaoman' ? 'xiaoman.svg' : 'portraits/' + pet + '.webp'
}
