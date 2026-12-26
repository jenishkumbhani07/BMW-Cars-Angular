import { Injectable } from '@angular/core';
import * as THREE from 'three';

interface CacheEntry {
  url: string;
  scene: THREE.Group;
  lastUsed: number;
}

function disposeTemplateTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) materials.add(mat);
    }
  });

  const texKeys: Array<keyof THREE.MeshStandardMaterial> = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'alphaMap',
    'bumpMap',
    'lightMap',
  ];

  for (const mat of materials) {
    const std = mat as THREE.MeshStandardMaterial;
    for (const key of texKeys) {
      const val = std[key];
      if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
        textures.add(val as THREE.Texture);
      }
    }
    mat.dispose();
  }

  for (const tex of textures) tex.dispose();
  for (const geom of geometries) geom.dispose();
}

@Injectable({ providedIn: 'root' })
export class Model3dCacheService {
  // LRU cache keeps recently viewed GLTF scenes ready for instant cloning (capped at 4 to protect tab memory)
  private readonly cache = new Map<string, CacheEntry>();
  private readonly maxEntries = 4;

  has(url: string): boolean {
    return this.cache.has(url);
  }

  getClone(url: string): THREE.Group | null {
    const entry = this.cache.get(url);
    if (!entry) return null;
    entry.lastUsed = Date.now();
    return entry.scene.clone(true);
  }

  store(url: string, scene: THREE.Group, activeUrl?: string): void {
    if (this.cache.has(url)) {
      const existing = this.cache.get(url)!;
      existing.lastUsed = Date.now();
      return;
    }

    if (this.cache.size >= this.maxEntries) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, v] of this.cache.entries()) {
        if (k === activeUrl) continue;
        if (v.lastUsed < oldestTime) {
          oldestTime = v.lastUsed;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        const evicted = this.cache.get(oldestKey);
        this.cache.delete(oldestKey);
        if (evicted) disposeTemplateTree(evicted.scene);
      }
    }

    this.cache.set(url, { url, scene, lastUsed: Date.now() });
  }

  evict(url: string): void {
    const entry = this.cache.get(url);
    if (!entry) return;
    this.cache.delete(url);
    disposeTemplateTree(entry.scene);
  }

  clearAll(): void {
    for (const entry of this.cache.values()) {
      disposeTemplateTree(entry.scene);
    }
    this.cache.clear();
  }
}
