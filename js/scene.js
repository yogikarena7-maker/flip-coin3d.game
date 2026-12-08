import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';

import { COIN_THICKNESS, createCoinAssembly } from './coin.js';
import { createPedestalTexture } from './textures.js';
import { createParticleSystem } from './particles.js';

export class CoinStageScene {
    constructor(canvas, audio) {
        this.canvas = canvas;
        this.audio = audio;

        this.currentSide = 'heads';
        this.isFlipping = false;
        this.disposed = false;

        // Pointer parallax & drag-to-inspect state
        this.pointerNdc = new THREE.Vector2(0, 0);
        this.isDragging = false;
        this.dragDistance = 0;
        this.lastPointer = { x: 0, y: 0 };
        this.inspectLift = 0;
        this.inspectRotX = 0;
        this.inspectRotY = 0;
        this.targetInspectLift = 0;
        this.targetInspectRotX = 0;
        this.targetInspectRotY = 0;

        // Camera tracking & shake state
        this.camShake = { x: 0, y: 0 };
        this.restLookTarget = new THREE.Vector3(0, 0.38, 0);
        this.camLookTarget = this.restLookTarget.clone();
        this.baseCameraPos = new THREE.Vector3(0, 3.35, 5.45);

        this._initRenderer();
        this._initScene();
        this._initLights();
        this._initPedestal();
        this._initCoin();
        this._initParticles();
        this._initPostProcessing();
        this._bindEvents();

        this.clock = new THREE.Clock();
        this._rafId = null;
        this._animate();
    }

    _isMobile() {
        return window.innerWidth <= 680 || ('ontouchstart' in window && window.innerWidth < 1024);
    }

    _isLandscapePhone() {
        return window.innerHeight < 500 && window.innerWidth > window.innerHeight;
    }

    _initRenderer() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const mobile = this._isMobile();

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: !mobile, // disable AA on mobile for perf
            powerPreference: mobile ? 'default' : 'high-performance',
        });
        this.renderer.setSize(width, height);
        // cap DPR at 1.5 on mobile to protect GPU
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
        this.renderer.shadowMap.enabled = !mobile; // skip shadows on mobile for perf
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    _initScene() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x05060b);
        this.scene.fog = new THREE.FogExp2(0x05060b, 0.055);

        // Studio environment reflections via PMREM + RoomEnvironment
        this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        this.pmremGenerator.compileEquirectangularShader();
        const roomEnv = new RoomEnvironment();
        this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.68;
        roomEnv.dispose();

        // Vertical FOV: wider on portrait so coin fills the stage without clipping
        const fov = this._getResponsiveFOV();
        this.camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 60);
        this._updateResponsiveCamera();
    }

    _getResponsiveFOV() {
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        if (aspect < 0.65) return 56;   // very tall portrait (slim phone)
        if (aspect < 0.8)  return 48;   // normal portrait
        if (aspect < 1.0)  return 42;   // square-ish / tablet portrait
        return 36;                       // landscape / desktop
    }

    _updateResponsiveCamera() {
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        const isLandPhone = this._isLandscapePhone();

        // On landscape phones pull camera back a little so the compressed viewport still shows the coin
        if (isLandPhone) {
            this.baseCameraPos.set(0, 2.8, 5.8);
            return;
        }

        // Portrait: pull back further so the coin + pedestal clear the bottom dock
        const portraitPullback = aspect < 0.85 ? (0.85 - aspect) * 5.5 : 0;
        this.baseCameraPos.set(0, 3.35 + portraitPullback * 0.5, 5.45 + portraitPullback * 1.1);
    }

    _initLights() {
        // Key studio overhead spotlight (casts crisp soft contact shadow)
        this.keyLight = new THREE.SpotLight(0xfff4e0, 34, 26, Math.PI / 4.8, 0.72, 1.35);
        this.keyLight.position.set(3.2, 7.6, 4.2);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.set(2048, 2048);
        this.keyLight.shadow.camera.near = 2.0;
        this.keyLight.shadow.camera.far = 18;
        this.keyLight.shadow.bias = -0.00025;
        this.keyLight.shadow.radius = 3.5;
        this.scene.add(this.keyLight);

        // Cool cyan rim light (left-back)
        this.cyanRim = new THREE.DirectionalLight(0x22d3ee, 1.55);
        this.cyanRim.position.set(-5.0, 3.4, -3.6);
        this.scene.add(this.cyanRim);

        // Electric violet rim light (right-back)
        this.purpleRim = new THREE.DirectionalLight(0xa855f7, 1.35);
        this.purpleRim.position.set(5.0, 2.8, -4.0);
        this.scene.add(this.purpleRim);

        // Subtle warm bounce fill from front-low
        this.frontFill = new THREE.DirectionalLight(0xfde68a, 0.55);
        this.frontFill.position.set(0, 1.5, 5.5);
        this.scene.add(this.frontFill);

        // Hemisphere ambient base
        this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x090a10, 0.35);
        this.scene.add(this.hemiLight);
    }

    _initPedestal() {
        this.pedestalTex = createPedestalTexture();

        // Dark brushed-slate plinth
        const plinthGeo = new THREE.CylinderGeometry(3.25, 3.5, 0.32, 96);
        const plinthMat = new THREE.MeshStandardMaterial({
            map: this.pedestalTex,
            roughness: 0.58,
            metalness: 0.32,
            envMapIntensity: 0.65,
        });
        this.plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
        this.plinthMesh.position.y = -0.16;
        this.plinthMesh.receiveShadow = true;
        this.scene.add(this.plinthMesh);

        // Recessed studio ground plane to catch wide shadows cleanly
        const floorGeo = new THREE.PlaneGeometry(40, 40);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0x05060b,
            roughness: 0.92,
            metalness: 0.05,
        });
        this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
        this.floorMesh.rotation.x = -Math.PI / 2;
        this.floorMesh.position.y = -0.32;
        this.floorMesh.receiveShadow = true;
        this.scene.add(this.floorMesh);

        // Precision inlaid hairline ring on the plinth
        const inlayGeo = new THREE.RingGeometry(1.76, 1.795, 128);
        this.inlayMat = new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
        });
        this.inlayRing = new THREE.Mesh(inlayGeo, this.inlayMat);
        this.inlayRing.rotation.x = -Math.PI / 2;
        this.inlayRing.position.y = 0.002;
        this.scene.add(this.inlayRing);

        // Outer plinth bezel chamfer
        const outerBezelGeo = new THREE.TorusGeometry(3.25, 0.018, 16, 128);
        const outerBezelMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            roughness: 0.3,
            metalness: 0.85,
        });
        this.outerBezel = new THREE.Mesh(outerBezelGeo, outerBezelMat);
        this.outerBezel.rotation.x = Math.PI / 2;
        this.outerBezel.position.y = 0.0;
        this.scene.add(this.outerBezel);
    }

    _initCoin() {
        this.coin = createCoinAssembly('sovereign');
        // Pivot wrapper separates inspect/idle orientation from flip rotation
        this.coinPivot = new THREE.Group();
        this.coinPivot.position.y = COIN_THICKNESS / 2;
        this.coinPivot.add(this.coin.group);
        this.scene.add(this.coinPivot);
    }

    _initParticles() {
        this.particles = createParticleSystem(this.scene);
    }

    _initPostProcessing() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const mobile = this._isMobile();

        this.composer = new EffectComposer(this.renderer);
        this.renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(this.renderPass);

        // Reduce bloom strength on mobile for performance
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            mobile ? 0.14 : 0.22, // strength
            mobile ? 0.28 : 0.38, // radius
            mobile ? 0.94 : 0.92  // threshold (higher = less glow area)
        );
        this.composer.addPass(this.bloomPass);

        this.outputPass = new OutputPass();
        this.composer.addPass(this.outputPass);
    }

    _bindEvents() {
        this._onResize = () => {
            const w = window.innerWidth;
            const h = window.innerHeight;
            const mobile = this._isMobile();

            this.camera.fov = this._getResponsiveFOV();
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this._updateResponsiveCamera();

            this.renderer.setSize(w, h);
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
            // Re-enable/disable shadows if crossing mobile threshold
            this.renderer.shadowMap.enabled = !mobile;
            this.composer.setSize(w, h);
        };

        this._onPointerMove = (e) => {
            const rect = this.canvas.getBoundingClientRect();
            // Use first touch if touch event, otherwise use mouse coords
            const clientX = e.clientX ?? (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
            const clientY = e.clientY ?? (e.touches && e.touches[0] ? e.touches[0].clientY : 0);

            this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
            this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

            if (this.isDragging && !this.isFlipping) {
                const dx = clientX - this.lastPointer.x;
                const dy = clientY - this.lastPointer.y;
                this.dragDistance += Math.hypot(dx, dy);
                this.lastPointer = { x: clientX, y: clientY };

                // Slightly more sensitive drag on touch so short swipes inspect well
                const dragSensitivity = this._isMobile() ? 0.016 : 0.012;
                this.targetInspectRotY += dx * dragSensitivity;
                this.targetInspectRotX = THREE.MathUtils.clamp(
                    this.targetInspectRotX + dy * dragSensitivity,
                    -Math.PI * 0.65,
                    Math.PI * 0.65
                );
            }
        };

        this._onPointerDown = (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            this.isDragging = true;
            this.dragDistance = 0;
            const clientX = e.clientX ?? (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
            const clientY = e.clientY ?? (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
            this.lastPointer = { x: clientX, y: clientY };
            if (!this.isFlipping) {
                // On mobile use a slightly lower lift so coin stays clearly visible above the dock
                this.targetInspectLift = this._isMobile() ? 0.6 : 0.85;
            }
        };

        this._onPointerUp = (e) => {
            if (!this.isDragging) return;
            // Click threshold: bigger on touch since finger isn't as precise as mouse
            const clickThreshold = this._isMobile() ? 14 : 6;
            const wasClick = this.dragDistance < clickThreshold;
            this.isDragging = false;
            this.targetInspectLift = 0;
            this.targetInspectRotX = 0;
            this.targetInspectRotY = 0;

            if (wasClick && typeof this.onCanvasClick === 'function') {
                this.onCanvasClick();
            }
        };

        window.addEventListener('resize', this._onResize);
        this.canvas.addEventListener('pointermove', this._onPointerMove);
        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('pointercancel', this._onPointerUp);
    }

    setFinish(finishKey) {
        this.coin.setFinish(finishKey);
    }

    /**
     * Resets coin gently to Heads resting flat on the pedestal.
     */
    resetToHeads() {
        if (this.isFlipping) return;
        this.currentSide = 'heads';
        gsap.to(this.coin.group.rotation, {
            x: 0,
            y: 0,
            z: 0,
            duration: 0.55,
            ease: 'power3.out',
        });
        gsap.to(this.inlayMat, { opacity: 0.28, duration: 0.4 });
        this.inlayMat.color.setHex(0x22d3ee);
    }

    /**
     * Executes a physically-inspired ballistic coin toss with multi-bounce settlement.
     * @param {'heads'|'tails'} targetSide
     * @returns {Promise<'heads'|'tails'>}
     */
    flip(targetSide) {
        if (this.isFlipping) return Promise.resolve(this.currentSide);
        this.isFlipping = true;

        // Clear any inspect offsets immediately
        this.isDragging = false;
        this.targetInspectLift = 0;
        this.targetInspectRotX = 0;
        this.targetInspectRotY = 0;
        this.inspectLift = 0;
        this.inspectRotX = 0;
        this.inspectRotY = 0;

        const restY = COIN_THICKNESS / 2;
        const startX = this.currentSide === 'heads' ? 0 : Math.PI;
        this.coin.group.rotation.set(startX, 0, 0);
        this.coinPivot.position.set(0, restY, 0);
        this.coinPivot.rotation.set(0, 0, 0);

        // Compute exact spin delta so coin lands cleanly on targetSide
        const fullSpins = 5 + Math.floor(Math.random() * 2); // 5 or 6 full flips
        const needsHalfFlip = this.currentSide !== targetSide;
        const endX = startX + fullSpins * Math.PI * 2 + (needsHalfFlip ? Math.PI : 0);
        const wobbleDir = Math.random() > 0.5 ? 1 : -1;
        const endYSpin = (Math.random() - 0.5) * 0.45; // subtle organic yaw variation

        const accentHex = targetSide === 'heads' ? 0x22d3ee : 0xc084fc;

        return new Promise((resolve) => {
            const tl = gsap.timeline({
                onComplete: () => {
                    // Normalize angle cleanly to 0 or PI so subsequent flips never accumulate float drift
                    this.currentSide = targetSide;
                    this.coin.group.rotation.set(targetSide === 'heads' ? 0 : Math.PI, 0, 0);
                    this.coinPivot.position.set(0, restY, 0);
                    this.coinPivot.rotation.set(0, 0, 0);
                    this.isFlipping = false;
                    resolve(targetSide);
                },
            });

            // 1. Pre-launch thumb anticipation dip
            tl.to(this.coin.group.rotation, {
                x: startX - 0.22,
                duration: 0.08,
                ease: 'power2.in',
            });

            // 2. Launch upward & spin through ballistic arc
            const flightState = { progress: 0 };
            const flightDur = 1.15;
            const peakHeight = 3.45;

            tl.add(() => {
                this.audio.playLaunch();
            });

            tl.to(flightState, {
                progress: 1,
                duration: flightDur,
                ease: 'none',
                onUpdate: () => {
                    const p = flightState.progress;
                    // Parabolic gravity arc: 4 * p * (1 - p) peaks at 1.0 when p = 0.5
                    const arc = 4 * p * (1 - p);
                    this.coinPivot.position.y = restY + arc * peakHeight;

                    // Rapid spin with slight natural aerodynamic deceleration
                    const spinEase = 1 - Math.pow(1 - p, 1.35);
                    this.coin.group.rotation.x = THREE.MathUtils.lerp(startX - 0.22, endX, spinEase);
                    this.coin.group.rotation.z = Math.sin(p * Math.PI * 5) * 0.24 * (1 - p) * wobbleDir;
                    this.coin.group.rotation.y = Math.sin(p * Math.PI) * endYSpin;

                    // Cinematic camera pitch tracking — track arc height
                    const baseY = this._isLandscapePhone() ? 0.1 : 0.38;
                    this.camLookTarget.y = baseY + arc * 0.85;
                },
            });

            // 3. Primary Impact
            tl.add(() => {
                this.audio.playImpact(1.0, 1.0);
                this.particles.triggerBurst(targetSide, 0);

                // Inlay ring flash
                this.inlayMat.color.setHex(accentHex);
                gsap.fromTo(
                    this.inlayMat,
                    { opacity: 0.95 },
                    { opacity: 0.38, duration: 0.85, ease: 'power2.out' }
                );

                // Micro camera impact shake
                gsap.fromTo(
                    this.camShake,
                    { y: -0.075, x: (Math.random() - 0.5) * 0.04 },
                    { y: 0, x: 0, duration: 0.32, ease: 'elastic.out(1.2, 0.45)' }
                );
            });

            // 4. Bounce 1 (edge rebound)
            tl.to(this.coinPivot.position, {
                y: restY + 0.34,
                duration: 0.12,
                ease: 'power2.out',
            })
            .to(
                this.coin.group.rotation,
                {
                    z: 0.16 * wobbleDir,
                    x: endX + 0.11,
                    duration: 0.12,
                    ease: 'power2.out',
                },
                '<'
            )
            .to(this.coinPivot.position, {
                y: restY,
                duration: 0.12,
                ease: 'power2.in',
            })
            .to(
                this.coin.group.rotation,
                {
                    z: -0.09 * wobbleDir,
                    x: endX - 0.05,
                    duration: 0.12,
                    ease: 'power2.in',
                },
                '<'
            )
            .add(() => {
                this.audio.playImpact(0.45, 1.2);
            });

            // 5. Bounce 2 (smaller micro-hop)
            tl.to(this.coinPivot.position, {
                y: restY + 0.11,
                duration: 0.075,
                ease: 'power2.out',
            })
            .to(
                this.coin.group.rotation,
                {
                    z: 0.06 * wobbleDir,
                    x: endX + 0.03,
                    duration: 0.075,
                    ease: 'power2.out',
                },
                '<'
            )
            .to(this.coinPivot.position, {
                y: restY,
                duration: 0.075,
                ease: 'power2.in',
            })
            .to(
                this.coin.group.rotation,
                {
                    z: 0,
                    x: endX,
                    y: 0,
                    duration: 0.075,
                    ease: 'power2.in',
                },
                '<'
            )
            .add(() => {
                this.audio.playImpact(0.18, 1.42);
            });

            // 6. Final rim-clatter micro-settle
            tl.to(this.coin.group.rotation, {
                x: endX - 0.018,
                duration: 0.045,
                ease: 'sine.out',
            })
            .to(this.coin.group.rotation, {
                x: endX,
                duration: 0.055,
                ease: 'sine.in',
            })
            .add(() => {
                this.audio.playImpact(0.08, 1.6);
            });
        });
    }

    _animate() {
        if (this.disposed) return;
        this._rafId = requestAnimationFrame(() => this._animate());

        const delta = Math.min(this.clock.getDelta(), 0.05);
        const elapsed = this.clock.getElapsedTime();

        // Smooth damped inspect state when idle
        if (!this.isFlipping) {
            const damp = 1 - Math.exp(-10 * delta);
            this.inspectLift = THREE.MathUtils.lerp(this.inspectLift, this.targetInspectLift, damp);
            this.inspectRotX = THREE.MathUtils.lerp(this.inspectRotX, this.targetInspectRotX, damp);
            this.inspectRotY = THREE.MathUtils.lerp(this.inspectRotY, this.targetInspectRotY, damp);

            const coinRestY = COIN_THICKNESS / 2;
            // Subtle magnetic hover breath when inspecting
            const floatOffset = this.inspectLift > 0.02 ? Math.sin(elapsed * 2.5) * 0.03 : 0;
            this.coinPivot.position.y = coinRestY + this.inspectLift + floatOffset;
            this.coinPivot.rotation.x = this.inspectRotX;
            this.coinPivot.rotation.y = this.inspectRotY;

            // Gentle return of look target to resting center
            const camRestY = this._isLandscapePhone() ? 0.1 : 0.38;
            this.camLookTarget.y = THREE.MathUtils.lerp(this.camLookTarget.y, camRestY, damp);
        }

        // Subtle camera pointer parallax for living specular glints
        // Reduce parallax on mobile so the coin doesn't drift off-center
        const camDamp = 1 - Math.exp(-5 * delta);
        const parallaxScale = this._isMobile() ? 0.18 : 0.42;
        const parallaxY = this._isMobile() ? 0.1 : 0.22;
        const desiredCamX = this.baseCameraPos.x + this.pointerNdc.x * parallaxScale + this.camShake.x;
        const desiredCamY = this.baseCameraPos.y + this.pointerNdc.y * parallaxY + this.camShake.y;
        const desiredCamZ = this.baseCameraPos.z;

        this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredCamX, camDamp);
        this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredCamY, camDamp);
        this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredCamZ, camDamp);
        this.camera.lookAt(this.camLookTarget);

        // Update particles
        this.particles.update(delta, elapsed);

        // Render via post-processing composer
        this.composer.render();
    }

    dispose() {
        this.disposed = true;
        if (this._rafId) cancelAnimationFrame(this._rafId);

        window.removeEventListener('resize', this._onResize);
        this.canvas.removeEventListener('pointermove', this._onPointerMove);
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerUp);

        this.coin.dispose();
        this.particles.dispose();
        this.pedestalTex.dispose();
        this.plinthMesh.geometry.dispose();
        this.plinthMesh.material.dispose();
        this.floorMesh.geometry.dispose();
        this.floorMesh.material.dispose();
        this.inlayRing.geometry.dispose();
        this.inlayMat.dispose();
        this.outerBezel.geometry.dispose();
        this.outerBezel.material.dispose();
        this.envRT.dispose();
        this.pmremGenerator.dispose();
        this.composer.dispose();
        this.renderer.dispose();
    }
}
