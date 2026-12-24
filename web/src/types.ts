export interface SampleTune {
  id: string;
  title: string;
  composer: string;
  type: string;
}

export interface StandardTune {
  id: string;
  title: string;
  composer: string;
  style: string;
  key: string;
  url: string;
  hasMelody?: boolean;
  source?: string;
}

export interface JourneySpan {
  center: string;
  parentKey?: string;
  mode?: string;
  startBar: number;
  endBar: number;
  colorHex: string;
}

export interface MelodyNoteDTO {
  pitch: string;
  durationBeats: number;
  beatOffset: number;
  isRest: boolean;
  lyric?: string;
  chordDegree?: string;
}

export interface ChordDTO {
  symbol: string;
  beatOffset: number;
  durationBeats: number;
  voice1: string;
  voice2: string;
  tonalCenter: string;
  colorHex: string;
  mode?: string;
  modeShort?: string;
  parentScale?: string;
  romanNumeral?: string;
}

export interface MeasureDTO {
  number: number;
  section?: string;
  chords?: ChordDTO[];
  melody?: MelodyNoteDTO[];
}

export interface HarmonicDevice {
  Type: string;
  Label: string;
  StartMeasure: number;
  StartBeat: number;
  EndMeasure: number;
  EndBeat: number;
  Resolves: boolean;
  TargetKey: string;
  LilyPondColor: string;
  IsDashed: boolean;
}

export interface AnalyzeResponse {
  title: string;
  composer: string;
  key: string;
  form?: string;
  timeSignature: [number, number];
  measureCount: number;
  harmonicJourney: string;
  journeySpans: JourneySpan[];
  measures: MeasureDTO[];
  devices: HarmonicDevice[];
  hasMelody?: boolean;
  melodyNotesCount?: number;
  data?: string;
}
