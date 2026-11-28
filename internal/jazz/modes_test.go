package jazz

import (
	"os/exec"
	"path/filepath"
	"os"
	"strings"
	"testing"
)

func TestAnalyzeChordModes_Beatrice(t *testing.T) {
	tune, err := LoadTune("Beatrice")
	if err != nil {
		t.Fatalf("failed to load Beatrice: %v", err)
	}
	AnalyzeChordModes(tune)

	// Bar 1: F^7 -> Ionian (F Major)
	if c := tune.Measures[0].Chords[0]; c.ModeShort != "Ion" || c.ParentScale != "F Major" {
		t.Errorf("Beatrice bar 1 (F^7): got %q (%q), want Ion (F Major)", c.ModeShort, c.ParentScale)
	}
	// Bar 2: Gb^7#11 -> Lydian (#4) (Db Major)
	if c := tune.Measures[1].Chords[0]; c.ModeShort != "Lyd" || c.ParentScale != "Db Major" {
		t.Errorf("Beatrice bar 2 (Gb^7#11): got %q (%q), want Lyd (Db Major)", c.ModeShort, c.ParentScale)
	}
	// Bar 11: Eh7 A7b9 -> Locrian + Phrygian Dom. (HM5)
	if c := tune.Measures[10].Chords[0]; c.ModeShort != "Loc" {
		t.Errorf("Beatrice bar 11 (Eh7): got %q, want Loc", c.ModeShort)
	}
	if c := tune.Measures[10].Chords[1]; c.ModeShort != "HM5" {
		t.Errorf("Beatrice bar 11 (A7b9): got %q, want HM5", c.ModeShort)
	}
}

func TestAnalyzeChordModes_Invitation(t *testing.T) {
	tune, err := LoadTune("Invitation")
	if err != nil {
		t.Fatalf("failed to load Invitation: %v", err)
	}
	AnalyzeChordModes(tune)

	// Bar 15: Db7#11 -> Lydian Dom. (Ab Mel. Min.)
	if c := tune.Measures[14].Chords[0]; c.ModeShort != "Lydb7" || c.ParentScale != "Ab Mel. Min." {
		t.Errorf("Invitation bar 15 (Db7#11): got %q (%q), want Lydb7 (Ab Mel. Min.)", c.ModeShort, c.ParentScale)
	}
	// Bar 18: F#7 -> F#7alt
	if c := tune.Measures[17].Chords[1]; c.ModeShort != "Alt" || c.ParentScale != "G Mel. Min." {
		t.Errorf("Invitation bar 18 (F#7alt): got %q (%q), want Alt (G Mel. Min.)", c.ModeShort, c.ParentScale)
	}
}

func TestAnalyzeChordModes_MinorMajor7(t *testing.T) {
	mm, _ := ParseChord("Eb-^7")
	tune := &Tune{
		Title:         "MinorMajor7 Test",
		Key:           "Eb minor",
		TimeSignature: [2]int{4, 4},
		Measures: []TimedMeasure{
			{Number: 1, TimeBeats: 4, Chords: []TimedChord{{Chord: mm, MeasureNumber: 1, BeatOffset: 0, DurationBeats: 4}}},
		},
	}
	AnalyzeChordModes(tune)
	if c := tune.Measures[0].Chords[0]; c.ModeShort != "MM" || c.ParentScale != "Eb Mel. Min." {
		t.Errorf("Eb-^7: got %q (%q), want MM (Eb Mel. Min.)", c.ModeShort, c.ParentScale)
	}
}

func TestAnalyzeChordModes_MelodyInformed(t *testing.T) {
	// Synthetic measure with Gmaj7 and C#4 (#4) in melody -> Lydian (#4)
	maj7, _ := ParseChord("Gmaj7")
	cs4, _ := ParsePitch("C#4")
	tune := &Tune{
		Title:         "Melody Lydian Test",
		Key:           "G",
		TimeSignature: [2]int{4, 4},
		Measures: []TimedMeasure{
			{
				Number:    1,
				TimeBeats: 4,
				Chords:    []TimedChord{{Chord: maj7, MeasureNumber: 1, BeatOffset: 0, DurationBeats: 4}},
				Melody:    []MelodyNote{{Pitch: &cs4, Octave: 4, BeatOffset: 1, DurationBeats: 1}},
			},
		},
	}

	AnalyzeChordModes(tune)
	c := tune.Measures[0].Chords[0]
	if c.ModeShort != "Lyd" {
		t.Errorf("expected melody #4 over Gmaj7 to infer Lyd, got %q (%s)", c.ModeShort, c.Mode)
	}
}

func TestLilyPond_WithModesEnabled(t *testing.T) {
	tune, err := LoadTune("Beatrice")
	if err != nil {
		t.Fatalf("failed to load Beatrice: %v", err)
	}
	cfg := DefaultAnnotationConfig()
	cfg.ShowModes = true

	lyStr, err := GenerateLilyPondFullCompanion(tune, CompanionPDFOptions{
		AnnotationConfig:      cfg,
		IncludeAnalysisReport: true,
	})
	if err != nil {
		t.Fatalf("GenerateLilyPondFullCompanion failed: %v", err)
	}

	if !strings.Contains(lyStr, "\"Lyd\"") || !strings.Contains(lyStr, "Mode (Parent Scale)") {
		t.Errorf("expected LilyPond output with ShowModes=true to contain mode tags and overview column")
	}

	if _, err := exec.LookPath("lilypond"); err == nil {
		tmpDir := t.TempDir()
		lyPath := filepath.Join(tmpDir, "modes.ly")
		if err := os.WriteFile(lyPath, []byte(lyStr), 0644); err != nil {
			t.Fatalf("write .ly: %v", err)
		}
		if err := CompileLilyPondToPDF(lyPath, tmpDir); err != nil {
			t.Fatalf("LilyPond compile with modes failed: %v", err)
		}
	}
}
