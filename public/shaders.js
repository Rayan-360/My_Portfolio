const HEAD = `#version 300 es
precision highp float;
`;
// Same hills in both languages: grass and figures stand on the ground the shader paints.
const GROUND = `
float ground(float x,float sc){      // -1 gate, 0 shore, 1 night field, 2 to 3 bare sheet, 4 summit
  return sc<-.5 ? .135+.014*sin(x*3.)+.005*sin(x*17.)
       : sc<.5 ? .10+.11*smoothstep(-.15,.7,x)+.010*sin(x*9.)+.004*sin(x*23.)-.17*smoothstep(1.25,1.75,x)
       : sc<1.5 ? .185+.018*sin(x*2.+1.)+.007*sin(x*11.)
       : sc<3.5 ? .150+(sc-2.)+.016*sin(x*2.6+.4)+.005*sin(x*13.)     // sc above 2 raises the ground
       : .07+.17*exp(-pow((x-.42)/.27,2.))+.006*sin(x*14.)+.003*sin(x*37.);
}`;
const groundJS = (x, sc) => { const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, { sin, exp } = Math;
  return sc < -.5 ? .135 + .014 * sin(x * 3) + .005 * sin(x * 17)
    : sc < .5 ? .10 + .11 * ss(-.15, .7, x) + .010 * sin(x * 9) + .004 * sin(x * 23) - .17 * ss(1.25, 1.75, x)
    : sc < 1.5 ? .185 + .018 * sin(x * 2 + 1) + .007 * sin(x * 11)
    : sc < 3.5 ? .150 + (sc - 2) + .016 * sin(x * 2.6 + .4) + .005 * sin(x * 13)
    : .07 + .17 * exp(-(((x - .42) / .27) ** 2)) + .006 * sin(x * 14) + .003 * sin(x * 37); };
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  #define H(o) h21(mod(i+o,per)+.37)
  return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,vec2 per){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p,per);p*=2.;per*=2.;a*=.5;}return s;}
float fb(vec2 p){return fbm(p,vec2(4096.));}`;
const VS_FULL = HEAD + `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

const FS_NOISE = HEAD + NOISE + `in vec2 uv;out vec4 o;void main(){
  o=vec4(fbm(uv*4.,vec2(4.)),fbm(uv*16.+3.,vec2(16.)),fbm(uv*vec2(10.,120.),vec2(10.,120.)),fbm(uv*128.,vec2(128.)));}`;

// Four ink washes per scene, painted once. Each channel is ink density for one depth.
const FS_WASH = HEAD + NOISE + `in vec2 uv;out vec4 o;uniform float uScene;
float ridge(float x,float seed){float s=0.,a=.55;for(int i=0;i<6;i++){float n=vn(vec2(x,seed+float(i)*7.),vec2(4096.));s+=a*(1.-abs(2.*n-1.));x=x*2.03+3.1;a*=.47;}return s;}
float hill(vec2 p,float h,float fall,float rough){
  float t=h-p.y+(fb(p*vec2(60.,60.))-.5)*.012*rough;
  float body=smoothstep(-.002,.005+.01*(1.-rough),t);
  float wash=exp(-max(t,0.)/fall);
  float lean=(vn(vec2(p.x*3.3,h*9.),vec2(4096.))-.5)*3.2;     // each face of the rock slopes its own way
  float cun=fb(vec2(p.x*30.+t*24.*lean,t*9.+p.x*7.));         // texture strokes in the rock
  float strokes=smoothstep(.44,.70,cun)*smoothstep(.30,.6,fb(p*9.+3.))*1.25*rough;
  float pool=fb(p*vec2(5.,8.)+7.);                            // uneven water in the wash
  return body*(wash*(.35+.55*pool+.75*strokes)+exp(-max(t,0.)*70.)*.28*rough);
}
void main(){
  vec2 p=vec2(mix(-1.4,2.6,uv.x),uv.y);vec4 d;
  if(uScene<.5){
    float side=smoothstep(-.75,.5,p.x);
    d.r=hill(p,.24+.46*pow(ridge(p.x*1.25+2.,3.),1.35)*mix(.42,1.,side),.13,.45);
    d.g=hill(p,.14+.36*pow(ridge(p.x*1.9+5.,21.),1.4)*mix(.5,1.,smoothstep(-.4,.9,p.x)),.085,.9);
    float land=smoothstep(.30,.62,vn(vec2(p.x*1.6+1.7,4.),vec2(4096.)));
    d.b=hill(p,.10+.20*land*ridge(p.x*2.6,40.)*1.3,.07,1.)*smoothstep(.02,.2,land);
    float w=fb(vec2(p.x*7.,p.y*110.));
    d.a=smoothstep(.56,.72,w)*smoothstep(.265,.19,p.y)*smoothstep(.0,.12,p.y);
  }else if(uScene>3.5){                                               // summit: sharp peaks standing out of cloud
    d.r=hill(p,.20+.42*pow(ridge(p.x*1.5+3.,90.),1.6),.12,.8);
    d.g=hill(p,.11+.36*pow(ridge(p.x*2.1+6.,97.),1.7),.07,1.);
    d.b=hill(p,.05+.25*pow(ridge(p.x*2.9+2.,104.),1.6),.05,1.);
    d.a=smoothstep(.45,.85,fb(vec2(p.x*1.3,p.y*7.)+fb(p*3.)))*smoothstep(.4,.7,p.y);
  }else if(uScene>1.5){                                               // gate: steep valley walls and a line of cedars
    d.r=hill(p,.22+.42*ridge(p.x*.85+11.,120.),.17,.4);
    d.g=hill(p,.15+.30*pow(ridge(p.x*1.6+2.,131.),1.2),.09,.8);
    float cx=p.x*17.,id=floor(cx),q=abs(fract(cx)-.5)*2.,tall=.10+.13*h21(vec2(id,3.));
    float tree=.13+tall*(1.-pow(q,.75))-.02*fb(p*50.);
    d.b=hill(p,mix(.13,tree,step(.25,h21(vec2(id,9.)))),.10,.5)*.75;
    d.a=0.;
  }else{
    d.r=hill(p,.27+.24*ridge(p.x*.9+8.,60.),.16,.25);
    d.g=hill(p,.20+.17*ridge(p.x*1.4+1.,71.),.10,.5);
    d.b=hill(p,.19+.045*fb(vec2(p.x*26.,1.))+.05*ridge(p.x*3.,80.),.09,1.);
    float c=fb(vec2(p.x*1.6,p.y*9.)+fb(p*3.)*1.2);
    d.a=smoothstep(.45,.8,c)*smoothstep(.35,.6,p.y);
  }
  o=clamp(d,0.,1.);
}`;

const FS_SCENE = HEAD + GROUND + `in vec2 uv;out vec4 o;
uniform sampler2D uWash,uNoise;uniform float uAspect,uS,uCam,uScene,uWind,uIntro;
float wash(vec2 w,float par,int c){vec2 q=vec2((w.x+uCam*par+1.4)/4.,min(w.y,.998));return texture(uWash,q)[c];}
void main(){
  vec2 w=vec2((uv.x-.5)*uAspect*uS,uv.y*uS);
  vec4 n=texture(uNoise,w*.55),n2=texture(uNoise,w*1.7+.3);
  float up=uv.y;
  bool night=uScene>.5,dawn=uScene>3.5,gate=uScene<-.5;
  vec3 paper=night?mix(vec3(.50,.555,.61),vec3(.135,.16,.20),smoothstep(.16,.95,up+(n.r-.5)*.35)):vec3(.935,.932,.91);
  if(dawn)paper=mix(vec3(.83,.47,.37),vec3(.43,.045,.05),smoothstep(.10,.62,up+(n.r-.5)*.30));
  vec3 ink=dawn?vec3(.085,.03,.04):night?vec3(.045,.055,.075):vec3(.075,.085,.10);
  #define RV(k) smoothstep(0.,.45,uIntro*2.1-k-n.r*.9)
  vec3 c=paper;
  // Moon: bare paper, shown by painting the sky around it
  vec2 mp=night?vec2(-.02-uCam*.03,uS*mix(.80,.46,smoothstep(1.1,.6,uAspect))):vec2(uAspect*uS*.18-uCam*.04,uS*.80);
  if(gate||dawn||(night&&uAspect<.8))mp.y=9.;
  float R=night?.05:.066,dm=length(w-mp)+(n2.g-.5)*.004;
  float sky=(night?.12:.05)+smoothstep(.36,.72,texture(uNoise,w*vec2(.28,.5)+vec2(-uWind*.006,.1)).r)*(night?.30:.27);
  sky=(sky*smoothstep(.42,.95,up)+exp(-max(dm-R,0.)*6.5)*(night?.0:.26))*smoothstep(R-.003,R+.005,dm);
  c=mix(c,ink,sky*(.7+.6*n2.r)*RV(.0));
  if(night){float g=1.-smoothstep(R-.004,R+.003,dm);c=mix(c,vec3(.93,.925,.89)*(.9+.16*n2.g),g);c+=vec3(.20,.22,.24)*exp(-max(dm-R,0.)*7.)*(1.-g);c=mix(c,ink,wash(w,.05,3)*(dawn?.22:.38));}
  float mist=smoothstep(.36,.68,texture(uNoise,vec2(w.x*.35-uWind*.012+uCam*.2,w.y*.9)).r);
  float low=smoothstep(.52,.2,w.y);
  c=mix(c,ink,wash(w,.10,0)*(night?.55:.52)*RV(.1));
  c=mix(c,paper,mist*low*.45);
  c=mix(c,ink,wash(w,.22,1)*(night?.8:.78)*RV(.3));
  c=mix(c,paper,mist*low*.35);
  if(!night)c=mix(c,ink,wash(w+vec2(sin(uWind*.4)*.004,0.),.34,3)*.5*RV(.5));
  c=mix(c,ink,wash(w,.42,2)*.95*RV(.5));
  float x=w.x+uCam,g=ground(x,uScene)+(texture(uNoise,vec2(x*1.4,.2)).g-.5)*.03,t=g-w.y;
  float body=smoothstep(-.001,.006,t),tex=texture(uNoise,vec2(x*.9-t*1.5,t*2.2)).g;
  float dn=night?.93:exp(-max(t,0.)*(6.+7.*texture(uNoise,vec2(x*.7,.6)).r))*.95+smoothstep(.47,.7,tex)*.16*exp(-max(t,0.)*3.);
  c=mix(c,night?ink:paper,body*(night?.0:.85)*RV(.6));
  c=mix(c,ink,body*clamp(dn,0.,1.)*RV(.6));
  o=vec4(c,1.);
}`;

const VS_SPRITE = HEAD + `out vec2 uv;uniform vec4 uRect;uniform float uAspect,uS,uCam;void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 p=uRect.xy+uv*uRect.zw;p.x-=uCam;gl_Position=vec4(p.x/(uAspect*uS)*2.,p.y/uS*2.-1.,0,1);}`;
const FS_SPRITE = HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uTex,uNoise;uniform float uCloth,uWind,uGust,uIntro;void main(){
  vec2 q=uv;
  if(uCloth>1.5){}                                                    // timber stands still
  else if(uCloth>.5){float k=smoothstep(.36,1.,uv.x);q.y+=(sin(uv.x*13.-uWind*9.)*.035+sin(uv.x*27.-uWind*15.)*.012)*k*(1.+uGust*.6);}
  else{float k=uv.y*uv.y;q.x-=(sin(uv.y*5.-uWind*2.6+uv.x*3.)*.006+sin(uv.x*22.+uv.y*14.-uWind*8.)*.0022+uGust*.014)*k;}
  vec4 c=texture(uTex,q);
  o=c*smoothstep(0.,.4,uIntro*2.2-.75-texture(uNoise,uv*.8).r*.9);
}`;

const VS_GRASS = HEAD + GROUND + `layout(location=0)in vec2 v;layout(location=1)in vec4 a;layout(location=2)in vec4 b;
uniform float uAspect,uS,uCam,uScene,uWind,uGust,uIntro,uPx;out vec3 k;out float tone,thin;
void main(){float t=v.x,h=a.z*smoothstep(0.,.35,uIntro*1.7-.95-b.x*.04);
  float wv=.5*sin(a.x*5.-uWind*4.+b.x*.5)+.3*sin(a.x*13.-uWind*7.5+b.x)+.2*sin(uWind*11.+b.x*9.);
  float bend=b.y+.55+wv*.42+uGust*.55;
  float x=(a.x-uCam)*a.y,y=ground(a.x,uScene)-(a.y-1.)*.5-.008;
  float plume=b.w*smoothstep(.55,.72,t)*smoothstep(1.02,.86,t);
  float wd=a.w*((1.-t)*.9+.12+plume*4.2);
  thin=min(1.,wd/(uPx*1.1));wd=max(wd,uPx*1.1);
  vec2 p=vec2(x+bend*t*t*h*.8,y+h*t*(1.-.32*bend*t));
  p+=normalize(vec2(1.,-bend*t*.9))*v.y*wd;
  k=vec3(t,v.y,plume);tone=b.z;
  gl_Position=vec4(p.x/(uAspect*uS)*2.,p.y/uS*2.-1.,0,1);}`;
const FS_GRASS = HEAD + `in vec3 k;in float tone,thin;out vec4 o;uniform float uScene;uniform sampler2D uNoise;void main(){
  float e=1.-smoothstep(.55,1.,abs(k.y));
  float fluff=mix(1.,smoothstep(.36,.6,texture(uNoise,vec2(k.y*.7+tone*7.+k.x*1.5,k.x*3.6+tone*3.)).g+.16*(1.-abs(k.y))-.03),min(1.,k.z*1.4));
  bool day=abs(uScene-1.)>.5;
  vec3 c=day?mix(vec3(.06,.07,.085),vec3(.42,.44,.45),tone*tone):mix(vec3(.13,.16,.20),vec3(.84,.85,.83),tone*(.25+.75*k.x));
  float al=e*fluff*(day?.92:.55+.4*tone)*thin;
  o=vec4(c*al,al);}`;

const VS_LEAF = HEAD + `layout(location=0)in vec2 v;layout(location=1)in vec4 a;uniform float uAspect,uS,uCam,uWind,uTime,uSize;out vec2 q;out float tone;void main(){
  float L=uAspect*uS+.5,sp=.35+a.z*.5;
  float x=mod(a.x*L+uWind*sp-uCam*sp*1.6,L)-.5*L;
  float y=mod(a.y*1.15*uS+.07*sin(x*3.+a.w*30.)+.03*sin(x*8.+a.w*50.)-uWind*.035*sp,1.15*uS)-.07;
  float r=uWind*(2.+a.w*4.)+a.w*40.,f=uWind*(3.+a.x*4.)+a.y*30.,s=mix(.0045,.0135,a.z*a.z)*uSize;
  vec2 p=v*s*vec2(1.,.25+.75*abs(cos(f)));p=mat2(cos(r),sin(r),-sin(r),cos(r))*p;
  q=v;tone=.75+.35*cos(f);
  gl_Position=vec4((x+p.x)/(uAspect*uS)*2.,(y+p.y)/uS*2.-1.,0,1);}`;
const FS_LEAF = HEAD + `in vec2 q;in float tone;out vec4 o;uniform float uIntro,uPale;void main(){
  float ang=atan(q.y,q.x),r=length(q),lobe=.52+.40*pow(abs(cos(ang*2.5)),1.6);      // five-pointed maple leaf
  float a=(1.-smoothstep(lobe-.10,lobe+.02,r))*smoothstep(.7,1.,uIntro);
  o=vec4(mix(vec3(.70,.105,.095),vec3(.93,.80,.70),uPale)*tone*a,a);}`;

const VS_GUST = HEAD + `layout(location=0)in vec2 v;layout(location=1)in vec4 a;uniform float uAspect,uS,uWind,uGust;out vec2 k;out float al;void main(){
  float L=uAspect*uS,ph=fract(uWind*(.16+.12*a.z)+a.x),len=.35+.5*a.w;
  float x=mix(-.5*L-.05,.5*L+len+.05,ph)-(1.-v.x)*len;
  #define Y(X) (.055*sin((X)*3.1+a.y*20.+uWind*.5)+.02*sin((X)*8.+a.z*30.))
  float y=uS*(.16+a.y*.62)+Y(x),dy=(Y(x+.01)-Y(x))/.01;
  vec2 nrm=normalize(vec2(-dy,1.));
  vec2 p=vec2(x,y)+nrm*v.y*(.0007+.0016*a.w)*(.4+sin(v.x*3.14));
  k=v;al=sin(v.x*3.14159)*(.28+.72*uGust);
  gl_Position=vec4(p.x/L*2.,p.y/uS*2.-1.,0,1);}`;
const FS_GUST = HEAD + `in vec2 k;in float al;out vec4 o;uniform float uInk,uIntro;void main(){
  float a=al*(1.-smoothstep(.3,1.,abs(k.y)))*smoothstep(.8,1.,uIntro)*mix(.42,.6,uInk);
  o=vec4(mix(vec3(.22,.24,.27),vec3(.93,.94,.92),uInk)*a,a);}`;

// The transition. "d" is how long ago ink reached this point of the paper.
const FS_INK = HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uA,uB,uSoak,uNoise;uniform float uInk,uFade,uAspect,uS,uSeed,uLift;
void main(){
  vec2 w=vec2(uv.x*uAspect,uv.y)*1.;
  vec4 n=texture(uNoise,w*1.3),f=texture(uNoise,w*4.1+.2);
  vec3 c;
  if(uFade>=0.)c=mix(texture(uA,uv).rgb,texture(uB,uv).rgb,uFade);
  else if(uInk<=0.)c=texture(uA,uv).rgb;
  else if(uInk>=1.)c=texture(uB,uv).rgb;
  else{
    float arr=texture(uSoak,(uLift>.5?vec2(uv.x,1.-uv.y):uv)+(n.rg-.5)*.03).r+(n.g-.5)*.05+(f.g-.5)*.035;
    float d=uInk*1.62-.03-arr;
    vec2 pull=(f.rg-.5)*.012*smoothstep(-.1,.0,d);                   // wet paper distorts the picture
    vec3 A=texture(uA,uv+pull).rgb,B=texture(uB,uv+pull*(1.-smoothstep(.2,.6,d))).rgb;
    float damp=smoothstep(-.13,.01,d);damp*=damp*(.3+1.1*n.g);                   // water runs ahead of pigment
    float soft=mix(.010,.10,smoothstep(.42,.62,texture(uNoise,w*.8+.6).r));   // sharp where dry, feathered where wet
    float wet=smoothstep(0.,soft,d);wet*=mix(1.,.75+.5*f.g,1.-wet);
    float rim=exp(-pow((d-.012)/.013,2.))*step(soft,.05);                            // pigment gathers at the edge
    vec3 ink=mix(vec3(.035,.042,.055),vec3(.20,.225,.26),smoothstep(.42,.75,n.r)*smoothstep(.05,.22,d)*.8);
    ink=mix(ink,vec3(.02,.025,.035),rim);
    if(uLift>.5)ink=mix(mix(vec3(.80,.80,.78),vec3(.52,.55,.58),smoothstep(.4,.7,n.r)*.7),vec3(.03,.035,.05),rim);  // clean water lifting the night
    c=mix(A,A*vec3(.50,.53,.57),damp*.6);
    c=mix(c,ink,wet);
    c=mix(c,B,smoothstep(.16,.46,d+(n.r-.5)*.28));
  }
  float fib=texture(uNoise,w*vec2(1.1,1.4)).b,gr=texture(uNoise,w*3.3+uSeed).a;
  c*=1.+(fib-.5)*.05+(gr-.5)*.13;                                     // paper fibre and tooth
  c*=1.-.16*pow(length((uv-.5)*vec2(1.,.9)),2.5)*2.;
  o=vec4(c,1.);
}`;

// ---- The brush: a bare sheet, whatever has been painted on it, and a strip of ground.
const FS_SHEET = HEAD + GROUND + `in vec2 uv;out vec4 o;uniform sampler2D uWash,uNoise,uSim;uniform vec4 uPix;uniform float uAspect,uS,uCam,uWind,uScene;
void main(){
  vec2 w=vec2((uv.x-.5)*uAspect*uS,uv.y*uS);
  vec4 n=texture(uNoise,w*.55),f=texture(uNoise,w*3.1);
  vec3 paper=vec3(.945,.942,.92),ink=vec3(.075,.085,.10);
  vec3 c=mix(paper,ink,(smoothstep(.5,.8,n.r)*.07+smoothstep(.75,1.,uv.y)*.06));
  c=mix(c,ink,texture(uWash,vec2((w.x*.8+1.9)/4.,clamp((w.y-uScene+2.)*1.55-.06,0.,.998))).r*.20);
  vec4 s=texture(uSim,uv);
  vec2 e=uPix.xy*1.5;
  vec2 ex=texture(uSim,uv+vec2(e.x,0.)).rg+texture(uSim,uv-vec2(e.x,0.)).rg+texture(uSim,uv+vec2(0.,e.y)).rg+texture(uSim,uv-vec2(0.,e.y)).rg;
  vec2 rim=max(s.rg-ex*.25,0.)*2.2;                                   // pigment dries darkest at its edge
  vec2 k=1.-exp(-(s.rg*(.8+.7*f.g)+rim)*3.1);
  c=mix(c,vec3(.62,.085,.08),k.g*.96);
  c=mix(c,vec3(.045,.05,.065),k.r*.97);
  c*=1.-.10*smoothstep(.02,.35,s.b);                                    // wet paper
  float x=w.x+uCam,g=ground(x,uScene)+(texture(uNoise,vec2(x*1.4,.2)).g-.5)*.025,t=g-w.y,b=smoothstep(-.001,.006,t);
  c=mix(c,paper,b*.9);
  c=mix(c,ink,b*exp(-max(t,0.)*(9.+8.*texture(uNoise,vec2(x*.7,.6)).r))*.95);
  o=vec4(c,1.);
}`;
