/* Profile Genius — 3D hero sculpture (Three.js, procedural — no model downloads) */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.getElementById('hero3d');
if (canvas) {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const init = () => {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.15, 8.4);

    // Studio reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Lights — lime rim + warm accent to match the site palette
    scene.add(new THREE.DirectionalLight(0xffffff, 1.4).translateX(2).translateY(4).translateZ(5));
    const limeLight = new THREE.PointLight(0x00d26a, 60, 22);
    limeLight.position.set(3.4, 2.2, 3.2);
    scene.add(limeLight);
    const orangeLight = new THREE.PointLight(0xff5a1f, 26, 16);
    orangeLight.position.set(-3.2, -1.4, 2.4);
    scene.add(orangeLight);

    const root = new THREE.Group();
    scene.add(root);

    // Main graphite sculpture
    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(1.28, 0.38, 240, 40, 2, 3),
      new THREE.MeshPhysicalMaterial({
        color: 0x161613, metalness: 0.94, roughness: 0.18,
        clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.5
      })
    );
    root.add(knot);

    // Orbiting product nodes
    const lime = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 48, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0x00d26a, metalness: 0.05, roughness: 0.14,
        clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0x00d26a,
        emissiveIntensity: 0.12, envMapIntensity: 1.2
      })
    );
    const orange = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 36, 36),
      new THREE.MeshPhysicalMaterial({ color: 0xff5a1f, metalness: 0.25, roughness: 0.22, clearcoat: 1 })
    );
    const cream = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 28, 28),
      new THREE.MeshPhysicalMaterial({ color: 0xf2efe6, metalness: 0.1, roughness: 0.35 })
    );
    root.add(lime, orange, cream);

    // Thin orbital rings
    const ringMatA = new THREE.MeshBasicMaterial({ color: 0x111110, transparent: true, opacity: 0.28 });
    const ringMatB = new THREE.MeshBasicMaterial({ color: 0x00a855, transparent: true, opacity: 0.42 });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.007, 8, 200), ringMatA);
    ringA.rotation.set(Math.PI / 2.35, 0.25, 0.2);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.006, 8, 200), ringMatB);
    ringB.rotation.set(Math.PI / 1.75, -0.4, 0.5);
    root.add(ringA, ringB);

    // Subtle ground shadow plane (soft radial)
    const shadowGeo = new THREE.CircleGeometry(2.9, 64);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x111110, transparent: true, opacity: 0.07, depthWrite: false });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -2.15;
    shadow.scale.set(1, 1, 1);
    scene.add(shadow);

    // Sizing
    const resize = () => {
      const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 500;
      const h = canvas.clientHeight || w;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);

    let ready = false;
    const firstFrame = () => {
      if (ready) return;
      ready = true;
      canvas.classList.add('ready');
    };

    // Static pose for reduced motion
    const setStatic = () => {
      root.rotation.set(0.42, -0.55, 0.08);
      lime.position.set(1.75, 0.55, 0.9);
      orange.position.set(-1.6, -0.7, 0.75);
      cream.position.set(-0.4, 1.75, -0.6);
      renderer.render(scene, camera);
      firstFrame();
    };
    if (reduce) {
      setStatic();
      return;
    }

    // Pointer + scroll interaction
    const desktop = window.matchMedia('(min-width: 861px)');
    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    window.addEventListener('pointermove', (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });

    const hero = canvas.closest('.hero') || canvas;
    let visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
      }, { rootMargin: '120px 0px' }).observe(hero);
    }

    const clock = new THREE.Clock();
    let raf = null;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (!visible || document.hidden) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const scrollY = window.scrollY || 0;

      // Smooth pointer follow
      target.x += (pointer.x - target.x) * Math.min(1, dt * 4);
      target.y += (pointer.y - target.y) * Math.min(1, dt * 4);

      root.rotation.y = -0.5 + t * 0.16 + target.x * 0.55 + scrollY * 0.0012;
      root.rotation.x = 0.32 + target.y * 0.28 + Math.sin(t * 0.3) * 0.05 + scrollY * 0.0004;
      root.rotation.z = Math.sin(t * 0.22) * 0.06;
      root.position.y = Math.sin(t * 0.8) * 0.09;

      // Orbiting spheres
      const a = t * 0.55;
      lime.position.set(Math.cos(a) * 2.18, Math.sin(a * 1.3) * 0.65, Math.sin(a) * 2.18);
      const b = a + Math.PI * 0.9;
      orange.position.set(Math.cos(b) * 2.02, Math.sin(b * 1.1) * 0.8 + 0.15, Math.sin(b) * 2.02);
      const c = a * 0.8 + 2.2;
      cream.position.set(Math.cos(c) * 1.82, Math.cos(c * 1.4) * 0.9, Math.sin(c) * 1.82);

      ringA.rotation.z += dt * 0.06;
      ringB.rotation.y -= dt * 0.05;

      // Hero canvas parallax drift (desktop only)
      if (desktop.matches) {
        canvas.style.transform = `translate3d(0, ${(scrollY * 0.16).toFixed(1)}px, 0)`;
      } else {
        canvas.style.transform = '';
      }

      renderer.render(scene, camera);
      firstFrame();
    };
    animate();
    window.addEventListener('pagehide', () => raf && cancelAnimationFrame(raf));
  };

  try {
    init();
  } catch (err) {
    // Graceful fallback: the CSS hero remains untouched.
    canvas.remove();
  }
}
