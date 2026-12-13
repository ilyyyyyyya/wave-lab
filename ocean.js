import { dispersion, G } from "./figures.js";
import * as T from "three";
import { profile, envelope, N, span } from "./profile.js";
function randomStream() {
  let seed = 33871;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
// Seamless multiscale heights and their slopes, baked once for the water and sky.
function patterns() {
  const n = 512,
    rand = randomStream(),
    data = new Uint8Array(n * n * 4),
    field = new Float32Array(n * n);
  const grid = Float32Array.from({ length: n * n }, () => rand() - 0.5);
  for (let size = 8; size <= 256; size *= 2) {
    const k = size / n,
      amp = 0.67 * (8 / size) ** 0.62;
    for (let y = 0; y < n; y++) {
      const iy = (y * k) | 0,
        r = iy * size,
        next = ((iy + 1) % size) * size,
        dy = y * k - iy,
        v = dy * dy * (3 - 2 * dy);
      for (let x = 0; x < n; x++) {
        const ix = (x * k) | 0,
          j = (ix + 1) % size,
          dx = x * k - ix,
          u = dx * dx * (3 - 2 * dx);
        field[y * n + x] +=
          amp *
          ((grid[r + ix] * (1 - u) + grid[r + j] * u) * (1 - v) +
            (grid[next + ix] * (1 - u) + grid[next + j] * u) * v);
      }
    }
  }
  const byte = (v) => Math.min(255, Math.max(0, 128 + v * 255));
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = i - x;
    data[4 * i] = byte(field[i]);
    data[4 * i + 1] = byte(
      6 * (field[y + ((x + 1) % n)] - field[y + ((x + n - 1) % n)]),
    );
    data[4 * i + 2] = byte(
      6 *
        (field[(i + n) % field.length] -
          field[(i + field.length - n) % field.length]),
    );
    data[4 * i + 3] = rand() * 255;
  }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const common = `
uniform sampler2D tex;
uniform float faceScale,phase,clock,wind,chop,cut,section,kind,period,spread,compression,fetchWind,cloud,scale,exposure;
uniform vec3 buoy,sun,deep,crest,skyLow,skyHigh,beam;
const float tau=6.28318530718;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float noiseAt(vec2 p){return texture(tex,p).r;}
float turbulence(vec2 p){
 return .65*noiseAt(p)+.24*noiseAt(mat2(3.,4.,-4.,3.)*p)+.11*noiseAt(p*17.);
}
`;
const atmosphere = `
vec3 sky(vec3 d){
 float mu=sat(dot(sun,d)), h=max(.0,d.y);
 vec3 c=mix(skyLow,skyHigh,1.-exp(-h*4.45));
 return c+beam*(.28*pow(mu,7.)+.35*pow(mu,90.)+.45*pow(mu,460.));
}
vec3 grade(vec3 c){
 c=max(vec3(0.),c);
 // Shoulder for the glints and the bright edges of the clouds.
 c=min(c,vec3(.69))+.31*(1.-exp(-max(vec3(0.),c-.69)*3.23));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 return (c+(grain-.5)*.015)*exposure;
}
`;
const skyShader =
  atmosphere +
  `
varying vec3 direction;
void main(){
 vec3 d=normalize(direction);
 float h=max(d.y,.0);
 float mu=sat(dot(d,sun));
 vec2 p=d.xz/(h+.057)*.115+vec2(cos(phase*tau),sin(phase*tau))*.008;
 float wisps=turbulence(p*vec2(.34,1.1)+turbulence(p*1.35)*.12);
 vec3 col=sky(d);
 float cover=smoothstep(.32,.68,wisps)*.18*smoothstep(0.,.27,h);
 col=mix(col,skyLow,cover);
 vec2 st=p*1.13+.043*turbulence(p*2.);
 float v=turbulence(st);
 float density=smoothstep(.68-cloud*.26,.86-cloud*.25,v)*smoothstep(.0,.054,h);
 float rim=sat(.43+3.4*(v-turbulence(st-sun.xz*.009)));
 vec3 clouds=mix(skyHigh*.74,skyLow,.45+.52*rim)+beam*(.18+pow(mu,14.)*.68)*rim;
 col=mix(col,clouds,density*.94);
 float disc=length(d-sun);
 col+=beam*(1.-density*.9)*(2.*(1.-smoothstep(.009,.011,disc))+.32*exp(-disc*41.));
 col=mix(col,skyLow,smoothstep(.0,.036,-d.y));
 gl_FragColor=vec4(grade(col),1.);
}`;
const sectionCurve = `
uniform sampler2D table;
vec2 pt(int i,int j){
 vec4 c=texelFetch(table,ivec2(j/2,i),0);
 return j%2==0?c.xy:c.zw;
}
int row(float x){return int(clamp(floor(x*64.+512.5),0.,1024.));}
vec2 curve(int i,float q){
 int seg=min(5,int(max(q,0.)));
 float a=clamp(q-float(seg),0.,1.);
 float b=1.-a;
 int j=seg*3;
 return b*b*b*pt(i,j)+3.*a*b*b*pt(i,j+1)+3.*a*a*b*pt(i,j+2)+a*a*a*pt(i,j+3);
}
`;
const waveVS =
  sectionCurve +
  `
varying vec3 P;
varying vec4 surf;
varying vec2 coord;
varying vec3 smoothN;
vec3 train(vec2 dir,vec2 x,float wavelength,float height,float angle){
 float k=tau/wavelength;
 float a=k*dot(dir,x)-angle;
 return vec3(dir.x*cos(a)*.46,sin(a),dir.y*cos(a)*.46)*height;
}
void main(){
 float x=position.x;
 float q=position.y;
 float a=phase*tau;
 if(kind<.5){
 vec2 cp=curve(row(x),q);
 vec2 edge=pt(row(x),19);
 float k=edge.x;
 float broken=edge.y;
 vec2 L=curve(row(x)-1<0?0:row(x)-1,q);
 vec2 R=curve(min(1024,row(x)+1),q);
 vec2 dq=q<=0.||q>=6.?vec2(-1.,0.):curve(row(x),q+.01)-curve(row(x),q-.01);
 smoothN=normalize(cross(vec3(.03125,R.y-L.y,R.x-L.x),vec3(.0,dq.y,dq.x)));
 float z=cp.x+max(0.,-q)*5.-max(0.,q-6.)*5.;
 P=vec3(x,cp.y,z);
 float lip=exp(-sq((q-4.)*3.3))*smoothstep(.24,.92,k);
 float wash=smoothstep(.72,1.,k)*smoothstep(.62,1.42,z/scale)*(1.-smoothstep(.94,1.35,q));
 float white=max(broken*smoothstep(.08,.9,q)*(1.-smoothstep(4.8,5.8,q)),wash);

 float u=clamp(q,0.,6.);
 float lengthwise=(u-1.)*.76+min(0.,q)*5.+max(0.,q-6.)*5.;
 lengthwise-=max(0.,1.-u)*1.25;
 lengthwise+=max(0.,u-5.)*3.;
 // On the outside of the lip the sheet falls towards the tip.
 // Mirror the texture path around that tip to meet the rising face.
 float sheet=smoothstep(.2,.68,k);
 lengthwise-=2.*sheet*max(0.,lengthwise-2.28)*(1.-smoothstep(5.1,6.,u));
 coord=vec2(x,lengthwise);
 vec2 flow=coord/10.+vec2(0.,-phase);
 float dist=smoothstep(1.45,5.,abs(z));
 vec2 sea=P.xz;
 vec3 sw=train(vec2(.34,.94),sea,4.85,.067,a*2.)+
         train(vec2(-.22,.98),sea,2.13,.038,a*3.)+
         train(vec2(.85,-.53),sea,1.13,.016,a*5.);
 vec3 micro=train(vec2(-.36,.93),sea,.65,.009,a*8.)+
           train(vec2(.45,.89),sea,.36,.004,a*11.)+
           train(vec2(.66,-.75),sea,.28,.003,a*13.);
 float wrinkle=noiseAt(flow*3.)-.5;
 float rough=noiseAt(flow*9.+.1*wrinkle)-.5;
 float grit=noiseAt(flow*17.)-.5;
 float crestBump=(wrinkle*.037+rough*.017+grit*.006)*chop;
 float bump=crestBump+lip*(rough*.038+grit*.021)+(abs(rough)*.042+grit*.022+wrinkle*.115)*white;
 float fade=section>.5?1.-smoothstep(cut-.18,cut,x):1.;
 P+=fade*(vec3(0.,bump,.52*bump)+sw*dist+micro*chop*(1.-smoothstep(.93,1.46,q)));
 surf=vec4(k,lip,white,q);
 }else{
  // A broader patch outside the surf zone. Periods in seconds, distances in metres.
  vec2 domain=position.z*vec2(0.,1.)+vec2(x,0.);
  float T=period, l=1.5613*T*T;
  float ratio=compression;

  float spacing=kind>3.5&&kind<4.5?114.:50.;
  vec2 b=domain*spacing;
  // Ease into the shallow patch from offshore. Integrate k along the ramp
  // so crests keep moving without a discontinuity in phase.
  if(kind>4.5){
    float u=sat((domain.y+5.)/5.);
    float integral=5.*(u*u*u-.5*u*u*u*u)+max(domain.y,0.);
    b.y=(domain.y+(integral-2.5)*(ratio-1.))*spacing/ratio;
  }
  float amp=min(.216*pow(ratio,.33),.085*l/(ratio*spacing));
  vec3 wave=train(vec2(0.,1.),b,l/ratio,amp,tau*clock/T-1.5708);
  if(kind>4.5)wave+=train(vec2(.23,.97),b,l*.63/ratio,amp*.16,tau*clock/(T*.79)+.7);
  if(kind>3.5&&kind<4.5){
    float second=T+spread;
    wave=(wave+train(vec2(0.,1.),b,1.5613*second*second,amp,tau*clock/second-1.5708))*.88;
  }
  float force=fetchWind/60.;
  if(kind<1.5)wave=force*force*(train(vec2(.6,.8),domain,2.1,.123,clock*1.4)+train(vec2(-.3,.954),domain,1.5,.089,clock*2.)+train(vec2(.15,.99),domain,.87,.046,clock*2.45));
  P=vec3(domain.x,.0,domain.y)+wave;
  P.y+=chop*.024*(noiseAt(domain*.37+vec2(0.,-clock*.059))-.5);
  coord=vec2(P.x,-P.z);
  surf=vec4(0.);
  smoothN=vec3(0.,1.,0.);
 }
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
// A second view from the sun locates the first surface along each light ray.
// Green light survives longer than red along a path through the lip.
const lightSpace = `
 uniform sampler2D shadowDepth;
 uniform mat4 lightSpace;
 vec3 sunSpace(vec3 p){return (lightSpace*vec4(p,1.)).xyz*.5+.5;}
 float thickness(vec3 q){
  float z=texture(shadowDepth,q.xy).x;
  vec2 border=abs(q.xy-.5);
  return max((q.z-z)*23.9-.019,0.)*(1.-smoothstep(.44,.5,max(border.x,border.y)));
 }
`;
const waterShader =
  atmosphere +
  lightSpace +
  `
varying vec3 P,smoothN;
varying vec4 surf;
varying vec2 coord;
void main(){
 if(section>.5 && P.x>cut) discard;
 vec3 v=normalize(cameraPosition-P);
 float dist=length(cameraPosition-P);
 float k=surf.x,lip=surf.y,white=surf.z;
 vec2 p=coord*.1+vec2(0.,-phase);
 // Thin streams stretch over the lip. Distort their paths with larger eddies.
 vec2 eddy=texture(tex,p*vec2(2.,1.)+vec2(phase,0.)).rg-.5;
 p.x+=.010*eddy.x+.0011*eddy.y;
 p.y+=.012*eddy.x;
 if(kind>.5)p=coord*.1+vec2(.005,-.028)*clock;
 vec4 a=texture(tex,p*vec2(4.,3.));
 vec4 b=texture(tex,p*vec2(9.,5.)+vec2(.048*a.r,.016*a.r));
 vec4 c=texture(tex,p*vec2(19.,11.)+a.gb*.052);
 vec2 d=texture(tex,p*vec2(43.,27.)+.17*b.r).gb;
 float lines=(a.r*.32+b.r*.33+c.r*.23+d.x*.12);
 vec3 N=normalize(cross(dFdx(P),dFdy(P)));
 vec3 S=normalize(smoothN);
 if(dot(S,N)<0.)S=-S;
 float planar=smoothstep(.12,.82,abs(N.y));
 if(kind<.5)N=normalize(mix(N,S,.72*(1.-smoothstep(1.,2.5,abs(P.z)))*(1.-smoothstep(4.,5.,abs(P.x)))*(1.-smoothstep(.1,.45,lip+white))));
 vec3 bit=normalize(cross(N,vec3(1.,0.,.001)));
 vec3 tangent=cross(bit,N);
 vec2 ripple=(a.gb-.5)*.21+(b.gb-.5)*.17+(c.gb-.5)*.105+(d-.5)*.086;
 ripple*=vec2(1.12, .61+.61*planar);
 N=normalize(N+chop*(tangent*ripple.x+bit*ripple.y));
 if(dot(N,v)<0.)N=-N;
 vec3 R=reflect(-v,N);
 float fresnel=.025+.92*pow(1.-sat(dot(N,v)),4.6);
 float inside=smoothstep(.16,.68,k)*(1.-smoothstep(.65,1.38,P.z/scale))*(1.-smoothstep(.49,.95,.185+(P.y-.185)/faceScale))*(1.-smoothstep(3.92,4.49,surf.w));
 float light=sat(.48+.52*dot(N,sun));
 float back=pow(sat(dot(-v,sun)),2.5);
 float height=sat(.185+(P.y-.185)/faceScale);
 float transmission=pow(height,1.78)*(.63+.46*back+.19*light);
 if(kind>.5) transmission=.07+sat(P.y+.09)*.51;
 float veins=.4*(a.r-.5)+.51*(b.r-.5)+.2*(c.r-.5);
 float scattering=sat(transmission*(.86+.47*veins)+.028*light);
 float shade=0.,through=0.;
 if(kind<.5){
   vec3 q=sunSpace(P);
   // Filter the transmitted light, so a single far blocker cannot
   // black out the entire footprint at the edge of a wave's shadow.
   vec2 radius=vec2(.0019,.0031)*(1.+1.6*sat(1.-height));
   float extinction=1.67*(1.+.38*veins);
   vec2 axis=vec2(.92388,.38268);
   for(int j=0;j<8;j++){
     float path=thickness(q+vec3(axis*radius*(j%2==0?.52:1.18),0.));
     through+=.125*exp(-extinction*path);
     axis=mat2(.7071,.7071,-.7071,.7071)*axis;
   }
   shade=smoothstep(.10,.79,1.-through);

   scattering*=.48+.48*through;
   scattering+=sat(.32+.32*back)*through*sat(height+.08)*(.82+veins);
 }
 vec3 col=mix(deep,crest,scattering);
 col+=crest*(.029+.13*veins+.085*height*light+.026*planar);
 col*=1.-.42*inside;
 if(kind<.5){
  col*=mix(vec3(1.),vec3(.61,.82,.93),shade);
  col+=vec3(.32,.36,.2)*crest*through*back*smoothstep(.62,1.,height);
 }
 vec3 refl=mix(deep*.82+crest*.09,sky(R),smoothstep(-.065,.165,R.y));
 refl=mix(refl,deep+(.14+.21*sat(R.y))*crest,inside*.88);
 // The falling sheet shades the reflected sky across the trough.
 refl=mix(refl,deep+.15*crest,shade*.58*(1.-smoothstep(.08,.54,P.y)));
 col=mix(col,refl,fresnel);
 float spec=sat(dot(R,sun));
 col+=beam*(1.-.98*inside)*(1.-.94*shade)*((.16+.36*fresnel)*pow(spec,62.)+1.47*pow(spec,870.)+2.1*pow(spec,5300.));
 float foam=0.;
 float dots=.5;
 float foamGrain=.5;
 if(kind<.5){
 float froth=turbulence(p*8.+.13*vec2(b.r,c.r));
 float breakup=abs(froth-.52);
 float lace=smoothstep(.53,.78,lines+.12*(a.r-.5));
 dots=texture(tex,p*39.+c.gb*.14).r;
 foamGrain=texture(tex,p*61.+b.r*.08).r;
 float strand=texture(tex,p*vec2(46.,4.)+vec2(.024*a.r+.009*c.r,0.)).r;
 float litEdge=smoothstep(.2,.8,k)*smoothstep(.36,.72,height);
 float filament=texture(tex,p*vec2(127.,7.)+vec2(.02*b.r,.006*c.r)).r;
 float jet=smoothstep(.16,.61,k)*smoothstep(.24,.94,lip);
 // Stretch the surface detail along the flow, then break it into threads.
 float fine=texture(tex,p*vec2(73.,6.)+vec2(.036*b.r,.06*a.r)).r;
 float streak=pow(sat(.5+(fine-.5)*.85+(filament-.5)*.29),3.);
 float facing=sat(1.-abs(dot(N,v)));
 col+=crest*(streak-.13)*(.15+.37*through)*litEdge;
 col+=skyLow*streak*facing*litEdge*(.1+.2*through);
 col+=.12*crest*through*litEdge*smoothstep(.49,.92,a.r);
 float fringe=smoothstep(.52,.78,filament*.52+strand*.27+dots*.21);
 col+=.11*crest*(filament-.5)*litEdge;
 col+=beam*(.21*fringe*litEdge+.13*fringe*lip);
 col+=crest*(strand-.5)*(.018+.21*litEdge);
 col+=mix(crest,beam,.42)*pow(strand,5.)*litEdge*.3;
 foam=smoothstep(.12,.54,white*(.49+.61*lines)+lip*(.05+.49*froth+.42*(strand-.5))+.065*lace+.39*(dots-.54)+.14*veins-.045+.16*(foamGrain-.5));
 foam=max(foam,smoothstep(.078,.01+.078,.078+white*.1-breakup)*smoothstep(.08,.9,white)*.8);
 foam=max(foam,jet*(.23+.48*fringe+.28*(dots-.5)));
 // Shallow bubbles and a bright, torn edge where the lip enters the trough.
 float impact=smoothstep(.67,1.,k)*(1.-smoothstep(.08,.46,height));
 float contact=exp(-sq((P.z/scale-1.02)*4.1))*impact;
 vec2 frothUV=P.xz*vec2(1.7,1.1)-vec2(0.,phase*2.);
 float air=turbulence(frothUV+.23*a.r+.1*c.r);
 float laceEdge=smoothstep(.36,.66,air+.24*(foamGrain-.5));
 foam=max(foam,contact*(.24+.77*laceEdge));
 foam=max(foam,impact*lip*(.35+.62*laceEdge));
 // Lacy whitewater: pockets of clean water and narrow rims of entrained air.
 vec2 tile=p*5.+.12*vec2(a.r,b.r)+.021*c.gb;
 float cells=texture(tex,tile).r*.57+texture(tex,tile*2.4).r*.25+dots*.18;
 float rim=1.-smoothstep(.008,.057,abs(cells-.45));
 float frothy=smoothstep(.08,.67,white);
 foam=mix(foam,.24+.66*smoothstep(.35,.57,cells)+rim*.32+.18*foamGrain,frothy);
 foam=max(foam,rim*.41*smoothstep(.07,.55,white+lip*.45));
 foam=max(foam,lace*.055*smoothstep(.13,.88,k));
 }else if(kind<1.5){
   foam=smoothstep(.08,.17,P.y)*smoothstep(.51,.72,lines);
 }
 if(kind>1.5&&kind<2.5){
  vec3 dc=buoy-P;
  float r=length(dc.xz);
  col*=.55+.45*smoothstep(.125,.32,r);
  vec3 ray=dc-R*max(0.,dot(R,dc));
  col=mix(col,vec3(.87,.21,.044),.65*(1.-smoothstep(.11,.18,length(ray))));
  foam+=.45*(1.-smoothstep(.011,.043,abs(r-.149)))*a.r;
 }
 if(kind>3.5&&kind<4.5)col*=.91+.52*P.y;
 vec3 foamCol=mix(skyLow,beam,.34+.39*light)*(.68+.4*light+.21*veins+.44*(foamGrain-.5)+.35*(dots-.5)+.11*(d.x-.5));
 foamCol*=mix(vec3(1.),vec3(.58,.71,.83),shade);
 col=mix(col,foamCol*(1.-.3*inside),sat(foam*1.08));
 col=mix(col,skyLow,1.-exp(-.048*max(0.,dist-2.7)));
 gl_FragColor=vec4(grade(col),1.);
}`;
const droplets =
  sectionCurve +
  lightSpace +
  `
uniform float px;
varying vec4 tint;
varying float grain;
void main(){
 float v=position.z, x=position.x*8.6-4.45;
 float age=fract(position.y+phase*(v<.45?16.:23.));
 float r=fract(v*27.22),g=fract(v*36.81);
 float u=x+age*(.23*(g-.5)-.13*wind);
 int i=row(x);
 vec2 meta=pt(i,19);
 float power=smoothstep(.07,.77,meta.x);
 float size,alpha;
 vec2 p;
 if(v<.45){
   p=mix(pt(i,14),pt(i,15),r);
   p.x+=-.04-.42*age*wind*(1.+g);
   p.y+=.04+age*(.52+.52*r)*wind-.68*age*age+.09*sin(8.*x+phase*tau*9.)*age;
   alpha=power*.15*(1.-age)*wind;
   size=mix(.002+.007*g,.033+.185*age*r,smoothstep(.42,.9,r));
   alpha*=mix(2.1,.65,smoothstep(.2,.69,r));
 }else if(v<.67){
   p=pt(i,12);
   p.x+=.16*age*(.8+r);
   p.y-=.28*age+age*age*.75;
   alpha=power*(.27+.69*exp(-age*11.))*(1.-meta.y);
   size=.001+.008*r+.013*exp(-age*14.);
 }else{
   vec2 tip=pt(i,12);
   p=vec2(max(tip.x,scale)+age*(.55+1.43*r),.12+age*(1.06+1.35*g)-2.24*age*age+meta.y*.32);
   float spill=max(meta.y,smoothstep(.78,1.,meta.x));
   p.y+=.13*sin(x*5.+phase*tau*11.)*age;alpha=.29*spill;
   size=mix(.001+.008*g,.045+.195*(1.-g)*r,smoothstep(.41,.68,r));
   // Fine spray above heavier, aerated water near impact.
   alpha*=mix(.87,1.16,smoothstep(.4,.8,r));
   alpha*=mix(2.6,.41,smoothstep(.41,.68,r));
   // Low plumes rise out of the impact line, with denser patches
   // where the wave hits harder. Smaller drops follow the air above.
   float plume=smoothstep(.51,.76,r);
   p.x-=age*plume*(.25+.32*r);
   p.y-=age*plume*.68*g;
   size=mix(size,.084+.34*age*(1.-.61*g),plume);
   alpha*=mix(1.,.92+.51*sin(12.*x+phase*tau*10.),plume);
 }
 vec3 world=vec3(u,p.y,p.x);
 vec4 clip=projectionMatrix*viewMatrix*vec4(world,1.);
 gl_Position=clip;
 gl_PointSize=clamp(px*size/max(.1,clip.w),1.,85.);
 float fade=smoothstep(.0,.055,age)*(1.-smoothstep(.58,1.,age))*smoothstep(.06,.29,p.y);
 float light=sat(dot(normalize(world-cameraPosition),sun));
 float direct=exp(-2.83*thickness(sunSpace(world)));
 vec3 mist=mix(mix(deep,skyLow,.63),beam,.38+.61*light);
 mist*=mix(vec3(.63,.74,.87),vec3(1.13),direct);
 tint=vec4(mist*(.9+.19*r)*exposure,fade*alpha);
 grain=g;
 if(tint.a<.001||clip.w<.15)gl_Position=vec4(2.,2.,2.,1.);
}`;
import { createTravel } from "./travel.js";
export function ocean(canvas, onReady) {
  let travel;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.014, 170);
  const buffer = new Float32Array(40 * N);
  const table = new T.DataTexture(buffer, 10, N, T.RGBAFormat, T.FloatType);
  const uniforms = {
    buoy: { value: new T.Vector3() },
    table: { value: table },
    tex: { value: patterns() },
  };
  for (let k of "faceScale phase clock wind chop cut section kind period spread compression fetchWind cloud scale exposure sun deep crest skyLow skyHigh beam px".split(
    " ",
  ))
    uniforms[k] = { value: 0 };
  function add(geo, vs, fs, points = false) {
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: common + vs,
      fragmentShader: common + fs,
      side: T.DoubleSide,
      transparent: points,
      depthWrite: !points,
    });
    const obj = points ? new T.Points(geo, mat) : new T.Mesh(geo, mat);
    obj.frustumCulled = false;
    scene.add(obj);
    return obj;
  }
  const dome = add(
    new T.SphereGeometry(115, 48, 20),
    `
 varying vec3 direction;
 void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    skyShader,
  );
  // A bright marker travels with one water parcel in the Swell lesson.
  dome.renderOrder = 1;
  const marker = add(
    new T.SphereGeometry(0.15, 48, 32),
    `
 varying vec3 n,v;
 void main(){
   n=mat3(modelMatrix)*normal;
   vec4 pt=modelMatrix*vec4(position,1.);
   v=cameraPosition-pt.xyz;
   gl_Position=projectionMatrix*viewMatrix*pt;
 }`,
    atmosphere +
      `
 varying vec3 n,v;
 void main(){
   vec3 N=normalize(n),V=normalize(v),R=reflect(-V,N);
   float sunlit=sat(dot(sun,N));
   float light=.44+.41*N.y+.5*sunlit;
   float speck=texture(tex,N.xz*2.).a;
   vec3 resin=mix(vec3(1.,.24,.028),vec3(.99,.95,.83),smoothstep(.77,.79,N.y));
   vec3 c=resin*(light+.08*speck)+vec3(.14,.013,0.);
   c=mix(c,sky(R),.08+.62*pow(1.-sat(dot(N,V)),4.));
   c+=beam*pow(sat(dot(sun,R)),90.);
   gl_FragColor=vec4(grade(c),1.);
 }`,
  );
  const geometry = new T.PlaneGeometry(2, 2, 672, 256);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = Math.round(pos.getX(i) * 336) / 64,
      y = pos.getY(i);
    let q = 3 + y * 4;
    pos.setXYZ(
      i,
      x + Math.sign(x) * 75 * Math.max(0, Math.abs(x) - 4.25) ** 5,
      q + Math.sign(y) * 14 * Math.max(0, Math.abs(y) * 4 - 3) ** 4,
      -(y * 5.45 + 73 * y ** 7),
    );
  }
  add(geometry, waveVS, waterShader);
  const spray = new T.BufferGeometry();
  spray.setAttribute(
    "position",
    new T.BufferAttribute(
      Float32Array.from({ length: 102000 }, randomStream()),
      3,
    ),
  );
  const drops = add(
    spray,
    droplets,
    `
 varying vec4 tint;
 varying float grain;
 void main(){
  vec2 p=gl_PointCoord-.5;
  float r=dot(p,p)*4.;
  if(r>1.)discard;
  float detail=texture(tex,p*.33+grain).r;
  float fog=texture(tex,p*1.4-grain).r;
  float fine=texture(tex,p*2.7+grain).r;
  float density=.46*detail+.31*fog+.23*fine;
  float alpha=(1.-smoothstep(.0,.85,r))*smoothstep(.38,.69,density)*1.53;
  gl_FragColor=vec4(tint.rgb,tint.a*alpha);
 }`,
    true,
  );
  // Render the same profile to a depth texture. Only the vertex position
  // matters here, so the GPU can skip the normal and lighting calculations.
  const lightCamera = new T.OrthographicCamera(-5.5, 5.5, 3.4, -3.4, 0.1, 24);
  const lightScene = new T.Scene();
  const caster = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: common + waveVS,
      fragmentShader: `
      varying vec3 P;
      uniform float section, cut;
      void main(){
       if(section>.5 && P.x>cut)discard;
       gl_FragColor=vec4(1.);
      }`,
      side: T.DoubleSide,
      colorWrite: false,
    }),
  );
  caster.frustumCulled = false;
  lightScene.add(caster);
  const depthTarget = new T.WebGLRenderTarget(1024, 640, {
    depthTexture: new T.DepthTexture(1024, 640),
  });
  uniforms.shadowDepth = { value: depthTarget.depthTexture };
  uniforms.lightSpace = { value: new T.Matrix4() };
  let lastLight = "";
  let last = "";
  return function draw(s, view, w, h) {
    if (canvas.width !== w || canvas.height !== h)
      renderer.setSize(w, h, false);
    if (s.kind === 3) {
      travel ??= createTravel(renderer, uniforms.tex.value, onReady);
      return travel(s, w, h);
    }
    const frame = envelope(s);
    const hash = [s.phase, s.h, s.peel, s.curl, s.width, s.shape].join();
    if (!s.kind && hash !== last) {
      for (let i = 0; i < N; i++)
        profile(s, frame, (2 * span * i) / (N - 1) - span, buffer, i * 40);
      table.needsUpdate = true;
      last = hash;
    }
    camera.aspect = w / h;
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    camera.position.fromArray(view.pos);
    camera.lookAt(...view.target);
    if (view.roll) camera.rotateZ(view.roll);
    dome.position.copy(camera.position);
    for (const key in s) if (uniforms[key]) uniforms[key].value = s[key];
    uniforms.scale.value = frame.scale;
    uniforms.faceScale.value = s.shape ? (s.h / 3) ** 0.63 : 1;
    const omega = (2 * Math.PI) / s.period;
    uniforms.compression.value =
      s.kind === 5 ? (G * dispersion(omega, s.depth).k) / (omega * omega) : 1;
    uniforms.px.value = h;
    marker.visible = s.kind === 2;
    if (marker.visible) {
      const a = (s.clock * 2 * Math.PI) / s.period;
      const amp = Math.min(0.216, (0.085 * 1.5613 * s.period * s.period) / 50);
      marker.position.set(
        0,
        amp * Math.cos(a) + 0.029,
        amp * 0.46 * Math.sin(a),
      );
      marker.rotation.x = 0.14 * Math.sin(a);
      uniforms.buoy.value.copy(marker.position);
    }
    drops.visible = !s.kind && !s.section;
    if (!s.kind) {
      const key = [hash, s.sun, s.section, s.cut, s.chop].join();
      if (lastLight !== key) {
        lightCamera.position.fromArray(s.sun).multiplyScalar(12);
        lightCamera.position.y += 0.4;
        lightCamera.lookAt(0, 0.4, 0);
        lightCamera.updateMatrixWorld();
        uniforms.lightSpace.value.multiplyMatrices(
          lightCamera.projectionMatrix,
          lightCamera.matrixWorldInverse,
        );
        renderer.setRenderTarget(depthTarget);
        renderer.render(lightScene, lightCamera);
        renderer.setRenderTarget(null);
        lastLight = key;
      }
    }
    renderer.render(scene, camera);
    return camera;
  };
}
