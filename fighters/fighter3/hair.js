// 鬥士三（刺蝟頭，模型檔 fighter5）的頭髮：稍微調成亮金（2026-12-12 使用者：「頭髮變得稍微亮金一點點，有點像他的特效」）
//   模型只有一張底色貼圖（頭髮、臉、衣服在同一張），頭髮和臉的皮膚顏色很接近 → 載入時用「頭部骨頭帶動、而且在髮際線以上」的頂點當頭髮，存成頂點屬性 aHair；
//   著色器裡只改這些地方的底色：色相往刀光的金色（約 50°）轉一點、稍微提亮。不發光、不改粗糙度（鬥士維持自然材質）
//   顏色在「材質分類」（皮膚／皮革判斷，fighter1/look.js）之後才換，頭髮的光澤和原本一樣，只有顏色變
import * as THREE from 'three';

// hue：色相往黃轉多少（0～1 = 一整圈；0.04 ≈ 14°）；lift：亮度提高多少；dbg：1 = 頭髮範圍塗洋紅（調整用）
export const HAIR = { hue: { value: 0.03 }, lift: { value: 0.10 }, dbg: { value: 0 } };   // 「輕」版（對照圖 dev/f3_hair_gold.jpg：輕 0.03/0.10、中 0.05/0.18、明顯 0.07/0.26）
// 髮際線（頭骨頭座標的高度，公尺；+y 朝頭頂、+z 朝臉）：前額高、後腦低（後面的髮尖長到快到脖子），中間依繞頭一圈的方向漸變；soft：過渡寬度；zc：頭的中心在 z 的位置
//   2026-12-12 量的：額頭皮膚到 0.086、瀏海從 0.08 起；後腦淺色髮尖到 0.04 以下
export const HAIR_LINE = { front: 0.088, back: 0.022, soft: 0.008, zc: 0.01 };

function hairMask(mesh) {
  const g = mesh.geometry;
  if (g.getAttribute('aHair')) return;
  const bones = mesh.skeleton.bones, hi = bones.findIndex(b => /Head$/.test(b.name));
  const N = g.attributes.position.count, out = new Float32Array(N);
  if (hi >= 0) {
    const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, inv = mesh.skeleton.boneInverses[hi], v = new THREE.Vector3();
    const { front, back, soft, zc } = HAIR_LINE;
    for (let i = 0; i < N; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
      if (w < 0.01) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv);   // 綁定姿勢 → 頭骨頭自己的座標（+y 朝頭頂）
      const c = (v.z - zc) / (Math.hypot(v.x, v.z - zc) || 1), line = back + (front - back) * ((1 + c) / 2) ** 2;   // c：1 = 正前方、-1 = 正後方；平方：只有額頭那一段高，兩側耳朵上方的鬢角髮尖也算進來
      out[i] = w * THREE.MathUtils.smoothstep(v.y, line - soft, line + soft);
    }
  }
  g.setAttribute('aHair', new THREE.BufferAttribute(out, 1));
}

export function goldHair(mesh, mat) {
  if (!mesh.isSkinnedMesh) return;
  hairMask(mesh);
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uHairHue = HAIR.hue; sh.uniforms.uHairLift = HAIR.lift; sh.uniforms.uHairDbg = HAIR.dbg;
    sh.vertexShader = 'attribute float aHair; varying float vHair;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHair = aHair;');
    sh.fragmentShader = `uniform float uHairHue, uHairLift, uHairDbg; varying float vHair;
      vec3 hairHsv(vec3 c) { vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y);
        return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x); }
      vec3 hairRgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
      vec3 hairGold(vec3 lin) {                                   // 在 sRGB 的色相、亮度上調，貼圖裡髮根深、髮尖淺的變化都保留
        vec3 h = hairHsv(pow(max(lin, 0.0), vec3(1.0 / 2.2)));
        h.x = h.x + uHairHue * vHair; h.z = min(1.0, h.z * (1.0 + uHairLift * vHair));
        return pow(hairRgb(h), vec3(2.2));
      }
      ` + sh.fragmentShader.replace('#include <lights_fragment_begin>', `
      if (vHair > 0.001) {
        material.diffuseColor = uHairDbg > 0.5 ? mix(material.diffuseColor, vec3(1.0, 0.0, 1.0), vHair) : hairGold(material.diffuseColor);
        diffuseColor.rgb = uHairDbg > 0.5 ? mix(diffuseColor.rgb, vec3(1.0, 0.0, 1.0), vHair) : hairGold(diffuseColor.rgb);
      }
      #include <lights_fragment_begin>`);
  };
  mat.customProgramCacheKey = () => prevKey() + '|hair1';
  mat.needsUpdate = true;
}
