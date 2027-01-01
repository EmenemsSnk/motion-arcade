/** Glow around bright things and a little colour grading. Only for computers that keep their frame rate; phones get neither, and lose no playability. */
import * as THREE from 'three';

const QUAD = 'varying vec2 uv2; void main(){ uv2 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, toneMapped = false) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader: `varying vec2 uv2; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped });

export class Glow {
  private scene: THREE.WebGLRenderTarget; private small = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private flat = new THREE.Scene();
  private size = new THREE.Vector2();
  private pick = pass({ map: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D map; uniform vec2 px;
    void main() { vec3 c = vec3(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) c += min(texture2D(map, uv2 + (vec2(x, y) - .5) * px * 2.).rgb, vec3(4.));
      c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.86, 1.5, l), 1.); }`);
  private blur = pass({ map: { value: null }, dir: { value: new THREE.Vector2() } }, `uniform sampler2D map; uniform vec2 dir;
    void main() { vec3 c = texture2D(map, uv2).rgb * .2; for (int i = 1; i < 6; i++) { float k = float(i), w = exp(-k * k * .09) * .16; c += (texture2D(map, uv2 + dir * k).rgb + texture2D(map, uv2 - dir * k).rgb) * w; } gl_FragColor = vec4(c / 1.24, 1.); }`);
  private mix = pass({ map: { value: null }, near: { value: null }, wide: { value: null } }, `uniform sampler2D map, near, wide;
    void main() {
      vec3 c = texture2D(map, uv2).rgb + texture2D(near, uv2).rgb * .22 + texture2D(wide, uv2).rgb * vec3(.34, .29, .22);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, 1.1); // a little richer
      c *= mix(vec3(.94, .98, 1.07), vec3(1.025, 1., .965), smoothstep(.05, .75, l)); // cool shadows, warm light
      vec2 q = uv2 - .5; c *= 1. - dot(q, q) * .34;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, true);

  constructor(private r: THREE.WebGLRenderer) {
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.quad.frustumCulled = false; this.flat.add(this.quad);
  }
  private draw(m: THREE.Material, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.flat, this.cam); }

  render(scene: THREE.Scene, cam: THREE.Camera) {
    const { r, size, small, pick, blur, mix } = this; r.getDrawingBufferSize(size);
    if (this.scene.width !== size.x || this.scene.height !== size.y) {
      this.scene.setSize(size.x, size.y); small[0].setSize(size.x >> 2, size.y >> 2); small[1].setSize(size.x >> 2, size.y >> 2); small[2].setSize(size.x >> 4, size.y >> 4);
    }
    r.setRenderTarget(this.scene); r.clear(); r.render(scene, cam);
    pick.uniforms.map.value = this.scene.texture; pick.uniforms.px.value.set(1 / size.x, 1 / size.y); this.draw(pick, small[0]);
    const soften = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { blur.uniforms.map.value = from.texture; blur.uniforms.dir.value.set(x / from.width, y / from.height); this.draw(blur, to); };
    soften(small[0], small[1], 1.3, 0); soften(small[1], small[0], 0, 1.3);
    // The wide halo is made small, so its blur reaches far for little work.
    if (!this.half) this.half = small[2].clone();
    if (this.half.width !== small[2].width || this.half.height !== small[2].height) this.half.setSize(small[2].width, small[2].height);
    soften(small[0], small[2], 2, 0); soften(small[2], this.half, 0, 1.6); soften(this.half, small[2], 1.6, 0);
    mix.uniforms.map.value = this.scene.texture; mix.uniforms.near.value = small[0].texture; mix.uniforms.wide.value = small[2].texture; this.draw(mix, null);
  }
  private half?: THREE.WebGLRenderTarget;
}
