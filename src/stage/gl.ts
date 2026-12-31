import * as THREE from 'three'

/** 一场戏的光线和调色 */
export interface Grade {
  exposure: number
  contrast: number
  sat: number
  /** 暗部、亮部各偏向什么颜色 */
  lo: THREE.Color
  hi: THREE.Color
  bloom: number
  vignette: number
  grain: number
  /** 对焦距离、前后多少米内清楚、最糊多糊 */
  focus: number
  range: number
  blur: number
  /** 镜头推近、拉远了多少，对焦跟着挪 */
  near?: number
}

const V = /* glsl */ `varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
const DOWN = /* glsl */ `varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float cut;
vec3 s(vec2 o){return min(texture2D(t,v+o*px).rgb,vec3(24.));}
void main(){
  vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
  vec3 r=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
  if(cut>0.){float p=max(r.r,max(r.g,r.b));float q=clamp(p-cut+.4,0.,.8);q=q*q/1.6;r*=max(q,p-cut)/max(p,1e-4);}
  gl_FragColor=vec4(r,1.);}`
const UP = /* glsl */ `varying vec2 v;uniform sampler2D t;uniform sampler2D u;uniform vec2 px;uniform float w;
vec3 s(vec2 o){return texture2D(t,v+o*px).rgb;}
void main(){vec3 r=s(vec2(0))*4.+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,1))+s(vec2(0,-1)))*2.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1));
gl_FragColor=vec4(texture2D(u,v).rgb+r/16.*w,1.);}`
const LAST = /* glsl */ `varying vec2 v;
uniform sampler2D tScene,tBloom,tBlur,tDepth;uniform vec2 px;uniform float exposure,contrast,sat,bloom,vignette,grain,time,punch,flash,near,far,focus,range,blur,aspect,rush,lines;uniform vec3 lo,hi,flashColor;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 soft(vec2 u){vec2 q=px*4.;return(texture2D(tBlur,u+q*vec2(.5,.5)).rgb+texture2D(tBlur,u+q*vec2(-.5,.5)).rgb+texture2D(tBlur,u+q*vec2(.5,-.5)).rgb+texture2D(tBlur,u+q*vec2(-.5,-.5)).rgb)*.25;}
vec3 neutral(vec3 c){float x=min(c.r,min(c.g,c.b));float o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24;float n=1.-d*d/(p+d-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){
  vec2 c=v-.5;float r=dot(c*vec2(aspect,1.),c*vec2(aspect,1.));
  vec2 o=c*punch*(.0015+r*.0085);
  vec2 u=.5+c*(1.-punch*.03);
  vec3 s=vec3(texture2D(tScene,u-o).r,texture2D(tScene,u).g,texture2D(tScene,u+o).b);
  // 按中的一瞬，四边往外拉出虚影，中间照样清楚
  float edge=smoothstep(.03,.4,r);
  if(rush>.015){vec3 q=vec3(0.);float j=h(gl_FragCoord.xy);for(int i=0;i<7;i++)q+=min(texture2D(tScene,u-c*rush*.13*edge*(float(i)+j)/7.).rgb,vec3(6.));s=mix(s,q/7.,.85*edge*smoothstep(0.,.25,rush));}
  float z=texture2D(tDepth,u).r;z=near*far/(far-z*(far-near));
  float k=clamp((abs(z-focus)-range)/(range*2.+1e-3),0.,1.)*blur;
  s=mix(s,soft(u),k);
  s=min(s,vec3(24.))+texture2D(tBloom,u).rgb*bloom;
  s*=exposure;
  s*=1.-vignette*smoothstep(.12,.95,r);
  if(lines>.01){float a=atan(c.y,c.x*aspect)*21.,n=floor(a),k=h(vec2(n,floor(time*13.)));float w=abs(fract(a)-.5);s+=flashColor*lines*step(.62,k)*smoothstep(.5*k,.0,w)*smoothstep(.12+.3*k,1.1,r);}
  s=mix(s,flashColor,flash);
  s=neutral(max(s,0.));
  float l=dot(s,vec3(.2126,.7152,.0722));
  s=mix(vec3(l),s,sat);
  s=mix(s*lo,s*hi,smoothstep(0.,.75,l));
  s=(s-.18)*contrast+.18;
  s=max(s,0.);
  s=mix(s*12.92,1.055*pow(s,vec3(1./2.4))-.055,step(.0031308,s));
  s+=(h(gl_FragCoord.xy+fract(time)*917.)-.5)*grain;
  gl_FragColor=vec4(s,1.);}`

const LEVELS = 5

export class Gl {
  readonly renderer: THREE.WebGLRenderer
  /** 一下重拍，画面往前顶一下：0..1，每帧自己往回收 */
  punch = 0
  flash = 0
  /** 四边往外冲的虚影、集中线，都是 0..1，自己往回收 */
  rush = 0
  lines = 0
  /** 跟着鼓点一明一暗 */
  pulse = 0
  readonly flashColor = new THREE.Color(1, 1, 1)
  /** 渲染分辨率相对窗口的倍数 */
  scale = 1
  width = 1
  height = 1
  private main!: THREE.WebGLRenderTarget
  private half!: THREE.WebGLRenderTarget
  private quarter!: THREE.WebGLRenderTarget
  private down: THREE.WebGLRenderTarget[] = []
  private up: THREE.WebGLRenderTarget[] = []
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)))
  private cam = new THREE.Camera()
  private mDown = this.pass(DOWN, { t: null, px: new THREE.Vector2(), cut: 0 })
  private mUp = this.pass(UP, { t: null, u: null, px: new THREE.Vector2(), w: 1 })
  private mLast = this.pass(LAST, {
    tScene: null, tBloom: null, tBlur: null, tDepth: null, px: new THREE.Vector2(), exposure: 1, contrast: 1, sat: 1, bloom: 1, vignette: 0.4, grain: 0.02, time: 0,
    punch: 0, flash: 0, rush: 0, lines: 0, near: 0.1, far: 100, focus: 6, range: 3, blur: 0, aspect: 1.78, lo: new THREE.Color(), hi: new THREE.Color(), flashColor: this.flashColor,
  })

  constructor(canvas: HTMLCanvasElement, private samples = 4) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.autoClear = false
    this.quad.frustumCulled = false
  }

  private pass(frag: string, u: Record<string, unknown>) {
    return new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false })
  }

  resize(w: number, h: number, dpr: number) {
    this.width = w; this.height = h
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale))
    if (this.main && this.main.width === W && this.main.height === H) return
    for (const t of [this.main, this.half, this.quarter, ...this.down, ...this.up]) t?.dispose()
    const rt = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o })
    this.main = rt(W, H, { depthBuffer: true, samples: this.samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) })
    this.half = rt(W / 2, H / 2)
    this.quarter = rt(W / 4, H / 4)
    this.down = []; this.up = []
    for (let i = 0, a = W / 4, b = H / 4; i < LEVELS; i++, a /= 2, b /= 2) { this.down.push(rt(a, b)); this.up.push(rt(a, b)) }
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quad, this.cam)
  }

  private step(src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, cut = 0) {
    const u = this.mDown.uniforms
    u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.cut.value = cut
    this.draw(this.mDown, dst)
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, g: Grade, time: number) {
    const r = this.renderer
    r.setRenderTarget(this.main)
    r.clear()
    r.render(scene, cam)
    this.step(this.main, this.half)
    this.step(this.half, this.quarter)
    this.step(this.half, this.down[0], 1)
    for (let i = 1; i < LEVELS; i++) this.step(this.down[i - 1], this.down[i])
    const u = this.mUp.uniforms
    for (let i = LEVELS - 2; i >= 0; i--) {
      const src = i === LEVELS - 2 ? this.down[LEVELS - 1] : this.up[i + 1]
      u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.u.value = this.down[i].texture; u.w.value = 0.86
      this.draw(this.mUp, this.up[i])
    }
    const q = this.mLast.uniforms
    q.tScene.value = this.main.texture; q.tDepth.value = this.main.depthTexture; q.tBloom.value = this.up[0].texture; q.tBlur.value = this.quarter.texture
    q.px.value.set(1 / this.main.width, 1 / this.main.height)
    q.exposure.value = g.exposure * (1 + this.pulse); q.contrast.value = g.contrast; q.sat.value = g.sat; q.bloom.value = g.bloom; q.vignette.value = g.vignette; q.grain.value = g.grain
    q.lo.value.copy(g.lo); q.hi.value.copy(g.hi); q.time.value = time; q.punch.value = this.punch; q.flash.value = this.flash; q.rush.value = this.rush; q.lines.value = this.lines
    q.near.value = cam.near; q.far.value = cam.far; q.focus.value = g.focus + (g.near ?? 0); q.range.value = g.range; q.blur.value = g.blur; q.aspect.value = this.width / this.height
    this.draw(this.mLast, null)
  }

  /** 把这一场用到的着色器先编译好，免得特效第一次出现时卡一下 */
  async warm(scene: THREE.Scene, cam: THREE.Camera, screen = false) {
    this.renderer.setRenderTarget(screen ? null : this.main)
    if (screen) this.renderer.toneMapping = THREE.NeutralToneMapping
    const done = this.renderer.compileAsync(scene, cam)
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setRenderTarget(null)
    await done.catch(() => {})
  }

  /** 直接盖在成片上面画，不参与后期 */
  over(scene: THREE.Scene, cam: THREE.Camera) {
    this.renderer.setRenderTarget(null)
    this.renderer.clearDepth()
    const o = this.renderer.outputColorSpace
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.render(scene, cam)
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.outputColorSpace = o
  }
}
