package jazz

import (
	"strings"
)

// AnalyzeChordModes populates Mode, ModeShort, and ParentScale on every TimedChord
// using a 3-tier priority: (1) explicit chord extensions, (2) melody-informed overrides,
// and (3) diatonic/modal function within the chord's active tonal center.
func AnalyzeChordModes(tune *Tune) {
	if tune == nil || len(tune.Measures) == 0 {
		return
	}
	AnalyzeTonalCenters(tune)

	for mIdx := range tune.Measures {
		m := &tune.Measures[mIdx]
		for cIdx := range m.Chords {
			tc := &m.Chords[cIdx]
			mode, short, parent := inferChordMode(*tc, m.Melody)
			tc.Mode = mode
			tc.ModeShort = short
			tc.ParentScale = parent
			tc.RomanNumeral = inferRomanNumeral(*tc)
		}
	}

	AnnotateMelodyDegrees(tune)
}

// AnnotateMelodyDegrees labels each non-rest melody note with its interval degree
// relative to the active chord (e.g., "R", "b9", "9", "b3", "3", "11", "#11", "5", "b13", "13", "b7", "7").
func AnnotateMelodyDegrees(tune *Tune) {
	if tune == nil {
		return
	}
	var lastChord *TimedChord
	for mIdx := range tune.Measures {
		m := &tune.Measures[mIdx]
		for nIdx := range m.Melody {
			n := &m.Melody[nIdx]
			if n.IsRest || n.Pitch == nil {
				n.ChordDegree = ""
				continue
			}
			active := lastChord
			for cIdx := range m.Chords {
				c := &m.Chords[cIdx]
				if c.BeatOffset <= n.BeatOffset+0.05 {
					active = c
				}
			}
			if active == nil && len(m.Chords) > 0 {
				active = &m.Chords[0]
			}
			if active == nil {
				continue
			}
			lastChord = active
			d := semitoneDistance(active.Chord.Root.Name(), n.Pitch.Name())
			n.ChordDegree = chordDegreeLabel(d, active.Chord.Quality)
		}
	}
}

func chordDegreeLabel(semitones int, q ChordQuality) string {
	switch semitones % 12 {
	case 0:
		return "R"
	case 1:
		return "b9"
	case 2:
		return "9"
	case 3:
		if q == QualityDominant7 || q == QualityMajor7 || q == QualityMajor6 || q == QualityMajorTriad {
			return "#9"
		}
		return "b3"
	case 4:
		return "3"
	case 5:
		return "11"
	case 6:
		if q == QualityHalfDiminished || q == QualityDiminished7 {
			return "b5"
		}
		return "#11"
	case 7:
		return "5"
	case 8:
		return "b13"
	case 9:
		if q == QualityDiminished7 {
			return "bb7"
		}
		return "13"
	case 10:
		return "b7"
	case 11:
		return "7"
	}
	return ""
}

func inferRomanNumeral(tc TimedChord) string {
	c := tc.Chord
	root := c.Root.Name()
	tcName := strings.TrimSpace(tc.TonalCenter)
	tcRoot := root
	tcMode := "major"
	if tcName != "" {
		parts := strings.Fields(tcName)
		tcRoot = parts[0]
		if len(parts) > 1 && (strings.EqualFold(parts[1], "min") || strings.EqualFold(parts[1], "minor")) {
			tcMode = "minor"
		}
	}

	d := semitoneDistance(tcRoot, root)
	var deg string
	if tcMode == "minor" {
		switch d {
		case 0:
			deg = "i"
		case 1:
			deg = "bII"
		case 2:
			deg = "ii"
		case 3:
			deg = "bIII"
		case 4:
			deg = "III"
		case 5:
			deg = "iv"
		case 6:
			deg = "#iv"
		case 7:
			deg = "v"
		case 8:
			deg = "bVI"
		case 9:
			deg = "vi"
		case 10:
			deg = "bVII"
		case 11:
			deg = "vii"
		}
	} else {
		switch d {
		case 0:
			deg = "I"
		case 1:
			deg = "bII"
		case 2:
			deg = "ii"
		case 3:
			deg = "bIII"
		case 4:
			deg = "iii"
		case 5:
			deg = "IV"
		case 6:
			deg = "#iv"
		case 7:
			deg = "V"
		case 8:
			deg = "bVI"
		case 9:
			deg = "vi"
		case 10:
			deg = "bVII"
		case 11:
			deg = "vii"
		}
	}

	switch c.Quality {
	case QualityMajor7:
		return upperRoman(deg) + "Δ7"
	case QualityMajor6:
		return upperRoman(deg) + "6"
	case QualityMajorTriad:
		return upperRoman(deg)
	case QualityDominant7:
		return upperRoman(deg) + "7"
	case QualityMinor7:
		return strings.ToLower(deg) + "-7"
	case QualityMinor6:
		return strings.ToLower(deg) + "-6"
	case QualityMinorMajor7:
		return strings.ToLower(deg) + "-Δ7"
	case QualityMinorTriad:
		return strings.ToLower(deg) + "-"
	case QualityHalfDiminished:
		return strings.ToLower(deg) + "ø7"
	case QualityDiminished7:
		return strings.ToLower(deg) + "°7"
	default:
		return deg
	}
}

func upperRoman(deg string) string {
	if strings.HasPrefix(deg, "b") || strings.HasPrefix(deg, "#") {
		return deg[:1] + strings.ToUpper(deg[1:])
	}
	return strings.ToUpper(deg)
}

func inferChordMode(tc TimedChord, melody []MelodyNote) (string, string, string) {
	c := tc.Chord
	root := c.Root.Name()
	rootPC := pitchNameToClass(root)
	sym := strings.ToLower(c.Symbol)

	// Collect melody pitch classes overlapping this chord
	melodyPCs := make(map[int]bool)
	if len(melody) > 0 {
		cStart := tc.BeatOffset
		cEnd := cStart + tc.DurationBeats
		for _, n := range melody {
			if n.IsRest || n.Pitch == nil {
				continue
			}
			nStart := n.BeatOffset
			nEnd := nStart + n.DurationBeats
			if n.DurationBeats <= 0 {
				nEnd = nStart + 1.0
			}
			if nStart < cEnd && nEnd > cStart {
				melodyPCs[n.Pitch.Semitone()] = true
			}
		}
	}

	// ---------------------------------------------------------
	// Tier 1: Explicit Chord Extensions
	// ---------------------------------------------------------
	switch c.Quality {
	case QualityMajor7:
		if strings.Contains(sym, "#11") || strings.Contains(sym, "#4") {
			parentRoot := pitchClassToName((rootPC + 7) % 12)
			return "Lydian (#4)", "Lyd", parentRoot + " Major"
		}
	case QualityDominant7:
		if strings.Contains(sym, "#11") {
			parentRoot := pitchClassToName((rootPC + 7) % 12)
			return "Lydian Dom. (#4/b7)", "Lydb7", parentRoot + " Mel. Min."
		}
		if strings.Contains(sym, "alt") || (strings.Contains(sym, "#9") && strings.Contains(sym, "b13")) {
			parentRoot := pitchClassToName((rootPC + 1) % 12)
			return "Altered", "Alt", parentRoot + " Mel. Min."
		}
		if strings.Contains(sym, "b9") || strings.Contains(sym, "b13") || strings.Contains(sym, "#5") {
			parentRoot := pitchClassToName((rootPC + 5) % 12)
			return "Phrygian Dom. (b9)", "HM5", parentRoot + " Harm. Min."
		}
	case QualityMinorMajor7:
		return "Melodic Minor", "MM", root + " Mel. Min."
	case QualityMinor6:
		parentRoot := pitchClassToName((rootPC + 10) % 12)
		return "Dorian (nat6)", "Dor", parentRoot + " Major"
	case QualityDiminished7:
		return "Whole-Half Dim.", "Dim", root + " Dim."
	}

	if c.Quality == QualityMinor7 && (strings.Contains(sym, "13") || strings.Contains(sym, "m6")) {
		parentRoot := pitchClassToName((rootPC + 10) % 12)
		return "Dorian (nat6)", "Dor", parentRoot + " Major"
	}

	// ---------------------------------------------------------
	// Tier 2: Melody-Informed Inference
	// ---------------------------------------------------------
	if len(melodyPCs) > 0 {
		switch c.Quality {
		case QualityMajor7, QualityMajorTriad, QualityMajor6:
			if melodyPCs[(rootPC+6)%12] {
				parentRoot := pitchClassToName((rootPC + 7) % 12)
				return "Lydian (#4)", "Lyd", parentRoot + " Major"
			}
		case QualityMinor7, QualityMinorTriad:
			if melodyPCs[(rootPC+11)%12] {
				return "Melodic Minor", "MM", root + " Mel. Min."
			}
			hasMaj6 := melodyPCs[(rootPC+9)%12]
			hasMin6 := melodyPCs[(rootPC+8)%12]
			hasMin2 := melodyPCs[(rootPC+1)%12]
			if hasMaj6 && !hasMin6 {
				parentRoot := pitchClassToName((rootPC + 10) % 12)
				return "Dorian (nat6)", "Dor", parentRoot + " Major"
			}
			if hasMin2 && hasMin6 {
				parentRoot := pitchClassToName((rootPC + 8) % 12)
				return "Phrygian (b2)", "Phr", parentRoot + " Major"
			}
			if hasMin6 {
				parentRoot := pitchClassToName((rootPC + 3) % 12)
				return "Aeolian (b6)", "Aeo", parentRoot + " Major"
			}
		case QualityDominant7:
			if melodyPCs[(rootPC+6)%12] && !melodyPCs[(rootPC+5)%12] {
				parentRoot := pitchClassToName((rootPC + 7) % 12)
				return "Lydian Dom. (#4/b7)", "Lydb7", parentRoot + " Mel. Min."
			}
			if melodyPCs[(rootPC+1)%12] || melodyPCs[(rootPC+8)%12] {
				parentRoot := pitchClassToName((rootPC + 5) % 12)
				return "Phrygian Dom. (b9)", "HM5", parentRoot + " Harm. Min."
			}
		case QualityHalfDiminished:
			if melodyPCs[(rootPC+2)%12] {
				parentRoot := pitchClassToName((rootPC + 3) % 12)
				return "Locrian nat2", "Loc2", parentRoot + " Mel. Min."
			}
		}
	}

	// ---------------------------------------------------------
	// Tier 3: Tonal-Center / Diatonic Function Fallback
	// ---------------------------------------------------------
	tcName := strings.TrimSpace(tc.TonalCenter)
	tcRoot := root
	tcMode := "major"
	if tcName != "" {
		parts := strings.Fields(tcName)
		tcRoot = parts[0]
		if len(parts) > 1 {
			if strings.EqualFold(parts[1], "min") || strings.EqualFold(parts[1], "minor") {
				tcMode = "minor"
			} else if strings.EqualFold(parts[1], "dorian") {
				tcMode = "dorian"
			}
		}
	}
	d := semitoneDistance(tcRoot, root)

	switch c.Quality {
	case QualityMajor7, QualityMajorTriad, QualityMajor6:
		if tcMode == "major" {
			switch d {
			case 5:
				return "Lydian (#4)", "Lyd", tcRoot + " Major"
			case 1, 8, 10:
				parentRoot := pitchClassToName((rootPC + 7) % 12)
				return "Lydian (#4)", "Lyd", parentRoot + " Major"
			default:
				return "Ionian", "Ion", tcRoot + " Major"
			}
		}
		if d == 1 || d == 8 {
			parentRoot := pitchClassToName((rootPC + 7) % 12)
			return "Lydian (#4)", "Lyd", parentRoot + " Major"
		}
		if d == 3 {
			return "Ionian", "Ion", root + " Major"
		}
		return "Ionian", "Ion", root + " Major"

	case QualityMinor7, QualityMinorTriad:
		if tcMode == "dorian" {
			parentRoot := pitchClassToName((pitchNameToClass(tcRoot) + 10) % 12)
			return "Dorian (nat6)", "Dor", parentRoot + " Major"
		}
		if tcMode == "minor" {
			switch d {
			case 5:
				return "Dorian (nat6)", "Dor", tcRoot + " Harm./Mel."
			case 7:
				return "Phrygian (b2)", "Phr", tcRoot + " Minor"
			default:
				return "Aeolian (b6)", "Aeo", tcRoot + " Minor"
			}
		}
		// Major tonal center
		switch d {
		case 2:
			return "Dorian (nat6)", "Dor", tcRoot + " Major"
		case 4:
			return "Phrygian (b2)", "Phr", tcRoot + " Major"
		case 9:
			return "Aeolian (b6)", "Aeo", tcRoot + " Major"
		case 5:
			parentRoot := pitchClassToName((rootPC + 10) % 12)
			return "Dorian (nat6)", "Dor", parentRoot + " Major"
		default:
			parentRoot := pitchClassToName((rootPC + 10) % 12)
			return "Dorian (nat6)", "Dor", parentRoot + " Major"
		}

	case QualityDominant7:
		if tcMode == "minor" && d == 7 {
			return "Phrygian Dom. (b9)", "HM5", tcRoot + " Harm. Min."
		}
		if d == 1 || d == 10 {
			parentRoot := pitchClassToName((rootPC + 7) % 12)
			return "Lydian Dom. (#4/b7)", "Lydb7", parentRoot + " Mel. Min."
		}
		parentRoot := pitchClassToName((rootPC + 5) % 12)
		return "Mixolydian", "Mix", parentRoot + " Major"

	case QualityHalfDiminished:
		parentRoot := pitchClassToName((rootPC + 1) % 12)
		if tcMode == "minor" && d == 2 {
			return "Locrian", "Loc", tcRoot + " Minor"
		}
		return "Locrian", "Loc", parentRoot + " Major"
	}

	return "Diatonic", "Dia", tcName
}
