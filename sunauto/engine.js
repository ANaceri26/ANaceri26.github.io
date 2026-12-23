/* SunAuto 3D engine: plain WebGL2, no libraries. Units are millimetres, z is up, the car's nose points to -x. */
const DEG=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const M4={
  id:()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],
  mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o},
  t:(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1],
  s:(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1],
  rz(a){const c=Math.cos(a),s=Math.sin(a);return[c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]},
  ry(a){const c=Math.cos(a),s=Math.sin(a);return[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]},
  chain(...m){return m.reduce((a,b)=>M4.mul(a,b))}
};
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm(a){const l=Math.hypot(...a)||1;return a.map(x=>x/l)}};
/* perspective * look-at; ox/oy move the picture's centre (in -1..1 screen units) so side panels never cover the car */
function camera(eye,at,fov,asp,near,far,ox=0,oy=0){
  const f=V.norm(V.sub(at,eye)),r=V.norm(V.cross(f,Math.abs(f[2])>.9995?[Math.sin(0),1,0]:[0,0,1])),u=V.cross(r,f),k=1/Math.tan(fov/2);
  const view=[r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-V.dot(r,eye),-V.dot(u,eye),V.dot(f,eye),1];
  return M4.mul([k/asp,0,0,0,0,k,0,0,-ox,-oy,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0],view);
}
const VS=`#version 300 es
precision highp float;
layout(location=0)in vec3 pos;layout(location=1)in uint ci;layout(location=2)in vec3 loc;
uniform mat4 VP,M;uniform vec4 pal[32];out vec3 wp,uv;flat out vec4 col;
void main(){vec4 w=M*vec4(pos*.01,1.);wp=w.xyz;uv=loc*.01;col=pal[ci];gl_Position=VP*w;}`;
const FS=`#version 300 es
precision highp float;
in vec3 wp,uv;flat in vec4 col;out vec4 color;
uniform int mode;uniform vec3 eye,bg,tint;uniform vec4 pick,edge;uniform float dim,hot,fog;
float grid(float y,float period,float rad){float t=abs(y-period*round(y/period));float n=max(.05,fwidth(y));return 1.-smoothstep(rad-.45*n,rad+.45*n,t);}
void main(){
 if(mode==2){color=pick;return;}
 if(mode==1){color=vec4(edge.rgb,edge.a*(1.-dim));return;}
 vec3 V=eye-wp;float D=length(V);V/=D;
 vec3 N=normalize(cross(dFdx(wp),dFdy(wp)));if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(vec3(-.42,-.5,.8)),H=normalize(L+V);int m=int(col.w+.1);
 float b=.5+.4*max(dot(N,L),0.)+.2*max(dot(N,V),0.)+.05*N.z;
 float k=m==1||m==4?1.:m==5?.12:m==2?.3:.2,s=pow(max(dot(N,H),0.),m==2?60.:22.);
 vec3 rgb=col.rgb*b;float u=uv.x,v=uv.y,w=uv.z;
 if(m==2&&w>.975){
  rgb=vec3(16.,38.,74.)+vec3(20.,34.,46.)*pow(1.-max(dot(N,V),0.),2.);
  float g1=grid(v,11.5,.33),g2=grid(u+17.25,34.5,.53),g3=grid(u,2.5,.28);
  if(max(abs(u),abs(v))<69.&&abs(u)+abs(v)<128.)rgb=mix(rgb,vec3(166.,206.,226.),max(g1*.49,g2*.77)+g3*.07);else rgb*=.65;
 }
 if(m==3&&u<-6.63&&length(uv.yz)<6.49)rgb=vec3(22.,28.,36.)+12.*cos(5.*v+5.*w)*cos(5.*v-5.*w);
 if(m==4){float r=atan(v,w)*4.;rgb+=8.*cos(3.*(u+r))*cos(3.*(u-r));}
 if(m==6&&v<-.79){float q=length(uv.xz);float g=q<8.65?36.+2.4*w:q<9.35?8.:57.-2.*w;if((abs(u)<.36&&abs(w-3.8)<1.6)||abs(length(vec2(u,w+3.35))-1.7)<.32)g=232.;rgb=vec3(g,g+6.,g+11.);}
 rgb+=k*(s*70.+26.*pow(1.-max(dot(N,V),0.),3.));
 rgb/=255.;rgb=mix(rgb,tint,hot);rgb=mix(rgb,bg,max(dim*.86,1.-exp(-fog*D*D)));
 color=vec4(rgb,1.);
}`;
const PVS=`#version 300 es
precision highp float;layout(location=0)in vec3 pos;layout(location=1)in vec3 nor;uniform mat4 VP,M;out vec3 n,wp,lp;
void main(){vec4 w=M*vec4(pos,1.);wp=w.xyz;lp=pos;n=mat3(M)*nor;gl_Position=VP*w;}`;
const PFS=`#version 300 es
precision highp float;in vec3 n,wp,lp;out vec4 color;uniform vec3 rgb,bg,eye;uniform float glow,fog,alpha,stripe;
void main(){vec3 N=normalize(n);float b=.56+.42*max(dot(N,normalize(vec3(-.42,-.5,.8))),0.)+.08*N.z;vec3 c=rgb;
 if(stripe>.5&&abs(N.z)<.5){float t=max(abs(lp.x*N.y),abs(lp.y*N.x));c=mix(c,c*.72,step(t,.045));}
 c*=mix(b,1.12,glow);float D=length(eye-wp);color=vec4(mix(c,bg,1.-exp(-fog*D*D)),alpha);}`;
const GVS=`#version 300 es
precision highp float;layout(location=0)in vec3 pos;uniform mat4 VP;out vec2 p;void main(){p=pos.xy;gl_Position=VP*vec4(pos,1.);}`;
const GFS=`#version 300 es
precision highp float;in vec2 p;out vec4 color;uniform vec3 eye,bg,base;uniform vec4 car,box[20],shade[6];uniform float fog,arena,cone;uniform int nb;
float rb(vec2 q,vec2 h,float r){vec2 d=abs(q)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
void main(){
 vec2 g=p/vec2(600.,300.);g.x+=.5*mod(floor(g.y),2.);vec2 id=floor(g),f=fract(g);
 vec2 w=fwidth(p)/vec2(600.,300.),e=min(f,1.-f)*vec2(600.,300.);float aa=max(w.x*600.,w.y*300.);
 float joint=1.-smoothstep(3.,3.+max(aa*1.4,2.),min(e.x,e.y));joint*=1.-smoothstep(20.,90.,aa);
 vec3 c=base*(.965+.07*hash(id));c*=1.-.22*joint;
 float sh=0.;
 for(int i=0;i<6;i++){float d=length((p-shade[i].xy)/shade[i].zw)-1.;sh=max(sh,.46*(1.-smoothstep(-.1,.03,d)));}
 vec2 o=vec2(.52,.62);
 float s=0.;
 for(int i=0;i<nb;i++){vec2 hw=box[i].zw;float d=rb(p-box[i].xy-o*70.,hw+30.,60.);s=max(s,1.-smoothstep(-70.,70.,d));}
 float ch=cos(car.z),sn=sin(car.z);vec2 q=p-car.xy-o*62.;q=vec2(q.x*ch+q.y*sn,-q.x*sn+q.y*ch);
 float d=rb(q-vec2(152.,0.),vec2(229.,153.),12.);s=max(s,.95*(1.-smoothstep(-38.,34.,d)));
 c*=1.-max(sh,.5*s);
 vec2 k=p-car.xy;k=vec2(k.x*ch+k.y*sn,-k.x*sn+k.y*ch)-vec2(347.,0.);
 float r=length(k),an=abs(atan(k.y,k.x));
 if(k.x>0.&&r<cone&&an<.262){float ring=smoothstep(.62,1.,sin((r-car.w*900.)/34.));vec3 cc=cone<250.?vec3(.9,.2,.14):cone<600.?vec3(.95,.6,.1):vec3(.13,.36,.96);c=mix(c,cc,(.13+.24*ring)*(1.-r/4200.)*smoothstep(.262,.22,an));}
 float D=length(eye-vec3(p,0.));color=vec4(mix(c,bg,1.-exp(-fog*D*D)),1.);
}`;
async function loadCar(base=''){
  const [meta,buf]=await Promise.all([fetch(base+'car.json').then(r=>r.json()),
    fetch(base+'car.bin').then(r=>{if(!r.ok)throw Error('model');return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()})]);
  const b=new Uint8Array(buf),n=meta.n;let o=0;
  const unz=(N,Type)=>{const a=new Type(N);let p=0;for(let i=0;i<N;i++){const u=b[o+i]+b[o+N+i]*256+b[o+2*N+i]*65536;p+=u&1?-(u+1)/2:u/2;a[i]=p}o+=3*N;return a};
  const pos=[unz(n,Int16Array),unz(n,Int16Array),unz(n,Int16Array)],loc=[unz(n,Int16Array),unz(n,Int16Array),unz(n,Int16Array)];
  const ci=b.subarray(o,o+n);o+=n;const f=unz(meta.f,Uint32Array),e=unz(meta.e,Uint32Array);
  const vb=new ArrayBuffer(n*16),s=new Int16Array(vb),u=new Uint8Array(vb);
  for(let i=0;i<n;i++){const k=i*8;s[k]=pos[0][i];s[k+1]=pos[1][i];s[k+2]=pos[2][i];u[i*16+6]=ci[i];s[k+4]=loc[0][i];s[k+5]=loc[1][i];s[k+6]=loc[2][i]}
  return{meta,vb,f,e};
}
class Engine{
  constructor(canvas){
    const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)throw Error('webgl2');
    this.c=canvas;this.car=this.prog(VS,FS);this.pr=this.prog(PVS,PFS);this.gr=this.prog(GVS,GFS);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    this.mesh={};this.makePrims();
  }
  prog(v,f){const gl=this.gl,p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const c={};return{p,u:n=>n in c?c[n]:(c[n]=gl.getUniformLocation(p,n))}}
  buf(t,d){const gl=this.gl,b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b}
  setCar(d){const gl=this.gl;this.meta=d.meta;this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);this.buf(gl.ARRAY_BUFFER,d.vb);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,16,0);gl.enableVertexAttribArray(1);gl.vertexAttribIPointer(1,1,gl.UNSIGNED_BYTE,16,6);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.SHORT,false,16,8);
    this.fb=this.buf(gl.ELEMENT_ARRAY_BUFFER,d.f);gl.bindVertexArray(null);this.eb=this.buf(gl.ELEMENT_ARRAY_BUFFER,d.e);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);this.paint('cad')}
  /* CAD colours, or the colours of the car we actually printed (black body, blue roof base) */
  paint(mode){const real={'20,152,152':[26,66,168],'200,214,225':[36,38,43],'101,127,147':[46,49,55],'32,169,167':[40,43,48],'196,209,217':[42,44,49],'183,203,217':[50,53,59],'81,102,122':[40,42,47],'83,97,109':[38,40,45]};
    const a=new Float32Array(128);this.meta.col.forEach((c,i)=>{const r=mode==='real'&&c[3]===0&&real[c.slice(0,3).join()]||c;a.set([r[0],r[1],r[2],c[3]],i*4)});this.pal=a}
  makePrims(){
    const box=[],q=(n,u,v)=>{const p=(a,b)=>[0,1,2].map(i=>(n[i]+u[i]*a+v[i]*b)*.5);const A=p(-1,-1),B=p(1,-1),C=p(1,1),D=p(-1,1);for(const x of [A,B,C,A,C,D])box.push(...x,...n)};
    q([1,0,0],[0,1,0],[0,0,1]);q([-1,0,0],[0,1,0],[0,0,1]);q([0,1,0],[1,0,0],[0,0,1]);q([0,-1,0],[1,0,0],[0,0,1]);q([0,0,1],[1,0,0],[0,1,0]);q([0,0,-1],[1,0,0],[0,1,0]);
    const lathe=(prof,seg)=>{const o=[];for(let i=0;i<seg;i++){const a=i/seg*2*Math.PI,b=(i+1)/seg*2*Math.PI;for(let j=0;j<prof.length-1;j++){const [r0,z0]=prof[j],[r1,z1]=prof[j+1],nz=r0-r1,nr=z1-z0,l=Math.hypot(nz,nr)||1;
      const P=(r,z,t)=>[r*Math.cos(t),r*Math.sin(t),z,nr/l*Math.cos(t),nr/l*Math.sin(t),nz/l];o.push(...P(r0,z0,a),...P(r0,z0,b),...P(r1,z1,b),...P(r0,z0,a),...P(r1,z1,b),...P(r1,z1,a))}}return o};
    const ball=[];for(let i=0;i<=10;i++){const t=-Math.PI/2+i/10*Math.PI;ball.push([Math.cos(t)*.5,Math.sin(t)*.5])}
    this.add('box',box);this.add('ball',lathe(ball,20));this.add('cone',lathe([[.5,0],[.5,.06],[.36,.06],[.07,1],[0,1]],20));this.add('band',lathe([[.295,.33],[.215,.6]],20));
    const ray=[];for(let i=0;i<8;i++){const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a),pt=(r,w)=>[c*r-s*w,0,s*r+c*w];const A=pt(.62,-.07),B=pt(.62,.07),C=pt(.92,0);for(const n of [1,-1])for(const x of [A,B,C])ray.push(...x,0,n,0)}this.add('rays',ray);
    const gl=this.gl;this.gv=gl.createVertexArray();gl.bindVertexArray(this.gv);const G=16000;this.buf(gl.ARRAY_BUFFER,new Float32Array([-G,-G,0,G,-G,0,G,G,0,-G,-G,0,G,G,0,-G,G,0]));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
  }
  add(name,a){const gl=this.gl,v=gl.createVertexArray();gl.bindVertexArray(v);this.buf(gl.ARRAY_BUFFER,new Float32Array(a));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindVertexArray(null);this.mesh[name]={v,n:a.length/6}}
  size(max=2){const r=Math.min(devicePixelRatio||1,max),w=Math.max(1,Math.round(this.c.clientWidth*r)),h=Math.max(1,Math.round(this.c.clientHeight*r));if(this.c.width!==w||this.c.height!==h){this.c.width=w;this.c.height=h}return[w,h]}
  begin(bg){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.c.width,this.c.height);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.bg=bg}
  /* parts: per-part {m:matrix, dim, hot, hide} */
  drawCar(VP,eye,parts,o={}){
    const gl=this.gl,p=this.car;gl.useProgram(p.p);gl.bindVertexArray(this.vao);gl.uniformMatrix4fv(p.u('VP'),false,VP);gl.uniform4fv(p.u('pal'),this.pal);gl.uniform3fv(p.u('eye'),eye);gl.uniform3fv(p.u('bg'),this.bg||[0,0,0]);gl.uniform3fv(p.u('tint'),o.tint||[.13,.28,.96]);gl.uniform1f(p.u('fog'),o.fog||0);gl.uniform4fv(p.u('edge'),o.edge||[.04,.08,.12,.42]);
    const pass=(mode,ib,key,prim)=>{gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.uniform1i(p.u('mode'),mode);
      this.meta.p.forEach((t,i)=>{const s=parts[i];if(s.hide||(mode===1&&s.plain)||t[key][1]===t[key][0])return;gl.uniformMatrix4fv(p.u('M'),false,s.m);gl.uniform1f(p.u('dim'),s.dim||0);gl.uniform1f(p.u('hot'),s.hot||0);if(mode===2)gl.uniform4f(p.u('pick'),(i+1)/255,0,0,1);gl.drawElements(prim,t[key][1]-t[key][0],gl.UNSIGNED_INT,t[key][0]*4)})};
    gl.disable(gl.BLEND);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(.8,1);pass(o.pick?2:0,this.fb,'f',gl.TRIANGLES);gl.disable(gl.POLYGON_OFFSET_FILL);
    if(!o.pick&&!o.noEdge){gl.enable(gl.BLEND);pass(1,this.eb,'e',gl.LINES);gl.disable(gl.BLEND)}
    gl.bindVertexArray(null);
  }
  /* which part is under this pixel */
  pick(VP,parts,nx,ny){
    const gl=this.gl,W=320,H=Math.max(1,Math.round(320*this.c.height/this.c.width));
    if(!this.pf||this.pH!==H){this.pf=this.pf||gl.createFramebuffer();const t=gl.createTexture(),d=gl.createRenderbuffer();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,this.pf);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);this.pH=H}
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.pf);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.drawCar(VP,[0,0,0],parts,{pick:true});
    const R=3,x=clamp(Math.round(nx*W)-R,0,W-7),y=clamp(Math.round((1-ny)*H)-R,0,H-7),a=new Uint8Array(4*49);gl.readPixels(x,y,7,7,gl.RGBA,gl.UNSIGNED_BYTE,a);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    let best=-1,bd=99;for(let j=0;j<7;j++)for(let i=0;i<7;i++){const id=a[(j*7+i)*4];if(id){const d=Math.hypot(i-R,j-R);if(d<bd){bd=d;best=id-1}}}return best;
  }
  prims(VP,eye,list,fog){const gl=this.gl,p=this.pr;gl.useProgram(p.p);gl.uniformMatrix4fv(p.u('VP'),false,VP);gl.uniform3fv(p.u('eye'),eye);gl.uniform3fv(p.u('bg'),this.bg);gl.uniform1f(p.u('fog'),fog);
    for(const o of list){const m=this.mesh[o.k];gl.uniformMatrix4fv(p.u('M'),false,o.m);gl.uniform3fv(p.u('rgb'),o.c);gl.uniform1f(p.u('glow'),o.g||0);gl.uniform1f(p.u('stripe'),o.s||0);gl.uniform1f(p.u('alpha'),1);gl.bindVertexArray(m.v);gl.drawArrays(gl.TRIANGLES,0,m.n)}gl.bindVertexArray(null)}
  ground(VP,eye,w){const gl=this.gl,p=this.gr;gl.useProgram(p.p);gl.uniformMatrix4fv(p.u('VP'),false,VP);gl.uniform3fv(p.u('eye'),eye);gl.uniform3fv(p.u('bg'),this.bg);gl.uniform3fv(p.u('base'),w.base);gl.uniform1f(p.u('fog'),w.fog);gl.uniform4fv(p.u('car'),w.car);gl.uniform1f(p.u('cone'),w.cone);
    gl.uniform4fv(p.u('box'),w.box);gl.uniform1i(p.u('nb'),w.box.length/4);gl.uniform4fv(p.u('shade'),w.shade);gl.bindVertexArray(this.gv);gl.drawArrays(gl.TRIANGLES,0,6);gl.bindVertexArray(null)}
}
