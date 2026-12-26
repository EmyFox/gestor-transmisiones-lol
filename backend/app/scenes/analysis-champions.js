import * as THREE from './media/vendor/three.module.js';
import { GLTFLoader } from './media/vendor/loaders/GLTFLoader.js';

const jobs = new Map();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function resolveModel(id) {
  if (!jobs.has(id)) {
    const job = (async () => {
      const endpoint = '/api/champions3d/' + encodeURIComponent(id);
      const read = async (prepare = false) => {
        const response = await fetch(endpoint + (prepare ? '/prepare' : ''), {method:prepare ? 'POST' : 'GET',signal:AbortSignal.timeout(30000)});
        if (!response.ok) throw new Error('Modelo no disponible');
        return response.json();
      };
      let asset = await read();
      if (asset.status === 'missing') asset = await read(true);
      for (let i = 0; asset.status === 'preparing' && i < 90; i++) { await sleep(2000); asset = await read(); }
      if (asset.status !== 'ready' || !asset.url?.startsWith('/scenes/media/champions/')) throw new Error('Modelo no disponible');
      return asset;
    })();
    jobs.set(id, job); job.catch(() => jobs.delete(id));
  }
  return jobs.get(id);
}
function dispose(model) {
  const resources = new Set();
  model?.traverse(node => {
    if (!node.isMesh) return;
    resources.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach(resource => resource.dispose());
}
function mount(host) {
  let alive = true, renderer, model, mixer, observer, raf;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  host.dataset.modelState = 'loading';
  const fail = error => {
    if (!alive) return;
    host.dataset.modelState = 'fallback'; host.dataset.reason = error?.message || 'WebGL'; cancelAnimationFrame(raf);
  };
  const lost = event => {event.preventDefault(); fail();};
  (async () => {
    const asset = await resolveModel(host.dataset.champion);
    if (!alive) return;
    const gltf = await new GLTFLoader().loadAsync(asset.url);
    if (!alive) {dispose(gltf.scene);return;}
    model = gltf.scene;
    const idle = gltf.animations.find(clip => /idle/i.test(clip.name));
    if (!idle) throw new Error('Animacion no disponible');
    mixer = new THREE.AnimationMixer(model); mixer.clipAction(idle).play(); mixer.update(0);
    // Older cache entries predate metadata recipes; match the draft's defaults.
    const hidden = asset.hiddenMaterials || (asset.id === 'Viego' ? ['Wraith'] : asset.id === 'Kaisa'
      ? ['Kaisa_Helmet_Mat','Kaisa_Base_Frog_Mat','Kaisa_Base_VoidFrog_Mat'] : []);
    host.dataset.hiddenMaterials = JSON.stringify(hidden);
    model.traverse(node => {
      if (!node.isMesh) return;
      const old = Array.isArray(node.material) ? node.material : [node.material];
      const materials = old.map(mat => {
        // Riot also stores shader masks in texture alpha. Respect the GLB's
        // explicit alpha mode instead of cutting holes in opaque body meshes.
        const painted = new THREE.MeshBasicMaterial({name:mat.name,map:mat.map,color:mat.color,side:THREE.DoubleSide,transparent:mat.transparent,alphaTest:mat.alphaTest});
        painted.visible = !hidden.includes(mat.name); mat.dispose(); return painted;
      });
      node.material = Array.isArray(node.material) ? materials : materials[0];
      if (!Array.isArray(node.material)) node.visible = node.material.visible;
      node.frustumCulled = false;
    });
    // Fit visible geometry in the animated pose, including non-humanoid rigs.
    // Bone names and bind-pose bounds differ across champions.
    const bounds = new THREE.Box3();
    for (const time of [0,idle.duration / 3,idle.duration * 2 / 3]) {
      mixer.setTime(time); model.updateMatrixWorld(true);
      model.traverse(node => {if (node.isSkinnedMesh) node.skeleton.update();});
      model.traverse(node => {
        if (node.isMesh && node.visible) bounds.union(new THREE.Box3().setFromObject(node,true));
      });
    }
    mixer.setTime(0); model.updateMatrixWorld(true);
    const center = bounds.getCenter(new THREE.Vector3());
    const height = Math.max(bounds.getSize(new THREE.Vector3()).y,1);
    const rig = new THREE.Group(), centered = new THREE.Group();
    centered.add(model); centered.position.sub(center); rig.add(centered);
    rig.rotation.y = host.dataset.side === 'rojo' ? -0.22 : 0.22;
    const scene = new THREE.Scene(); scene.add(rig);
    const camera = new THREE.PerspectiveCamera(28,1,height / 100,height * 30);
    const fitted = bounds.clone().translate(center.clone().negate()).applyMatrix4(new THREE.Matrix4().makeRotationY(rig.rotation.y));
    const extent = fitted.getSize(new THREE.Vector3());
    renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.25)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000,0); host.appendChild(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost',lost);
    const resize = () => {
      const rect = host.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width,rect.height,false); camera.aspect = rect.width / rect.height;
      const distance = Math.max(extent.y,extent.x / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(14))) * 1.12 + extent.z / 2;
      camera.position.set(0,0,distance); camera.lookAt(0,0,0); camera.updateProjectionMatrix();
    };
    observer = new ResizeObserver(resize); observer.observe(host); resize(); renderer.render(scene,camera);
    host.dataset.modelState = 'ready';host.dataset.animation = idle.name;host.dataset.animationTime = '0';
    let last = performance.now();
    const frame = now => {
      if (!alive) return; raf = requestAnimationFrame(frame);
      if (now - last < 1000 / 30) return;
      const dt = Math.min((now - last) / 1000,.1);last = now;
      if (document.hidden || !host.isConnected) return;
      if (!motion.matches) mixer.update(dt);
      renderer.render(scene,camera);host.dataset.animationTime = mixer.time.toFixed(3);
    };
    raf = requestAnimationFrame(frame);
  })().catch(fail);
  return () => {
    alive = false;cancelAnimationFrame(raf);observer?.disconnect();mixer?.stopAllAction();
    if (model) {mixer?.uncacheRoot(model);dispose(model);}
    if (renderer) {renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
  };
}
const mounted = new Map();
const root = document.getElementById('lienzo');
function sync() {
  for (const [host,destroy] of mounted) if (!host.isConnected) {destroy();mounted.delete(host);}
  for (const host of root.querySelectorAll('.analysis-champion[data-champion]')) {
    if (!mounted.has(host) && /^[a-z][a-z0-9]{0,39}$/i.test(host.dataset.champion)) mounted.set(host,mount(host));
  }
}
if (root) {
  const observer = new MutationObserver(sync);observer.observe(root,{childList:true,subtree:true});sync();
  addEventListener('pagehide',() => {observer.disconnect();mounted.forEach(destroy => destroy());mounted.clear();},{once:true});
}
