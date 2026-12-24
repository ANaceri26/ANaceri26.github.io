const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],calm=matchMedia('(prefers-reduced-motion: reduce)').matches,small=()=>innerWidth<=760;
const root=document.documentElement,dark=()=>root.dataset.theme==='dark',store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
$('#theme').onclick=()=>{root.dataset.theme=dark()?'light':'dark';store.set('theme',root.dataset.theme);wake()};
let tab='build',eng=null,ready=false;

/* ================= parts ================= */
const G=[
 {id:'panels',k:['panels'],c:'#1c3c65',n:'Solar panels',p:'Six small panels on the roof. They charge one battery pack while the other one drives.',f:[['Each panel','6 V, 3 W'],['Wiring','2 in series, 3 in parallel'],['Measured outside in winter','13.43 V']]},
 {id:'roof',k:['roof','frame','roofbolts','tubes'],c:'#149898',n:'Roof frame',p:'Too big for one print, so it prints in three sections. Two carbon tubes hold them in line. Four screws take the whole roof off to reach the batteries.',f:[['Size','459 × 306 mm'],['Carbon tubes','2 × 330 mm']]},
 {id:'board',k:['board','carrier'],c:'#168360',n:'Circuit board',p:'The board I designed. It charges the packs from the sun, swaps between them and drives the motors.',f:[['Size','72 × 81 mm'],['Brains','Nano Every + ESP32-S3']],go:'board'},
 {id:'battery',k:['battery','keeper'],c:'#65707f',n:'Battery holder',p:'Holds four 3.7 V cells, split into two separate packs. Each pack has its own protection board. The cells are left out of the 3D model.',f:[['Packs','2 × 7.4 V'],['Driving, tested','5 h'],['Recharge, tested','2.5 h']]},
 {id:'sensor',k:['sensor'],c:'#285998',n:'Distance sensor',p:'Sends out ultrasound and times the echo. If something is too close, the car will not go forward.',f:[['Sensor','HC-SR04'],['Blocks forward','under 25 cm'],['Auto mode turns away','under 60 cm']]},
 {id:'steering',k:['steering','servo'],c:'#b7cbd9',n:'Steering',p:'One servo turns both front wheels through two links. Stops in the frame keep the wheels from turning too far.',f:[['Servo','1'],['Pivots','M3 screws']]},
 {id:'drive',k:['drive','hrr','hrl'],c:'#e2a344',n:'Rear motor mounts',p:'Two small gearmotors sit here, one for each back wheel. The motors are left out of the 3D model.',f:[['Motors','2 × N20'],['Motor driver','DRV8833, on my board']]},
 {id:'wheels',k:['wfr','wfl','wrr','wrl','hfr','hfl'],c:'#fa3628',n:'Wheels',p:'The front two steer and the back two drive. Metal hubs join them to the car.',f:[['Diameter','65 mm']]},
 {id:'walls',k:['wallusb','wallsw','bl','br'],c:'#c4d1d9',n:'Side walls',p:'They lock the two base plates together and hold up the roof. One has the USB-C port for charging at night, the other has the main switch.',f:[['Length','211 mm'],['Printed in','ASA plastic']]},
 {id:'chassis',k:['chassis'],c:'#51667a',n:'Base plates',p:'Two plates that lock together. Everything else bolts onto them.',f:[['Each plate','200 × 120 × 5 mm'],['Printed in','ASA plastic']]}
];
const gOf=k=>G.find(g=>g.k.includes(k));

/* ================= 3D viewer ================= */
const B={az:-38,el:22,sel:null,hov:null,ex:0,goalEx:0,zoom:1,pan:[0,0,0],cam:null,goal:null,game:null,flash:null};
let parts=[],VP=null,eye=[0,0,0],raf=0,last=0;
const wake=()=>{if(!raf&&ready)raf=requestAnimationFrame(frame)};
/* the part of the canvas that no panel covers */
function free(){
  const c=$('#gl').getBoundingClientRect(),r={l:0,r:c.width,t:0,b:c.height},q=s=>{const e=$(s);return e.hidden?null:e.getBoundingClientRect()};
  const L=q('#list'),I=q('#info'),S=q('#bar');
  if(small()){r.t=L.bottom-c.top+8;r.b=(I?I.top:S.top)-c.top-8}else{r.l=L.right-c.left+20;if(I)r.r=I.left-c.left-20;r.b=S.top-c.top-10;r.t=14}
  if(!$('#find').hidden)r.t=$('#find').getBoundingClientRect().bottom-c.top+8;
  return Object.assign(r,{W:c.width,H:c.height});
}
const FOV=26*DEG;
/* view direction: az 0 looks at the nose, negative swings round to the switch side */
function dirs(az,el){const a=az*DEG,e=el*DEG;return[Math.cos(e)*Math.cos(a),-Math.cos(e)*Math.sin(a),-Math.sin(e)]}
/* frame the chosen parts (or the whole car) as they will sit once the explode amount settles */
function aim(){
  const r=free(),ps=eng.meta.p.filter(p=>!B.sel||B.sel.k.includes(p.k)),e=B.goalEx,pts=[];
  for(const p of ps)for(let i=0;i<8;i++)pts.push([0,1,2].map(j=>(i>>j&1?p.b[j]:p.a[j])+p.d[j]*e));
  const f=dirs(B.az,B.el),R=V.norm(V.cross(f,[0,0,1])),U=V.cross(R,f),X=pts.map(p=>[V.dot(p,R),V.dot(p,U),V.dot(p,f)]);
  const mm=i=>[Math.min(...X.map(x=>x[i])),Math.max(...X.map(x=>x[i]))],mx=mm(0),my=mm(1),mz=mm(2),cx=(mx[0]+mx[1])/2,cy=(my[0]+my[1])/2,cz=(mz[0]+mz[1])/2;
  const ty=Math.tan(FOV/2)*Math.max(.15,(r.b-r.t)/r.H),tx=Math.tan(FOV/2)*(r.W/r.H)*Math.max(.15,(r.r-r.l)/r.W),pad=B.sel?1.18:1.05;let D=0;
  for(const x of X)D=Math.max(D,Math.abs(x[0]-cx)*pad/tx+cz-x[2],Math.abs(x[1]-cy)*pad/ty+cz-x[2]);
  B.goal={at:[0,1,2].map(i=>R[i]*cx+U[i]*cy+f[i]*cz+B.pan[i]),d:Math.max(D,130)/B.zoom,az:B.az,el:B.el,ox:(r.l+r.r)/r.W-1,oy:1-(r.t+r.b)/r.H};
  if(!B.cam||calm)B.cam=structuredClone(B.goal);wake();
}
function select(g,o={}){
  B.sel=g;B.zoom=1;B.pan=[0,0,0];$$('#parts button').forEach(b=>b.setAttribute('aria-pressed',!!g&&b.dataset.g===g.id));
  if(g){if(B.goalEx<.99&&!o.stay)setEx(1);const v={board:[-38,46],battery:[-38,38],wheels:[-44,16],chassis:[-38,42],steering:[-30,28],sensor:[-26,18],drive:[-140,30],walls:[-52,20],panels:[-38,34],roof:[-38,30]}[g.id];[B.az,B.el]=v;
    $('#info').innerHTML=`<h2>${g.n}</h2><p>${g.p}</p><ul>${g.f.map(x=>`<li><span>${x[0]}</span><b>${x[1]}</b></li>`).join('')}</ul><div class="row">${g.go?'<button class="btn pri" data-go="board">Open the board</button>':''}<button class="btn" data-x>Show whole car</button></div>`;
    const go=$('#info [data-go]');if(go)go.onclick=()=>show('board');$('#info [data-x]').onclick=()=>select(null);
    if(small())$(`#parts [data-g=${g.id}]`).scrollIntoView({inline:'center',block:'nearest'})}
  $('#info').hidden=!g;aim();
}
function setEx(v){B.goalEx=v;$('#ex').value=v*100;$('#boom').textContent=v>.5?'Put it together':'Take it apart';if(calm)B.ex=v;aim()}
$('#parts').innerHTML=G.map(g=>`<button data-g="${g.id}" aria-pressed="false"><i style="background:${g.c}"></i>${g.n}</button>`).join('');
$$('#parts button').forEach(b=>{b.onclick=()=>{const g=G.find(x=>x.id===b.dataset.g);if(B.game)return guess(g);select(B.sel===g?null:g)};b.onmouseenter=()=>{if(!B.game){B.hov=G.find(x=>x.id===b.dataset.g);wake()}};b.onmouseleave=()=>{B.hov=null;wake()}});
$('#boom').onclick=()=>{const v=B.goalEx>.5?0:1;if(!v&&B.sel)select(null,{stay:1});setEx(v)};
$('#ex').oninput=e=>{const v=e.target.value/100;setEx(v);B.ex=v};
$('#fit').onclick=()=>{endGame();select(null);B.az=-38;B.el=22;setEx(0)};
$('#paint').onclick=()=>{const on=$('#paint').getAttribute('aria-pressed')!=='true';$('#paint').setAttribute('aria-pressed',on);eng.paint(on?'real':'cad');wake()};

/* find-the-part game */
function endGame(){B.game=null;$('#find').hidden=true;$('#play').textContent='Find the part'}
$('#play').onclick=()=>{if(B.game){endGame();aim();return}
  select(null);B.az=-38;B.el=22;B.game={q:[...G].sort(()=>Math.random()-.5).slice(0,8),i:0,miss:0,t:performance.now()};$('#play').textContent='Quit game';$('#find').hidden=false;ask();setEx(1)};
function ask(){const g=B.game;$('#find').className='panel';$('#find').innerHTML=`<small>${g.i+1} of ${g.q.length}. Click it on the car.</small><b>${g.q[g.i].n}</b>`}
function guess(p){const g=B.game;if(!g||!p||g.i>=g.q.length)return;const f=$('#find');
  if(p===g.q[g.i]){B.flash={g:p,t:performance.now()};g.i++;if(g.i<g.q.length){ask();f.classList.add('good')}else{const s=(performance.now()-g.t)/1000,best=+store.get('sa-find')||1e9;if(s<best)store.set('sa-find',s);
      f.innerHTML=`<small>${g.miss?g.miss+' wrong':'No mistakes'}${best<1e9?', best '+Math.min(best,s).toFixed(1)+' s':''}</small><b>All 8 in ${s.toFixed(1)} s</b><button class="btn" style="margin-top:9px">Play again</button>`;f.querySelector('button').onclick=()=>{endGame();$('#play').click()}}}
  else{g.miss++;f.classList.remove('bad','good');void f.offsetWidth;f.classList.add('bad');f.querySelector('small').textContent=`That's the ${p.n.toLowerCase()}. Try again.`}wake()}

/* mouse and touch */
const cv=$('#gl'),pts=new Map();let moved=0,pinch=0;
const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
const under=e=>{if(!VP||!ready)return null;const i=eng.pick(VP,parts,...at(e));return i<0?null:gOf(eng.meta.p[i].k)};
cv.onpointerdown=e=>{if(tab!=='build')return;cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);moved=0;pinch=0};
cv.onpointermove=e=>{if(tab!=='build')return;const p=pts.get(e.pointerId);
  if(!p){if(e.pointerType==='mouse'&&performance.now()-(cv.h||0)>70){cv.h=performance.now();const g=under(e),t=$('#tip');if(g!==B.hov){B.hov=B.game?null:g;wake()}cv.classList.toggle('hit',!!g);t.classList.toggle('on',!!g&&!B.game);if(g){t.textContent=g.n;t.style.transform=`translate(${Math.min(e.clientX+14,innerWidth-150)}px,${e.clientY+14}px)`}}return}
  const dx=e.clientX-p[0],dy=e.clientY-p[1];pts.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);$('#tip').classList.remove('on');
  if(pts.size>1){const a=[...pts.values()],d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pinch)zoom(d/pinch);pinch=d;return}
  B.az-=dx*.35;B.el=clamp(B.el+dy*.3,-25,88);aim();if(B.cam&&!calm){B.cam.az=mix(B.cam.az,B.az,.6);B.cam.el=mix(B.cam.el,B.el,.6)}};
const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(e.type==='pointerup'&&moved<7&&!pts.size){const g=under(e);if(B.game)guess(g);else if(g)select(g);else if(B.sel)select(null)}};
cv.onpointerup=up;cv.onpointercancel=up;cv.onpointerleave=()=>{$('#tip').classList.remove('on');if(B.hov){B.hov=null;wake()}};
const zoom=f=>{B.zoom=clamp(B.zoom*f,.5,7);aim()};
cv.addEventListener('wheel',e=>{if(tab!=='build')return;e.preventDefault();zoom(Math.exp(-e.deltaY*.0014))},{passive:false});
cv.onkeydown=e=>{if(tab!=='build')return;const k={ArrowLeft:[8,0],ArrowRight:[-8,0],ArrowUp:[0,6],ArrowDown:[0,-6]}[e.key];if(k){B.az+=k[0];B.el=clamp(B.el+k[1],-25,88);aim()}else if(e.key==='+'||e.key==='=')zoom(1.2);else if(e.key==='-')zoom(1/1.2);else return;e.preventDefault()};

const col=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
function drawBuild(dt){
  const k=calm?1:1-Math.exp(-dt*6.5),c=B.cam,g=B.goal;let busy=false;
  B.ex=mix(B.ex,B.goalEx,calm?1:1-Math.exp(-dt*5));if(Math.abs(B.ex-B.goalEx)<.0008)B.ex=B.goalEx;else busy=true;
  for(const q of ['d','az','el','ox','oy']){const d=g[q]-c[q];c[q]+=d*k;if(Math.abs(d)>(q==='d'?.4:.004))busy=true}
  for(let i=0;i<3;i++){const d=g.at[i]-c.at[i];c.at[i]+=d*k;if(Math.abs(d)>.1)busy=true}
  const [w,h]=eng.size(busy?1.25:2),f=dirs(c.az,c.el);eye=c.at.map((x,i)=>x-f[i]*c.d);VP=camera(eye,c.at,FOV,w/h,Math.max(8,c.d*.04),c.d+2600,c.ox,c.oy);
  const now=performance.now();if(B.flash){if(now-B.flash.t>700)B.flash=null;else busy=true}
  parts.forEach((s,i)=>{const p=eng.meta.p[i],G0=gOf(p.k);s.m=M4.t(p.d[0]*B.ex,p.d[1]*B.ex,p.d[2]*B.ex);s.hide=s.plain=false;const want=B.sel&&B.sel!==G0?1:0;s.dim=mix(s.dim||0,want,k);if(Math.abs(s.dim-want)>.01)busy=true;
    s.hot=B.flash&&B.flash.g===G0?.6*(1-(now-B.flash.t)/700):B.hov===G0&&B.sel!==G0?.22:0});
  eng.begin(col(dark()?'#141518':'#ffffff'));eng.drawCar(VP,eye,parts,{edge:dark()?[0,0,0,.55]:[.04,.09,.13,.42],tint:B.flash?[.1,.75,.35]:dark()?[1,.77,.24]:[.96,.66,0]});return busy;
}

/* ================= board ================= */
const H=[
 {n:'Solar input',x:97,y:90,t:'J1',p:'The six roof panels plug in here. The USB-C adapter can use it too.'},
 {n:'Solar charger',x:221,y:192,t:'U1, CN3722',p:'Turns whatever the panels give into a safe charge for a 7.4 V pack.'},
 {n:'Battery packs',x:85,y:348,t:'J2 and J3',z:2.4,p:'Pack A plugs in at the top, pack B below. Each has its own fuse, the little gold parts with a P.'},
 {n:'Pack switches',x:251,y:332,t:'Q2 to Q13',z:2.7,p:'Eight power transistors in four back-to-back pairs. They pick which pack drives and which one charges. All of them turn off for 5 ms during a swap, so the two packs never touch.'},
 {n:'5 V supply',x:157,y:568,t:'U2, TPS563201',p:'Drops the battery voltage to 5 V for the two controllers, the servo and the sensor. It can run from either pack, so nothing resets during a swap.'},
 {n:'Motor driver',x:309,y:503,t:'U3, DRV8833',p:'Drives the two back motors, forwards or backwards, at any speed.'},
 {n:'Motor plugs',x:300,y:611,t:'J5 and J6',p:'Left motor and right motor.'},
 {n:'Arduino Nano Every',x:455,y:265,t:'A1',z:1.6,p:'Runs the car: motors, steering, distance sensor, charging and pack swaps. This photo was taken before the module went in.'},
 {n:'ESP32-S3',x:468,y:575,t:'U6, Seeed XIAO',z:2,p:'Makes the Wi-Fi network for the phone app and listens for voice commands. It talks to the Nano over I2C.'},
 {n:'Level shifters',x:497,y:467,t:'Q14 and Q15',p:'The Nano talks at 5 V and the ESP32 at 3.3 V. These two let them share the same wires.'},
 {n:'Sensor and servo pins',x:567,y:215,t:'J7 to J10',z:1.9,p:'Steering servo, distance sensor, IR remote receiver, and a spare I2C port.'},
 {n:'My name',x:216,y:664,mx:276,t:'ANaceri',z:3.6,p:'I designed this board in KiCad, so I signed it. AutoSUN at the top was our first name for the car.'}
];
const W={sun:[[105,90],[180,85],[270,90],[330,98],[333,157],[333,182]],
 cA:[[333,182],[352,250],[308,290],[274,290],[245,268],[147,306],[92,303]],cB:[[333,182],[352,300],[310,373],[276,373],[246,412],[147,391],[92,392]],
 dA:[[92,303],[147,306],[193,290],[225,290],[250,335],[309,503]],dB:[[92,392],[147,391],[193,373],[227,373],[255,410],[309,503]],
 m1:[[309,503],[262,610]],m2:[[309,503],[341,605]],fA:[[147,306],[112,360],[110,440],[145,445],[77,462],[77,520],[157,544]],fB:[[147,391],[145,475],[77,472],[77,520],[157,544]]};
$('#wires').innerHTML=Object.entries(W).map(([k,p])=>`<path class="wire w-${k[0]==='s'||k[0]==='c'?'sun':k[0]==='f'?'five':'drive'}" id="w-${k}" d="M${p.map(x=>x.join(' ')).join('L')}"/>`).join('');
H.forEach((h,i)=>{const b=document.createElement('button');b.className='hs';b.style.left=(h.mx||h.x)/6.03+'%';b.style.top=h.y/7+'%';b.textContent=i+1;b.setAttribute('aria-label',h.n);b.onclick=()=>spot(i);$('#pcb').append(b)});
let hot=-1;
function spot(i){flow(null);hot=i;$$('.hs').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));const p=$('#pcb'),bi=$('#bi');
  if(i<0){p.style.transform='';p.classList.remove('z');bi.innerHTML='<h2>The board I designed</h2><p>Drawn in KiCad, made by JLCPCB, 72 × 81 mm. Click a number to zoom in on that part.</p><div class="row"><button class="btn pri">Start the tour</button></div>';bi.querySelector('.pri').onclick=()=>spot(0);return}
  const h=H[i],w=p.offsetWidth,H0=p.offsetHeight,z=h.z||3,X=h.x/603*w,Y=h.y/700*H0,o=$('#pcbw'),L=p.offsetLeft,T=p.offsetTop;
  const lim=(c,size,box,off)=>{const t=box/2-off-c*z,min=box-off-size*z,max=-off;return size*z<box?(box-size*z)/2-off:clamp(t,min,max)};
  p.style.transform=`translate(${lim(X,w,o.clientWidth,L)}px,${lim(Y,H0,o.clientHeight,T)}px) scale(${z})`;p.classList.add('z');
  bi.innerHTML=`<span class="tag">${i+1} of ${H.length} · ${h.t}</span><h2>${h.n}</h2><p>${h.p}</p><div class="row"><button class="btn" data-a>Back</button><button class="btn pri" data-b>Next</button><button class="btn" data-c>Whole board</button></div>`;
  bi.querySelector('[data-a]').onclick=()=>spot((i+H.length-1)%H.length);bi.querySelector('[data-b]').onclick=()=>spot((i+1)%H.length);bi.querySelector('[data-c]').onclick=()=>spot(-1)}
$('#pcbw').onclick=e=>{if(hot>=0&&!e.target.closest('.hs'))spot(-1)};
/* power flow */
const F={on:false,load:'A',sun:true,v:{A:7.6,B:7.9},tm:0};
function flow(s){F.on=!!s;const p=$('#pcb');p.classList.toggle('flow',F.on);clearInterval(F.tm);
  if(s){if(hot>=0){hot=-1;p.style.transform='';p.classList.remove('z');spotText()}F.tm=setInterval(()=>{if(!F.on||F.swap||F.fast)return;const o=F.load==='A'?'B':'A';if(F.sun)F.v[o]=Math.min(8.3,F.v[o]+.01);F.v[F.load]=Math.max(6.9,F.v[F.load]-.005);packs()},300)}
  wires();packs();if(!s)$('#say').textContent='One pack drives while the sun charges the other. Press a button to see where the power goes.'}
function spotText(){$('#bi').innerHTML='<h2>The board I designed</h2><p>Dots show the real path the power takes across the board.</p>';}
function wires(){const L=F.load,o=L==='A'?'B':'A',on=!F.on?[]:F.swap?['f'+L]:[...(F.sun?['sun','c'+o]:[]),'d'+L,'m1','m2','f'+L];$$('.wire').forEach(w=>w.classList.toggle('on',on.includes(w.id.slice(2))));$('#b-sun').textContent=F.sun?'Send in a cloud':'Bring the sun back'}
function packs(){for(const k of ['A','B']){const e=$('#p'+k.toLowerCase()),d=F.on&&!F.swap&&F.load===k,c=F.on&&!F.swap&&!d&&F.sun;e.className='pk'+(d?' drive':c?' charge':'');e.querySelector('.v').textContent=F.v[k].toFixed(1)+' V';e.querySelector('span').textContent=!F.on?'Ready':F.swap?'Switched off':d?'Driving':c?'Charging':'Waiting'}}
$('#b-sun').onclick=()=>{if(F.swap||F.fast)return;if(F.on)F.sun=!F.sun;const s=F.sun;flow(1);$('#say').textContent=s?`Pack ${F.load} runs the motors. The sun charges the other one.`:'No sun, so nothing charges. The car keeps driving on the same pack.'};
$('#b-low').onclick=()=>{if(F.swap||F.fast)return;flow(1);F.fast=1;const L=F.load,o=L==='A'?'B':'A',v0=F.v[L];F.v[o]=Math.max(F.v[o],7.9);let i=0;$('#say').textContent=`Pack ${L} is running down…`;
  const t=setInterval(()=>{if(!F.on){clearInterval(t);F.fast=0;return}i++;F.v[L]=mix(v0,6.7,Math.min(1,i/16));packs();if(i===20){F.swap=1;wires();packs();$('#say').textContent=`Pack ${L} stayed under 6.8 V for 2 seconds. Motors stop and every switch opens for 5 ms. Slowed down here so you can see it.`}
    if(i===42){clearInterval(t);F.swap=0;F.fast=0;F.load=o;wires();packs();$('#say').textContent=`Now pack ${o} drives and pack ${L} charges. On the real car you press Arm again before it moves.`}},90)};
$('#b-off').onclick=()=>{F.swap=F.fast=0;spot(-1)};

/* ================= drive ================= */
const AR=3300,WB=315.5,OB=[ // x, y, half width, half depth, height, type
 [900,650,190,190,260,'box'],[1250,-900,260,150,220,'box'],[-700,1100,170,240,300,'box'],[-1500,-300,150,150,240,'box'],[-600,-1500,280,150,220,'box'],[2100,300,150,300,260,'box'],[300,2100,300,150,240,'box'],[-2200,1500,200,200,320,'box'],[2100,-2100,220,220,300,'box'],
 [250,-450,85,85,230,'cone'],[1700,1500,85,85,230,'cone'],[-1300,-2200,85,85,230,'cone'],[-2300,-900,85,85,230,'cone'],[-250,350,85,85,230,'cone']];
const SHADE=[[-1500,1700,900,650],[1900,-1300,800,560],[-1900,-1700,700,600],[1500,2400,760,420],[9999,9999,1,1],[9999,9999,1,1]];
const SUNS=[[1500,-100],[1000,1500],[-250,1500],[-1500,700],[-2000,-1800],[100,-2300],[1500,-1800],[-1000,-900]];
const wallL=[[0,AR+60,AR+120,60],[0,-AR-60,AR+120,60],[AR+60,0,60,AR],[-AR-60,0,60,AR]];
const D={key:{},thr:0,str:0,res:1.2,hi:1.7};
function reset(){Object.assign(D,{x:-2750,y:350,h:-.02,v:0,st:0,spin:0,armed:false,mode:'manual',auto:'idle',turn:-1,turnAt:0,range:4000,load:'A',q:{A:.6,B:.62},low:0,sun:true,got:new Set(),t:0,run:false,done:false,bump:0,bumpT:0,fwd:0,usb:0,swapT:0,cam:null,pt:0});say('');hud()}
const volt=q=>6.3+2*Math.pow(clamp(q,0,1),.85);
let sayT=0;function say(m,warn,ms=3800){const e=$('#msg');e.textContent=m;e.classList.toggle('warn',!!warn);clearTimeout(sayT);if(m&&ms)sayT=setTimeout(()=>e.textContent='',ms)}
const near=()=>D.range<250;
function arm(){if(D.done)return;const L=D.load,o=L==='A'?'B':'A';if(volt(D.q[L])<7.2&&D.low===-1){if(volt(D.q[o])>=7.2)D.load=o;else{say('Both packs are low. Plug in USB-C or wait in the sun.',1);return}}
  if(D.mode==='auto'&&D.range<600){say('Too close to start auto mode. It needs 60 cm of clear space.',1);return}
  D.low=0;D.armed=true;D.auto='idle';D.run=true;say(D.mode==='auto'?'Auto mode. It steers itself around things.':'Armed. Go.',0,1600);hud()}
function halt(m){D.armed=false;D.fwd=0;if(m)say(m,1,0);hud()}
function setMode(m){if(D.mode!==m){D.mode=m;D.auto='idle';if(D.armed){D.armed=false;if(m==='auto')arm();else{D.armed=true}}}hud()}
function ray(px,py,dx,dy){let best=4000;const hit=(cx,cy,hx,hy)=>{let a=0,b=best;for(const [p,d,c,h] of [[px,dx,cx,hx],[py,dy,cy,hy]]){if(Math.abs(d)<1e-6){if(Math.abs(p-c)>h)return;continue}let t0=(c-h-p)/d,t1=(c+h-p)/d;if(t0>t1)[t0,t1]=[t1,t0];a=Math.max(a,t0);b=Math.min(b,t1);if(a>b)return}best=a};
  for(const o of OB)hit(o[0],o[1],o[2],o[3]);for(const o of wallL)hit(...o);return best}
function step(dt){
  const c=Math.cos(D.h),s=Math.sin(D.h),sx=D.x+c*347,sy=D.y+s*347;D.range=4000;for(const a of [-15,-10,-5,0,5,10,15])D.range=Math.min(D.range,ray(sx,sy,Math.cos(D.h+a*DEG),Math.sin(D.h+a*DEG)));
  const K=D.key;let T=(K.up?1:0)-(K.down?1:0)||D.thr,S=(K.left?1:0)-(K.right?1:0)||D.str;
  let v=0,st=S;
  if(D.armed){
    if(D.mode==='manual'){if(D.fwd>0){D.fwd-=dt;T=Math.max(T,.55)}v=T*1500*(T<0?.55:1);if(v>0&&near()){v=0;if(T>0&&performance.now()-(D.nt||0)>2500){D.nt=performance.now();say('Something is under 25 cm away, so forward is blocked. Back up.',1,2400)}}}
    else{ // same steps as Controller.h on the car: cruise, turn away under 60 cm, carry on past 85 cm, give up after 1.8 s
      if(near()){halt('Auto mode stopped: something is under 25 cm away. Drive it out by hand.');D.mode='manual';hud()}
      else{if(D.auto==='idle')D.auto='cruise';if(D.auto==='cruise'&&D.range<600){D.auto='turn';D.turnAt=0;D.turn=-D.turn}
        if(D.auto==='turn'){D.turnAt+=dt;st=D.turn*.85;v=D.turnAt<.3?0:420;if(D.turnAt>.3&&D.range>850){D.auto='cruise';st=0}else if(D.turnAt>1.8*1.6){halt('Auto mode could not find a way out. Drive it out by hand.');D.mode='manual';hud()}}
        else{v=620;st=0}}}
  }
  D.v+=(v-D.v)*Math.min(1,dt*(Math.abs(v)<Math.abs(D.v)?9:4));if(Math.abs(D.v)<2&&!v)D.v=0;D.st+=(st*27*DEG-D.st)*Math.min(1,dt*9);
  const px=D.x,py=D.y,ph=D.h;D.x+=D.v*Math.cos(D.h)*dt;D.y+=D.v*Math.sin(D.h)*dt;D.h+=D.v/WB*Math.tan(D.st)*dt;D.spin+=D.v*dt/32.5;
  /* bumping into things: three circles stand in for the car */
  let hit=0;for(const d of [75,155,235])for(const o of [...OB,...wallL]){const r=150,cx=D.x+Math.cos(D.h)*d,cy=D.y+Math.sin(D.h)*d,nx=clamp(cx,o[0]-o[2],o[0]+o[2]),ny=clamp(cy,o[1]-o[3],o[1]+o[3]),ex=cx-nx,ey=cy-ny,l=Math.hypot(ex,ey);if(l<r){hit=1;if(l>1){D.x+=ex/l*(r-l);D.y+=ey/l*(r-l)}else{D.x=px;D.y=py;D.h=ph}}}
  if(hit){if(Math.abs(D.v)>200&&D.t-D.bumpT>.7){D.bump++;D.bumpT=D.t}D.v*=.5}
  /* batteries, sped up so a swap happens while you play. Charging is twice as fast as driving, like our 5 h and 2.5 h tests */
  const mx=D.x+Math.cos(D.h)*150,my=D.y+Math.sin(D.h)*150;D.sun=!SHADE.some(z=>Math.hypot((mx-z[0])/z[2],(my-z[1])/z[3])<1);
  const L=D.load,o=L==='A'?'B':'A';D.q[L]=Math.max(0,D.q[L]-dt*(.003+.026*Math.abs(D.v)/1500));
  if(D.usb>0){D.usb-=dt;D.q.A=Math.min(1,D.q.A+dt*.2);D.q.B=Math.min(1,D.q.B+dt*.2)}else if(D.sun)D.q[o]=Math.min(1,D.q[o]+dt*.052);
  if(D.low>=0){const V0=volt(D.q[L]);D.low=V0<6.8?D.low+dt:0;if(D.armed&&(D.low>2||V0<6.4)){if(volt(D.q[o])>=7.2){D.load=o;D.low=0;halt(`Pack ${L} ran low, so the board switched to pack ${o}. Press Arm to keep going.`)}else{D.low=-1;halt('Both packs are low. Plug in USB-C or wait in the sun.')}}}
  if(D.run&&!D.done){D.t+=dt;SUNS.forEach((q,i)=>{if(!D.got.has(i)&&[0,155,300].some(d=>Math.hypot(D.x+Math.cos(D.h)*d-q[0],D.y+Math.sin(D.h)*d-q[1])<250)){D.got.add(i);D.q[o]=Math.min(1,D.q[o]+.12);if(D.got.size===SUNS.length)finish()}})}
}
function hud(){$('#d-s').textContent=`${D.got.size}/${SUNS.length}`;$('#d-t').textContent=D.t.toFixed(1);$('#d-r').textContent=D.range>=4000?'clear':Math.round(D.range/10);
  for(const k of ['A','B']){const e=$('#b'+k.toLowerCase()),v=volt(D.q[k]);e.classList.toggle('low',v<6.9);e.querySelector('i').style.width=D.q[k]*100+'%';e.querySelector('em').textContent=v.toFixed(1)+' V';e.querySelector('small').textContent=D.usb>0?'Charging from USB-C':D.load===k?'Driving':D.q[k]>=1?'Full':D.sun?(small()?'Sun is charging it':'Charging from the sun'):(small()?'In the shade':'In the shade, not charging')}
  $('#arm').textContent=D.armed?'Armed':'Arm';$('#arm').classList.toggle('pri',!D.armed);$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===D.mode))}
function card(t,p,btns){const c=$('#start');c.hidden=false;c.innerHTML=`<h2>${t}</h2>${p}<div class="row"></div>`;btns.forEach(([n,f,pri])=>{const b=document.createElement('button');b.className='btn'+(pri?' pri':'');b.textContent=n;b.onclick=f;c.querySelector('.row').append(b)});if(btns[0])c.querySelector('button').focus({preventScroll:true})}
function begin(){reset();$('#start').hidden=true;arm();cv.focus({preventScroll:true})}
function intro(){const touch=matchMedia('(pointer:coarse)').matches;card('Drive SunAuto',`<p>Collect all 8 suns. When one battery pack runs low the board swaps to the other, and you press Arm again, same as the real car. Shade stops the charging.</p><p>${touch?'Left pad drives, right pad steers.':'Drive with <kbd>W A S D</kbd> or the arrow keys. <kbd>Space</kbd> stops, <kbd>R</kbd> arms.'}</p><p class="mut" style="font-size:13.5px">The safety and auto mode rules come from the car's code. Speed and battery life are changed to make it a game.</p>`,[['Start',begin,1]])}
function finish(){D.done=true;D.armed=false;const best=+store.get('sa-drive')||1e9;if(D.t<best)store.set('sa-drive',D.t);card(`All 8 suns in ${D.t.toFixed(1)} s`,`<p>${D.bump?`${D.bump} bump${D.bump>1?'s':''}.`:'No bumps.'} ${D.t<best?'That is your best time.':`Your best is ${best.toFixed(1)} s.`}</p>`,[['Drive again',begin,1],['Watch the real car',()=>show('watch')]]);hud()}
$('#arm').onclick=arm;$('#stop').onclick=()=>{halt('Stopped. Press Arm to go again.')};$('#usb').onclick=()=>{D.usb=4;halt('');say('USB-C plugged in. Charging both packs.',0,4000);if(D.low<0)D.low=0};
$$('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$$('[data-say]').forEach(b=>b.onclick=()=>{const k=b.dataset.say;if(k==='start'){D.armed=false;D.mode='auto';arm()}else if(k==='stop')halt('Stopped. Press Arm to go again.');else{D.mode='manual';if(!D.armed)arm();if(D.armed)D.fwd=1.5}hud()});
const KEY={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
addEventListener('keydown',e=>{if(tab!=='drive'||e.ctrlKey||e.metaKey||!$('#start').hidden)return;const k=KEY[e.code];if(k){D.key[k]=1;e.preventDefault();if(D.mode==='auto'&&D.armed)setMode('manual')}else if(e.code==='Space'){e.preventDefault();$('#stop').click()}else if(e.code==='KeyR')arm()});
addEventListener('keyup',e=>{const k=KEY[e.code];if(k)D.key[k]=0});addEventListener('blur',()=>{D.key={}});
function pad(el,vert,set){const n=el.querySelector('i'),r=()=>{n.style.transform='';set(0)};let id=null;const mv=e=>{if(e.pointerId!==id)return;const b=el.getBoundingClientRect(),m=(vert?b.height:b.width)/2-42,d=clamp(vert?e.clientY-b.top-b.height/2:e.clientX-b.left-b.width/2,-m,m);n.style.transform=vert?`translateY(${d}px)`:`translateX(${d}px)`;set(-d/m);if(D.mode==='auto'&&D.armed)setMode('manual')};
  el.onpointerdown=e=>{id=e.pointerId;el.setPointerCapture(id);mv(e)};el.onpointermove=mv;el.onpointerup=el.onpointercancel=()=>{id=null;r()}}
pad($('#thr'),1,v=>D.thr=v);pad($('#str'),0,v=>D.str=v);

const PITCH=-Math.atan(18.2/WB);
function drawDrive(dt,now){
  const n=Math.max(1,Math.ceil(dt/.012));if($('#start').hidden||D.v)for(let i=0;i<n;i++)step(dt/n);
  D.ms=mix(D.ms||16,dt*1000,.06);if(D.ms>21&&now-(D.rt||0)>900&&D.res>.85){D.res-=.12;D.hi=D.res;D.rt=now}else if(D.ms<17.6&&now-(D.rt||0)>2500&&D.res+.1<=D.hi){D.res+=.1;D.rt=now}
  const [w,h]=eng.size(D.res),asp=w/h,c=Math.cos(D.h),s=Math.sin(D.h),far=asp<1?1.5:1;
  if(!D.cam)D.cam={h:D.h,x:D.x,y:D.y};const k=1-Math.exp(-dt*3.6);D.cam.h+=(D.h-D.cam.h)*k;D.cam.x=D.x;D.cam.y=D.y;
  const cc=Math.cos(D.cam.h),cs=Math.sin(D.cam.h),mx=D.x+c*150,my=D.y+s*150;eye=[clamp(mx-cc*1230*far,-AR-900,AR+900),clamp(my-cs*1230*far,-AR-900,AR+900),760*far];
  VP=camera(eye,[mx+cc*330,my+cs*330,40],46*DEG,asp,40,14000,0,asp<1?.3:.1);
  const N=dark(),bg=col(N?'#141a26':'#dfeaf2'),fog=N?1.5e-8:9e-9,car=M4.chain(M4.t(D.x,D.y,0),M4.rz(D.h+Math.PI),M4.ry(PITCH),M4.t(-57.5,0,22.5));
  const wheel=(x,z,y,st,sp)=>M4.chain(car,M4.t(x,y,z),M4.rz(st),M4.ry(sp),M4.t(-x,-y,-z));
  parts.forEach((q,i)=>{const p=eng.meta.p[i].k;q.dim=q.hot=0;q.plain=p!=='frame';q.hide=/^(steering|servo|roofbolts|bl|br|keeper|carrier|board|battery)$/.test(p);q.m=p==='wfr'||p==='hfr'?wheel(-258,28.2,-78,D.st,-D.spin):p==='wfl'||p==='hfl'?wheel(-258,28.2,78,D.st,-D.spin):/^[wh]r[rl]$/.test(p)?wheel(57.5,10,0,0,-D.spin):car});
  eng.begin(bg);
  const boxes=new Float32Array(OB.flatMap(o=>[o[0],o[1],o[2]*(o[5]==='cone'?.7:1),o[3]*(o[5]==='cone'?.7:1)]));
  eng.ground(VP,eye,{base:N?[.3,.33,.39]:[.83,.8,.735],fog,car:[D.x,D.y,D.h,now/1000*1.1],cone:D.range,box:boxes,shade:new Float32Array(SHADE.flat())});
  const L=[];for(const o of OB){if(o[5]==='box')L.push({k:'box',m:M4.mul(M4.t(o[0],o[1],o[4]/2),M4.s(o[2]*2,o[3]*2,o[4])),c:N?[.5,.39,.26]:[.8,.62,.41],s:1});else for(const q of ['cone','band'])L.push({k:q,m:M4.mul(M4.t(o[0],o[1],0),M4.s(170,170,o[4])),c:q==='cone'?[.95,.38,.1]:[.96,.96,.95]})}
  for(const o of wallL)L.push({k:'box',m:M4.mul(M4.t(o[0],o[1],55),M4.s(o[2]*2,o[3]*2,110)),c:N?[.36,.39,.45]:[.7,.69,.66]});
  SUNS.forEach((q,i)=>{if(D.got.has(i))return;const z=150+(calm?0:Math.sin(now/420+i)*16),a=Math.atan2(eye[1]-q[1],eye[0]-q[0])+Math.PI/2;L.push({k:'ball',m:M4.mul(M4.t(q[0],q[1],z),M4.s(150,150,150)),c:[1,.77,.2],g:1},{k:'rays',m:M4.chain(M4.t(q[0],q[1],z),M4.rz(a),M4.ry(calm?0:now/1500),M4.s(150,150,150)),c:[1,.7,.1],g:1})});
  eng.prims(VP,eye,L,fog);eng.drawCar(VP,eye,parts,{fog,edge:[0,0,0,.35]});
  if(now-(D.ht||0)>90){D.ht=now;hud()}
}

/* ================= shell ================= */
function frame(now){raf=0;const dt=Math.min(.05,(now-(last||now-16))/1000);last=now;let more=false;if(tab==='build')more=drawBuild(dt);else if(tab==='drive'){drawDrive(dt,now);more=true}if(more&&!document.hidden)raf=requestAnimationFrame(frame);else last=0}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()});
function show(t){if(!['build','board','drive','watch'].includes(t))t='build';if(tab==='build'&&t!=='build'&&B.game)endGame();tab=t;document.body.dataset.tab=t;for(const k of ['build','board','drive','watch'])$('#v-'+k).hidden=k!==t;$$('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===t));$('#tip').classList.remove('on');cv.hidden=t==='board'||t==='watch';
  if(t!=='watch')$('#film').pause();if(location.hash.slice(1)!==t)history.replaceState(null,'','#'+t);
  if(!ready)return;if(t==='build'){eng.paint($('#paint').getAttribute('aria-pressed')==='true'?'real':'cad');aim()}if(t==='drive'){eng.paint('real');reset();intro()}wake()}
$$('.tabs button').forEach(b=>b.onclick=()=>show(b.dataset.t));addEventListener('hashchange',()=>show(location.hash.slice(1)));
new ResizeObserver(()=>{if(!ready)return;if(tab==='build')aim();else wake();if(tab==='board'&&hot>=0)spot(hot)}).observe($('main'));
spot(-1);reset();show(location.hash.slice(1));
(async()=>{try{eng=new Engine(cv);eng.setCar(await loadCar());parts=eng.meta.p.map(()=>({m:M4.id()}));ready=true;$('#load').hidden=true;show(tab);
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;$('#load').hidden=false;$('#load').innerHTML='<span>The 3D view stopped. Reload the page to bring it back.</span>'});
 }catch(e){console.error(e);$('#load').innerHTML='<img src="img/fallback.jpg" alt="The car taken apart"><span>This browser can\'t show the 3D car, so here is a picture. The Board and Watch tabs still work.</span>'}})();
