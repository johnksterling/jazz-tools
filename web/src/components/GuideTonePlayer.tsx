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
  const timersRef = useRef<number[]>([]);
  const playingRef = useRef(false);

  const stopPlayback = () => {
    playingRef.current = false;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
    setCurrentInfo(null);
    onPositionChange?.(null, null);
  };

  useEffect(() => {
    return () => stopPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measures]);

  const scheduleTone = (
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    gainLevel: number,
    wave: OscillatorType = 'triangle'
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startTime);

    const attack = 0.018;
    const release = Math.min(0.12, durationSec * 0.25);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainLevel, startTime + attack);
    gain.gain.setValueAtTime(gainLevel * 0.85, Math.max(startTime + attack, startTime + durationSec - release));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  };

  const scheduleClick = (ctx: AudioContext, startTime: number, isDownbeat: boolean) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1100 : 780, startTime);
    gain.gain.setValueAtTime(isDownbeat ? 0.14 : 0.07, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.05);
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

    const beatsPerBar = timeSignature?.[0] || 4;
    const secPerBeat = 60 / bpm;
    const baseTime = ctx.currentTime + 0.05;

    let totalBeats = 0;
    for (let mIdx = 0; mIdx < measures.length; mIdx++) {
      const m = measures[mIdx];
      const barStartBeat = mIdx * beatsPerBar;

      // Schedule metronome clicks
      if (playMetronome) {
        for (let b = 0; b < beatsPerBar; b++) {
          scheduleClick(ctx, baseTime + (barStartBeat + b) * secPerBeat, b === 0);
        }
      }

      // Schedule chord guide tones + bass root
      (m.chords || []).forEach((c, cIdx) => {
        const startSec = baseTime + (barStartBeat + c.beatOffset) * secPerBeat;
        const durSec = Math.max(0.15, (c.durationBeats || beatsPerBar) * secPerBeat);

        if (playGuideTones) {
          const f1 = pitchToFreq(c.voice1, 4);
          const f2 = pitchToFreq(c.voice2, 4);
          if (f1) scheduleTone(ctx, f1, startSec, durSec, 0.12, 'triangle');
          if (f2) scheduleTone(ctx, f2, startSec, durSec, 0.11, 'sine');
        }
        if (playBass) {
          const rootName = extractRootFromSymbol(c.symbol);
          const fBass = pitchToFreq(rootName, 2);
          if (fBass) scheduleTone(ctx, fBass, startSec, durSec, 0.16, 'triangle');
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
