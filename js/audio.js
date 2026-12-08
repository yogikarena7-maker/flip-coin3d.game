/**
 * Procedural Web Audio API sound engine for realistic metallic coin acoustics.
 * Zero external audio assets required.
 */
export class CoinAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.noiseBuffer = null;
    }

    init() {
        if (this.muted) return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
            this._buildNoiseBuffer();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
    }

    isMuted() {
        return this.muted;
    }

    _buildNoiseBuffer() {
        if (!this.ctx) return;
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.25);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
    }

    /**
     * Synthesizes a thumb-flick metallic coin launch ring + air impulse.
     */
    playLaunch() {
        const ctx = this.init();
        if (!ctx || this.muted) return;

        const now = ctx.currentTime;

        // 1. Short thumb-flick impulse
        if (this.noiseBuffer) {
            const noise = ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;

            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1800, now);
            filter.Q.setValueAtTime(2.5, now);

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.14, now + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

            noise.connect(filter).connect(gain).connect(ctx.destination);
            noise.start(now);
            noise.stop(now + 0.05);
        }

        // 2. High-Q inharmonic metallic coin ring (realistic silver/gold partials)
        const partials = [
            { freq: 2640, gain: 0.065, decay: 0.42 },
            { freq: 4180, gain: 0.045, decay: 0.34 },
            { freq: 5890, gain: 0.028, decay: 0.24 },
            { freq: 7620, gain: 0.015, decay: 0.16 },
        ];

        partials.forEach((p, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            // Subtle pitch jitter for organic realism
            const jitter = 1 + (Math.random() - 0.5) * 0.012;
            osc.frequency.setValueAtTime(p.freq * jitter, now);

            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(p.gain, now + 0.003 + idx * 0.001);
            g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

            osc.connect(g).connect(ctx.destination);
            osc.start(now);
            osc.stop(now + p.decay + 0.02);
        });
    }

    /**
     * Synthesizes a realistic slate-surface + metallic edge bounce/settle tap.
     * @param {number} intensity 0..1 amplitude scale
     * @param {number} pitchMultiplier higher for smaller micro-bounces
     */
    playImpact(intensity = 1.0, pitchMultiplier = 1.0) {
        const ctx = this.init();
        if (!ctx || this.muted) return;

        const now = ctx.currentTime;
        const amp = Math.max(0.05, Math.min(1, intensity));

        // 1. Slate pedestal body thud
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(165 * pitchMultiplier, now);
        thud.frequency.exponentialRampToValueAtTime(48, now + 0.065);

        thudGain.gain.setValueAtTime(0.18 * amp, now);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

        thud.connect(thudGain).connect(ctx.destination);
        thud.start(now);
        thud.stop(now + 0.085);

        // 2. Crisp metallic rim clack
        const metallicFreqs = [2280, 3540, 5120];
        metallicFreqs.forEach((f, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = i === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f * pitchMultiplier * (1 + (Math.random() - 0.5) * 0.02), now);

            const peak = (0.048 / (i + 1)) * amp;
            const dur = Math.max(0.035, (0.11 - i * 0.025) * (0.6 + 0.4 * amp));

            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(peak, now + 0.002);
            g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            osc.connect(g).connect(ctx.destination);
            osc.start(now);
            osc.stop(now + dur + 0.01);
        });
    }

    /**
     * Subtle UI hover/switch tick.
     */
    playUiTick() {
        const ctx = this.init();
        if (!ctx || this.muted) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.025);

        g.gain.setValueAtTime(0.025, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.035);
    }
}
