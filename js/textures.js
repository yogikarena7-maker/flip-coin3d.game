import * as THREE from 'three';

export const COIN_FINISHES = {
    sovereign: {
        id: 'sovereign',
        label: '24K Gold',
        fieldLight: '#d9a432',
        fieldDark: '#875609',
        reliefLight: '#ffe89e',
        reliefMid: '#f0bc42',
        rimColor: '#f2c14e',
        edgeColor: '#cf9520',
        metalness: 0.95,
        clearcoat: 0.16,
        accentHex: '#f6cf65',
    },
    platinum: {
        id: 'platinum',
        label: 'Platinum',
        fieldLight: '#b9c5d4',
        fieldDark: '#5d6b7e',
        reliefLight: '#ffffff',
        reliefMid: '#dce4ef',
        rimColor: '#e2e8f0',
        edgeColor: '#9aa8ba',
        metalness: 0.96,
        clearcoat: 0.22,
        accentHex: '#38bdf8',
    },
    obsidian: {
        id: 'obsidian',
        label: 'Obsidian Rose',
        fieldLight: '#282a36',
        fieldDark: '#101118',
        reliefLight: '#f6baa2',
        reliefMid: '#cf7d63',
        rimColor: '#e29578',
        edgeColor: '#c97a60',
        metalness: 0.92,
        clearcoat: 0.28,
        accentHex: '#e29578',
    },
};

function configureTexture(tex, isColor = false) {
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Draws radial brushed metal micro-grain onto a 2D canvas.
 */
function drawBrushedField(ctx, size, lightCol, darkCol) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2;

    const grad = ctx.createRadialGradient(cx * 0.85, cy * 0.8, r * 0.08, cx, cy, r);
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.55, darkCol);
    grad.addColorStop(1, lightCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle radial lathe brushing lines
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 360; i += 1.5) {
        const angle = (i * Math.PI) / 180;
        const alpha = (Math.sin(i * 7.3) * 0.5 + 0.5) * 0.045;
        ctx.strokeStyle = i % 3 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * (r * 0.1), Math.sin(angle) * (r * 0.1));
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Draws circular micro-beads (pearling) around a ring.
 */
function drawBeadRing(ctx, cx, cy, radius, count, beadRadius, fillStyle) {
    ctx.save();
    ctx.fillStyle = fillStyle;
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = cx + Math.cos(a) * radius;
        const y = cy + Math.sin(a) * radius;
        ctx.beginPath();
        ctx.arc(x, y, beadRadius, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Draws curved text along a circular arc.
 */
function drawArcText(ctx, text, cx, cy, radius, startAngle, isBottom = false) {
    ctx.save();
    ctx.translate(cx, cy);
    const chars = text.split('');
    const step = 0.070;
    const total = (chars.length - 1) * step;

    chars.forEach((ch, idx) => {
        const offset = idx * step - total / 2;
        const angle = isBottom ? startAngle - offset : startAngle + offset;
        ctx.save();
        ctx.rotate(angle);
        ctx.translate(0, isBottom ? radius : -radius);
        if (isBottom) ctx.rotate(Math.PI);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
    });
    ctx.restore();
}

/**
 * Draws the shared minting artwork in either 'albedo', 'bump', or 'roughness' mode.
 */
function renderFaceArtwork(ctx, size, side, finish, mode) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2;

    const isAlbedo = mode === 'albedo';
    const isBump = mode === 'bump';
    const isRough = mode === 'roughness';

    // Base recessed field
    if (isAlbedo) {
        drawBrushedField(ctx, size, finish.fieldLight, finish.fieldDark);
    } else if (isBump) {
        ctx.fillStyle = '#484848';
        ctx.fillRect(0, 0, size, size);
        // Subtle radial lathe grain in bump
        ctx.save();
        ctx.translate(cx, cy);
        for (let i = 0; i < 240; i++) {
            const a = (i / 240) * Math.PI * 2;
            ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            ctx.stroke();
        }
        ctx.restore();
    } else if (isRough) {
        // Frosted satin recessed field (~0.36 roughness -> ~92 gray)
        ctx.fillStyle = '#5c5c5c';
        ctx.fillRect(0, 0, size, size);
    }

    // Palette per pass
    const primaryStroke = isAlbedo ? finish.reliefLight : isBump ? '#e6e6e6' : '#242424';
    const secondaryStroke = isAlbedo ? finish.reliefMid : isBump ? '#bcbcbc' : '#323232';
    const shadowStroke = isAlbedo ? 'rgba(0, 0, 0, 0.32)' : isBump ? '#222222' : '#4a4a4a';

    // Outer stepped lip ring
    ctx.lineWidth = 24;
    ctx.strokeStyle = secondaryStroke;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    // Inner recessed bevel shadow
    ctx.lineWidth = 6;
    ctx.strokeStyle = shadowStroke;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.87, 0, Math.PI * 2);
    ctx.stroke();

    // Micro-beaded ring
    drawBeadRing(ctx, cx, cy, r * 0.815, 72, 4.5, primaryStroke);

    // Fine inner hairline ring
    ctx.lineWidth = 3;
    ctx.strokeStyle = primaryStroke;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
    ctx.stroke();

    // Guilloché / geometric lathe ticks
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = secondaryStroke;
    ctx.lineWidth = 2;
    const tickCount = 60;
    for (let i = 0; i < tickCount; i++) {
        const a = (i / tickCount) * Math.PI * 2;
        const inner = i % 5 === 0 ? r * 0.56 : r * 0.59;
        const outer = r * 0.625;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
    }
    ctx.restore();

    // Arc typography
    ctx.save();
    ctx.fillStyle = primaryStroke;
    ctx.font = '700 38px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isAlbedo) {
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
    }
    const topWord = side === 'heads' ? '• SOVEREIGN HEADS •' : '• CELESTIAL TAILS •';
    const bottomWord = side === 'heads' ? 'FINE 999.9 • MMXXVI' : 'AUREUS • MINTED';
    drawArcText(ctx, topWord, cx, cy, r * 0.665, 0, false);
    ctx.font = '600 26px "JetBrains Mono", monospace';
    drawArcText(ctx, bottomWord, cx, cy, r * 0.675, Math.PI, true);
    ctx.restore();

    // Central Medallion Motif
    ctx.save();
    ctx.translate(cx, cy);

    if (isAlbedo) {
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 4;
    }

    if (side === 'heads') {
        // Laurel arcs on left & right
        for (const dir of [-1, 1]) {
            for (let i = 0; i < 9; i++) {
                const a = -0.78 + i * 0.195;
                const lx = Math.cos(a) * r * 0.42 * dir;
                const ly = Math.sin(a) * r * 0.42;
                ctx.save();
                ctx.translate(lx, ly);
                ctx.rotate(dir * (a + 0.55));
                ctx.fillStyle = secondaryStroke;
                ctx.beginPath();
                ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Crown emblem above H
        ctx.fillStyle = primaryStroke;
        ctx.beginPath();
        ctx.moveTo(-58, -118);
        ctx.lineTo(-42, -162);
        ctx.lineTo(-18, -135);
        ctx.lineTo(0, -172);
        ctx.lineTo(18, -135);
        ctx.lineTo(42, -162);
        ctx.lineTo(58, -118);
        ctx.closePath();
        ctx.fill();

        // Crown base bar
        ctx.fillRect(-56, -110, 112, 12);

        // Bold sculpted 'H' monogram
        ctx.fillStyle = primaryStroke;
        ctx.font = '800 270px "Playfair Display", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', 0, 32);

        // Side stars
        for (const sx of [-175, 175]) {
            drawStar(ctx, sx, 0, 5, 16, 7, primaryStroke);
        }
    } else {
        // TAILS: Celestial 8-point compass rose + sculpted 'T'
        ctx.strokeStyle = secondaryStroke;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
        ctx.stroke();

        // 8-point rays behind monogram
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const len = i % 2 === 0 ? r * 0.42 : r * 0.30;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = i % 2 === 0 ? secondaryStroke : primaryStroke;
            ctx.beginPath();
            ctx.moveTo(0, -len);
            ctx.lineTo(12, -r * 0.14);
            ctx.lineTo(0, -r * 0.08);
            ctx.lineTo(-12, -r * 0.14);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // Inner medallion disc backing
        ctx.fillStyle = isAlbedo ? finish.fieldDark : isBump ? '#565656' : '#555555';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 5;
        ctx.strokeStyle = primaryStroke;
        ctx.stroke();

        // Sculpted 'T' monogram
        ctx.fillStyle = primaryStroke;
        ctx.font = '800 225px "Playfair Display", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('T', 0, 14);

        // Orbiting diamonds
        for (const sx of [-175, 175]) {
            ctx.save();
            ctx.translate(sx, 0);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = primaryStroke;
            ctx.fillRect(-10, -10, 20, 20);
            ctx.restore();
        }
    }

    ctx.restore();
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR, fillStyle) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
}

/**
 * Generates paired albedo, bump, and roughness textures for a given face and finish.
 */
export function createCoinFaceTextures(side, finishKey = 'sovereign') {
    const finish = COIN_FINISHES[finishKey] || COIN_FINISHES.sovereign;
    const size = 1024;

    const makePass = (mode, isColor) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        renderFaceArtwork(ctx, size, side, finish, mode);
        return configureTexture(new THREE.CanvasTexture(canvas), isColor);
    };

    return {
        map: makePass('albedo', true),
        bumpMap: makePass('bump', false),
        roughnessMap: makePass('roughness', false),
    };
}

/**
 * Generates a tileable milled/reeded bump texture for the cylindrical coin edge.
 */
export function createReededEdgeBumpTexture() {
    const w = 1024;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grooves = 140;
    const step = w / grooves;
    for (let i = 0; i < grooves; i++) {
        const x = i * step;
        const g = ctx.createLinearGradient(x, 0, x + step, 0);
        g.addColorStop(0, '#2a2a2a');
        g.addColorStop(0.5, '#ffffff');
        g.addColorStop(1, '#2a2a2a');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, step + 0.5, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return configureTexture(tex, false);
}

/**
 * Generates a subtle radial brushed dark slate texture for the studio pedestal.
 */
export function createPedestalTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, size / 2);
    grad.addColorStop(0, '#181a24');
    grad.addColorStop(0.55, '#0e1017');
    grad.addColorStop(1, '#07080c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric machined rings
    for (let r = 40; r < size / 2; r += 6) {
        ctx.strokeStyle = r % 24 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
    }

    return configureTexture(new THREE.CanvasTexture(canvas), true);
}

/**
 * Generates a soft radial glow sprite for 3D dust & spark particles.
 */
export function createParticleSpriteTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.7)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.15)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return configureTexture(new THREE.CanvasTexture(canvas), true);
}
