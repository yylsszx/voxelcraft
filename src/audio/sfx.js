/**
 * VoxelCraft - 程序化音频
 * WebAudio 合成全部音效（按材质区分的破坏/放置/脚步/水声/雷声/UI）+
 * 生成式环境音乐（五声音阶随机漫步，昼夜不同调性，带混响）
 * 无任何外部音频素材。
 */

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.5 };
    this.rainGain = null;
    this.rainSource = null;
    this._musicTimer = null;
    this._lastStep = 0;
    this.enabled = false;
  }

  /** 必须在用户手势后调用 */
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.vol.master;
      this.master.connect(c.destination);
      this.sfxGain = c.createGain();
      this.sfxGain.gain.value = this.vol.sfx;
      this.sfxGain.connect(this.master);
      this.musicGain = c.createGain();
      this.musicGain.gain.value = this.vol.music * 0.3;
      this.musicGain.connect(this.master);
      // 简易混响（噪声脉冲响应）
      this.reverb = c.createConvolver();
      this.reverb.buffer = this._impulse(2.2, 2.4);
      this.reverbGain = c.createGain();
      this.reverbGain.gain.value = 0.28;
      this.reverb.connect(this.reverbGain);
      this.reverbGain.connect(this.master);
      this.enabled = true;
    } catch (e) {
      console.warn('[audio] 初始化失败', e);
    }
  }

  resume() { if (this.ctx?.state === 'suspended') this.ctx.resume(); }

  setVolumes(v) {
    Object.assign(this.vol, v);
    if (this.master) this.master.gain.value = v.master;
    if (this.sfxGain) this.sfxGain.gain.value = v.sfx;
    if (this.musicGain) this.musicGain.value = v.music * 0.3;
  }

  _impulse(sec, decay) {
    const c = this.ctx;
    const rate = c.sampleRate;
    const len = rate * sec;
    const buf = c.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++)
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _noiseBuf(sec = 0.5) {
    const c = this.ctx;
    const len = c.sampleRate * sec;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /* ---------------- 材质音效 ---------------- */

  _matParams(mat) {
    switch (mat) {
      case 'grass': return { f: 900, q: 2, dur: 0.09, pitch: 1.4, noise: 0.8 };
      case 'wood': return { f: 420, q: 6, dur: 0.11, pitch: 1.0, noise: 0.5 };
      case 'sand': return { f: 1400, q: 1, dur: 0.1, pitch: 1.8, noise: 1.0 };
      case 'glass': return { f: 2600, q: 10, dur: 0.16, pitch: 2.4, noise: 0.7 };
      case 'wool': return { f: 300, q: 1, dur: 0.08, pitch: 0.8, noise: 0.9 };
      case 'snow': return { f: 1100, q: 1, dur: 0.09, pitch: 1.7, noise: 1.0 };
      case 'gravel': return { f: 800, q: 2, dur: 0.1, pitch: 1.1, noise: 0.9 };
      default: return { f: 620, q: 4, dur: 0.1, pitch: 1.0, noise: 0.8 }; // stone
    }
  }

  /** 破坏：短促颗粒感 */
  playBreak(mat = 'stone') {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const p = this._matParams(mat);
    // 噪声主体
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(0.2);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = p.f;
    bp.Q.value = p.q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + p.dur * 1.6);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    src.start(t); src.stop(t + 0.25);
    // 低频砰
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(180 * p.pitch, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    const og = c.createGain();
    og.gain.setValueAtTime(0.3, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(og); og.connect(this.sfxGain);
    o.start(t); o.stop(t + 0.12);
  }

  /** 放置：更闷更短 */
  playPlace(mat = 'stone') {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const p = this._matParams(mat);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(240 * p.pitch, t);
    o.frequency.exponentialRampToValueAtTime(120 * p.pitch, t + 0.07);
    const g = c.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + 0.1);
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(0.08);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = p.f * 0.8;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.12 * p.noise, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(hp); hp.connect(ng); ng.connect(this.sfxGain);
    src.start(t); src.stop(t + 0.08);
  }

  /** 脚步 */
  playStep(mat = 'grass') {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this._lastStep < 260) return;
    this._lastStep = now;
    const c = this.ctx, t = c.currentTime;
    const p = this._matParams(mat);
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(0.06);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = p.f * 0.7;
    bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    src.start(t); src.stop(t + 0.06);
  }

  playSplash() {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(0.4);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.25);
    const g = c.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    src.start(t); src.stop(t + 0.4);
  }

  playThunder() {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(2.4);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(120, t);
    lp.frequency.exponentialRampToValueAtTime(60, t + 2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    src.connect(lp); lp.connect(g); g.connect(this.sfxGain);
    g.connect(this.reverb);
    src.start(t); src.stop(t + 2.4);
  }

  playUI(kind = 'click') {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    if (kind === 'success') {
      o.type = 'sine';
      o.frequency.setValueAtTime(523, t);
      o.frequency.setValueAtTime(659, t + 0.09);
      o.frequency.setValueAtTime(784, t + 0.18);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g); g.connect(this.sfxGain); g.connect(this.reverb);
      o.start(t); o.stop(t + 0.5);
      return;
    }
    o.type = 'triangle';
    o.frequency.setValueAtTime(680, t);
    o.frequency.exponentialRampToValueAtTime(440, t + 0.06);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + 0.09);
  }

  playSwish() {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf(0.3);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + 0.22);
    bp.Q.value = 2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    src.start(t); src.stop(t + 0.3);
  }

  /* ---------------- 雨环境声 ---------------- */

  setRain(on, intensity = 1) {
    if (!this.enabled) return;
    const c = this.ctx;
    if (on && !this.rainSource) {
      const src = c.createBufferSource();
      src.buffer = this._noiseBuf(2);
      src.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      bp.Q.value = 0.4;
      this.rainGain = c.createGain();
      this.rainGain.gain.value = 0;
      src.connect(bp); bp.connect(this.rainGain);
      this.rainGain.connect(this.sfxGain);
      src.start();
      this.rainSource = src;
    }
    if (this.rainGain) {
      this.rainGain.gain.linearRampToValueAtTime(
        on ? 0.16 * intensity : 0, c.currentTime + 1.2
      );
    }
    if (!on && this.rainSource) {
      const s = this.rainSource;
      setTimeout(() => { try { s.stop(); } catch {} }, 1500);
      this.rainSource = null;
    }
  }

  /* ---------------- 生成式音乐 ---------------- */

  startMusic() {
    if (!this.enabled || this._musicTimer) return;
    const PENTA_DAY = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];
    const PENTA_NIGHT = [220.0, 261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    this._musicScale = PENTA_DAY;
    this._noteIdx = 3;

    const note = () => {
      if (this.vol.music <= 0.01) return;
      const c = this.ctx, t = c.currentTime;
      // 随机漫步
      this._noteIdx += Math.round((Math.random() - 0.5) * 4);
      this._noteIdx = Math.max(0, Math.min(this._musicScale.length - 1, this._noteIdx));
      const f = this._musicScale[this._noteIdx];
      const dur = 1.6 + Math.random() * 2.2;
      const o = c.createOscillator();
      o.type = Math.random() < 0.5 ? 'sine' : 'triangle';
      o.frequency.value = f;
      const o2 = c.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = f * 2; // 高八度泛音
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      const g2 = c.createGain();
      g2.gain.value = 0.3;
      o.connect(g); o2.connect(g2); g2.connect(g);
      g.connect(this.musicGain);
      g.connect(this.reverb);
      o.start(t); o.stop(t + dur);
      o2.start(t); o2.stop(t + dur);
      this._musicTimer = setTimeout(note, (1.4 + Math.random() * 3.6) * 1000);
    };
    this._musicTimer = setTimeout(note, 2000);
  }

  setMusicMood(night) {
    this._musicScale = night
      ? [220.0, 261.6, 293.7, 329.6, 392.0, 440.0, 523.3]
      : [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];
  }

  stopMusic() {
    if (this._musicTimer) { clearTimeout(this._musicTimer); this._musicTimer = null; }
  }
}
