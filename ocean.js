import { dispersion, G } from "./figures.js";
import * as T from "three";
import {
  profile,
  envelope,
  N,
  span,
  impactHistory,
  traceWidth,
  traceSteps,
  traceSpan,
} from "./profile.js";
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
uniform float faceScale,spilling,phase,clock,wind,chop,cut,section,kind,period,spread,compression,fetchWind,cloud,scale,exposure;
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
// Linear samples of shoreward position, surface height, impact and spill
// at the time of emission. The entire history covers a tenth of a cycle.
uniform sampler2D landings;
vec4 hitAt(float x, float age){
 vec2 dims=vec2(textureSize(landings,0));
 vec2 uv=vec2(x*.1+.5,age);
 return texture(landings,(uv*(dims-1.)+.5)/dims);
}
`;
const waveVS =
  sectionCurve +
  `
varying vec3 P;
varying vec4 surf;
varying vec2 bubbles;
varying float sheetDepth;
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
 bubbles=vec2(0.);
 sheetDepth=0.;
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

 float u=clamp(q,0.,6.);
 float lengthwise=(u-1.)*.76+min(0.,q)*5.+max(0.,q-6.)*5.;
 lengthwise-=max(0.,1.-u)*1.25;
 lengthwise+=max(0.,u-5.)*3.;
 // On the outside of the lip the sheet falls towards the tip.
 // Mirror the texture path around that tip to meet the rising face.
 float sheet=smoothstep(.2,.68,k);
 // Estimate the thickness of the plunging sheet from opposite sides
 // of the same profile. Only the nearly vertical, free lip is paired.
 if(abs(q-4.)<1.) {
   vec2 across=curve(row(x),8.-q)-cp;
   sheetDepth=abs(dot(smoothN.zy,across))/faceScale;
 }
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
 // The lip launches a jet, then a smaller splash where that jet lands.
 // Carry aerated water away from its birth site and let it dissipate.
 // Only the trough can carry wash. Never extend it onto the outer sea.
 float wash=0., surge=0.;
 if(spilling<.5 && q>0. && q<1.25 && abs(x)<5.){
   float mask=smoothstep(.06,.33,q)*(1.-smoothstep(.96,1.25,q))*(1.-smoothstep(4.,5.,abs(x)));
   float width=clamp(scale,.65,1.22);
   float drift=.16*wrinkle+.071*rough+.028*grit;
   for (int j=0;j<${traceSteps};j++){
     float age=float(j)/${traceSteps - 1}.;
     vec4 hit=hitAt(x+age*(.12*wrinkle+.04*rough),age);
     float offset=(z-hit.x)/width-age*(.79+.4*wrinkle)-drift;
     float amount=hit.z*(1.-age*age);
     float foamPatch=amount*exp(-sq(offset/(.16+.21*age)));
     wash=max(wash,foamPatch*(1.-.58*age));
     bubbles.x+=.32*amount*exp(-sq((offset+.10)/(.27+.23*age)));
     bubbles.y+=.35*age*foamPatch;
   }
   bubbles*=mask;
   wash*=mask;
   vec4 previous=hitAt(x,.19);
   float front=(z-previous.x)/width-drift*.45;
   float rebound=exp(-sq((front-.125)*8.3))*previous.z;
   vec4 older=hitAt(x,.47);
   float second=exp(-sq(((z-older.x)/width-.39-drift)*7.7))*older.z;
   surge=mask*(.12*rebound+.044*second)*(.89+.72*wrinkle+.55*rough+.31*grit);
 }
 float white=max(broken*smoothstep(.08,.9,q)*(1.-smoothstep(4.8,5.8,q)),wash);
 // In spilling water the top breaks first and whitewater rolls down the face.
 float feather=(1.-smoothstep(.48,.77,k))*smoothstep(.015,.32,broken)*(1.-smoothstep(.6,1.,broken));
 white=max(white,feather*smoothstep(2.,4.3,q+.54*wrinkle)*(1.-smoothstep(4.85,5.35,q)));
 if(spilling>.5){
   float toe=mix(4.35,2.18,broken)+.98*wrinkle+.44*rough+.18*grit;
   white=broken*smoothstep(toe-.5,toe+.46,q)*(1.-smoothstep(4.81,5.26,q));
 }
 float crestBump=(wrinkle*.037+rough*.017+grit*.006)*chop;
 float bump=crestBump+surge+lip*(rough*.038+grit*.021)+(abs(rough)*.042+grit*.022+wrinkle*.115)*white*mix(1.,.25,spilling);
 // Finer transverse ripples ride up the face and stretch over the crest.
 float sheetMask=smoothstep(1.,2.2,q)*(1.-smoothstep(5.1,5.8,q))*sheet;
 float ribs=noiseAt(flow*vec2(13.,1.7)+.024*wrinkle)-.5;
 bump+=sheetMask*ribs*(.018+.056*lip);
 float fade=section>.5?1.-smoothstep(cut-.18,cut,x):1.;
 P+=fade*(vec3(0.,bump,.52*bump+.23*surge)+smoothN*(sheetMask*.023*ribs)+sw*dist+micro*chop*(1.-smoothstep(.93,1.46,q)));
 surf=vec4(k*smoothstep(.0,.44,q)*(1.-smoothstep(5.35,6.,q)),lip,white,q);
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
varying vec2 bubbles;
varying float sheetDepth;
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
 float sheetMask=smoothstep(.25,.86,k)*smoothstep(1.75,3.15,surf.w)*(1.-smoothstep(5.05,5.65,surf.w));
 vec2 flowUV=vec2(p.x,p.y+.012*lines);
 flowUV.x+=.0034*(b.r-.5)+.0015*(c.r-.5)+.00052*(d.x-.5);
 vec4 strands=texture(tex,flowUV*vec2(68.,3.5));
 vec4 capillary=texture(tex,flowUV*vec2(146.,13.)+strands.rb*.052);
 vec3 N=normalize(cross(dFdx(P),dFdy(P)));
 vec3 S=normalize(smoothN);
 if(dot(S,N)<0.)S=-S;
 float planar=smoothstep(.12,.82,abs(N.y));
 if(kind<.5)N=normalize(mix(N,S,.72*(1.-smoothstep(1.,2.5,abs(P.z)))*(1.-smoothstep(4.,5.,abs(P.x)))*(1.-smoothstep(.1,.45,lip+white))));
 vec3 bit=normalize(cross(N,vec3(1.,0.,.001)));
 vec3 tangent=cross(bit,N);
 vec2 ripple=(a.gb-.5)*.21+(b.gb-.5)*.17+(c.gb-.5)*.105+(d-.5)*.086;
 ripple*=vec2(1.12, .61+.61*planar);
 ripple+=sheetMask*(vec2(.24,.074)*(strands.gb-.5)+vec2(.18,.082)*(capillary.gb-.5));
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
  col+=vec3(.26,.28,.16)*crest*through*back*smoothstep(.62,1.,height);
  // Bubbles below the surface scatter light through the overlying water.
  vec3 airLight=mix(crest,skyLow,.23+.28*light)*(.64+.36*through);
  col=mix(col,airLight,sat((bubbles.x+.6*bubbles.y)*(.65+veins)));
 }
 vec3 refl=mix(deep*.82+crest*.09,sky(R),smoothstep(-.065,.165,R.y));
 // A glancing ray inside the barrel can still see the opening. Rays
 // turned into the wall reflect the darker, green underside of the lip.
 float opening=smoothstep(.58,.96,R.x)*smoothstep(-.05,.15,R.y);
 vec3 interior=mix(deep+(.09+.20*sat(R.y))*crest,sky(R),opening*.8);
 refl=mix(refl,interior,inside*.91);
 // The falling sheet shades the reflected sky across the trough.
 refl=mix(refl,deep+.15*crest,shade*.58*(1.-smoothstep(.08,.54,P.y)));
 col=mix(col,refl,fresnel);
 // At the rim, rays bend through a short water path. Red light is
 // attenuated faster than blue-green on a longer path through the sheet.
 float rimMask=sheetMask*(1.-smoothstep(.04,.74,abs(surf.w-4.)));
 vec3 refracted=refract(-v,N,.7502);
 float path=(.025+sheetDepth)*(.95+.47*(a.r-.5)+.28*(strands.r-.5))/max(.36,abs(dot(N,refracted)));
 vec3 transmitted=exp(-vec3(6.5,2.4,1.55)*path);
 vec3 behind=mix(deep+crest*.24,skyLow,sat(.34+refracted.y*.72+.24*back));
 vec3 glass=mix(crest*.51,behind,transmitted)*(.65+.42*through);
 col=mix(col,glass,.75*rimMask*(1.-.65*white));
 // Moving caustic bands swept up the face beneath the curl.
 float arc=smoothstep(.41,.91,k)*smoothstep(.4,1.35,surf.w)*(1.-smoothstep(2.1,3.4,surf.w));
 float focus=.62*b.r+.38*strands.r+.14*(capillary.r-.5);
 float caustics=pow(sat(1.-abs(focus-.49)*4.),4.);
 col+=crest*(.024+.23*caustics)*arc*(.28+.72*through);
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
 float streak=pow(sat(.5+(fine-.5)*.62+(filament-.5)*.26+(capillary.r-.5)*.4),3.);
 // Thin, broken silver threads in the moving sheet.
 float fibres=smoothstep(.49,.86,.31*capillary.r+.34*strands.r+.24*filament+.11*foamGrain);
 float caustic=pow(sat(1.-abs(strands.r-.52)*2.4),11.);
 col+=mix(skyLow,beam,.25)*sheetMask*(.18+.37*through)*(fibres*.82+.11*caustic+.1*(capillary.r-.5));
 col+=crest*sheetMask*(.52*through+.12)*(.31*(a.r-.5)+.38*(b.r-.5));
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
 foam=max(foam,jet*(.24+.52*fringe+.37*(dots-.5)));
 foam=max(foam,rimMask*smoothstep(.48,.78,.54*strands.r+.28*capillary.r+.18*dots)*(.44+.51*jet));
 // Shallow bubbles and a bright, torn edge where the lip enters the trough.
 float impact=smoothstep(.67,1.,k)*(1.-smoothstep(.08,.46,height));
 float contact=white*impact*(1.-smoothstep(1.,1.25,surf.w));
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
 float aged=sat(3.8*bubbles.y);
 // The edges of older whitewater break up into filaments and clear patches.
 foam=max(foam,aged*smoothstep(.45,.67,cells+.14*veins));
 foam=mix(foam,.12+.68*smoothstep(.32,.55+aged*.12,cells)+rim*.42+.17*foamGrain,frothy);
 foam=max(foam,rim*.41*smoothstep(.07,.55,white+lip*.45));
 foam=max(foam,lace*.055*smoothstep(.13,.88,k));
 foam*=smoothstep(0.,.18,surf.w)*(1.-smoothstep(5.8,6.,surf.w));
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
// A short, torn sheet stretches away from the free edge. Its roots are
// on the same tip as the droplets. Gravity separates the ends into threads.
const fringeVS =
  sectionCurve +
  lightSpace +
  `
varying vec2 edgeUV;
varying vec4 lightEdge;
void main(){
 float x=position.x*4.5,t=position.y*.5+.5;
 int i=row(x);
 vec2 tip=pt(i,12),tangent=tip-pt(i,11),meta=pt(i,19);
 vec2 dir=normalize(tangent+vec2(.0001,-.0001));
 float draw=smoothstep(.23,.84,meta.x)*(1.-smoothstep(.06,.42,meta.y));
 float rand=noiseAt(vec2(.93*x,-phase*3.));
 float len=(.06+.12*rand)*draw;
 vec2 jet=tip+dir*t*len;
 jet.y-=t*t*len*.62;
 jet.x+=.01*t*sin(28.*x+phase*tau*12.);
 vec3 world=vec3(x+.009*t*(rand-.5),jet.y,jet.x);
 float lit=exp(-1.67*thickness(sunSpace(world)));
 float dry=smoothstep(-.09,.08,(jet.y-pt(i,3).y)/faceScale);
 edgeUV=vec2(x,t);
 lightEdge=vec4(mix(crest*.53,skyLow,.45+.41*lit)*exposure,draw*dry);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const fringeFS = `
varying vec2 edgeUV;
varying vec4 lightEdge;
void main(){
 float t=edgeUV.y;
 vec2 uv=vec2(edgeUV.x,t*.09-phase*2.);
 float spine=noiseAt(uv*vec2(1.1,.5));
 uv.x+=t*.011*(spine-.5);
 float strands=noiseAt(uv*vec2(5.,.86));
 float fine=noiseAt(uv*vec2(24.,1.6));
 float dots=noiseAt(uv*vec2(23.,8.));
 float edge=.15*spine+.23*strands+.39*fine+.23*dots;
 float threads=smoothstep(.38,.71,edge-t*.48)*(1.-t);
 gl_FragColor=vec4(lightEdge.rgb*(.78+.44*fine),lightEdge.a*threads*(.17+.51*strands));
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
 float age=fract(position.y+phase*(v<.45?14.:23.));
 float r=fract(v*27.22),g=fract(v*36.81);
 float u=x+age*(.23*(g-.5)-.13*wind);
 int i=row(x);
 vec2 meta=pt(i,19);
 float power=smoothstep(.28,.79,meta.x);
 float size,alpha;
 vec2 p;
 if(spilling>.5){
   // Fine droplets follow the rolling edge instead of erupting at the trough.
   p=curve(i,4.22+.8*r-age*(.72+g));
   u=x+age*(.08*(g-.5)-.05*wind);
   p.y+=.005+age*(1.-age)*(.08+.13*g)*wind;
   alpha=meta.y*(.04+.13*wind)*(1.-age);
   size=.002+.025*r;
 }else if(v<.45){
   p=curve(i,4.71+.48*r);
   float gust=.75+.29*sin(5.*x+phase*tau*6.)+.18*cos(12.*x+phase*tau*17.);
   float plume=smoothstep(.33,.65,r);
   float volume=smoothstep(.32,.86,meta.x)*(1.-.6*meta.y);
   p.x+=-.012-.46*age*wind*(1.+g)*gust;
   p.y+=.01+age*(.46+.49*r)*wind*gust-.67*age*age+.16*sin(8.*x+phase*tau*9.)*age;
   alpha=volume*.28*(1.-age)*wind;
   size=mix(.001+.006*g,.035+.29*age*r,plume);
   alpha*=mix(1.84,.45,plume);
 }else if(v<.67){
   p=pt(i,12);
   p.x+=.17*age*(.8+r);
   u+=.21*age*wind;
   p.y-=.28*age+age*age*.75;
   alpha=power*(.48+.78*exp(-age*11.))*(1.-meta.y)*(1.-smoothstep(.25,.76,age));
   size=.001+.007*r+.022*exp(-age*13.);
 }else{
   // Ballistic spray comes from the impact at birth, even when the
   // break has moved on. The second burst starts downrange and later.
   float second=step(.883,v);
   vec4 hit=hitAt(x,age/(23.*${traceSpan})+second*.27);
   float spill=max(.74*hit.w,hit.z);
   float strength=1.-.39*second;
   p=hit.xy;
   u+=age*(.29+g*.13)*hit.z;
   p.x+=(second*.34+age*(.25+.63*r)*strength)*clamp(scale,.65,1.22);
   p.y+=.042+hit.w*.32+strength*(age*(1.13+1.21*g)-2.18*age*age);
   p.y+=.14*sin(x*5.+phase*tau*11.)*age;
   u+=age*(.27*wind+.12*g);
   alpha=.46*spill*strength;
   size=mix(.001+.006*g,.04+.16*(1.-g)*r,smoothstep(.41,.68,r));
   // Fine spray above heavier, aerated water near impact.
   alpha*=mix(.87,1.16,smoothstep(.4,.8,r));
   alpha*=mix(2.2,.38,smoothstep(.41,.68,r));
   // Low plumes rise out of the impact line, with denser patches
   // where the wave hits harder. Smaller drops follow the air above.
   float plume=smoothstep(.51,.76,r);
   p.x-=age*plume*(.12+.18*r);
   p.y-=age*plume*.68*g;
   size=mix(size,.061+.41*age*(1.-.55*g),plume);
   alpha*=mix(1.,.92+.51*sin(12.*x+phase*tau*10.),plume);
 }
 vec3 world=vec3(u,p.y,p.x);
 vec4 clip=projectionMatrix*viewMatrix*vec4(world,1.);
 gl_Position=clip;
 gl_PointSize=clamp(px*size/max(.1,clip.w),1.,85.);
 float fade=smoothstep(.0,.065,age)*(1.-smoothstep(.62,1.,age))*smoothstep(-.08,.18,p.y);
 float light=sat(dot(normalize(world-cameraPosition),sun));
 float direct=exp(-1.58*thickness(sunSpace(world)));
 vec3 mist=mix(mix(deep,skyLow,.72),beam,.52+.47*light);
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
  const trace = new Float32Array(traceWidth * traceSteps * 4);
  const packed = new Uint16Array(trace.length);
  const landings = new T.DataTexture(
    packed,
    traceWidth,
    traceSteps,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  landings.minFilter = landings.magFilter = T.LinearFilter;
  const uniforms = {
    landings: { value: landings },
    buoy: { value: new T.Vector3() },
    table: { value: table },
    tex: { value: patterns() },
  };
  for (let k of "faceScale spilling phase clock wind chop cut section kind period spread compression fetchWind cloud scale exposure sun deep crest skyLow skyHigh beam px".split(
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
  const geometry = new T.PlaneGeometry(2, 2, 672, 320);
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
  const fringe = add(new T.PlaneGeometry(2, 2, 576, 6), fringeVS, fringeFS);
  fringe.material.transparent = true;
  fringe.material.depthWrite = false;
  fringe.material.forceSinglePass = true;
  const spray = new T.BufferGeometry();
  spray.setAttribute(
    "position",
    new T.BufferAttribute(
      Float32Array.from({ length: 159000 }, randomStream()),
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
  float alpha=(1.-smoothstep(.0,.94,r))*smoothstep(.27,.75,density)*1.34;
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
    const spilling = s.shape === "crumble";
    const hash = [s.phase, s.h, s.peel, s.curl, s.width, s.shape].join();
    if (!s.kind && hash !== last) {
      for (let i = 0; i < N; i++)
        profile(s, frame, (2 * span * i) / (N - 1) - span, buffer, i * 40);
      if (!spilling) {
        impactHistory(s, trace);
        for (let i = 0; i < trace.length; i++)
          packed[i] = T.DataUtils.toHalfFloat(trace[i]);
        landings.needsUpdate = true;
      }
      table.needsUpdate = true;
      last = hash;
    }
    camera.aspect = w / h;
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    // Use the same coordinate frame for lighting and geometry on a right.
    // Slice always looks straight along the crest from the annotated side.
    if (s.right && !s.section) camera.projectionMatrix.elements[0] *= -1;
    camera.position.fromArray(view.pos);
    camera.lookAt(...view.target);
    if (view.roll) camera.rotateZ(view.roll);
    dome.position.copy(camera.position);
    for (const key in s) if (uniforms[key]) uniforms[key].value = s[key];
    uniforms.scale.value = frame.scale;
    uniforms.spilling.value = spilling ? 1 : 0;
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
    fringe.visible = drops.visible && !spilling;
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
