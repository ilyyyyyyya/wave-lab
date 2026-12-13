import * as T from "three";

// Measurements are inches. Lengthwise stations run from tail (0) to nose (1).
// Width ratios at 0, 10, ... 100%. Separate tables leave the tails and entry
// curves independent of the fin setup, rail section and longitudinal rocker.
const designs = [
  {
    length: 110,
    width: 23,
    thickness: 3.1,
    tail: 3.75,
    nose: 4.6,
    outline: [0.42, 0.66, 0.83, 0.93, 0.98, 1, 0.988, 0.952, 0.88, 0.72, 0],
    tint: [0.996, 0.948, 0.823],
    rail: [0.075, 0.42, 0.37],
    fin: [0.91, 0.53, 0.18],
  },
  {
    length: 66,
    width: 21.5,
    thickness: 2.7,
    tail: 1.6,
    nose: 3.4,
    outline: [0.565, 0.69, 0.81, 0.9, 0.968, 0.997, 1, 0.94, 0.79, 0.51, 0],
    tint: [0.99, 0.492, 0.205],
    rail: [0.71, 0.22, 0.087],
    fin: [0.96, 0.73, 0.39],
  },
  {
    length: 72,
    width: 18.75,
    thickness: 2.42,
    tail: 2.5,
    nose: 5.25,
    outline: [0.285, 0.56, 0.75, 0.89, 0.978, 1, 0.96, 0.84, 0.635, 0.353, 0],
    tint: [0.963, 0.966, 0.94],
    rail: [0.75, 0.795, 0.8],
    fin: [0.13, 0.15, 0.16],
  },
  {
    length: 96,
    width: 19.25,
    thickness: 3.05,
    tail: 3.4,
    nose: 6.65,
    outline: [0, 0.42, 0.675, 0.837, 0.945, 0.995, 1, 0.91, 0.72, 0.43, 0],
    tint: [0.46, 0.715, 0.76],
    rail: [0.095, 0.285, 0.345],
    fin: [0.135, 0.17, 0.18],
  },
];
const { sin, cos, PI, abs, sqrt, max, min, pow } = Math;
const sat = (v) => max(0, min(1, v));
function smooth(x) {
  x = sat(x);
  return x * x * (3 - 2 * x);
}
function widthAt(shape, t) {
  const i = min(9, Math.floor(t * 10)),
    v = t * 10 - i;
  // Interpolate squared widths for a rounded log nose and more pointed short boards.
  const k = shape === 0 ? 2 : shape === 1 ? 1.44 : shape === 2 ? 1.03 : 1.19;
  const w = (j) => pow(designs[shape].outline[max(0, min(10, j))], k);
  const a = w(i),
    b = w(i + 1);
  const m = i === 0 ? b - a : 0.5 * (b - w(i - 1));
  const n = i === 9 ? b - a : 0.5 * (w(i + 2) - a);
  return pow(
    max(
      0,
      a + (m + (3 * (b - a) - 2 * m - n + (m + n - 2 * (b - a)) * v) * v) * v,
    ),
    1 / k,
  );
}

function shapeAt(i, t, r, top) {
  const { length, width, thickness, tail, nose } = designs[i];
  const rr = abs(r),
    flat = i === 0 || i === 1;
  const fork = i === 1 ? 5.65 * pow(1 - rr, 1.34) * pow(1 - t, 7) : 0;
  const end =
    i === 2 || i === 0
      ? (i === 2 ? 0.68 : 0.34) * pow(rr, 7) * pow(1 - t, 10)
      : 0;
  const x = length * (t - 0.5) + fork + end;
  const u = x / length + 0.5;
  const y = widthAt(i, t) * width * 0.5 * r;
  const entry = pow(max(0, (u - 0.435) / 0.565), flat ? 3.45 : 2.7);
  const exit = pow(max(0, (0.51 - u) / 0.51), flat ? 2.9 : 2.4);
  const rocker = nose * entry + tail * exit;
  const deck =
    thickness * (0.98 - 0.6 * pow(abs(2 * u - 1), 2.5) - 0.23 * entry);
  const edgeRound = sqrt(
    max(0, 1 - pow(1 - sat((t * length) / 0.32), 2)) *
      (1 - pow(1 - sat(((1 - t) * length) / 0.44), 2)),
  );
  const roundness = i === 0 ? 0.46 : 0.2 + 0.17 * smooth(u * 1.65);
  const radius = sqrt(max(0, 1 - r * r));
  const slope = roundness + (top ? 1 - roundness : -roundness) * radius;
  const rail = top
    ? slope - 0.105 * r * r * radius
    : roundness * (1 - sqrt(max(0, 1 - rr ** (flat ? 6 : 11))));
  const vee = (i === 0 ? 0.13 : -0.12) * sin(PI * u) * r * r;
  const z =
    rocker - thickness * 0.5 + deck * (0.5 + (rail - 0.5) * edgeRound) + vee;
  return [x, y, z];
}

function grid(rows, cols, fn) {
  const p = [],
    uv = [],
    ix = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const [x, y, z, u, v] = fn(i / rows, j / cols);
      p.push(x, y, z);
      uv.push(u, v);
      if (i < rows && j < cols) {
        const a = i * (cols + 1) + j,
          b = a + cols + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // Share normals along the closing seam through the underside.
  const n = g.attributes.normal;
  for (let i = 0; i <= rows; i++) {
    const k = i * (cols + 1),
      v = new T.Vector3()
        .fromBufferAttribute(n, k)
        .add(new T.Vector3().fromBufferAttribute(n, k + cols))
        .normalize();
    n.setXYZ(k, v.x, v.y, v.z);
    n.setXYZ(k + cols, v.x, v.y, v.z);
  }
  return g;
}

const vs = `
varying vec3 p,normalV,eye;
varying vec2 tex;
varying vec3 lightLocal;
void main(){
 p=position;
 normalV=normalMatrix*normal;
 lightLocal=normalize(vec3(-.57,.65,.61))*normalMatrix;
 vec4 pos=modelViewMatrix*vec4(position,1.);
 eye=-pos.xyz;
 tex=uv;
 gl_Position=projectionMatrix*pos;
}
`;
const fs = `
varying vec3 p,normalV,eye;
varying vec2 tex;
varying vec3 lightLocal;
uniform int shape,part;
uniform vec3 tint,rail,fin;
uniform float lengthBoard;
float noise(vec2 q){
 vec3 v=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float less(float x,float b){
 float a=max(.0015,fwidth(x)*.56);
 return 1.-smoothstep(b-a,b+a,x);
}
float line(float x,float r){
 float fw=max(.001,fwidth(x));
 return clamp((r-abs(x))/fw+.5,0.,min(1.,2.*r/fw));
}
float softbox(vec3 r,vec3 dir,vec3 up,float w,float h,float blur){
 vec3 d=normalize(dir);
 vec3 ex=normalize(cross(d,up)),ey=cross(d,ex);
 vec2 q=abs(vec2(dot(r,ex),dot(r,ey)))-vec2(w,h);
 return (1.-smoothstep(-blur,blur,max(q.x,q.y)))*smoothstep(.1,.6,dot(r,d));
}
// Approximate the soft shadow of a fin cast onto the local bottom plane.
float finShadow(vec2 rel,float chord,float height,float rake){
 vec2 delta=-lightLocal.xy/max(.2,-lightLocal.z)*height;
 delta.x-=rake;
 float along=clamp(rel.y*delta.y/(delta.y*delta.y+.15),0.,1.);
 vec2 d=rel-along*delta;
 d.x+=rake*.8*(along*along-along);
 d/=vec2(chord*(.44-.17*along)+along*height*.12,.5+along*height*.26);
 return exp(-dot(d,d))*(.41-.28*along)*smoothstep(.0,.52,-lightLocal.z);
}
void main(){
 vec3 n=normalize(normalV),v=normalize(eye);
 if(dot(n,v)<0.)n=-n;
 float t=tex.x,x=p.x+lengthBoard*.5,y=abs(p.y);
 vec3 base=tint;
 float grain=noise(p.xy*89.)-.5;
 float gloss=1.;
 float ao=1.;
 if(part==0){
  float isDeck=step(0.,cos(tex.y));
  float w=abs(sin(tex.y));
  float rim=(1.-w)*sqrt(max(0.,sin(t*3.14159)));
  float pin=shape==0?.145:shape==1?.062:shape==2?.018:.08;
  float glass=less(rim,pin);
  base*=1.-.085*pow(w,4.);
  base=mix(base,rail,glass);
  if(shape!=2){
   base*=1.-.42*line(rim-pin-.021,.004);
   base=mix(base,rail*.7,line(rim-pin,.006));
  }
  if(shape==1){
   base*=1.+grain*.056+.009*sin(2.5*p.y+sin(.63*p.x))+.009*cos(4.*p.x+p.y);
  }
  float stringerWidth=shape==0?.175:shape==2?.064:.112;
  float wood=.048*sin(p.y*25.+sin(.4*p.x))+.023*sin(p.y*116.+.28*p.x)+grain*.071;
  vec3 cedar=vec3(.73,.49,.28)+wood;
  base=mix(base,cedar,line(p.y,stringerWidth));
  base*=1.-.42*line(y-stringerWidth,.027);
  if(shape==0){
   base=mix(base,cedar,line(y-.285,.053));
   base*=1.-.47*line(y-.342,.017);
  }else if(shape==3){
   base=mix(base,vec3(.087,.16,.17),line(y-2.25,.067));
   base=mix(base,vec3(.94,.48,.22),line(y-2.03,.09));
  }
  if(shape==2){
   // Tapered carbon patches at the tail and a three-piece EVA deck pad.
   float patchMix=less(x+abs(w-.74)*39.,15.)*smoothstep(.5,.72,w);
   vec3 carbon=vec3(.135,.155,.17)+.052*sin(p.x*34.)*sin(y*31.);
   base=mix(base,carbon,patchMix);
   if(isDeck>.5){
    float pad=less(abs(x-9.),6.7)*less(y,2.45+.23*x-.019*(x-8.)*(x-8.));
    pad*=less(y+.92*(x-13.),5.24)*less(y-.67*(x-4.),3.7);
    pad*=1.-line(y-1.16-.043*x,.105);
    pad*=1.-line(abs(x-11.)+y-4.92,.08)*step(11.,x);
    float tread=(.5+.5*cos(p.y*14.+p.x*14.))*(.5+.5*cos(p.y*14.-p.x*14.));
    base=mix(base,vec3(.113+.104*tread+.055*line(x-3.2,.75)),pad);
    gloss-=.91*pad;
   }
  }
  if(isDeck>.5){
   float plug=length(vec2(x-(shape==1?7.7:shape==3?4.1:1.46),p.y));
   base=mix(base,vec3(.83,.82,.765),less(plug,.6));
   base=mix(base,vec3(.11,.12,.115),less(plug,.47));
   base=mix(base,vec3(.77,.76,.7),less(plug,.46)*line(p.y,.055));
  }else{
   if(x<29.){
    if(shape==0)ao-=finShadow(vec2(x-10.6,p.y),6.83,9.65,5.29);
    else{
     float fy=shape==1?4.7:shape==2?4.84:4.5;
     float fx=shape==1?9.:shape==2?13.:15.;
     float chord=shape==1?7.05:4.55;
     ao-=finShadow(vec2(x-fx,p.y-fy),chord,4.8,2.82);
     ao-=finShadow(vec2(x-fx,p.y+fy),chord,4.8,2.82);
     if(shape>1)ao-=finShadow(vec2(x-(shape==2?5.55:7.4),p.y),4.4,4.8,2.78);
    }
   }
  }
 }else if(part==1){
  base=fin;
  float layer=sin(78.*sqrt(abs(tex.x-.5))*sin(tex.y)+.035*p.x);
  base*=1.+grain*.08+.038*layer;
  base=mix(base,base*.46,smoothstep(.82,.99,abs(cos(tex.y))));
  ao=mix(.46,1.,smoothstep(0.,.18,tex.x));
 }else{
  base=vec3(.088,.094,.09);
  gloss=.6;
 }
 vec3 ref=reflect(-v,n);
 float fres=pow(1.-clamp(dot(n,v),0.,1.),4.);
 float key=max(0.,dot(n,normalize(vec3(-.57,.65,.61))));
 float fill=max(0.,dot(n,normalize(vec3(.8,.38,.23))));
 float bounce=max(0.,dot(n,normalize(vec3(.53,-.94,.4))));
 vec3 c=base*(.584+.249*key+.102*fill+.053*n.y+.021*n.x+.174*bounce)*ao;
 c*=1.-.09*pow(max(0.,1.-n.z),1.9);
 c*=.973+.048*cos(3.14159*(t-.25));
 c+=vec3(.88,.92,.985)*(.062+.28*fres)*smoothstep(.14,.95,ref.y)*gloss;
 float strip=softbox(ref,vec3(-.18,.67,.7),vec3(.05,1.,0.),.77,.083,.065);
 strip+=.56*softbox(ref,vec3(-.12,.84,.45),vec3(.05,1.,0.),.73,.038,.033);
 strip+=.51*softbox(ref,vec3(-.16,-.49,.7),vec3(-.16,1.,0.),.84,.21,.2);
 strip+=.47*softbox(ref,vec3(-.17,-.94,-.12),vec3(-.12,1.,0.),.82,.05,.087);
 strip+=.73*softbox(ref,vec3(.97,.2,.1),vec3(0.,1.,0.),.08,.61,.055);
 c=mix(c,vec3(1.,1.,.99),clamp(.42*strip*gloss+.12*fres,0.,.9));
 c+=vec3(1.,.96,.92)*.075*strip*gloss;
 vec3 bright=max(c-.815,vec3(0.));
 c=min(c,.815)+.191*(1.-exp(-bright/.191));
 c+=.012*grain;
 gl_FragColor=vec4(c,1.);
}`;

function makeBoard(i) {
  const design = designs[i];
  const { length, width } = design;
  const group = new T.Group();
  const materials = [0, 1, 2].map(
    (part) =>
      new T.ShaderMaterial({
        uniforms: {
          part: { value: part },
          shape: { value: i },
          tint: { value: design.tint },
          rail: { value: design.rail },
          fin: { value: design.fin },
          lengthBoard: { value: length },
        },
        vertexShader: vs,
        fragmentShader: fs,
        side: T.DoubleSide,
      }),
  );
  function add(g, k) {
    group.add(new T.Mesh(g, materials[k]));
  }
  add(
    grid(220, 116, (u, v) => {
      const t = 0.5 - 0.5 * cos(PI * u);
      const phi = (v - 0.5) * 2 * PI;
      return [...shapeAt(i, t, sin(phi), cos(phi) >= 0), t, phi];
    }),
    0,
  );
  function fin(tail, offset, height, chord, rake, flare, toe) {
    const bottom = shapeAt(
      i,
      tail / length,
      offset / (width * 0.5 * widthAt(i, tail / length)),
      false,
    );
    const root = bottom[2];
    const slope =
      (shapeAt(i, (tail + 1) / length, 0, false)[2] -
        shapeAt(i, (tail - 1) / length, 0, false)[2]) /
      2;
    const sweep = i === 0 ? 0.1 : i === 1 ? 0.31 : 0.14;
    const center = tail - length * 0.5;
    // A tapered foil, with progressively more sweep in the outer third.
    add(
      grid(40, 32, (u, v) => {
        const z = sin(u * PI * 0.5);
        const foil =
          sqrt(max(0, 1 - z * z)) *
          (1 - sweep * z - (i === 1 ? 0.088 : 0.24) * sin(PI * z));
        const a = v * 2 * PI;
        const local =
          chord * 0.5 * foil * cos(a) - rake * (0.2 * z + 0.8 * z * z);
        const y =
          offset +
          z * flare -
          toe * local +
          0.049 * chord * foil * sin(a) * (1 + 0.36 * cos(a));
        const x = center + local;
        return [x, y, root + 0.27 - (height + 0.27) * z + local * slope, z, a];
      }),
      1,
    );
    const slot = new T.BoxGeometry(
      i === 0 ? 10.6 : chord + 0.46,
      i === 0 ? 0.71 : 0.52,
      0.21,
    );
    slot.rotateY(-Math.atan(slope));
    slot.rotateZ(-toe);
    slot.translate(center, offset, root - 0.015);
    add(slot, 2);
  }
  if (i === 0) fin(10.6, 0, 9.65, 6.83, 5.29, 0, 0);
  if (i === 1)
    for (let j of [-1, 1])
      fin(9, j * 4.7, 5.1, 7.05, 2.82, j * 0.24, j * 0.024);
  if (i >= 2) {
    fin(i === 2 ? 5.55 : 7.4, 0, i === 2 ? 4.62 : 5.1, 4.4, 2.78, 0, 0);
    for (let j of [-1, 1])
      fin(
        i === 2 ? 13 : 15,
        j * (i === 2 ? 4.84 : 4.5),
        4.55,
        4.55,
        2.84,
        j * 0.49,
        j * 0.06,
      );
  }
  return group;
}

// Soft projected shadow. The silhouette and fins are sampled from the same
// rotated, multisampled colour buffer, at several blur radii.
const studio = `
uniform sampler2D objectMap;
uniform vec2 px;
uniform float size,dark;
varying vec2 st;
float layer(float r,float dy){
 vec2 p=st+vec2(-.18,1.)*dy*size*px;
 float level=max(0.,log2(r*size));
 vec2 k=px*r*size*.68;
 float sum=textureLod(objectMap,p,level).a*4.;
 sum+=textureLod(objectMap,p+k,level).a;
 sum+=textureLod(objectMap,p-k,level).a;
 sum+=textureLod(objectMap,p+vec2(k.x,-k.y),level).a;
 sum+=textureLod(objectMap,p+vec2(-k.x,k.y),level).a;
 return sum*.125;
}
void main(){
 vec4 obj=textureLod(objectMap,st,0.);
 float shade=.10*layer(.055,.045)+.095*layer(.024,.036)+.05*layer(.011,.027);
 vec3 paper=mix(vec3(.953),vec3(.102),dark);
 paper*=1.-vec3(1.03,.99,.955)*shade*mix(1.,2.68,dark);
 gl_FragColor=vec4(paper*(1.-obj.a)+obj.rgb,1.);
}`;
export function createBoards(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: false });
  renderer.setClearColor(0, 0);
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  cam.position.z = 190;
  const models = [];
  const rt = new T.WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    samples: 4,
  });
  const screen = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    objectMap: { value: rt.texture },
    size: { value: 1 },
    dark: { value: 0 },
    px: { value: new T.Vector2() },
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader:
        "varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: studio,
      depthTest: false,
      depthWrite: false,
    }),
  );
  screen.add(quad);
  return {
    draw({ index = 0, angle = 0, tilt = 0, w, h, dark = false }) {
      if (!w || !h) return;
      const model = (models[index] ??= makeBoard(index));
      if (!model.parent) {
        scene.clear();
        scene.add(model);
      }
      if (canvas.width !== w || canvas.height !== h)
        renderer.setSize(w, h, false);
      rt.setSize(w, h);
      const { length, width } = designs[index],
        portrait = h > w;
      model.rotation.set(angle, tilt, portrait ? PI * 0.5 : 0, "ZYX");
      const scale = min(
        (max(w, h) * 0.815) / length,
        (min(w, h) * 0.67) / width,
      );
      Object.assign(cam, {
        left: (-w / scale) * 0.5,
        right: (w / scale) * 0.5,
        top: (h / scale) * 0.5,
        bottom: (-h / scale) * 0.5,
      });
      cam.updateProjectionMatrix();
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      uniforms.size.value = length * scale;
      uniforms.px.value.set(1 / w, 1 / h);
      uniforms.dark.value = Number(dark);
      renderer.setRenderTarget(null);
      renderer.render(screen, camera);
    },
    dispose() {
      const materials = new Set();
      for (const m of models)
        if (m)
          m.traverse((mesh) => {
            if (mesh.isMesh) {
              mesh.geometry.dispose();
              materials.add(mesh.material);
            }
          });
      materials.forEach((m) => m.dispose());
      quad.geometry.dispose();
      quad.material.dispose();
      rt.dispose();
      renderer.dispose();
    },
  };
}
