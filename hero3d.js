/* Profile Genius — 3D hero (Blender-authored sculpture, loaded as GLB) */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const stage = document.querySelector('.hero-3d-stage');
const canvas = document.getElementById('hero3d');
const poster = document.querySelector('.hero-3d-poster');

if (stage && canvas) {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const init = () => {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.05, 9.6);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Accent lights to echo the Blender studio setup
    scene.add(new THREE.DirectionalLight(0xfff7ea, 0.65).translateX(3).translateY(4).translateZ(6));
    const limeLight = new THREE.PointLight(0x00d26a, 12, 22);
    limeLight.position.set(3.6, -1.6, 3.0);
    scene.add(limeLight);
    const orangeLight = new THREE.PointLight(0xff5a1f, 7, 16);
    orangeLight.position.set(-3.6, -2.0, 2.4);
    scene.add(orangeLight);

    // rig (centering/scale) -> yaw (animated) -> aligned (Blender XY front -> +Z)
    const rig = new THREE.Group();
    const yaw = new THREE.Group();
    rig.add(yaw);
    scene.add(rig);

    // sizing
    const resize = () => {
      const w = canvas.clientWidth || stage.clientWidth || 460;
      const h = canvas.clientHeight || stage.clientHeight || w;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);

    let ready = false;
    const firstFrame = () => {
      if (ready) return;
      ready = true;
      canvas.classList.add('ready');
      if (poster) {
        poster.style.opacity = '0';
        setTimeout(() => { poster.style.visibility = 'hidden'; }, 800);
      }
    };

    // pointer + scroll interaction state
    const desktop = window.matchMedia('(min-width: 861px)');
    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    if (!reduce) {
      window.addEventListener('pointermove', (e) => {
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      }, { passive: true });
    }

    let visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
      }, { rootMargin: '120px 0px' }).observe(stage);
    }

    new GLTFLoader().load('/models/hero-pg.glb?v=1', (gltf) => {
      const model = gltf.scene;

      // Blender was authored XY-front, Z-depth; glTF export is Y-up so the
      // front face points up. Rotate +90° on X to face the camera.
      const aligned = new THREE.Group();
      aligned.rotation.x = Math.PI / 2;
      aligned.add(model);

      // Normalise size and centre
      aligned.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(aligned);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y);
      const fit = 5.05 / maxDim;
      aligned.position.sub(center);
      const inner = new THREE.Group();
      inner.add(aligned);
      inner.scale.setScalar(fit);
      yaw.add(inner);

      // Retune imported materials slightly for the web environment
      model.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('envMapIntensity' in m) m.envMapIntensity = m.name && /Ink|Line/i.test(m.name) ? 1.45 : 1.15;
          if ('clearcoat' in m && /Ink/i.test(m.name || '')) m.clearcoat = 0.8;
        });
      });

      // Named nodes to animate (orbiting nodes + rings)
      const orbLime = model.getObjectByName('OrbLime');
      const orbOrange = model.getObjectByName('OrbOrange');
      const orbCream = model.getObjectByName('OrbCream');
      const ringA = model.getObjectByName('RingA');
      const ringB = model.getObjectByName('RingB');

      const setOrb = (obj, x, y, z) => {
        // glTF local coords: (X, Z_depth, -Y_blender)
        if (obj) obj.position.set(x, z, -y);
      };

      const setStaticPose = () => {
        yaw.rotation.y = -0.06;
        rig.rotation.z = 0;
        setOrb(orbLime, 1.92, 0.72, 1.05);
        setOrb(orbOrange, -1.72, -1.25, 1.18);
        setOrb(orbCream, 0.75, 1.86, 0.72);
        renderer.render(scene, camera);
        firstFrame();
      };

      if (reduce) {
        setStaticPose();
        return;
      }

      const clock = new THREE.Clock();
      const animate = () => {
        requestAnimationFrame(animate);
        if (!visible || document.hidden) return;

        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        const scrollY = window.scrollY || 0;

        target.x += (pointer.x - target.x) * Math.min(1, dt * 4);
        target.y += (pointer.y - target.y) * Math.min(1, dt * 4);

        // Gentle sculpture yaw + pointer tilt + scroll-coupled drift
        yaw.rotation.y = -0.05 + Math.sin(t * 0.42) * 0.16 + target.x * 0.38 + scrollY * 0.0012;
        yaw.rotation.x = Math.sin(t * 0.33) * 0.045 + target.y * 0.14;
        rig.rotation.z = Math.sin(t * 0.27) * 0.025;
        rig.position.y = Math.sin(t * 0.8) * 0.07;

        // Orbiting nodes
        const a = t * 0.5;
        setOrb(orbLime,
          Math.cos(a) * 1.95,
          0.72 + Math.sin(a * 1.3) * 0.45,
          0.95 + Math.sin(a) * 0.35);
        setOrb(orbOrange,
          Math.cos(a + 2.8) * 1.9,
          -1.2 + Math.sin(a * 1.1 + 1) * 0.42,
          1.05 + Math.sin(a + 0.8) * 0.32);
        const c = a * 0.8 + 2.2;
        setOrb(orbCream,
          Math.cos(c) * 1.75,
          1.72 + Math.cos(c * 1.4) * 0.3,
          0.62 + Math.sin(c) * 0.42);

        if (ringA) ringA.rotateZ(dt * 0.05);
        if (ringB) ringB.rotateZ(dt * -0.04);

        if (desktop.matches) {
          stage.style.transform = `translate3d(0, ${(scrollY * 0.16).toFixed(1)}px, 0)`;
        } else {
          stage.style.transform = '';
        }

        renderer.render(scene, camera);
        firstFrame();
      };
      animate();
    }, undefined, () => {
      // Poster stays visible as the graceful fallback.
      canvas.style.display = 'none';
    });
  };

  try {
    init();
  } catch (err) {
    if (canvas) canvas.style.display = 'none';
  }
}
