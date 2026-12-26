import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import css from './style/index.module.scss';

const jobs = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const championKey = (champion) => {
    const imageId = String(champion.loadingImg || '').match(/\/([^/]+?)(?:_loading\.jpg|_0\.jpg)/);
    const value = champion.idName || (imageId && imageId[1]) || String(champion.name || '').replace(/[^a-z0-9]/gi, '');
    return /^[a-z][a-z0-9]{0,39}$/i.test(value) ? value : '';
};
async function resolveModel(id) {
    if (!jobs.has(id)) {
        const promise = (async () => {
            const endpoint = '/api/champions3d/' + encodeURIComponent(id);
            const read = async (url, options) => {
                const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
                if (!response.ok) throw new Error('Model unavailable');
                return response.json();
            };
            let result = await read(endpoint);
            if (result.status === 'missing') result = await read(endpoint + '/prepare', { method: 'POST' });
            for (let i = 0; result.status === 'preparing' && i < 90; i += 1) {
                await sleep(2000);
                result = await read(endpoint);
            }
            if (result.status !== 'ready' || !String(result.url).startsWith('/scenes/media/champions/')) throw new Error('Model unavailable');
            return result;
        })();
        jobs.set(id, promise);
        promise.catch(() => jobs.delete(id));
    }
    return jobs.get(id);
}
function disposeModel(model) {
    const textures = new Set();
    const materials = new Set();
    const geometries = new Set();
    model.traverse((node) => {
        if (!node.isMesh) return;
        geometries.add(node.geometry);
        (Array.isArray(node.material) ? node.material : [node.material]).forEach((material) => {
            materials.add(material);
            Object.values(material).forEach((value) => { if (value && value.isTexture) textures.add(value); });
        });
    });
    textures.forEach((texture) => texture.dispose());
    materials.forEach((material) => material.dispose());
    geometries.forEach((geometry) => geometry.dispose());
}

function Champion3D({ id, splash }) {
    const host = useRef(null);
    const [state, setState] = useState('loading');
    useEffect(() => {
        const container = host.current;
        let alive = true;
        let renderer, model, mixer, observer, raf, resizeHandler;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        setState('loading');
        const fail = (error) => { if (alive) { container.dataset.modelState = 'fallback'; container.dataset.reason = error?.message || 'WebGL context lost'; setState('fallback'); } };
        const contextLost = (event) => { event.preventDefault(); fail(); cancelAnimationFrame(raf); };
        (async () => {
            const asset = await resolveModel(id);
            if (!alive) return;
            const gltf = await new GLTFLoader().loadAsync(asset.url);
            if (!alive) { disposeModel(gltf.scene); return; }
            model = gltf.scene;
            const idle = gltf.animations.find((clip) => /idle/i.test(clip.name));
            if (!idle) throw new Error('Missing idle animation');
            mixer = new THREE.AnimationMixer(model);
            mixer.clipAction(idle).play();
            mixer.update(0);
            model.updateMatrixWorld(true);
            // League textures contain their own painted light and shading.
            // Unlit materials preserve that art instead of darkening it with PBR.
            const hidden = asset.hiddenMaterials || (asset.id === 'Viego' ? ['Wraith'] : asset.id === 'Kaisa'
                ? ['Kaisa_Helmet_Mat', 'Kaisa_Base_Frog_Mat', 'Kaisa_Base_VoidFrog_Mat'] : []);
            model.traverse((node) => {
                if (!node.isMesh) return;
                const convert = (source) => {
                    const material = new THREE.MeshBasicMaterial({
                        name: source.name,
                        map: source.map, color: source.color, side: THREE.DoubleSide,
                        transparent: source.transparent, alphaTest: source.alphaTest,
                    });
                    material.visible = !hidden.includes(source.name);
                    source.dispose();
                    return material;
                };
                node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
                if (!Array.isArray(node.material)) node.visible = node.material.visible;
                node.frustumCulled = false;
            });
            const bounds = new THREE.Box3();
            for (const time of [0, idle.duration / 3, idle.duration * 2 / 3]) {
                mixer.setTime(time); model.updateMatrixWorld(true);
                model.traverse((node) => { if (node.isSkinnedMesh) node.skeleton.update(); });
                model.traverse((node) => {
                    if (node.isMesh && node.visible) bounds.union(new THREE.Box3().setFromObject(node, true));
                });
            }
            mixer.setTime(0); model.updateMatrixWorld(true);
            const center = bounds.getCenter(new THREE.Vector3());
            const height = Math.max(bounds.getSize(new THREE.Vector3()).y, 1);
            const rig = new THREE.Group();
            const centered = new THREE.Group();
            centered.add(model);
            centered.position.sub(center);
            rig.add(centered);
            rig.rotation.y = -0.12;
            const scene = new THREE.Scene();
            scene.add(rig);
            const camera = new THREE.PerspectiveCamera(28, 1, height / 100, height * 20);
            const fitted = bounds.clone().translate(center.clone().negate()).applyMatrix4(new THREE.Matrix4().makeRotationY(rig.rotation.y));
            const extent = fitted.getSize(new THREE.Vector3());
            renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.setClearColor(0x000000, 0);
            renderer.domElement.addEventListener('webglcontextlost', contextLost);
            container.appendChild(renderer.domElement);
            const resize = () => {
                const { width, height: h } = container.getBoundingClientRect();
                if (!width || !h) return;
                camera.aspect = width / h;
                const distance = Math.max(extent.y, extent.x / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(14))) * 1.12 + extent.z / 2;
                camera.position.set(0, 0, distance); camera.lookAt(0, 0, 0);
                camera.updateProjectionMatrix();
                renderer.setSize(width, h, false);
            };
            observer = new ResizeObserver(resize);
            observer.observe(container);
            resizeHandler = resize;
            window.addEventListener('resize', resizeHandler);
            resize();
            renderer.render(scene, camera);
            container.dataset.modelState = 'ready';
            container.dataset.animation = idle.name;
            container.dataset.duration = String(idle.duration);
            container.dataset.animationTime = '0';
            setState('ready');
            let last = performance.now(), rendered = last, frames = 0;
            const frame = (now) => {
                if (!alive) return;
                raf = requestAnimationFrame(frame);
                const dt = Math.min((now - last) / 1000, 0.1);
                if (now - rendered < 1000 / 30) return;
                last = now;
                rendered = now;
                if (document.hidden || !container.getBoundingClientRect().width) return;
                if (!motion.matches) mixer.update(dt);
                renderer.render(scene, camera);
                frames += 1;
                if (frames % 10 === 0) container.dataset.animationTime = String(mixer.time.toFixed(3));
            };
            raf = requestAnimationFrame(frame);
        })().catch(fail);
        return () => {
            alive = false;
            cancelAnimationFrame(raf);
            observer?.disconnect();
            if (resizeHandler) window.removeEventListener('resize', resizeHandler);
            mixer?.stopAllAction();
            if (model) { mixer?.uncacheRoot(model); disposeModel(model); }
            if (renderer) {
                renderer.domElement.removeEventListener('webglcontextlost', contextLost);
                renderer.dispose();
                renderer.forceContextLoss();
                renderer.domElement.remove();
            }
        };
    }, [id]);
    return <div className={css.championStage} data-state={state} aria-hidden="true">
        {splash ? <img className={css.championSplash} src={splash} alt="" draggable="false" /> : null}
        <span className={css.championHalo} />
        <span className={css.championFloor} />
        <div ref={host} className={css.championCanvas} data-champion={id} />
    </div>;
}
export default React.memo(Champion3D);
