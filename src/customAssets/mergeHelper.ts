import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bevelRawPrimitiveGeometry, PrimitiveBevelStyle } from '../utils/universalCadBeveler';

/**
 * Safely normalizes attributes & merges an array of static BufferGeometries into a single draw call,
 * automatically applying budget-guarded CNC chamfers to raw BoxGeometry/CylinderGeometry primitives
 * while preserving exact baked transforms, smooth vertex normals, and disposing temporary inputs.
 */
export function mergeStaticGeometries(
  parts: THREE.BufferGeometry[],
  bevelStyle: PrimitiveBevelStyle | 'none' = 'chamfer',
): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  let addedBevelTris = 0;
  const maxAddedBevelTris = 1050;

  for (const raw of parts) {
    let source = raw;
    if (
      bevelStyle !== 'none' &&
      addedBevelTris < maxAddedBevelTris &&
      (raw.type === 'BoxGeometry' || raw.type === 'CylinderGeometry')
    ) {
      const beveled = bevelRawPrimitiveGeometry(raw, bevelStyle, {
        boxSegments: bevelStyle === 'roundover' ? 2 : 1,
      });
      if (beveled) {
        const oldTris = raw.index
          ? raw.index.count / 3
          : (raw.getAttribute('position')?.count ?? 0) / 3;
        const newTris = beveled.index
          ? beveled.index.count / 3
          : (beveled.getAttribute('position')?.count ?? 0) / 3;
        if (addedBevelTris + Math.max(0, newTris - oldTris) <= maxAddedBevelTris) {
          addedBevelTris += Math.max(0, newTris - oldTris);
          source = beveled;
        } else {
          beveled.dispose();
        }
      }
    }

    if (!source.getAttribute('normal')) {
      source.computeVertexNormals();
    }
    const g = source.index ? source.toNonIndexed() : source.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    if (!g.getAttribute('uv')) {
      const posAttr = g.getAttribute('position');
      const normAttr = g.getAttribute('normal');
      const count = posAttr.count;
      const uvs = new Float32Array(count * 2);
      const uvScale = 1.6;
      for (let i = 0; i < count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const nx = normAttr ? Math.abs(normAttr.getX(i)) : 0;
        const ny = normAttr ? Math.abs(normAttr.getY(i)) : 1;
        const nz = normAttr ? Math.abs(normAttr.getZ(i)) : 0;
        if (nx >= ny && nx >= nz) {
          uvs[i * 2] = pz * uvScale;
          uvs[i * 2 + 1] = py * uvScale;
        } else if (ny >= nz) {
          uvs[i * 2] = px * uvScale;
          uvs[i * 2 + 1] = pz * uvScale;
        } else {
          uvs[i * 2] = px * uvScale;
          uvs[i * 2 + 1] = py * uvScale;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
    if (source !== raw) source.dispose();
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  }
  return merged;
}
