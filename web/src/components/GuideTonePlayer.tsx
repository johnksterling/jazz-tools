import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2, Repeat } from 'lucide-react';
import { MeasureDTO } from '../types';

interface GuideTonePlayerProps {
  measures: MeasureDTO[];
  timeSignature: [number, number];
  onPositionChange?: (bar: number | null, chordIdx: number | null) => void;
}

const NOTE_SEMITONES: Record<string, number> = {
  C: 0, 'B#': 0,
  'C#': 1, Db: 1,
  D: 2,
  'D#': 3, Eb: 3,
  E: 4, Fb: 4,
  F: 5, 'E#': 5,
  'F#': 6, Gb: 6,
  G: 7,
  'G#': 8, Ab: 8,
  A: 9,
  'A#': 10, Bb: 10,
  B: 11, Cb: 11,
};

function pitchToFreq(pitchStr: string, defaultOctave = 4): number | null {
  const m = pitchStr.trim().match(/^([A-G][b#]?)(-?\d+)?$/);
  if (!m) return null;
  const semi = NOTE_SEMITONES[m[1]];
  if (semi === undefined) return null;
  const oct = m[2] !== undefined ? parseInt(m[2], 10) : defaultOctave;
  const midi = (oct + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function extractRootFromSymbol(symbol: string): string {
  const m = symbol.trim().match(/^([A-G][b#]?)/);
  return m ? m[1] : 'C';
}

export const GuideTonePlayer: React.FC<GuideTonePlayerProps> = ({
  measures,
  timeSignature,
  onPositionChange,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [playGuideTones, setPlayGuideTones] = useState(true);
  const [playBass, setPlayBass] = useState(true);
  const [playMetronome, setPlayMetronome] = useState(true);
  const [loop, setLoop] = useState(true);
  const [currentInfo, setCurrentInfo] = useState<{
    bar: number;
    symbol: string;
    voice1: string;
    voice2: string;
    roman?: string;
    mode?: string;
  } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterBusRef = useRef<AudioNode | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);
  const timersRef = useRef<number[]>([]);
  const playingRef = useRef(false);

  const stopPlayback = () => {
    playingRef.current = false;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      masterBusRef.current = null;
      noiseBufRef.current = null;
    }
    setIsPlaying(false);
    setCurrentInfo(null);
    onPositionChange?.(null, null);
  };

  useEffect(() => {
    return () => stopPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measures]);

  // Build a shared master bus (compressor + subtle warm room delay) once per AudioContext
  const ensureMasterBus = (ctx: AudioContext): AudioNode => {
    if (masterBusRef.current) return masterBusRef.current;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(3.5, ctx.currentTime);
    comp.attack.setValueAtTime(0.005, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, ctx.currentTime);

    // Subtle stereo/room ambience via short filtered delay
    const delay = ctx.createDelay(0.5);
    delay.delayTime.setValueAtTime(0.042, ctx.currentTime);
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(1600, ctx.currentTime);
    const delayGain = ctx.createGain();
    delayGain.gain.setValueAtTime(0.16, ctx.currentTime);

    comp.connect(masterGain);
    comp.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayGain);
    delayGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Pre-generate 0.1s white noise buffer for brushed hi-hat click
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBufRef.current = buf;

    masterBusRef.current = comp;
    return comp;
  };

  // Warm Rhodes-style electric piano voice for guide tones (3rds & 7ths)
  const scheduleRhodesNote = (
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    durationSec: number,
    gainLevel: number
  ) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.8, startTime);
    filter.frequency.setValueAtTime(Math.min(2800, freq * 6), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(550, freq * 2.2), startTime + Math.min(0.6, durationSec));

    const env = ctx.createGain();
    const attack = 0.014;
    const release = Math.min(0.18, durationSec * 0.3);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(gainLevel, startTime + attack);
    env.gain.exponentialRampToValueAtTime(gainLevel * 0.65, startTime + Math.min(0.35, durationSec * 0.6));
    env.gain.setValueAtTime(gainLevel * 0.6, Math.max(startTime + attack, startTime + durationSec - release));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    // Fundamental + slightly detuned warmth oscillator
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.0018, startTime);

    // Soft electric-piano tine attack ping (2x harmonic, fast decay)
    const tineOsc = ctx.createOscillator();
    const tineGain = ctx.createGain();
    tineOsc.type = 'sine';
    tineOsc.frequency.setValueAtTime(freq * 2, startTime);
    tineGain.gain.setValueAtTime(gainLevel * 0.32, startTime);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.065);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    tineOsc.connect(tineGain);
    tineGain.connect(dest);
    env.connect(dest);

    osc1.start(startTime);
    osc2.start(startTime);
    tineOsc.start(startTime);
    osc1.stop(startTime + durationSec + 0.03);
    osc2.stop(startTime + durationSec + 0.03);
    tineOsc.stop(startTime + 0.08);
  };

  // Warm upright/acoustic plucked bass voice
  const scheduleBassNote = (
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    durationSec: number,
    gainLevel: number
  ) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.2, startTime);
    filter.frequency.setValueAtTime(420, startTime);
    filter.frequency.exponentialRampToValueAtTime(145, startTime + Math.min(0.45, durationSec));

    const env = ctx.createGain();
    const attack = 0.012;
    const release = Math.min(0.16, durationSec * 0.25);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(gainLevel, startTime + attack);
    env.gain.exponentialRampToValueAtTime(gainLevel * 0.55, startTime + Math.min(0.4, durationSec * 0.7));
    env.gain.setValueAtTime(gainLevel * 0.5, Math.max(startTime + attack, startTime + durationSec - release));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const oscBody = ctx.createOscillator();
    oscBody.type = 'sawtooth';
    oscBody.frequency.setValueAtTime(freq, startTime);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(freq, startTime);

    oscBody.connect(filter);
    oscSub.connect(filter);
    filter.connect(env);
    env.connect(dest);

    oscBody.start(startTime);
    oscSub.start(startTime);
    oscBody.stop(startTime + durationSec + 0.03);
    oscSub.stop(startTime + durationSec + 0.03);
  };

  // Subtle woodblock downbeat + brushed hi-hat chick on off-beats
  const scheduleClick = (ctx: AudioContext, dest: AudioNode, startTime: number, isDownbeat: boolean) => {
    if (isDownbeat) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, startTime);
      osc.frequency.exponentialRampToValueAtTime(240, startTime + 0.035);
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + 0.05);
    } else if (noiseBufRef.current) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBufRef.current;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(5200, startTime);
      bp.Q.setValueAtTime(2.5, startTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.07, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.start(startTime);
      src.stop(startTime + 0.045);
    }
  };

  const startPass = () => {
    if (!playingRef.current || measures.length === 0) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const dest = ensureMasterBus(ctx);

    const beatsPerBar = timeSignature?.[0] || 4;
    const secPerBeat = 60 / bpm;
    const baseTime = ctx.currentTime + 0.06;

    let totalBeats = 0;
    for (let mIdx = 0; mIdx < measures.length; mIdx++) {
      const m = measures[mIdx];
      const barStartBeat = mIdx * beatsPerBar;

      // Schedule metronome clicks
      if (playMetronome) {
        for (let b = 0; b < beatsPerBar; b++) {
          scheduleClick(ctx, dest, baseTime + (barStartBeat + b) * secPerBeat, b === 0);
        }
      }

      // Schedule chord guide tones + bass root
      (m.chords || []).forEach((c, cIdx) => {
        const startSec = baseTime + (barStartBeat + c.beatOffset) * secPerBeat;
        const durSec = Math.max(0.15, (c.durationBeats || beatsPerBar) * secPerBeat);

        if (playGuideTones) {
          const f1 = pitchToFreq(c.voice1, 4);
          const f2 = pitchToFreq(c.voice2, 4);
          if (f1) scheduleRhodesNote(ctx, dest, f1, startSec, durSec, 0.14);
          if (f2) scheduleRhodesNote(ctx, dest, f2, startSec, durSec, 0.13);
        }
        if (playBass) {
          const rootName = extractRootFromSymbol(c.symbol);
          const fBass = pitchToFreq(rootName, 2);
          if (fBass) scheduleBassNote(ctx, dest, fBass, startSec, durSec, 0.22);
        }

        const uiDelayMs = Math.max(0, (barStartBeat + c.beatOffset) * secPerBeat * 1000);
        const tid = window.setTimeout(() => {
          if (!playingRef.current) return;
          setCurrentInfo({
            bar: m.number,
            symbol: c.symbol,
            voice1: c.voice1,
            voice2: c.voice2,
            roman: c.romanNumeral,
            mode: c.mode,
          });
          onPositionChange?.(m.number, cIdx);
        }, uiDelayMs);
        timersRef.current.push(tid);
      });

      totalBeats += beatsPerBar;
    }

    const endMs = totalBeats * secPerBeat * 1000;
    const endTid = window.setTimeout(() => {
      if (!playingRef.current) return;
      if (loop) {
        timersRef.current = [];
        startPass();
      } else {
        stopPlayback();
      }
    }, endMs);
    timersRef.current.push(endTid);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      playingRef.current = true;
      setIsPlaying(true);
      startPass();
    }
  };

  if (!measures || measures.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors ${
            isPlaying
              ? 'bg-rose-600 hover:bg-rose-700 text-white'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
          }`}
        >
          {isPlaying ? <Square className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white" />}
          {isPlaying ? 'Stop' : 'Play Guide Tones'}
        </button>

        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
          <Volume2 className="w-3.5 h-3.5 text-slate-500" />
          <span className="font-semibold text-slate-700 w-14">{bpm} BPM</span>
          <input
            type="range"
            min={60}
            max={240}
            step={5}
            value={bpm}
            disabled={isPlaying}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-24 accent-blue-600 cursor-pointer disabled:opacity-50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={playGuideTones}
              disabled={isPlaying}
              onChange={(e) => setPlayGuideTones(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            3rds &amp; 7ths
          </label>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={playBass}
              disabled={isPlaying}
              onChange={(e) => setPlayBass(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Bass Root
          </label>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={playMetronome}
              disabled={isPlaying}
              onChange={(e) => setPlayMetronome(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Click
          </label>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={loop}
              disabled={isPlaying}
              onChange={(e) => setLoop(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <Repeat className="w-3 h-3 text-slate-500" />
            Loop
          </label>
        </div>
      </div>

      {currentInfo && (
        <div className="flex flex-wrap items-center gap-2.5 text-xs bg-slate-900 text-white px-3.5 py-2 rounded-xl font-mono">
          <span className="text-slate-400">Bar {currentInfo.bar}</span>
          <span className="font-bold text-amber-300">{currentInfo.symbol}</span>
          {currentInfo.roman && <span className="text-indigo-300">({currentInfo.roman})</span>}
          <span className="text-blue-300">3/7: {currentInfo.voice1} · {currentInfo.voice2}</span>
          {currentInfo.mode && <span className="text-emerald-300 font-sans">{currentInfo.mode}</span>}
        </div>
      )}
    </div>
  );
};
