package jazz

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestTransposeTune_BbAndEb(t *testing.T) {
	if ParseTransposeParam("bb") != 2 {
		t.Errorf("expected bb -> 2")
	}
	if ParseTransposeParam("eb") != 9 {
		t.Errorf("expected eb -> 9")
	}

	tune, err := LoadTune("Autumn Leaves")
	if err != nil {
		t.Fatalf("failed to load Autumn Leaves: %v", err)
	}
	origChord0 := tune.Measures[1].Chords[0].Chord.Root.Name()
	origOctave := 0
	for _, n := range tune.Measures[0].Melody {
		if !n.IsRest && n.Pitch != nil {
			origOctave = n.Octave
			break
		}
	}

	// Transpose +2 (Bb instrument)
	TransposeTune(tune, 2)
	newChord0 := tune.Measures[1].Chords[0].Chord.Root.Name()
	if semitoneDistance(origChord0, newChord0) != 2 {
		t.Errorf("expected chord 0 transposed by +2 semitones: %s -> %s", origChord0, newChord0)
	}
	if origOctave > 0 {
		for _, n := range tune.Measures[0].Melody {
			if !n.IsRest && n.Pitch != nil {
				if n.Octave < origOctave {
					t.Errorf("unexpected octave drop on +2 transpose")
				}
				break
			}
		}
	}
}

func TestAnnotateMelodyDegrees_AndLilyPond(t *testing.T) {
	cmaj7, _ := ParseChord("Cmaj7")
	d4, _ := ParsePitch("D4")   // 9
	fs4, _ := ParsePitch("F#4") // #11
	a4, _ := ParsePitch("A4")   // 13

	tune := &Tune{
		Title:         "Melody Degrees Test",
		Key:           "C",
		TimeSignature: [2]int{4, 4},
		Measures: []TimedMeasure{
			{
				Number:    1,
				TimeBeats: 4,
				Chords:    []TimedChord{{Chord: cmaj7, MeasureNumber: 1, BeatOffset: 0, DurationBeats: 4}},
				Melody: []MelodyNote{
					{Pitch: &d4, Octave: 4, BeatOffset: 0, DurationBeats: 1},
					{Pitch: &fs4, Octave: 4, BeatOffset: 1, DurationBeats: 1},
					{Pitch: &a4, Octave: 4, BeatOffset: 2, DurationBeats: 2},
				},
			},
		},
	}

	AnalyzeChordModes(tune)
	if got := tune.Measures[0].Melody[0].ChordDegree; got != "9" {
		t.Errorf("D4 over Cmaj7 degree = %q, want 9", got)
	}
	if got := tune.Measures[0].Melody[1].ChordDegree; got != "#11" {
		t.Errorf("F#4 over Cmaj7 degree = %q, want #11", got)
	}
	if got := tune.Measures[0].Melody[2].ChordDegree; got != "13" {
		t.Errorf("A4 over Cmaj7 degree = %q, want 13", got)
	}

	cfg := DefaultAnnotationConfig()
	cfg.ShowMelodyDegrees = true
	lyStr, err := GenerateLilyPondScoreWithAnnotationConfig(tune, 0, cfg)
	if err != nil {
		t.Fatalf("GenerateLilyPondScoreWithAnnotationConfig failed: %v", err)
	}
	if !strings.Contains(lyStr, "\"#11\"") || !strings.Contains(lyStr, "\"13\"") {
		t.Errorf("expected melody degrees in LilyPond output")
	}

	if _, err := exec.LookPath("lilypond"); err == nil {
		tmpDir := t.TempDir()
		lyPath := filepath.Join(tmpDir, "deg.ly")
		if err := os.WriteFile(lyPath, []byte(lyStr), 0644); err != nil {
			t.Fatalf("write .ly: %v", err)
		}
		if err := CompileLilyPondToPDF(lyPath, tmpDir); err != nil {
			t.Fatalf("LilyPond compile with melody degrees failed: %v", err)
		}
	}
}
