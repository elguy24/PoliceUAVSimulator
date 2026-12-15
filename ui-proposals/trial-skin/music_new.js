const MUS_F = n => 440 * Math.pow(2, (n - 69) / 12);
    // TRIAL: rhythmic tactical track, 128 BPM (1 step = 1/16 = 0.1172 s), A minor: Am – Am – F – G | Am – Am – F – E. All synthesized, nothing recorded.
    const MUS_ST = 60 / 128 / 4, MUS_ROOT = [45, 45, 41, 43, 45, 45, 41, 40], MUS_TRI = [[0, 3, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];
    // 16-step lead riff over each bar (scale degrees in semitones above the root, null = rest)
    const MUS_RIFF = [[12, null, null, 15, null, 12, null, null, 19, null, 17, null, 15, null, 12, null], [12, null, 15, null, null, 12, null, 10, null, null, 12, null, 15, null, null, 17]];
    function musKick(t) { const ctx = MUS.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g); g.connect(MUS.dry); o.start(t); o.stop(t + 0.3); }
    function musNoise(t, dur, hp, vol, bp) { const ctx = MUS.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = MUS.noise; f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = hp; if (bp) f.Q.value = 0.8; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(bp ? MUS.bus : MUS.dry); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
    function musBass(t, n, dur) { const ctx = MUS.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = MUS_F(n); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(160, t + dur); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(f); f.connect(g); g.connect(MUS.dry); o.start(t); o.stop(t + dur + 0.02); }
    function musLead(t, n, dur, v) { const ctx = MUS.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'square'; o2.type = 'sawtooth'; o.frequency.value = MUS_F(n); o2.frequency.value = MUS_F(n); o2.detune.value = 9; f.type = 'lowpass'; f.frequency.value = 2200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(f); o2.connect(f); f.connect(g); g.connect(MUS.bus); o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02); }
    function musStab(t, notes, dur) { notes.forEach(n => musLead(t, n, dur, 0.036)); }
    function musTick() {
      if (!MUS.on || !audioCtx || MUS.ctx !== audioCtx) return;
      const ctx = MUS.ctx, now = ctx.currentTime; if (MUS.next < now) MUS.next = now + 0.1;
      while (MUS.next < now + 0.5) {
        const s = MUS.step, k = s % 16, bar = Math.floor(s / 16), b8 = bar % 8, ph = Math.floor(bar / 8) % 4, t = MUS.next, root = MUS_ROOT[b8];
        // phrases of 8 bars: 0 intro (bass + hats), 1 full, 2 full + riff, 3 breakdown (bass + stabs)
        if (ph !== 3 && (k % 4 === 0)) musKick(t);
        if (ph !== 0 && ph !== 3 && (k === 4 || k === 12)) { musNoise(t, 0.16, 1500, 0.32, true); }
        if (ph !== 3) { if (k % 2 === 0) musNoise(t, k % 4 === 2 ? 0.07 : 0.035, 7000, k % 4 === 2 ? 0.16 : 0.09); else if (ph === 2 && Math.random() > 0.5) musNoise(t, 0.025, 8000, 0.05); }
        // driving 8th-note bass (octave hop on the off-beat)
        if (k % 2 === 0) musBass(t, root + ((k % 8 === 6) ? 12 : 0) , MUS_ST * 1.8);
        // minor/major stab on the "and" of 2 and 4
        if (ph >= 1 && (k === 6 || k === 14)) musStab(t, MUS_TRI[b8].map(i => root + 24 + i), 0.2);
        // lead riff
        if (ph === 2 || (ph === 3 && bar % 2 === 1)) { const r = MUS_RIFF[bar % 2][k]; if (r != null) musLead(t, root + 12 + r, MUS_ST * 1.6, 0.04); }
        // riser into the next phrase: filtered noise sweep over the last bar of each 8
        if (b8 === 7 && k === 0) { const sN = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); sN.buffer = MUS.noise; sN.loop = true; f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + MUS_ST * 16); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.1, t + MUS_ST * 15); g.gain.linearRampToValueAtTime(0, t + MUS_ST * 16); sN.connect(f); f.connect(g); g.connect(MUS.bus); sN.start(t); sN.stop(t + MUS_ST * 16 + 0.05); }
        MUS.step++; MUS.next += MUS_ST;
      }
    }
