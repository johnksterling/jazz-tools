package jazz

import (
	"fmt"
	"strconv"
	"strings"
)

// ParseTransposeParam converts a CLI/API transpose string ("concert", "bb", "eb", "+2", "-3", etc.)
// into chromatic semitones for written pitch.
func ParseTransposeParam(raw string) int {
	s := strings.ToLower(strings.TrimSpace(raw))
	switch s {
	case "", "0", "c", "concert":
		return 0
	case "bb", "b-flat", "tenor", "trumpet", "clarinet", "soprano":
		return 2
	case "eb", "e-flat", "alto", "bari", "baritone":
		return 9
	}
	if n, err := strconv.Atoi(s); err == nil {
		return n
	}
	return 0
}

// transposePitchInterval returns the diatonic (degDelta, semiDelta) pair for a given chromatic shift
// using standard flat-oriented jazz spelling.
func transposeStepForSemitones(semi int) (int, int) {
	norm := ((semi % 12) + 12) % 12
	// Prefer clean jazz intervals (M2, m3, M3, P4, #4/b5, P5, m6, M6, m7, M7)
	degMap := [12]int{0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6}
	return degMap[norm], norm
}

func transposePitchWithOctave(p Pitch, octave int, semitones int) (Pitch, int) {
	if semitones == 0 {
		return p, octave
	}
	oldMIDI := (octave+1)*12 + p.Semitone()
	newMIDI := oldMIDI + semitones
	newOctave := newMIDI/12 - 1

	degDelta, semiDelta := transposeStepForSemitones(semitones)
	np := p.AddInterval(degDelta, semiDelta)
	// Normalize double-sharps / double-flats to clean jazz spellings
	if np.Alter > 1 || np.Alter < -1 {
		pc := ((np.Semitone() % 12) + 12) % 12
		cleanName := pitchClassToName(pc)
		if parsed, err := ParsePitch(cleanName); err == nil {
			np = parsed
		}
	}
	return np, newOctave
}

// TransposeTune transposes a Tune's key, chords, and melody by the given number of semitones
// (e.g. +2 for Bb instruments, +9 for Eb instruments) and refreshes analysis.
func TransposeTune(tune *Tune, semitones int) {
	if tune == nil || semitones == 0 {
		return
	}

	homeRoot, homeMode := extractHomeKey(tune)
	if rootPitch, err := ParsePitch(homeRoot); err == nil {
		newRoot, _ := transposePitchWithOctave(rootPitch, 4, semitones)
		if homeMode == "minor" {
			tune.Key = newRoot.Name() + " minor"
		} else {
			tune.Key = newRoot.Name()
		}
	}

	newFifths, newMode := KeyToFifths(tune.Key)

	for mIdx := range tune.Measures {
		m := &tune.Measures[mIdx]
		m.KeyFifths = newFifths
		if newMode != "" {
			m.KeyMode = newMode
		}

		for cIdx := range m.Chords {
			tc := &m.Chords[cIdx]
			newRoot, _ := transposePitchWithOctave(tc.Chord.Root, 4, semitones)
			tc.Chord.Root = newRoot
			if tc.Chord.Bass != nil {
				nb, _ := transposePitchWithOctave(*tc.Chord.Bass, 3, semitones)
				tc.Chord.Bass = &nb
			}
			// Refresh symbol with new root so Chord.String() and Chord.Symbol match
			tc.Chord.Symbol = formatTransposedSymbol(tc.Chord)
			tc.TonalCenter = ""
			tc.TonalCenterColor = ""
			tc.TonalCenterHex = ""
			tc.Mode = ""
			tc.ModeShort = ""
			tc.ParentScale = ""
			tc.RomanNumeral = ""
		}

		for nIdx := range m.Melody {
			n := &m.Melody[nIdx]
			if n.IsRest || n.Pitch == nil {
				continue
			}
			oct := n.Octave
			if oct == 0 {
				oct = 4
			}
			np, newOct := transposePitchWithOctave(*n.Pitch, oct, semitones)
			n.Pitch = &np
			n.Octave = newOct
		}
	}

	allChords := tune.AllChords()
	if len(allChords) > 0 {
		pairs, err := VoiceLeadChords(allChords)
		if err == nil {
			pairIdx := 0
			for mIdx := range tune.Measures {
				for cIdx := range tune.Measures[mIdx].Chords {
					if pairIdx < len(pairs) {
						tune.Measures[mIdx].Chords[cIdx].GuideTones = &pairs[pairIdx]
						pairIdx++
					}
				}
			}
		}
	}
	AnalyzeChordModes(tune)
}

func formatTransposedSymbol(c Chord) string {
	// Replace leading root pitch in c.Symbol if present, otherwise use c.String()
	base := c.Root.Name()
	sym := strings.TrimSpace(c.Symbol)
	if sym == "" {
		return c.String()
	}
	// Strip old root letter + optional accidental
	restIdx := 1
	if len(sym) > 1 && (sym[1] == 'b' || sym[1] == '#') {
		restIdx = 2
	}
	rest := sym[restIdx:]
	if slashIdx := strings.Index(rest, "/"); slashIdx != -1 && c.Bass != nil {
		rest = rest[:slashIdx] + "/" + c.Bass.Name()
	}
	return fmt.Sprintf("%s%s", base, rest)
}
