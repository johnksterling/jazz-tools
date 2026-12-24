# jazz-tools

Command-line utility and jazz music theory engine to analyze jazz standards, track tonal centers and harmonic cadences, import lead sheets from **MusicXML**, **iReal Pro**, or **scanned PDFs and photos**, and generate voice-led **Guide Tone (3rd & 7th) Companion Sheets** for combo rehearsal, soloing practice, and study.

---

## Features

- **Tonal Center, Form & Harmonic Journey Analysis**:
  - Automatically identifies local tonal centers, key modulations, and iReal Pro form sections (`[A]`, `[B]`, `[C]`, boxed rehearsal marks).
  - **Chord-Scale Mode & Roman Numeral Inference**: 3-tier mode inference (explicit `#11`/`alt`/`b9` extensions $\rightarrow$ melody-informed overrides $\rightarrow$ tonal-center function) plus Roman numeral labels (`ii-7`, `V7`, `IΔ7`, `iiø7`, `#iv°7`).
  - **Parent-Scale Mode Grouping**: Groups diatonic `ii–V–I` progressions under a single parent scale on the score, only printing a new tag when the parent scale changes.
  - **Curated High-Contrast Color Palette**: Uses distinct, high-variety colors for adjacent tonal centers to ensure clear legibility on both screen and printed sheet music.
- **Berklee-Style Harmonic Device Annotations**:
  - **$\text{ii-V-I}$ / $\text{ii}^\varnothing\text{-V-i}$ Brackets & Arrows**: Solid overhead brackets spanning $\text{ii-V}$ pairs with an arrow pointing to the target resolution chord.
  - **Turnarounds & Cadential Hooks (`┐`)**: Recognizes 4-chord `I - vi - ii - V` / `iii - vi - ii - V` turnarounds and unresolved phrase-end `ii-V` hooks.
  - **Tritone Substitutions & Passing Diminished**: Dashed brackets for $\text{ii-subV}$, isolated $\text{subV}$, and `#iv°7` / `vii°7` passing diminished chords.
  - **Secondary Dominants**: Brackets and resolution arrows labeled relative to the home tonic ($\text{V/vi}$, $\text{V/ii}$, $\text{V/V}$, $\text{V/iv}$, etc.).
  - **Phrygian Chromatic Neighbors & Modal Interchange**: Automatically recognizes $\flat\text{II}\Delta$ Phrygian neighbor chords and subdominant minor / modal interchange chords ($\text{iv}-7$, $\flat\text{VI}\Delta$, $\flat\text{VII}\Delta$).
  - **Multi-Measure Dominant Spanning**: Brackets expand across consecutive identical chords.
- **Visual Lead Sheet Transcription (Scanned PDFs & Photos)**:
  - Transcribe scanned PDF charts or photos from your phone or Real Book directly into structured music data.
  - Powered by **Google Gemini Vision LLM** (`gemini-2.5-flash` or `gemini-2.5-pro`) to extract measure numbers, chord symbols, beats, and key signatures.
  - Flexible authentication with zero external dependencies: supports **Google Application Default Credentials (ADC)** (`gcloud auth application-default login`), OAuth bearer tokens (`ya29...`), and browser-saved **BYOK** Google AI Studio keys (`AIzaSy...`).
- **Full Companion PDF Packet (`--full`)**:
  - Generates a multi-page PDF with the clean single-page Berklee-style score on Page 1 and a separate **Harmonic Overview** section on Page 2+ (LLM or deterministic narrative summary, modulation trajectory, Berklee devices, and engraved measure-by-measure table).
- **Horn / Key Transposition & Melody Degrees**:
  - Transpose any tune to **Concert (C)**, **B♭ Horn (+2)**, **E♭ Horn (+9)**, or any chromatic offset (`+1..+11` semitones).
  - Annotate melody notes with their interval degree against the active chord (`R`, `9`, `#11`, `13`, `b7`, etc.).
- **MobileSheets `.msf` Setlist Batch Processing (`jazz-tools batch`)**:
  - Extracts all embedded charts from a MobileSheets `.msf` setlist, matches against the 1,400 built-in standards (or transcribes via Gemini Vision), and exports a `.zip` bundle with companion PDFs + `00_mobilesheets_import.csv` for one-step batch import back into MobileSheets.
- **Voice-Led Guide Tone Companion Generator**:
  - Voices the **3rd and 7th** of every chord on the treble staff for the exact duration of each chord hold.
  - Connects two independent polyphonic voices (Voice 1 upper stems up, Voice 2 lower stems down) via minimal motion for smooth, stepwise voice leading.
- **Multi-Format Ingestion**:
  - **MobileSheets Setlists**: `.msf` binary setlist bundles.
  - **Visual Lead Sheets**: Scanned PDFs, PNG, JPEG, WebP.
  - **MusicXML**: Parses lead sheets from iReal Pro, MuseScore, Sibelius, or Finale.
  - **iReal Pro**: Directly imports from `irealb://` links, exported `.html` playlists, or forum chord charts.
  - **Built-in 1,400 Standards Library**: Instant search and analysis of over 1,400 jazz standards.

---

## Examples & Walkthrough

### 1. Terminal Harmonic Analysis (`jazz-tools analyze`)

Analyze any MusicXML file, iReal Pro URL, or search directly by song title from the built-in catalog of **1,400 Jazz Standards**:

```bash
# Direct title lookup from built-in 1,400 standards library:
jazz-tools analyze "Autumn Leaves"
jazz-tools analyze "Giant Steps"

# Or analyze a local file or iReal URL:
jazz-tools analyze Blue_Bossa.musicxml
```

**Output snippet:**
```text
=============================================================================================
Tune: Blue Bossa by Dorham Kenny
Key: C minor | Time Signature: 4/4 | Measures: 16
---------------------------------------------------------------------------------------------
Measure | Beat | Chord         | Hold (beats) | Voice 1 (3/7) | Voice 2 (3/7) | Tonal Center
--------+------+---------------+--------------+---------------+---------------+-------------
     1  |  1.0 | Cm7           |          4.0 | Bb4           | Eb4           | C min      
     2  |  1.0 | Cm7           |          4.0 | Bb4           | Eb4           | C min      
     3  |  1.0 | Fm7           |          4.0 | Ab4           | Eb4           | C min      
     4  |  1.0 | Fm7           |          4.0 | Ab4           | Eb4           | C min      
     5  |  1.0 | Dø            |          4.0 | F4            | C4            | C min      
     6  |  1.0 | G7b9          |          4.0 | F4            | B3            | C min      
     7  |  1.0 | Cm7           |          4.0 | Eb4           | Bb3           | C min      
     8  |  1.0 | Cm7           |          4.0 | Eb4           | Bb3           | C min      
     9  |  1.0 | Ebm7          |          4.0 | Gb4           | Db4           | Db         
    10  |  1.0 | Ab7           |          4.0 | Gb4           | C4            | Db         
    11  |  1.0 | Db^7          |          4.0 | F4            | C4            | Db         
    12  |  1.0 | Db^7          |          4.0 | F4            | C4            | Db         
    13  |  1.0 | Dø            |          4.0 | F4            | C4            | C min      
    14  |  1.0 | G7b9          |          4.0 | F4            | B3            | C min      
    15  |  1.0 | Cm7           |          4.0 | Eb4           | Bb3           | C min      
    16  |  1.0 | Dø            |          2.0 | F4            | C4            | C min      
    16  |  3.0 | G7b9          |          2.0 | F4            | B3            | C min      
---------------------------------------------------------------------------------------------
Harmonic Journey:
  [ C min ] (bars 1-8) ➔ [ Db ] (bars 9-12) ➔ [ C min ] (bars 13-16)
=============================================================================================
```

---

### 2. Print-Ready Companion Sheets (`jazz-tools companion`)

Generate an annotated companion sheet complete with voice-led guide tones, tonal key badges, and Berklee brackets:

```bash
# Generate both MusicXML and publication-ready LilyPond PDF:
jazz-tools companion Blue_Bossa.musicxml --pdf

# Include tonal center key badges:
jazz-tools companion Autumn_Leaves.musicxml --pdf --keys

# Generate directly from an iReal Pro URL or playlist:
jazz-tools companion "irealb://..." --pdf
jazz-tools companion "MySetlist.html" --pdf
```

#### Example Output: *Blue Bossa*
- **Bars 3–4**: Subdominant minor label over $\text{Fm}^7$.
- **Bars 5–7**: Minor $\text{ii}^\varnothing\text{-V}$ bracket over $\text{D}^\varnothing \rightarrow \text{G}^7$ with arrow pointing to $\text{Cm}^7$.
- **Bars 9–11**: Major $\text{ii-V}$ bracket in $\text{D}\flat$ resolving to $\text{D}\flat^{\Delta 7}$, annotated with $\flat\text{II}\Delta$ Phrygian modal chord.
- **Bar 16**: Cadential turnaround hook (`┐`) over unresolved $\text{D}^\varnothing \rightarrow \text{G}^7$.

<p align="center">
  <img src="assets/blue_bossa_companion.png" alt="Blue Bossa Companion Sheet" width="700">
</p>

#### Example Output: *Autumn Leaves*
- **Bars 1–3**: Major $\text{ii-V-I}$ bracket in $\text{G}$.
- **Bars 5–7**: Minor $\text{ii}^\varnothing\text{-V-i}$ bracket in $\text{E minor}$.
- **Bars 10–11**: Secondary dominant $\text{V/vi}$ resolving to $\text{Em}$.
- **Tonal Center Badges**: Distinct high-contrast colors indicating modulations to $\text{G}$, $\text{E min}$, $\text{D min}$, and $\text{C}$.

<p align="center">
  <img src="assets/autumn_leaves_companion.png" alt="Autumn Leaves Companion Sheet" width="700">
</p>

---

### 3. Visual Lead Sheet Transcription (`jazz-tools transcribe`)

Transcribe scanned PDFs or smartphone photos of lead sheets directly into MusicXML and companion scores:

```bash
# Transcribe an image or scanned PDF into MusicXML and PDF:
jazz-tools transcribe chart.png --pdf -o my_chart.musicxml

# Directly passing an image or PDF auto-detects visual transcription mode:
jazz-tools chart.pdf
```

#### Authentication Options:
- **Application Default Credentials (ADC)** *(Recommended)*: If you use the Google Cloud CLI, run `gcloud auth application-default login` or set `export GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`. `jazz-tools` automatically handles token refreshes without requiring any API key.
- **Direct OAuth Token**: Pass an access token (`ya29...`) via `--api-key` or paste it directly in the web UI.
- **Google AI Studio Key**: Get a free API key at [Google AI Studio](https://aistudio.google.com/app/apikey) and provide it via `--api-key` or `export GEMINI_API_KEY=AIzaSy...`.

<p align="center">
  <img src="assets/web_ui_vision_upload.png" alt="Visual Lead Sheet Dropzone with Gemini Vision AI" width="750">
</p>

---

### 4. MobileSheets `.msf` Batch Setlist Export (`jazz-tools batch`)

Extract an entire MobileSheets `.msf` setlist, generate companion PDFs in parallel, and package them with `00_mobilesheets_import.csv` for one-step batch import back into MobileSheets:

```bash
# Generate full companion PDFs + CSV bundle as a .zip:
jazz-tools batch "12 3 2026.msf" --zip 12_3_2026_companion.zip --full

# Or write directly to a folder and force Gemini Vision transcription on all embedded PDFs:
jazz-tools batch "12 3 2026.msf" -o ./companion_setlist --transcribe --api-key AIzaSy...
```

---

### 5. Interactive Web Interface (`jazz-tools serve`)

Launch the built-in web interface and REST API server:

```bash
jazz-tools serve --port 8080
```

Open [http://localhost:8080](http://localhost:8080) in your browser:

- **Instant Search across 1,400 Jazz Standards**: Search by song title or composer (e.g. *Giant Steps*, *Autumn Leaves*, *Bill Evans*) with real-time autocompletion and one-click loading.
- **Visual Chart & MobileSheets `.msf` Upload**: Drag and drop any PDF, photo, MusicXML, iReal, or `.msf` setlist bundle (async background processing with live progress).
- **BYOK Gemini API Key**: Save your own Google AI Studio key in browser `localStorage` from the header (`Set Gemini Key`) or prompt modal—zero server-side key exposure.
- **Score Controls & Transposition**: Toggle **Modes on Score**, **Roman Numerals**, and **Melody Degrees**, transpose between **Concert (C)**, **B♭ Horn (+2)**, **E♭ Horn (+9)**, or any chromatic interval, and download **LilyPond PDF** or **Full Companion PDF**.
- **Harmonic Modulation Trajectory & Devices**: Visual timeline of key changes, form sections, Berklee devices, and measure-by-measure guide tones, Roman numerals, and modes.

<p align="center">
  <img src="assets/web_ui_preview.png" alt="Interactive Web Interface Preview" width="750">
</p>

---

### 6. Annotation Controls & Options

Fine-tune annotations, transposition, and PDF output according to your rehearsal or pedagogical needs:

```bash
# Default: Berklee harmonic devices (ii-V brackets & arrows) enabled:
jazz-tools companion Autumn_Leaves.musicxml --pdf

# Full Companion PDF (Score on Page 1 + Harmonic Overview & narrative on Page 2+):
jazz-tools companion Autumn_Leaves.musicxml --pdf --full

# Include parent-scale mode tags, Roman numerals, and melody chord-degrees:
jazz-tools companion Autumn_Leaves.musicxml --pdf --modes --roman --melody-degrees

# Transpose for Bb tenor/trumpet (+2) or Eb alto/bari (+9):
jazz-tools companion "Autumn Leaves" --pdf --transpose bb

# Include tonal center key badges or disable all annotations:
jazz-tools companion Autumn_Leaves.musicxml --pdf --keys
jazz-tools companion Autumn_Leaves.musicxml --pdf --annotations none

# Manually override measures per system (e.g. 4 bars per line):
jazz-tools companion Autumn_Leaves.musicxml --pdf --bars 4
```

---

## Installation & Requirements

Ensure you have [Go](https://go.dev) (1.21+) installed.

To compile PDFs directly, install [LilyPond](https://lilypond.org):
```bash
# macOS (Homebrew)
brew install lilypond

# Ubuntu / Debian
sudo apt-get install lilypond
```

Build the self-contained binary (includes the embedded web interface):
```bash
go build -o jazz-tools ./cmd/jazz-tools
```

---

## Running Tests

Run the full test suite covering pitch class math, chord qualities, voice leading, MusicXML read/write, harmonic device detection, ADC token resolution, and iReal Pro deobfuscation:

```bash
go test -v ./...
```
