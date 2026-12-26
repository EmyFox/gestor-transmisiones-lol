import * as THREE from './media/vendor/three.module.js';
import { GLTFLoader } from './media/vendor/loaders/GLTFLoader.js';
import { clone } from './media/vendor/utils/SkeletonUtils.js';

// Local map and original six-sided skybox; never calls OBS or the game API.
export function mountRift(host, isActive = () => true, view = 'intro') {
  let renderer, scene, camera, model, sky, brush, observer, raf, stopped = false;
  let time = 0, last = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  host.dataset.riftState = 'loading';
  const fail = (error) => {
    host.dataset.riftState = 'fallback';
    host.dataset.reason = error?.message || 'WebGL context lost';
    cancelAnimationFrame(raf);
  };
  const contextLost = (e) => { e.preventDefault(); fail(); };
  const ready = (async () => {
    const [gltf, cubemap, brushMap] = await Promise.all([
      new GLTFLoader().loadAsync('/scenes/media/rift/rift.glb'),
      new THREE.CubeTextureLoader().setPath('/scenes/media/rift/').loadAsync(['px.webp','nx.webp','py.webp','ny.webp','pz.webp','nz.webp']),
      new THREE.TextureLoader().loadAsync('/scenes/media/rift/brush.webp'),
    ]);
    if (stopped) return;
    model = gltf.scene; sky = cubemap; brush = brushMap;
    sky.colorSpace = THREE.SRGBColorSpace;
    brush.colorSpace = THREE.SRGBColorSpace; brush.flipY = false;
    model.traverse((node) => {
      // MapGeo groups the elemental terrain variants by visibility layer.
      if (/^Layer[1-8]$/.test(node.name)) node.visible = node.name === 'Layer1';
      if (node.isMesh) {
        const repair = (material) => {
          // lol2gltf's fallback for VertexDeform drops DiffuseTexture.
          // Preserve its real texture; only the game's wind deformation is absent.
          if (material.name.endsWith('/VertexDeform_inst') && !material.map) {
            const painted = new THREE.MeshBasicMaterial({ name: material.name, map: brush, color: 0x7d9955, side: THREE.DoubleSide });
            material.dispose(); return painted;
          }
          return material;
        };
        node.material = Array.isArray(node.material) ? node.material.map(repair) : repair(node.material);
      }
    });
    // Keep runtime placements outside MapGeo's mirrored conversion root.
    model = new THREE.Group(); model.add(gltf.scene);
    scene = new THREE.Scene(); scene.background = sky; scene.add(model);
    // Runtime structures and level props are separate from MapGeo. A missing asset must
    // not prevent the terrain/skybox or the broadcast's content from rendering.
    host.dataset.turretsState = 'loading';
    try {
      const response = await fetch('/scenes/media/rift/structures.json');
      if (!response.ok) throw new Error('Structures unavailable');
      const structures = await response.json();
      const loadTemplate = async (metadata) => {
        const source = await new GLTFLoader().loadAsync('/scenes/media/rift/' + metadata.url);
        const hidden = metadata.hiddenMaterials;
        source.scene.traverse((node) => {
          if (!node.isMesh) return;
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          for (const material of materials) {
            // Riot's painted diffuse is already lit; avoid a black PBR fallback.
            if (hidden.includes(material.name)) material.visible = false;
          }
          node.material = materials.map((material) => {
            const painted = new THREE.MeshBasicMaterial({name:material.name,map:material.map,side:THREE.DoubleSide});
            painted.visible = material.visible; material.dispose(); return painted;
          });
          if (node.material.length === 1) node.material = node.material[0];
        });
        return source.scene;
      };
      const templates = await Promise.all(['blue','red'].map(async team => [team, await loadTemplate(structures.models[team])]));
      if (stopped) return;
      const sources = Object.fromEntries(templates);
      for (const placement of structures.placements) {
        const placed = new THREE.Group(); placed.name = placement.name;
        placed.applyMatrix4(new THREE.Matrix4().fromArray(placement.matrix));
        const turret = clone(sources[placement.team]);
        turret.scale.multiplyScalar(structures.models[placement.team].scale);
        placed.add(turret); model.add(placed);
      }
      host.dataset.turretCount = String(structures.placements.length);
      const props = Object.fromEntries(await Promise.all(Object.entries(structures.objects || {}).map(async ([key,metadata]) => [key,await loadTemplate(metadata)])));
      if (stopped) return;
      const counts = {};
      for (const placement of structures.objectPlacements || []) {
        const placed = new THREE.Group(); placed.name = placement.name;
        placed.applyMatrix4(new THREE.Matrix4().fromArray(placement.matrix));
        const object = clone(props[placement.model]);
        object.scale.multiplyScalar(structures.objects[placement.model].scale);
        placed.add(object); model.add(placed);
        counts[placement.kind] = (counts[placement.kind] || 0) + 1;
      }
      host.dataset.mapObjectCounts = JSON.stringify(counts);
      host.dataset.inhibitorCount = String(counts.inhibitor || 0);
      host.dataset.nexusCount = String(counts.nexus || 0);
      host.dataset.turretsState = 'ready';
    } catch (error) {
      host.dataset.turretsState = 'fallback';
      host.dataset.turretsReason = error.message;
    }
    scene.fog = new THREE.Fog(0x81a5ae, 8000, 21000);
    camera = new THREE.PerspectiveCamera(52, 16 / 9, 20, 50000);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    host.appendChild(renderer.domElement);
    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix();
    };
    observer = new ResizeObserver(resize); observer.observe(host); resize();
    const pose = () => {
      // A continuous, unhurried arc: no cuts, zoom pulses or reset jump.
      if (view === 'analysis') {
        // Keep the current angular speed, continuing around the Rift instead
        // of slowing to a stop and reversing at the end of a sine-wave arc.
        const angle = -0.74 + time * (0.42 / 18);
        const radius = 8200 + Math.sin(time / 23) * 900;
        camera.position.set(7500 + Math.cos(angle) * radius, 2700 + Math.sin(time / 17) * 350, 7500 + Math.sin(angle) * radius);
        camera.lookAt(7400 + Math.sin(time / 21) * 350, 240, 7400 + Math.sin(time / 26) * 300);
      } else {
        const angle = 0.82 + Math.sin(time / 32) * 0.16;
        camera.position.set(7500 - Math.cos(angle) * 9500, 3200 + Math.sin(time / 27) * 150, 7500 + Math.sin(angle) * 9500);
        camera.lookAt(7500 + Math.sin(time / 35) * 180, 350, 7500);
      }
      host.dataset.cameraView = view;
      host.dataset.cameraPosition = camera.position.toArray().map(value => value.toFixed(2)).join(',');
      host.dataset.cameraTime = time.toFixed(3);
    };
    pose(); renderer.render(scene, camera);
    host.dataset.riftState = 'ready'; host.dataset.skyboxFaces = '6';
    function frame(now) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      if (!last) last = now;
      if (now - last < 1000 / 30) return;
      const dt = Math.min((now - last) / 1000, 0.1); last = now;
      if (document.hidden || !isActive() || !host.getBoundingClientRect().width) return;
      if (!motion.matches) time += dt;
      pose(); renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(frame);
  })().catch(fail);
  const destroy = () => {
    stopped = true; cancelAnimationFrame(raf); observer?.disconnect(); sky?.dispose(); brush?.dispose();
    model?.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
    if (renderer) {
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    }
  };
  return { ready, destroy };
}

const previaHost = document.getElementById('previa-rift');
if (previaHost && new URLSearchParams(location.search).get('rift') !== 'off') {
  const view = mountRift(previaHost);
  addEventListener('pagehide', view.destroy, { once: true });
}

const analysisHost = document.getElementById('analysis-rift');
if (analysisHost && new URLSearchParams(location.search).get('rift') !== 'off') {
  const view = mountRift(analysisHost, () => true, 'analysis');
  addEventListener('pagehide', view.destroy, { once: true });
}

const intro = document.getElementById('intro');
const host = document.getElementById('intro-rift');
if (intro && host && new URLSearchParams(location.search).get('rift') !== 'off') {
  let mounted;
  const update = () => {
    if (!mounted && intro.dataset.fase) {
      mounted = mountRift(host, () => ['entrada','corte','salida'].includes(intro.dataset.fase));
    }
  };
  const observer = new MutationObserver(update);
  observer.observe(intro, { attributes: true, attributeFilter: ['data-fase'] }); update();
  addEventListener('pagehide', () => { observer.disconnect(); mounted?.destroy(); }, { once: true });
}

// Fondo de la Grieta en el draft: mismo mapa 3D de Previa/Análisis, detras
// del splash y de la UI. Se desactiva con ?rift=off o en modo transparente.
const draftHost = document.getElementById('draft-rift');
const draftParams = new URLSearchParams(location.search);
if (draftHost && draftParams.get('rift') !== 'off' && draftParams.get('fondo') !== 'transparente') {
  const view = mountRift(draftHost, () => true, 'analysis');
  addEventListener('pagehide', view.destroy, { once: true });
}
