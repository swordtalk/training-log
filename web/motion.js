'use strict'

// Original joint-based motion illustrations. All drawing stays on the device.
function motionCard(x){
 const art=builtin.find(b=>b.name===(x.motion||x.name))
 if(!art)return `<div class="noArt">${esc(x.part)} · 自建动作</div>`
 return `<button class="demo" data-motion="${art.code}" aria-label="放大查看${art.name}动态示意"><canvas width="420" height="312"></canvas><small>${esc(x.part)}</small><i><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4H9M11 16H16V11M4 4L9 9M16 16L11 11"/></svg></i></button>`
}
const liveArt=new Map()
const study=document.createElement('dialog')
study.id='study'
document.body.append(study)
let motionLoop=0
const lessMotion=matchMedia('(prefers-reduced-motion: reduce)')
const seenArt=new IntersectionObserver(entries=>{
 for(const e of entries){
  if(e.isIntersecting&&e.target.isConnected)liveArt.set(e.target,e.target.dataset.motion)
  else liveArt.delete(e.target)
 }
 if(liveArt.size&&!motionLoop)motionLoop=requestAnimationFrame(animateArt)
})
function releaseMotion(){
 seenArt.disconnect();liveArt.clear()
 document.querySelectorAll('[data-motion]').forEach(node=>seenArt.observe(node))
}
let lastFrame=0
function animateArt(now){
 motionLoop=0
 if(now-lastFrame>48){
  lastFrame=now
  for(const [node,code] of liveArt){
   if(!node.isConnected){liveArt.delete(node);continue}
   if(study.open&&!study.contains(node))continue
   const frozen=node.dataset.still==='1'||(!node.dataset.still&&lessMotion.matches)
   if(frozen&&node.dataset.drawn)continue
   drawAction(node.querySelector('canvas'),builtin.find(x=>x.code===code),now/1000)
   node.dataset.drawn='1'
  }
 }
 if(liveArt.size)motionLoop=requestAnimationFrame(animateArt)
}
document.addEventListener('click',e=>{
 const node=e.target.closest('button.demo')
 if(!node)return
 const x=builtin.find(a=>a.code===node.dataset.motion)
 study.innerHTML=`<div class="between"><h2>${x.name}</h2><button class="x" aria-label="关闭示意">×</button></div>
 <div data-motion="${x.code}"><canvas width="840" height="624"></canvas></div>
 <div class="between"><small>${x.part} · 动作示意，仅供识别</small><button class="pale">${lessMotion.matches?'播放':'暂停'}</button></div>`
 const expanded=study.querySelector('[data-motion]')
 study.querySelector('.x').onclick=()=>study.close()
 study.querySelector('.pale').onclick=function(){
  const play=this.textContent==='播放'
  expanded.dataset.still=play?'0':'1'
  this.textContent=play?'暂停':'播放'
 }
 study.showModal();releaseMotion()
})
study.onclose=()=>{study.innerHTML='';releaseMotion()}

function drawAction(canvas,x,time){
 const c=canvas.getContext('2d'),n=x.name
 c.setTransform(canvas.width/210,0,0,canvas.height/156,0,0)
 c.clearRect(0,0,210,156)
 const tau=Math.PI*2,phase=time*tau/(x.part==='有氧'?1.1:3.1)
 const t=.5-.5*Math.cos(phase),wave=Math.sin(phase)
 const mix=(a,b,f=t)=>a+(b-a)*f
 const add=([a,b],u,v)=>[a+u,b+v]
 const polar=(p,r,angle)=>add(p,r*Math.cos(angle),r*Math.sin(angle))
 const ink='#182f53',steel='#879db7',base='#c1cfdf',skin='#db9371',light='#f1b08c',blue='#3061b7',hot='#ee594a'
 const has=word=>n.includes(word)
 function line(a,b,w,color){
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.stroke()
 }
 function dot(p,r,color){
  c.beginPath();c.arc(...p,r,0,tau);c.fillStyle=color;c.fill()
 }
 function plate(p,r=10){
  dot(p,r,ink);dot(p,r*.68,'#425a79');dot(p,r*.26,'#edf4ff')
 }
 function bar(a,b){
  line(a,b,3,steel)
  for(const p of [a,b]){line(add(p,0,-8),add(p,0,8),6,ink);line(add(p,0,-5),add(p,0,5),2,steel)}
 }
 function bench(a,b){
  for(const p of [a,b]){line(p,[p[0],144],4,steel);line([p[0]-8,144],[p[0]+8,144],4,steel)}
  line(a,b,8,'#516886')
 }
 // Two links solve the elbow/knee against moving hand and foot targets.
 function joint(a,b,bend,len=24){
  const theta=Math.atan2(b[1]-a[1],b[0]-a[0])
  const r=Math.hypot(a[0]-b[0],a[1]-b[1])/2
  return polar([(a[0]+b[0])/2,(a[1]+b[1])/2],bend*Math.sqrt(Math.max(0,len*len-r*r)),theta+Math.PI/2)
 }
 c.beginPath();c.ellipse(105,146,73,5,0,0,tau);c.fillStyle='#dbe4f0';c.fill()
 line([25,144],[185,144],1,base)
 let hip=[104,81],angle=-Math.PI/2,front=false,foot=[104,139],knee,feet=1
 const presses=has('卧推'),push=has('俯卧撑'),incline=has('上斜')
 if(presses){
  bench([57,incline?74:101],[123,101])
  hip=[111,88];angle=incline?-2.61:-Math.PI
  foot=[147,139];knee=[143,101];feet=1
 }else if(push||n==='平板支撑'){
  const d=push?t:.5+.04*wave
  hip=[104,77+24*d];angle=-2.64-.31*d;foot=[176,138];feet=-1
  knee=[140,108+13*d]
 }else if(['器械推胸','蝴蝶机夹胸','坐姿划船','高位下拉','腿举','腿屈伸','哑铃推肩'].includes(n)){
  front=n==='蝴蝶机夹胸'||n==='高位下拉'||n==='哑铃推肩'
  hip=[front?105:84,96]
  bench([hip[0]-13,108],[hip[0]+21,108])
  if(n==='器械推胸'||n==='腿举')line([64,55],[70,106],9,steel)
  if(n==='腿举'){angle=-2.0;foot=[130+30*t,63];knee=joint(hip,foot,-1,42);line([foot[0]-4,48],[foot[0]+12,79],7,ink);line([90,124],[178,46],3,steel)}
  else if(n==='腿屈伸'){knee=[121,99];foot=polar(knee,37,1.46-1.5*t);line(knee,foot,5,base)}
  else if(!front){knee=[119,99];foot=[122,139]}
 }else if(n==='引体向上'||n==='悬垂举腿'){
  hip=[105,n==='引体向上'?94-32*t:93]
  front=n==='引体向上'
  line([55,12],[156,12],6,steel)
  if(!front){foot=polar(hip,47,1.52-1.83*t);knee=polar(hip,23,1.52-1.83*t)}
 }else if(has('深蹲')||has('分腿蹲')){
  hip=[105-20*t,81+30*t];angle=-1.54+.47*t
  foot=[109,139];knee=joint(hip,foot,-1,30)
  if(has('分腿'))bench([36,108],[66,108])
 }else if(has('硬拉')||has('哑铃划船')||has('杠铃划船')||has('俯身')){
  const d=has('硬拉')?1-t:1
  hip=[103-14*d,81+(n==='硬拉'?15:4)*d];angle=-1.51+d*(n==='哑铃划船'?1.31:1.08)
  foot=[104,139];knee=joint(hip,foot,-1,30)
  if(n==='哑铃划船')bench([78,106],[159,106])
 }else if(n==='腿弯举'){
  hip=[105,99];angle=-Math.PI;bench([45,112],[132,112])
  knee=[136,101];foot=polar(knee,34,.98-2.25*t)
 }else if(n==='提踵'){
  hip=[104,81-9*t];foot=[104,139-9*t]
 }else if(n==='臀推'||n==='臀桥'){
  const raised=n==='臀推'
  if(raised)bench([32,98],[70,98])
  hip=[99,128-(raised?52:30)*t]
  angle=Math.PI+Math.asin((hip[1]-(raised?86:129))/46)
  foot=[145,139];knee=joint(hip,foot,-1,34)
 }else if(n==='卷腹'||n==='仰卧举腿'||n==='死虫式'){
  hip=[104,130];angle=-Math.PI+(n==='卷腹'?.79*t:0)
  foot=[152,139];knee=joint(hip,foot,-1,31)
  if(n==='仰卧举腿'){foot=polar(hip,62,-.12-1.35*t);knee=polar(hip,31,-.12-1.35*t)}
 }else if(n==='骑行'){
  hip=[83,87];angle=-.88
  for(const p of [[55,123],[155,123]]){dot(p,22,steel);dot(p,18,'#e8effa')}
  for(const [a,b] of [[[55,123],[98,120]],[[98,120],[83,89]],[[55,123],[83,89]],[[83,89],[143,92]],[[98,120],[143,92]],[[155,123],[139,73]]])line(a,b,4,blue)
  line([70,94],[93,94],6,ink)
 }else if(n==='跳绳'){
  hip=[105,81-9*Math.abs(wave)];front=true
  c.beginPath();c.ellipse(105,85,43,63*Math.abs(Math.cos(phase)),0,0,tau);c.strokeStyle=steel;c.lineWidth=2;c.stroke()
 }else if(n==='健走'||n==='跑步'){hip=[96,82-4*Math.abs(wave)];angle=n==='跑步'?-1.26:-1.46}
 else if(n==='弹力带侧走'){front=true;hip=[96+17*t,91]}
 else front=['侧平举','杠铃推举','杠铃弯举','哑铃臂屈伸'].includes(n)

 const shoulder=polar(hip,front?35:presses?40:has('臀')?46:37,angle)
 const head=polar(shoulder,15,angle)
 function limbs(side){
  const far=side<0
  const a=add(shoulder,front?side*12:far?-4:0,0)
  const h=add(hip,front?side*6:0,0)
  let f=front?[hip[0]+side*16,139]:add(foot,far?-6:0,0),k=knee
  if(front&&hip[1]===96)k=[hip[0]+side*18,108]
  if(n==='弹力带侧走'){f=[105+side*(23+7*t),139];k=[f[0],113]}
  if(n==='跳绳')f=add(h,side*3,57)
  if(n==='引体向上'){f=add(h,side*6,44);k=add(h,side*7,23)}
  if(n==='骑行'){f=polar([98,120],15,phase+(far?Math.PI:0));k=joint(h,f,-1,31);line([98,120],f,3,ink)}
  if(n==='健走'||n==='跑步'){
   const run=n==='跑步'
   k=polar(h,30,1.44+side*wave*(run?.88:.44))
   f=polar(k,30,1.6+side*wave*.32+Math.max(0,side*Math.cos(phase))*(run?1.43:.5))
  }
  if(has('分腿')&&far){f=[51,102];k=[80,105+25*t]}
  if(n==='哑铃划船'&&far){k=[101,101];f=[71,100]}
  if(n==='死虫式'){
   const d=(1+side*wave)/2;k=polar(h,30,-1.5+1.29*d);f=polar(k,30,.12*d)
  }
  k ||=joint(h,f,-1,front?29:29.5)
  let e,b=add(a,front?side*8:5,42),tool='',cable
  if(presses){
   b=add(a,(far?-7:7)+(incline?10:4),-18-28*t)
   e=joint(a,b,1,23);tool=n==='杠铃卧推'?'bar':'db'
  }else if(push||n==='平板支撑'){
   b=[push?70:46,140];e=push?joint(a,b,-1,23):[69,140]
  }else if(n==='哑铃划船'||n==='杠铃划船'){
   b=far&&n==='哑铃划船'?[150,100]:add(a,3-22*t,45-29*t)
   e=joint(a,b,1,23);if(!far||n==='杠铃划船')tool=has('杠铃')?'bar':'db'
  }else if(n==='坐姿划船'||n==='绳索下压'||n==='面拉'){
   if(n==='坐姿划船'){b=add(a,46-37*t,9);cable=[169,72]}
   if(n==='面拉'){b=add(a,46-39*t,-9);cable=[170,32]}
   if(n==='绳索下压'){e=add(a,2,22);b=polar(e,22,-.45+1.86*t);cable=[144,12]}
   if(far)line([cable[0],144],[cable[0],12],6,steel)
   line(cable,b,2,steel);dot(cable,4,ink)
  }else if(n==='器械推胸'){b=add(a,14+31*t,4);line([164,135],b,4,steel)}
  else if(n==='蝴蝶机夹胸'){e=add(a,side*(28-23*t),5);b=add(e,0,-18);line(b,e,6,steel)}
  else if(n==='高位下拉'||n==='引体向上'){
   b=[105+side*35,n==='高位下拉'?17+44*t:12]
   e=add(a,side*(8+18*t),-23+42*t)
   if(n==='高位下拉'){line([105,3],[105,b[1]],2,steel);line([65,b[1]],[145,b[1]],4,ink)}
  }else if(n==='悬垂举腿')b=[a[0]+4,13]
  else if(has('硬拉')){b=add(a,6,46);tool='bar'}
  else if(has('深蹲')){
   if(n==='杠铃深蹲'){b=add(a,-4,0);e=add(a,-14,18);tool='bar'}
   else if(n==='高脚杯深蹲'){b=add(a,16,2);e=add(a,11,21);tool='db'}
   else{b=add(a,6,43);tool='db'}
  }else if(has('分腿')){b=add(a,9,42);tool='db'}
  else if(n==='腿举'||n==='腿屈伸'){b=add(h,8,2)}
  else if(n==='腿弯举'){b=[45,118]}
  else if(has('推肩')||has('推举')){
   e=add(a,side*(18-9*t),10-32*t);b=add(e,-side*3,-21)
   if(n==='杠铃推举'){bar([73,b[1]],[137,b[1]])}else tool='db'
  }else if(n==='侧平举'||n==='俯身飞鸟'){
   const theta=1.4-1.38*t;b=add(a,side*42*Math.cos(theta),42*Math.sin(theta));e=add(a,side*23*Math.cos(theta),20*Math.sin(theta));tool='db'
  }else if(has('弯举')){
   e=add(a,front?side*3:1,21)
   b=polar(e,22,1.43-2.68*t)
   if(front){b=[e[0]+side*5,e[1]+22*Math.cos(2.65*t)];bar([74,b[1]],[136,b[1]])}else tool=has('锤')?'hammer':'db'
  }else if(n==='哑铃臂屈伸'){e=add(a,side*3,-19);b=[105,52-36*t];tool='db'}
  else if(n==='臀推'){b=add(hip,0,-7);tool='bar'}
  else if(n==='臀桥'||n==='仰卧举腿')b=add(a,42,7)
  else if(n==='卷腹'){b=add(a,36,-11)}
  else if(n==='死虫式'){b=polar(a,44,-1.57-(1-side*wave)*.7)}
  else if(n==='跑步'||n==='健走'){e=polar(a,23,1.56-side*wave*.86);b=polar(e,22,(n==='跑步'?.04:1)-side*wave*.84)}
  else if(n==='骑行')b=[139,73]
  else if(n==='跳绳')b=add(a,side*(21+3*wave),31)
  else if(n==='弹力带侧走')b=add(h,side*10,0)
  e ||=joint(a,b,1,22)
  return {h,k,f,a,e,b,tool,far}
 }

 const left=limbs(-1),right=limbs(1)
 function leg({h,k,f,far}){
  const color=far?'#405375':ink
  line(h,k,13,color);line(k,f,9,far?'#7489a5':'#506789')
  line(add(k,0,1),add(f,0,-2),5,color)
  if(x.part==='腿'&&(!far||front))line(h,k,5,hot)
  const footEnd=add(f,front?(far?-6:6):feet*8,n==='提踵'?9*t:2)
  line(f,footEnd,7,'#172e4f')
  line(add(f,0,3),add(footEnd,0,3),2,'#85acdf')
  if(n==='腿弯举'||n==='腿屈伸')dot(f,6,ink)
 }
 function arm({a,e,b,tool,far}){
  const tone=far&&!front?skin:light
  line(a,e,8,tone);line(e,b,6,tone)
  line(a,[(a[0]+e[0])/2,(a[1]+e[1])/2],10,x.part==='肩'?hot:blue)
  if(x.part==='手臂')line(add(a,0,2),e,5,hot)
  dot(b,4,tone)
  if(tool==='bar'){
   if(n==='杠铃卧推'){
    if(!far)bar(add(b,-36,0),add(b,23,0))
   }else plate(b,has('硬拉')?11:9)
  }
  if(tool==='db')plate(b,6.5)
  if(tool==='hammer')line(add(b,0,-7),add(b,0,7),7,ink)
 }
 leg(left);leg(right)
 if(!front)arm(left)
 line(hip,shoulder,18,blue)
 line(polar(hip,4,angle),hip,18,x.part==='臀'?hot:ink)
 const collar=polar(shoulder,-6,angle)
 line(collar,shoulder,front?22:17,blue)
 if(x.part==='胸'||x.part==='背')line(collar,shoulder,14,hot)
 if(x.part==='腹')line(polar(hip,12,angle),polar(hip,22,angle),12,hot)
 line(shoulder,head,8,skin);dot(head,9,light)
 const tilt=front?-Math.PI/2:angle
 const hair=polar(head,4,tilt)
 dot(hair,8.5,ink)
 if(!front)dot(polar(head,6.7,angle+1.61),1.25,ink)
 else for(const side of [-1,1])dot(add(head,side*3,4),1,ink)
 if(front)arm(left)
 arm(right)
 if(n==='弹力带侧走')line(left.k,right.k,4,hot)

}
