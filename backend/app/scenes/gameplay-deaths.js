import * as THREE from './media/vendor/three.module.js';
import { GLTFLoader } from './media/vendor/loaders/GLTFLoader.js';
import { clone } from './media/vendor/utils/SkeletonUtils.js';

// Local converted base-skin clips only. No OCR, game capture, or game memory.
const jobs = new Map();
let rosterSignature = "";
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
async function resolveModel(id) {
  const key = id.toLowerCase();
  if (!jobs.has(key)) {
    const job = (async () => {
      const endpoint = '/api/champions3d/' + encodeURIComponent(id) + '/death';
      const read = async (prepare = false) => {
        const response = await fetch(endpoint + (prepare ? '/prepare' : ''), {method:prepare ? 'POST' : 'GET',signal:AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error('Modelo no disponible');return response.json();
      };
      let asset = await read();
      if (asset.status === 'missing') asset = await read(true);
      for (let i=0; ['preparing','busy'].includes(asset.status) && i<90; i++) {
        await sleep(2000);asset = await read();
        if (asset.status === 'missing') asset = await read(true);
      }
      if (asset.status !== 'ready' || asset.animation !== 'death' || !asset.url?.startsWith('/scenes/media/champions-death/')) throw new Error('Clip de muerte no disponible');
      return {asset,gltf:await new GLTFLoader().loadAsync(asset.url)};
    })();
    jobs.set(key,job);
    // A failed conversion uses the portrait for this match, without retrying every poll.
    job.catch(() => {});
  }
  return jobs.get(key);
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
    const {asset,gltf} = await resolveModel(host.dataset.champion);
    if (!alive) return;
    model = clone(gltf.scene);
    model.traverse(node => {
      if (!node.isMesh) return;
      node.geometry = node.geometry.clone();
      const duplicate = mat => {const copy = mat.clone(); if (copy.map) copy.map = copy.map.clone(); return copy;};
      node.material = Array.isArray(node.material) ? node.material.map(duplicate) : duplicate(node.material);
    });
    const idle = gltf.animations.find(clip => clip.name === 'death');
    if (!idle) throw new Error('Animacion no disponible');
    mixer = new THREE.AnimationMixer(model); const action = mixer.clipAction(idle); action.setLoop(THREE.LoopOnce,1); action.clampWhenFinished = true; action.play(); mixer.update(0);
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
    for (const time of Array.from({length:9},(_,i) => idle.duration * i / 8)) {
      action.reset().play(); mixer.setTime(time); model.updateMatrixWorld(true);
      model.traverse(node => {if (node.isSkinnedMesh) node.skeleton.update();});
      model.traverse(node => {
        if (node.isMesh && node.visible) bounds.union(new THREE.Box3().setFromObject(node,true));
      });
    }
    action.reset().play(); mixer.setTime(motion.matches ? idle.duration : 0); model.updateMatrixWorld(true);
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
    host.dataset.modelState = 'ready';host.dataset.animation = idle.name;host.dataset.animationTime = mixer.time.toFixed(3);host.dataset.duration = idle.duration.toFixed(3);
    let last = performance.now();
    const frame = now => {
      if (!alive) return; raf = requestAnimationFrame(frame);
      if (now - last < 1000 / 30) return;
      const dt = Math.min((now - last) / 1000,.1);last = now;
      if (!host.isConnected) return;
      if (document.hidden) {last = now;return;}
      if (!motion.matches && mixer.time < idle.duration) mixer.update(Math.min(dt,idle.duration - mixer.time));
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
window.FoxChampionDeaths = {
  preload(players) {
    const signature = players.map(p => p.championKey).sort().join('|');
    if (signature !== rosterSignature) {
      rosterSignature = signature;
      for (const [id,job] of jobs) if (!players.some(p => p.championKey.toLowerCase() === id.toLowerCase())) {
        jobs.delete(id);job.then(({gltf}) => dispose(gltf.scene)).catch(() => {});
      }
    }
    for (const player of players) {
      const id = player.championKey;
      if (/^[a-z][a-z0-9]{0,39}$/i.test(id || '')) resolveModel(id).catch(() => {});
    }
  },
  mount(host,id) {
    if (!host || !/^[a-z][a-z0-9]{0,39}$/i.test(id || '')) return;
    host.dataset.champion = id;
    host.setAttribute('role','img');host.setAttribute('aria-label',id + ': animaci\u00f3n de muerte, skin base');
    const destroy = mount(host);mounted.set(host,destroy);
    host.closest('.kf').__destroyModel = () => {destroy();mounted.delete(host);};
  }
};
// Also dispose when match reset clears the feed directly.
const root = document.getElementById('killfeed');
const observer = new MutationObserver(() => {
  for (const [host,destroy] of mounted) if (!host.isConnected) {destroy();mounted.delete(host);}
});
if (root) observer.observe(root,{childList:true,subtree:true});
addEventListener('pagehide',() => {observer.disconnect();mounted.forEach(destroy => destroy());mounted.clear();jobs.forEach(job => job.then(({gltf}) => dispose(gltf.scene)).catch(() => {}));jobs.clear();},{once:true});
