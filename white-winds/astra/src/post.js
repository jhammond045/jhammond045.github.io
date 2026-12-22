import * as T from '../lib/three.module.min.js'
const vertexShader = `
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const head = `
varying vec2 st;
uniform vec2 px;
uniform sampler2D frame;
`
const bloom =
  head +
  `
uniform float cutoff;
void main(){
 vec2 s=px*1.26;
 vec3 c=texture2D(frame,st).rgb*4.;
 c+=texture2D(frame,st+s).rgb+texture2D(frame,st-s).rgb+texture2D(frame,st+vec2(s.x,-s.y)).rgb+texture2D(frame,st+vec2(-s.x,s.y)).rgb;
 c*=.125;
 float f=max(max(c.r,c.g),c.b);
 gl_FragColor=vec4(min(c*mix(1.,smoothstep(.64,2.36,f),cutoff),vec3(5.)),1.);
}`
const finish =
  head +
  `
uniform sampler2D dep,b0,b1,b2,b3,b4;
uniform float time,flash,fade,blackout,night,hall;
float z(vec2 p){return .16/(1.00021-texture2D(dep,p).r);}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 grade(vec3 c){
 // Shoulder for warm whites, toe for blue shadows
 c=max(vec3(0.),c);
 vec3 outc=c*(2.23*c+.12)/(c*(2.09*c+.8)+.16);
 float l=dot(outc,vec3(.23,.66,.11));
 outc=mix(vec3(l),outc,1.073);
 return pow(max(outc,vec3(0.)),vec3(.469,.464,.448));
}
void main(){
 vec2 p=st-.5;
 float r=dot(p,p);
 float g=grain(gl_FragCoord.xy);
 vec3 c=texture2D(frame,st).rgb;
 vec2 ca=p*r*.0024;
 c.r=mix(c.r,texture2D(frame,st+ca).r,.6);
 c.b=mix(c.b,texture2D(frame,st-ca).b,.64);
 float depth=z(st);
 if(depth<165. && hall<.5 && px.x<.000716){
  float ao=0.;
  vec2 dir=vec2(cos(g*3.14),sin(g*3.14));
  float range=clamp(.56/depth,.002,.016);
  for(int i=0;i<5;i++){
   vec2 d=dir*range*(.3+float(i)*.175)*vec2(.56,1.);
   vec2 delta=vec2(depth-z(st+d),depth-z(st-d))/(depth*range);
   vec2 val=smoothstep(vec2(.01),vec2(.47),abs(delta))*(1.-smoothstep(vec2(.47),vec2(3.1),abs(delta)));
   ao+=max(0.,dot(sign(delta),val));
   dir=mat2(.309,.951,-.951,.309)*dir;
  }
  c*=1.-ao*.055;
 }
 vec3 gl=texture2D(b0,st).rgb*.07+texture2D(b1,st).rgb*.085+texture2D(b2,st).rgb*.103+texture2D(b3,st).rgb*.146+texture2D(b4,st).rgb*.23;
 c+=gl*(.28+.71*night+blackout*.24);
 c*=1.-r*.72;
 c=grade(c*.76);c=clamp((c-.32)*1.087+.292,0.,1.);
 c+=vec3(.008,.016,.031)*(1.-c.g);
 c=mix(c,vec3(1.,.987,.955),flash);
 c+=(grain(gl_FragCoord.xy+fract(time*9.)*227.)-.5)*.019;
 gl_FragColor=vec4(c*fade,1.);
}`
export function target(w, h, depth = true) {
  const rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: depth })
  if (depth) rt.depthTexture = new T.DepthTexture(w, h)
  return rt
}
export function postprocess(renderer, U) {
  const scene = new T.Scene(),
    camera = new T.Camera()
  const frame = target(1, 1),
    mirror = target(1, 1)
  // 2x coverage on silhouettes, also resolve depth for the contact pass.
  frame.samples = 2
  const levels = [0, 1, 2, 3, 4].map((i) => target(1, 1, false))
  const mat = (fragmentShader) =>
    new T.ShaderMaterial({
      uniforms: {
        ...U,
        frame: { value: null },
        dep: { value: frame.depthTexture },
        px: { value: new T.Vector2() },
        cutoff: { value: 0 },
        ...Object.fromEntries(levels.map((b, i) => ['b' + i, { value: b.texture }])),
      },
      fragmentShader,
      vertexShader,
      depthTest: false,
      depthWrite: false,
    })
  const down = mat(bloom),
    last = mat(finish)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), down)
  quad.frustumCulled = false
  scene.add(quad)
  const size = (w, h) => {
    frame.setSize(w, h)
    mirror.setSize(Math.ceil(w * 0.427), Math.ceil(h * 0.427))
    levels.forEach((a, i) => a.setSize(Math.ceil(w / 2 ** (1 + i)), Math.ceil(h / 2 ** (1 + i))))
    last.uniforms.px.value.set(1 / w, 1 / h)
  }
  function finishFrame() {
    quad.material = down
    let source = frame
    for (const level of levels) {
      down.uniforms.frame.value = source.texture
      down.uniforms.px.value.set(1 / source.width, 1 / source.height)
      down.uniforms.cutoff.value = source === frame ? 1 : 0
      renderer.setRenderTarget(level)
      renderer.render(scene, camera)
      source = level
    }
    quad.material = last
    last.uniforms.frame.value = frame.texture
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
  }
  return { frame, mirror, size, finishFrame }
}
