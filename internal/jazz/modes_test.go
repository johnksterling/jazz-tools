package jazz

import (
	"os"
	"os/exec"
	"path/filepath"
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

	if !strings.Contains(lyStr, "\"Lyd (Db Major)\"") || !strings.Contains(lyStr, "Mode (Parent Scale)") {
		t.Errorf("expected LilyPond output with ShowModes=true to contain parent-scale mode tags and overview column")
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

func TestRomanNumeralsAndParentScaleGrouping(t *testing.T) {
	// Dm7 | G7 | Cmaj7 in C Major -> ii-7, V7, IΔ7, and all share C Major parent scale (only 1 parent-scale tag!)
	dm7, _ := ParseChord("Dm7")
	g7, _ := ParseChord("G7")
	cmaj7, _ := ParseChord("Cmaj7")
	tune := &Tune{
		Title:         "ii-V-I Roman Test",
		Key:           "C",
		TimeSignature: [2]int{4, 4},
		Measures: []TimedMeasure{
			{Number: 1, TimeBeats: 4, Chords: []TimedChord{{Chord: dm7, MeasureNumber: 1, BeatOffset: 0, DurationBeats: 4}}},
			{Number: 2, TimeBeats: 4, Chords: []TimedChord{{Chord: g7, MeasureNumber: 2, BeatOffset: 0, DurationBeats: 4}}},
			{Number: 3, TimeBeats: 4, Chords: []TimedChord{{Chord: cmaj7, MeasureNumber: 3, BeatOffset: 0, DurationBeats: 4}}},
		},
	}

	AnalyzeChordModes(tune)
	if got := tune.Measures[0].Chords[0].RomanNumeral; got != "ii-7" {
		t.Errorf("Dm7 RomanNumeral = %q, want ii-7", got)
	}
	if got := tune.Measures[1].Chords[0].RomanNumeral; got != "V7" {
		t.Errorf("G7 RomanNumeral = %q, want V7", got)
	}
	if got := tune.Measures[2].Chords[0].RomanNumeral; got != "IΔ7" {
		t.Errorf("Cmaj7 RomanNumeral = %q, want IΔ7", got)
	}

	cfg := DefaultAnnotationConfig()
	cfg.ShowModes = true
	cfg.ShowRoman = true
	lyStr, err := GenerateLilyPondScoreWithAnnotationConfig(tune, 0, cfg)
	if err != nil {
		t.Fatalf("GenerateLilyPondScoreWithAnnotationConfig failed: %v", err)
	}
	// C Major should only be tagged once (on bar 1 Dm7), not repeated on G7 or Cmaj7
	if count := strings.Count(lyStr, "C Major"); count != 1 {
		t.Errorf("expected parent scale 'C Major' to be tagged once across diatonic ii-V-I, got %d", count)
	}
	if !strings.Contains(lyStr, "V7") || !strings.Contains(lyStr, "IΔ7") {
		t.Errorf("expected Roman numerals V7 and IΔ7 in LilyPond output")
	}
}
