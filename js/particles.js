import * as THREE from 'three';
import { createParticleSpriteTexture } from './textures.js';

/**
 * Manages ambient studio dust motes, 3D landing spark bursts, and pedestal shockwave rings.
 * Pre-allocates all geometries and buffers so the render loop creates zero GC pressure.
 */
export function createParticleSystem(scene) {
    const sprite = createParticleSpriteTexture();

    // 1. Ambient Studio Dust Motes
    const dustCount = 140;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount * 3);

    for (let i = 0; i < dustCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.8 + Math.random() * 6.5;
        dustPositions[i * 3] = Math.cos(angle) * radius;
        dustPositions[i * 3 + 1] = 0.2 + Math.random() * 5.2;
        dustPositions[i * 3 + 2] = Math.sin(angle) * radius;

        dustSeeds[i * 3] = Math.random() * Math.PI * 2;
        dustSeeds[i * 3 + 1] = 0.2 + Math.random() * 0.45;
        dustSeeds[i * 3 + 2] = 0.4 + Math.random() * 0.8;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));

    const dustMat = new THREE.PointsMaterial({
        size: 0.09,
        map: sprite,
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // 2. Pooled Impact Spark Burst
    const sparkCount = 48;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkVel = new Float32Array(sparkCount * 3);
    const sparkLife = new Float32Array(sparkCount);
    const sparkMaxLife = new Float32Array(sparkCount);

    for (let i = 0; i < sparkCount; i++) {
        sparkPos[i * 3 + 1] = -999; // hidden off-stage initially
    }

    const sparkGeo = new THREE.BufferGeometry();
    const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
    sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
    sparkGeo.setAttribute('position', sparkPosAttr);

    const sparkMat = new THREE.PointsMaterial({
        size: 0.16,
        map: sprite,
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    scene.add(sparkPoints);

    // 3. Expanding Pedestal Shockwave Ring
    const ringGeo = new THREE.RingGeometry(0.95, 1.04, 72);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const shockRing = new THREE.Mesh(ringGeo, ringMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = 0.008;
    shockRing.visible = false;
    scene.add(shockRing);

    let ringTimer = 0;
    const ringDuration = 0.75;
    let ringActive = false;

    function triggerBurst(side, surfaceY = 0) {
        const accentColor = side === 'heads' ? 0x22d3ee : 0xc084fc;
        sparkMat.color.setHex(accentColor);
        sparkMat.opacity = 0.95;

        for (let i = 0; i < sparkCount; i++) {
            const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
            const speed = 1.6 + Math.random() * 3.0;
            const startR = 0.95 + Math.random() * 0.3;

            sparkPos[i * 3] = Math.cos(angle) * startR;
            sparkPos[i * 3 + 1] = surfaceY + 0.05;
            sparkPos[i * 3 + 2] = Math.sin(angle) * startR;

            sparkVel[i * 3] = Math.cos(angle) * speed;
            sparkVel[i * 3 + 1] = 1.0 + Math.random() * 2.2;
            sparkVel[i * 3 + 2] = Math.sin(angle) * speed;

            sparkLife[i] = 0;
            sparkMaxLife[i] = 0.45 + Math.random() * 0.4;
        }
        sparkPosAttr.needsUpdate = true;

        // Trigger shockwave ring
        ringMat.color.setHex(accentColor);
        ringMat.opacity = 0.75;
        shockRing.position.y = surfaceY + 0.006;
        shockRing.scale.setScalar(1.0);
        shockRing.visible = true;
        ringTimer = 0;
        ringActive = true;
    }

    function update(delta, elapsed) {
        // Gentle dust drift
        const posArr = dustGeo.attributes.position.array;
        for (let i = 0; i < dustCount; i++) {
            const seed = dustSeeds[i * 3];
            const speed = dustSeeds[i * 3 + 1];
            const amp = dustSeeds[i * 3 + 2];
            posArr[i * 3 + 1] += Math.sin(elapsed * speed + seed) * delta * 0.14 * amp;
            posArr[i * 3] += Math.cos(elapsed * speed * 0.7 + seed) * delta * 0.08;
        }
        dustGeo.attributes.position.needsUpdate = true;

        // Update active sparks
        let anyAlive = false;
        let maxRemainingRatio = 0;
        for (let i = 0; i < sparkCount; i++) {
            if (sparkLife[i] < sparkMaxLife[i]) {
                anyAlive = true;
                sparkLife[i] += delta;
                const ratio = 1 - sparkLife[i] / sparkMaxLife[i];
                if (ratio > maxRemainingRatio) maxRemainingRatio = ratio;

                // Ballistic motion + air drag
                sparkVel[i * 3] *= 1 - delta * 2.2;
                sparkVel[i * 3 + 1] -= 6.8 * delta;
                sparkVel[i * 3 + 2] *= 1 - delta * 2.2;

                sparkPos[i * 3] += sparkVel[i * 3] * delta;
                sparkPos[i * 3 + 1] = Math.max(0.02, sparkPos[i * 3 + 1] + sparkVel[i * 3 + 1] * delta);
                sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * delta;
            } else {
                sparkPos[i * 3 + 1] = -999;
            }
        }
        if (anyAlive) {
            sparkMat.opacity = maxRemainingRatio * 0.95;
            sparkPosAttr.needsUpdate = true;
        } else if (sparkMat.opacity > 0) {
            sparkMat.opacity = 0;
            sparkPosAttr.needsUpdate = true;
        }

        // Update shockwave ring
        if (ringActive) {
            ringTimer += delta;
            const t = Math.min(1, ringTimer / ringDuration);
            const eased = 1 - Math.pow(1 - t, 3);
            shockRing.scale.setScalar(1.0 + eased * 2.4);
            ringMat.opacity = (1 - eased) * 0.65;
            if (t >= 1) {
                ringActive = false;
                shockRing.visible = false;
            }
        }
    }

    function dispose() {
        sprite.dispose();
        dustGeo.dispose();
        dustMat.dispose();
        sparkGeo.dispose();
        sparkMat.dispose();
        ringGeo.dispose();
        ringMat.dispose();
    }

    return {
        triggerBurst,
        update,
        dispose,
    };
}
