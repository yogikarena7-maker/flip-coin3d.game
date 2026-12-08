import gsap from 'gsap';
import { CoinAudio } from './audio.js';
import { CoinStageScene } from './scene.js';

const STORAGE_KEY = 'aureus_coin_flip_v2';
const STARTING_POINTS = 1000;
const WIN_REWARD = 100;
const LOSS_PENALTY = 50;
const MAX_HISTORY = 12;

function secureRandomSide() {
    if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return (arr[0] & 1) === 0 ? 'heads' : 'tails';
    }
    return Math.random() < 0.5 ? 'heads' : 'tails';
}

function loadState() {
    const defaults = {
        heads: 0,
        tails: 0,
        points: STARTING_POINTS,
        streakSide: null,
        streakCount: 0,
        bestStreak: 0,
        callChoice: 'free', // 'free' | 'heads' | 'tails'
        finish: 'sovereign',
        muted: false,
        history: [],
    };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return { ...defaults, ...parsed, history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [] };
    } catch {
        return defaults;
    }
}

function saveState(state) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Ignore storage quota errors
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const state = loadState();
    const audio = new CoinAudio();
    audio.setMuted(state.muted);

    const canvas = document.getElementById('webgl-canvas');
    const stageScene = new CoinStageScene(canvas, audio);
    stageScene.setFinish(state.finish);

    // Re-bake face textures once web fonts finish loading so serif monograms render crisply
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            if (!stageScene.isFlipping) {
                stageScene.setFinish(state.finish);
            }
        });
    }

    // DOM Elements
    const flipBtn = document.getElementById('flip-btn');
    const resetBtn = document.getElementById('reset-btn');
    const muteBtn = document.getElementById('mute-btn');
    const muteIconOn = document.getElementById('mute-icon-on');
    const muteIconOff = document.getElementById('mute-icon-off');

    const resultBanner = document.getElementById('result-banner');
    const resultLabel = document.getElementById('result-label');
    const resultSub = document.getElementById('result-sub');

    const headsCountEl = document.getElementById('heads-count');
    const tailsCountEl = document.getElementById('tails-count');
    const headsPctEl = document.getElementById('heads-pct');
    const tailsPctEl = document.getElementById('tails-pct');
    const headsBarEl = document.getElementById('heads-bar');
    const tailsBarEl = document.getElementById('tails-bar');

    const pointsValueEl = document.getElementById('points-value');
    const streakValueEl = document.getElementById('streak-value');
    const totalFlipsEl = document.getElementById('total-flips');
    const historyTrailEl = document.getElementById('history-trail');

    const finishButtons = Array.from(document.querySelectorAll('[data-finish]'));
    const callButtons = Array.from(document.querySelectorAll('[data-call]'));

    // Entrance reveal with GSAP
    gsap.from('.hud-fade', {
        y: 14,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform',
    });

    function syncMuteUI() {
        const muted = audio.isMuted();
        muteBtn.setAttribute('aria-pressed', String(muted));
        muteBtn.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
        muteIconOn.classList.toggle('hidden', muted);
        muteIconOff.classList.toggle('hidden', !muted);
    }

    function syncFinishUI() {
        finishButtons.forEach((btn) => {
            const active = btn.dataset.finish === state.finish;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    function syncCallUI() {
        callButtons.forEach((btn) => {
            const active = btn.dataset.call === state.callChoice;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    function animateCounter(el, targetVal) {
        const current = parseInt(el.textContent.replace(/,/g, ''), 10) || 0;
        if (current === targetVal) {
            el.textContent = targetVal.toLocaleString();
            return;
        }
        const proxy = { val: current };
        gsap.to(proxy, {
            val: targetVal,
            duration: 0.45,
            ease: 'power2.out',
            onUpdate: () => {
                el.textContent = Math.round(proxy.val).toLocaleString();
            },
        });
    }

    function renderStats(animate = false) {
        const total = state.heads + state.tails;
        const headsPct = total > 0 ? Math.round((state.heads / total) * 100) : 0;
        const tailsPct = total > 0 ? 100 - headsPct : 0;

        if (animate) {
            animateCounter(headsCountEl, state.heads);
            animateCounter(tailsCountEl, state.tails);
            animateCounter(pointsValueEl, state.points);
        } else {
            headsCountEl.textContent = state.heads.toLocaleString();
            tailsCountEl.textContent = state.tails.toLocaleString();
            pointsValueEl.textContent = state.points.toLocaleString();
        }

        headsPctEl.textContent = total > 0 ? `${headsPct}%` : '—';
        tailsPctEl.textContent = total > 0 ? `${tailsPct}%` : '—';
        headsBarEl.style.width = `${headsPct}%`;
        tailsBarEl.style.width = `${tailsPct}%`;

        totalFlipsEl.textContent = `${total} ${total === 1 ? 'FLIP' : 'FLIPS'}`;

        if (state.streakCount >= 2 && state.streakSide) {
            streakValueEl.textContent = `${state.streakCount}× ${state.streakSide.toUpperCase()}`;
            streakValueEl.dataset.side = state.streakSide;
        } else {
            streakValueEl.textContent = state.bestStreak > 1 ? `BEST ${state.bestStreak}×` : 'NO STREAK';
            streakValueEl.dataset.side = 'none';
        }

        // Render recent history pills
        historyTrailEl.innerHTML = '';
        const isMobile = 'ontouchstart' in window || window.innerWidth <= 680;
        if (state.history.length === 0) {
            const empty = document.createElement('span');
            empty.className = 'history-empty';
            empty.textContent = isMobile
                ? 'Tap coin or Flip button to start'
                : 'Drag coin to inspect • Tap or Space to toss';
            historyTrailEl.appendChild(empty);
        } else {
            state.history.forEach((item, idx) => {
                const pill = document.createElement('span');
                pill.className = `history-pill ${item.side} ${idx === 0 ? 'is-latest' : ''}`;
                pill.title = `#${item.num} ${item.side.toUpperCase()}`;
                pill.textContent = item.side === 'heads' ? 'H' : 'T';
                historyTrailEl.appendChild(pill);
            });
        }
    }

    function showResultBanner(side, deltaPts = 0) {
        resultBanner.classList.remove('is-heads', 'is-tails');
        resultBanner.classList.add(side === 'heads' ? 'is-heads' : 'is-tails');

        resultLabel.textContent = side.toUpperCase();

        const parts = [];
        if (state.callChoice !== 'free') {
            if (deltaPts > 0) {
                parts.push(`CALL WON +${deltaPts} PTS`);
            } else {
                parts.push(`CALL MISSED ${deltaPts} PTS`);
            }
        }
        if (state.streakCount >= 2) {
            parts.push(`${state.streakCount}× STREAK`);
        }
        if (parts.length === 0) {
            parts.push(`FLIP #${state.heads + state.tails}`);
        }
        resultSub.textContent = parts.join('  •  ');

        gsap.killTweensOf([resultLabel, resultSub]);
        gsap.fromTo(
            resultLabel,
            { opacity: 0, y: 12, scale: 0.88, filter: 'blur(6px)' },
            { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.48, ease: 'back.out(1.6)' }
        );
        gsap.fromTo(
            resultSub,
            { opacity: 0, y: 6 },
            { opacity: 1, y: 0, duration: 0.4, delay: 0.08, ease: 'power2.out' }
        );
    }

    async function handleFlip() {
        if (stageScene.isFlipping) return;

        flipBtn.disabled = true;
        flipBtn.classList.add('is-busy');

        // Dim previous result subtly during toss
        gsap.to([resultLabel, resultSub], { opacity: 0.2, duration: 0.2 });

        const outcome = secureRandomSide();
        await stageScene.flip(outcome);

        // Update counts & streak
        if (outcome === 'heads') {
            state.heads += 1;
        } else {
            state.tails += 1;
        }

        if (state.streakSide === outcome) {
            state.streakCount += 1;
        } else {
            state.streakSide = outcome;
            state.streakCount = 1;
        }
        if (state.streakCount > state.bestStreak) {
            state.bestStreak = state.streakCount;
        }

        // Update points if user made a call
        let deltaPts = 0;
        if (state.callChoice !== 'free') {
            if (state.callChoice === outcome) {
                const multiplier = Math.min(3, 1 + (state.streakCount - 1) * 0.25);
                deltaPts = Math.round(WIN_REWARD * multiplier);
                state.points += deltaPts;
            } else {
                deltaPts = -Math.min(state.points, LOSS_PENALTY);
                state.points = Math.max(0, state.points - LOSS_PENALTY);
                // Auto-grant reserve if depleted so player is never soft-locked
                if (state.points === 0) {
                    state.points = 250;
                }
            }
        }

        const total = state.heads + state.tails;
        state.history.unshift({ num: total, side: outcome });
        if (state.history.length > MAX_HISTORY) {
            state.history.length = MAX_HISTORY;
        }

        saveState(state);
        renderStats(true);
        showResultBanner(outcome, deltaPts);

        flipBtn.disabled = false;
        flipBtn.classList.remove('is-busy');
    }

    function handleReset() {
        if (stageScene.isFlipping) return;
        audio.playUiTick();

        state.heads = 0;
        state.tails = 0;
        state.points = STARTING_POINTS;
        state.streakSide = null;
        state.streakCount = 0;
        state.bestStreak = 0;
        state.history = [];
        saveState(state);

        stageScene.resetToHeads();
        renderStats(true);

        resultBanner.classList.remove('is-heads', 'is-tails');
        resultLabel.textContent = 'READY';
        resultSub.textContent = 'STARTING POINTS RESTORED • 1,000 PTS';
        gsap.fromTo(
            [resultLabel, resultSub],
            { opacity: 0, y: 6 },
            { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }
        );
    }

    // Event bindings
    flipBtn.addEventListener('click', handleFlip);
    resetBtn.addEventListener('click', handleReset);
    stageScene.onCanvasClick = handleFlip;

    muteBtn.addEventListener('click', () => {
        state.muted = !audio.isMuted();
        audio.setMuted(state.muted);
        if (!state.muted) audio.playUiTick();
        saveState(state);
        syncMuteUI();
    });

    finishButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (stageScene.isFlipping) return;
            const nextFinish = btn.dataset.finish;
            if (nextFinish === state.finish) return;
            audio.playUiTick();
            state.finish = nextFinish;
            stageScene.setFinish(nextFinish);
            saveState(state);
            syncFinishUI();
        });
    });

    callButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (stageScene.isFlipping) return;
            audio.playUiTick();
            state.callChoice = btn.dataset.call;
            saveState(state);
            syncCallUI();
        });
    });

    window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        if (e.code === 'Space') {
            e.preventDefault();
            handleFlip();
        } else if (e.key === 'r' || e.key === 'R') {
            handleReset();
        } else if (e.key === 'm' || e.key === 'M') {
            muteBtn.click();
        }
    });

    window.addEventListener('beforeunload', () => {
        stageScene.dispose();
    });

    // Initial UI hydration
    syncMuteUI();
    syncFinishUI();
    syncCallUI();
    renderStats(false);
});
