import * as THREE from 'three';
import {
    COIN_FINISHES,
    createCoinFaceTextures,
    createReededEdgeBumpTexture,
} from './textures.js';

export const COIN_RADIUS = 1.28;
export const COIN_THICKNESS = 0.15;

/**
 * Creates a physically-based 3D minted coin assembly with:
 * - Reeded/milled cylindrical edge
 * - Raised chamfered bezel rings on both faces
 * - Proof-minted Heads (obverse) & Tails (reverse) discs with albedo, bump, and roughness maps
 */
export function createCoinAssembly(initialFinish = 'sovereign') {
    const group = new THREE.Group();
    group.name = 'coin-assembly';

    const finish = COIN_FINISHES[initialFinish] || COIN_FINISHES.sovereign;
    const edgeBump = createReededEdgeBumpTexture();

    // 1. Milled Edge Cylinder (open-ended so face discs sit cleanly with zero z-fighting)
    const edgeGeo = new THREE.CylinderGeometry(
        COIN_RADIUS,
        COIN_RADIUS,
        COIN_THICKNESS,
        128,
        1,
        true
    );
    const edgeMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(finish.edgeColor),
        metalness: finish.metalness,
        roughness: 0.24,
        bumpMap: edgeBump,
        bumpScale: 0.035,
        clearcoat: finish.clearcoat,
        clearcoatRoughness: 0.15,
        envMapIntensity: 1.5,
    });
    const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
    edgeMesh.castShadow = true;
    edgeMesh.receiveShadow = true;
    group.add(edgeMesh);

    // 2. Raised Chamfered Rim Bezels (top & bottom)
    const bezelGeo = new THREE.TorusGeometry(COIN_RADIUS - 0.022, 0.032, 24, 128);
    const bezelMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(finish.rimColor),
        metalness: finish.metalness,
        roughness: 0.14,
        clearcoat: finish.clearcoat + 0.1,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.65,
    });

    const topBezel = new THREE.Mesh(bezelGeo, bezelMat);
    topBezel.rotation.x = Math.PI / 2;
    topBezel.position.y = COIN_THICKNESS / 2 - 0.008;
    topBezel.castShadow = true;
    topBezel.receiveShadow = true;
    group.add(topBezel);

    const bottomBezel = new THREE.Mesh(bezelGeo, bezelMat);
    bottomBezel.rotation.x = Math.PI / 2;
    bottomBezel.position.y = -COIN_THICKNESS / 2 + 0.008;
    bottomBezel.castShadow = true;
    bottomBezel.receiveShadow = true;
    group.add(bottomBezel);

    // 3. Heads Face (+Y up)
    let headsTextures = createCoinFaceTextures('heads', initialFinish);
    const headsGeo = new THREE.CircleGeometry(COIN_RADIUS - 0.015, 96);
    const headsMat = new THREE.MeshPhysicalMaterial({
        map: headsTextures.map,
        bumpMap: headsTextures.bumpMap,
        bumpScale: 0.042,
        roughnessMap: headsTextures.roughnessMap,
        roughness: 1.0,
        metalness: finish.metalness,
        clearcoat: finish.clearcoat,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.55,
    });
    const headsMesh = new THREE.Mesh(headsGeo, headsMat);
    headsMesh.rotation.x = -Math.PI / 2;
    headsMesh.position.y = COIN_THICKNESS / 2;
    headsMesh.castShadow = true;
    headsMesh.receiveShadow = true;
    group.add(headsMesh);

    // 4. Tails Face (-Y down; upright when flipped Math.PI around X)
    let tailsTextures = createCoinFaceTextures('tails', initialFinish);
    const tailsGeo = new THREE.CircleGeometry(COIN_RADIUS - 0.015, 96);
    const tailsMat = new THREE.MeshPhysicalMaterial({
        map: tailsTextures.map,
        bumpMap: tailsTextures.bumpMap,
        bumpScale: 0.042,
        roughnessMap: tailsTextures.roughnessMap,
        roughness: 1.0,
        metalness: finish.metalness,
        clearcoat: finish.clearcoat,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.55,
    });
    const tailsMesh = new THREE.Mesh(tailsGeo, tailsMat);
    tailsMesh.rotation.x = Math.PI / 2;
    tailsMesh.position.y = -COIN_THICKNESS / 2;
    tailsMesh.castShadow = true;
    tailsMesh.receiveShadow = true;
    group.add(tailsMesh);

    /**
     * Switches coin metallic finish and disposes old face textures cleanly.
     */
    function setFinish(finishKey) {
        const next = COIN_FINISHES[finishKey] || COIN_FINISHES.sovereign;

        // Dispose previous face textures
        [headsTextures, tailsTextures].forEach((pack) => {
            pack.map.dispose();
            pack.bumpMap.dispose();
            pack.roughnessMap.dispose();
        });

        headsTextures = createCoinFaceTextures('heads', finishKey);
        tailsTextures = createCoinFaceTextures('tails', finishKey);

        headsMat.map = headsTextures.map;
        headsMat.bumpMap = headsTextures.bumpMap;
        headsMat.roughnessMap = headsTextures.roughnessMap;
        headsMat.metalness = next.metalness;
        headsMat.clearcoat = next.clearcoat;
        headsMat.needsUpdate = true;

        tailsMat.map = tailsTextures.map;
        tailsMat.bumpMap = tailsTextures.bumpMap;
        tailsMat.roughnessMap = tailsTextures.roughnessMap;
        tailsMat.metalness = next.metalness;
        tailsMat.clearcoat = next.clearcoat;
        tailsMat.needsUpdate = true;

        edgeMat.color.set(next.edgeColor);
        edgeMat.metalness = next.metalness;
        edgeMat.clearcoat = next.clearcoat;

        bezelMat.color.set(next.rimColor);
        bezelMat.metalness = next.metalness;
        bezelMat.clearcoat = next.clearcoat + 0.1;
    }

    function dispose() {
        edgeGeo.dispose();
        bezelGeo.dispose();
        headsGeo.dispose();
        tailsGeo.dispose();
        edgeBump.dispose();
        [headsTextures, tailsTextures].forEach((pack) => {
            pack.map.dispose();
            pack.bumpMap.dispose();
            pack.roughnessMap.dispose();
        });
        edgeMat.dispose();
        bezelMat.dispose();
        headsMat.dispose();
        tailsMat.dispose();
    }

    return {
        group,
        setFinish,
        dispose,
    };
}
