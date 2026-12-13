import * as T from "three";
const common = `
uniform float t,h,curl,chop,wind,cut,viewMode;
uniform sampler2D tex;
uniform vec3 lightDir,deep,crest,horizon,zenith,beam;
float sat(float a){return clamp(a,0.,1.);}
float n(vec2 uv){return texture(tex,uv/256.).r;}
float fb(vec2 p){return .52*n(p)+.26*n(p*2.13)+.14*n(p*4.36)+.08*n(p*9.31);}
vec3 sky(vec3 d){
 float a=max(d.y,0.);
 float mu=max(0.,dot(d,lightDir));
 vec3 col=mix(horizon,zenith,1.-exp(-a*3.3));
 vec2 p=d.xz/(a+.035)*1.7;
 float mist=fb(p+vec2(t*.019,0.));
 col+=beam*(smoothstep(.49,.81,mist)*.21*smoothstep(.0,.16,a)+.25*pow(mu,10.)+.62*pow(mu,220.)+2.*smoothstep(.99972,.99989,mu));
 return col;
}
`;
const surface = `
float power(float x){
 return curl*(1.-smoothstep(-4.,6.,x+1.48*sin(t*.82)+.21*sin(x*1.6+t*.53)));
}
vec3 wave(float x,float q){
 float k=power(x);
 float amp=h*(1.+.044*sin(x*1.12+t)+.036*sin(x*.43-t*.73))*(.43+.57*exp(-.004*x*x));
 float z,y;
 if(q<1.){
  float u=1.-q;
  z=1.5+6.*u+54.*pow(u,5.);
  y=.18*(1.-exp(-.45*(z-1.5)*(z-1.5)));
 }else if(q<2.){
  float u=q-1.;
  float a=u*(2.42+(2.42+.33*sin(t*1.48-x*.61))*k);
  z=1.5-1.5*sin(a)-(1.-k)*2.9*u*u;
  y=.5-.5*cos(a);
 }else{
  float u=min(1.,q-2.);
  float a=2.42+(2.42+.33*sin(t*1.48-x*.61))*k;
  float b=mix(a,3.14159,u);
  z=1.5-1.5*sin(b)-(1.-k)*2.9-(.35+1.7*k)*u*u;
  y=.5-.5*cos(b)+.065*sin(3.14159*u);
  if(q>3.){
   float f=q-3.;
   z-=6.*f+40.*pow(f,4.);
   y=.18+.82*exp(-.14*(z-(-1.75+1.2*k))*(z-(-1.75+1.2*k)));
  }
 }
 float swell=z-t*1.9;
 float farSea=smoothstep(2.,10.,abs(z));
 y*=amp;
 y+=farSea*(.22*sin(swell*.78+x*.25)+.15*sin(.47*swell-x*.31)+.06*sin(x+.8*swell));
 float lip=exp(-18.*abs(q-2.));
 vec2 uv=vec2(x*2.3,q*11.-t*1.55);
 float v=(fb(uv)-.5)*(.27*chop+.32*lip);
 y+=v+.03*chop*sin(5.*x+q*7.+t);
 z+=v*.68+.17*sin(.73*x+t*.35)+.05*sin(x*2.4-t);
 return vec3(x,y,z);
}
`;
export function ocean(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const camera = new T.PerspectiveCamera(53, 1, 0.035, 220),
    scene = new T.Scene();
  const data = new Uint8Array(256 * 256);
  let seed = 3123;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < data.length; i++) data[i] = rand() * 256;
  const tex = new T.DataTexture(data, 256, 256, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const uniforms = { tex: { value: tex } };
  for (const key of "t h curl chop wind cut viewMode lightDir deep crest horizon zenith beam px".split(
    " ",
  ))
    uniforms[key] = { value: 0 };
  function add(geometry, vs, fs, options = {}, points = false) {
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: common + vs,
      fragmentShader: common + fs,
      side: T.DoubleSide,
      ...options,
    });
    const obj = points
      ? new T.Points(geometry, mat)
      : new T.Mesh(geometry, mat);
    obj.frustumCulled = false;
    scene.add(obj);
    return obj;
  }
  const dome = add(
    new T.SphereGeometry(125, 48, 32),
    `
 varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    `varying vec3 dir;
 void main(){vec3 d=normalize(dir);gl_FragColor=vec4(mix(sky(d),deep*1.7,smoothstep(.0,.08,-d.y)),1.);}`,
  );
  const grid = new T.PlaneGeometry(2, 2, 500, 252);
  add(
    grid,
    surface +
      `
 varying vec3 P; varying float Q;
 void main(){
 float x=position.x;
 x=12.*x+60.*pow(abs(x),7.)*sign(x);
 Q=2.+2.*position.y;
 P=wave(x,Q);
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`,
    `
 varying vec3 P; varying float Q;
 void main(){
 if(viewMode>0.5 && P.x>cut)discard;
 vec3 V=normalize(cameraPosition-P);
 float dist=distance(cameraPosition,P);
 vec2 st=vec2(P.x,Q*6.-t*1.5);
 st.y+=54.*pow(max(0.,1.-Q),5.)*(-1.)+40.*pow(max(0.,Q-3.),4.);
 st.x+=.11*sin(st.y*2.+P.x)+.07*n(st*3.);
 float l=exp(-abs(Q-2.)*13.);
 float a=fb(st*vec2(3.,1.)+fb(st*4.));
 float f=fb(st*vec2(11.,4.)+a*4.);
 float g=fb(st*vec2(32.,13.)+f*3.);
 float white=smoothstep(.63,.88,l*.41+a*.36+f*.32+g*.29);
 float wash=(1.-smoothstep(-7.,-.6,P.x))*smoothstep(1.3,2.9,P.z)*curl;
 white=max(white,smoothstep(.61,.83,wash*.22+.42*a+.28*f+.3*g));
 float bump=chop*(a*.063+f*.016+g*.004)+white*.018;
 vec3 N=normalize(cross(dFdx(P),dFdy(P)));
 
 vec3 dx=dFdx(P),dy=dFdy(P);
 vec3 R1=cross(dy,N),R2=cross(N,dx);
 N=normalize(N-(R1*dFdx(bump)+R2*dFdy(bump))/max(1.e-8,dot(dx,R1)));
 if(dot(N,V)<0.)N=-N;
 vec3 R=reflect(-V,N);
 float fres=.036+.9*pow(1.-sat(dot(N,V)),4.);
 float height=sat(P.y/h);
 float back=pow(sat(dot(-V,lightDir)),3.);
 float lit=sat(.5+.5*dot(N,lightDir));
 float trans=pow(height,1.8)*(.44+.6*back+.31*lit+.32*(a-.5));
 vec3 water=mix(deep,crest,trans);
 water+=crest*(.075*lit+.11*(a-.5)+.09*height*f);
 vec3 refl=mix(deep*1.5,sky(R),smoothstep(-.23,.15,R.y));
 vec3 col=mix(water,refl,fres);
 float sun=max(dot(R,lightDir),0.);
 col+=beam*(.47*pow(sun,90.)+1.7*pow(sun,1350.));
 col=mix(col,mix(horizon,beam,.6)*(.62+.48*lit+.23*g),white);
 col=mix(col,horizon,1.-exp(-.014*max(0.,dist-5.)));
 if(viewMode>1.5)col=N*.5+.5;
 if(viewMode>.5&&P.x>cut-.045)col=vec3(1.,.81,.42);
 gl_FragColor=vec4(col,1.);
 }`,
  );
  const spray = new T.BufferGeometry();
  spray.setAttribute(
    "position",
    new T.BufferAttribute(Float32Array.from({ length: 48000 }, rand), 3),
  );
  add(
    spray,
    surface +
      `
 uniform float px; varying float opacity;
 void main(){
 float x=position.x*17.-11.;
 float age=fract(position.y+t*(.48+.3*position.z));
 float k=power(x);
 vec3 p=wave(x,1.+3.14159/(2.42+(2.42+.33*sin(t*1.48-x*.61))*k));
 float v=position.z;
 p+=vec3(-.68*age,age*(1.3+v*2.1)-2.8*age*age,-age*(1.+v*2.4))*wind;
 if(v<.47){p=wave(x,2.);p.y-=age*age*3.;p.z+=age*v*1.6;
 if(v<.24){
 p.z+=age*age*2.;
 p.y=max(.45,p.y)+sin(age*3.14159)*v*1.6;
 }}
 vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
 gl_Position=clip;
 gl_PointSize=clamp(px*(.018+.19*v*v)/clip.w,1.,70.);
 opacity=(1.-age)*(.21+.46*(1.-v))*k*wind;
 if(viewMode>.5||p.y<.18)opacity=0.;
 }`,
    `varying float opacity;
 void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(beam,horizon,.4),opacity*(1.-smoothstep(.0,1.,r)));}`,
    { transparent: true, depthWrite: false },
    true,
  );
  return (state, pos, target, w, height) => {
    if (canvas.width !== w || canvas.height !== height)
      renderer.setSize(w, height, false);
    camera.aspect = w / height;
    camera.updateProjectionMatrix();
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    dome.position.copy(camera.position);
    for (let key in state) if (uniforms[key]) uniforms[key].value = state[key];
    uniforms.px.value = height;
    renderer.render(scene, camera);
  };
}
