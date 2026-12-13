import * as T from "three";
import { clamp } from "./profile.js";
import { travelProgress } from "./figures.js";
// A great circle along 80.5° E, just off the south coast of Sri Lanka.
const target = (5.9 * Math.PI) / 180;
const fragmentShader = `
uniform sampler2D earth,tex;
uniform float aspect,centre,lon,radius,latitude,span,clock,p1,p2;
varying vec2 v;
float sat(float x){return clamp(x,0.,1.);}
float noise(vec2 uv){
 return texture2D(tex,uv).r*.65+texture2D(tex,uv*3.4).r*.25+texture2D(tex,uv*12.).r*.1;
}
float wave(float d,float u,float pixel){
 float x=d-span*u;
 float width=min(.017+.052*u,span*.115);
 float lines=pow(.5+.5*cos(x*max(290.,110./span)),3.);
 return (lines*.8+.16)*exp(-abs(x)/width)*smoothstep(.0,.06,u);
}
void main(){
 vec2 xy=(v-.5)*vec2(aspect,1.)/radius;
 float r=length(xy);
 vec3 space=vec3(.008,.019,.044)+vec3(.1,.34,.72)*exp(-abs(1.-r)*29.);
 if(r>1.){gl_FragColor=vec4(space,1.);return;}
 float z=sqrt(max(0.,1.-r*r));
 float y=xy.y*cos(centre)+z*sin(centre);
 float lat=asin(y);
 float a=atan(xy.x,z*cos(centre)-xy.y*sin(centre))+lon;
 vec2 uv=vec2(.5+(1.40499+a)/6.283185,.5+lat/3.141593);
 vec3 earthCol=texture2D(earth,uv).rgb;
 float sea=smoothstep(.035,.14,earthCol.b-earthCol.r);
 vec3 N=vec3(xy,z);
 float mu=sat(dot(normalize(vec3(.47,.55,.68)),N));
 vec3 c=earthCol*vec3(1.04,1.08,1.07);
 c=mix(c,vec3(.012,.078,.14)+c*vec3(.29,.65,.63),sea);
 c+=vec3(.66,.85,.94)*pow(mu,24.)*.34*sea;
 vec2 delta=vec2(a*cos(lat),lat-latitude+span);
 float len=length(delta);
 float swirl=2.8*exp(-len*7.)+clock*.041;
 vec2 storm=mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*delta;
 float hurricane=noise(storm*3.+.028*noise(storm*9.));
 float clouds=noise(uv*5.+.062*noise(uv*10.));
 float vapor=smoothstep(.48,.78,clouds)*.64+
   smoothstep(.16,.81,hurricane)*exp(-len*len*44.)*1.3;
 c=mix(c,vec3(.96,.98,.99),sat(vapor)*.79);
 c*=.4+.69*mu;
 c+=vec3(.21,.48,.79)*(pow(1.-z,3.)+.23*pow(1.-z,1.3));
 float px=fwidth(lat);
 float d=acos(clamp(sin(lat)*sin(latitude-span)+cos(lat)*cos(latitude-span)*cos(a),-1.,1.));
 float cone=smoothstep(.3,.85,delta.y/max(.0001,len));
 float path=(1.-smoothstep(.0008,.0008+px*1.1,abs(a)))*step(0.,delta.y)*step(lat,latitude);
 c=mix(c,vec3(.93),.69*path*step(.46,fract(delta.y*33.)));
 vec2 bands=vec2(wave(d,p1,px),wave(d,p2,px))*cone;
 c+=bands.x*vec3(.26,1.,.9)+bands.y*vec3(1.,.58,.28);
 gl_FragColor=vec4(c,1.);
}`;
export function createTravel(renderer, tex, onReady) {
  const scene = new T.Scene(),
    camera = new T.Camera(),
    texture = new T.Texture();
  const u = { earth: { value: texture }, tex: { value: tex } };
  for (const key of "aspect centre lon radius latitude span clock p1 p2".split(
    " ",
  ))
    u[key] = { value: 0 };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      fragmentShader,
      vertexShader:
        "varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    }),
  );
  scene.add(quad);
  const img = new Image();
  img.onload = () => {
    texture.image = img;
    texture.needsUpdate = true;
    texture.wrapS = T.RepeatWrapping;
    onReady();
  };
  const script = document.createElement("script");
  script.src = "blue-marble.js";
  script.onload = () => {
    img.src = window.foamMap;
    delete window.foamMap;
  };
  document.head.append(script);
  return (s, w, h) => {
    const span = s.distance / 6371,
      centre = target - span / 2 + s.latitude;
    const radius =
      Math.min(1.88, (h < 370 ? 0.24 : 0.302) / Math.sin(span / 2)) * s.zoom;
    const progress = travelProgress(s.clock);
    const p1 = clamp((progress * s.period) / Math.min(s.period, 10)),
      p2 = clamp((progress * 10) / Math.min(s.period, 10));
    const data = {
      span,
      centre,
      radius,
      aspect: w / h,
      lon: s.longitude,
      clock: s.clock,
      latitude: target,
      p1,
      p2,
    };
    for (const [key, value] of Object.entries(data)) u[key].value = value;
    renderer.render(scene, camera);
    return [0, 1, p1, p2].map((t) => {
      const phi = target - span * (1 - t);
      const x = -Math.sin(s.longitude) * Math.cos(phi);
      const y =
        Math.sin(phi) * Math.cos(centre) -
        Math.cos(phi) * Math.cos(s.longitude) * Math.sin(centre);
      return [0.5 + (x * radius * h) / w, 0.5 - y * radius];
    });
  };
}
export function routeLabels(ctx, w, h, points, s) {
  ctx.clearRect(0, 0, w, h);
  function marker([a, b], text, color, side, offset = 0) {
    let x = w * a,
      y = h * b;
    offset = clamp(y + offset, 17, h - 50) - y;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '550 13px "Inter Tight", sans-serif';
    const len = ctx.measureText(text).width + 20;
    const left = clamp(side === 1 ? x + 10 : x - 10 - len, 4, w - len - 4);
    ctx.fillStyle = "#081622cf";
    ctx.beginPath();
    ctx.roundRect(left, y - 13 + offset, len, 26, 6);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.fillText(text, left + len / 2, y + 4 + offset);
  }
  marker(points[0], "Storm", "#fff", 1);
  marker(points[1], "Sri Lanka", "#fff", 1);
  const spread = (points[3][1] - points[2][1]) * h;
  const gap = Math.max(0, 14 - Math.abs(spread) * 0.5) * Math.sign(spread || 1);
  marker(points[2], s.period + " s", "#7cffdf", -1, -gap);
  marker(points[3], "10 s", "#ffbf82", -1, gap);
}
