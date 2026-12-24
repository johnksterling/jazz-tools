import React, { useState, useEffect } from 'react';
import { AnalyzeResponse, SampleTune, StandardTune } from './types';
import { HarmonicJourney } from './components/HarmonicJourney';
import { DevicesList } from './components/DevicesList';
import { ChordsTable } from './components/ChordsTable';
import { ScoreViewer } from './components/ScoreViewer';
import { GuideTonePlayer } from './components/GuideTonePlayer';
import { Music, FileText, Download, Play, Upload, RefreshCw, AlertCircle, Search, Camera, Sparkles, Key } from 'lucide-react';

const POPULAR_STANDARDS = [
  'Autumn Leaves',
  'Blue in Green',
  'Giant Steps',
  'Waltz for Debby',
  'Donna Lee',
  'A Night in Tunisia',
  'Take Five',
  'Jordu',
  'All The Things You Are',
  'Round Midnight',
];

export const App: React.FC = () => {
  const [samples, setSamples] = useState<SampleTune[]>([]);
  const [activeTab, setActiveTab] = useState<'search' | 'sample' | 'text' | 'upload'>('search');
  
  // Search tab state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<StandardTune[]>([]);
  const [selectedStandard, setSelectedStandard] = useState<StandardTune | null>(null);
  const [searching, setSearching] = useState<boolean>(false);

  // Other tabs state
  const [selectedSample, setSelectedSample] = useState<string>('waltz_for_debby');
  const [textContent, setTextContent] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('gemini_api_key') || '');
  const [visionModel, setVisionModel] = useState<string>('gemini-2.5-flash');
  const [showKeySettings, setShowKeySettings] = useState<boolean>(false);
  const [showKeyPromptModal, setShowKeyPromptModal] = useState<boolean>(false);
  const [pendingKeyInput, setPendingKeyInput] = useState<string>('');
  const [batchFullReport, setBatchFullReport] = useState<boolean>(true);
  const [batchForceVision, setBatchForceVision] = useState<boolean>(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [showModesOnScore, setShowModesOnScore] = useState<boolean>(false);
  const [showRomanOnScore, setShowRomanOnScore] = useState<boolean>(false);
  const [showMelodyDegrees, setShowMelodyDegrees] = useState<boolean>(false);
  const [transposeSemitones, setTransposeSemitones] = useState<string>('0');
  const [lastPayload, setLastPayload] = useState<{ sample?: string; content?: string; file?: File; standard?: string }>({ standard: 'Autumn Leaves' });
  const [activeBar, setActiveBar] = useState<number | null>(null);
  const [activeChordIdx, setActiveChordIdx] = useState<number | null>(null);

  // Results & status
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [scoreXml, setScoreXml] = useState<string | null>(null);
  const [svgPages, setSvgPages] = useState<string[] | null>(null);
  const [loadingSvg, setLoadingSvg] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  // Fetch samples and initial standard on mount
  useEffect(() => {
    fetch('/api/samples')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: SampleTune[]) => setSamples(data))
      .catch(() => {});

    // Initial default tune
    triggerAnalyze({ standard: 'Autumn Leaves' });
  }, []);

  // Debounced search for 1,400 standards
  useEffect(() => {
    if (!searchQuery.trim()) {
      fetch('/api/standards?limit=12')
        .then((res) => (res.ok ? res.json() : []))
        .then((data: StandardTune[]) => setSearchResults(Array.isArray(data) ? data : []))
        .catch(() => {});
      return;
    }

    setSearching(true);
    const timeout = setTimeout(() => {
      fetch(`/api/standards?q=${encodeURIComponent(searchQuery)}&limit=24`)
        .then((res) => (res.ok ? res.json() : []))
        .then((data: StandardTune[]) => {
          setSearchResults(Array.isArray(data) ? data : []);
          setSearching(false);
        })
        .catch(() => setSearching(false));
    }, 150);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const isMSFFile = (file: File | null): boolean => {
    if (!file) return false;
    return file.name.toLowerCase().endsWith('.msf');
  };

  const isVisualFile = (file: File | null): boolean => {
    if (!file) return false;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return (
      ['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext) ||
      file.type.startsWith('image/') ||
      file.type === 'application/pdf'
    );
  };

  const triggerAnalyze = async (payload: { sample?: string; content?: string; file?: File; standard?: string }, transposeOverride?: string) => {
    setLastPayload(payload);
    const activeTranspose = transposeOverride !== undefined ? transposeOverride : transposeSemitones;
    setLoading(true);
    setError(null);
    setSvgPages(null);

    try {
      let analyzeRes: Response;
      let companionRes: Response | null = null;

      if (payload.file) {
        const formData = new FormData();
        formData.append('file', payload.file);
        if (apiKey) formData.append('apiKey', apiKey);
        if (visionModel) formData.append('model', visionModel);
        if (activeTranspose !== '0') formData.append('transpose', activeTranspose);

        const isVisual = isVisualFile(payload.file);
        const endpoint = isVisual ? '/api/transcribe' : '/api/analyze';

        analyzeRes = await fetch(endpoint, {
          method: 'POST',
          body: formData,
        });

        if (!isVisual) {
          const compForm = new FormData();
          compForm.append('file', payload.file);
          if (activeTranspose !== '0') compForm.append('transpose', activeTranspose);
          companionRes = await fetch('/api/companion/xml', {
            method: 'POST',
            body: compForm,
          });
        }
      } else {
        const jsonBody = JSON.stringify({
          sample: payload.sample,
          content: payload.content,
          standard: payload.standard,
          transpose: activeTranspose !== '0' ? activeTranspose : undefined,
        });

        analyzeRes = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: jsonBody,
        });

        companionRes = await fetch('/api/companion/xml', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: jsonBody,
        });
      }

      if (!analyzeRes.ok) {
        const errText = await analyzeRes.text();
        throw new Error(errText || 'Failed to analyze tune');
      }

      const data: AnalyzeResponse = await analyzeRes.json();
      setAnalysis(data);

      let effectiveXml: string | null = null;
      if (companionRes && companionRes.ok) {
        effectiveXml = await companionRes.text();
      } else if (data.data) {
        effectiveXml = data.data;
      }
      setScoreXml(effectiveXml);

      // Fetch publication-grade LilyPond vector SVG asynchronously
      setLoadingSvg(true);
      (async () => {
        try {
          const svgParams = new URLSearchParams();
          if (showModesOnScore) svgParams.set('modes', '1');
          if (showRomanOnScore) svgParams.set('roman', '1');
          if (showMelodyDegrees) svgParams.set('melodyDegrees', '1');
          if (activeTranspose !== '0') svgParams.set('transpose', activeTranspose);
          const modesQuery = svgParams.toString() ? `?${svgParams.toString()}` : '';
          let svgRes: Response;
          if (effectiveXml) {
            svgRes = await fetch(`/api/companion/svg${modesQuery}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ content: effectiveXml }),
            });
          } else if (payload.file) {
            const svgForm = new FormData();
            svgForm.append('file', payload.file);
            if (apiKey) svgForm.append('apiKey', apiKey);
            if (visionModel) svgForm.append('model', visionModel);
            svgRes = await fetch(`/api/companion/svg${modesQuery}`, {
              method: 'POST',
              body: svgForm,
            });
          } else {
            const jsonBody = JSON.stringify({
              sample: payload.sample,
              content: payload.content,
              standard: payload.standard,
            });
            svgRes = await fetch(`/api/companion/svg${modesQuery}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: jsonBody,
            });
          }
          if (svgRes.ok) {
            const svgJson = await svgRes.json();
            setSvgPages(svgJson.pages || null);
          } else {
            setSvgPages(null);
          }
        } catch (e) {
          console.warn('LilyPond SVG fetch error:', e);
          setSvgPages(null);
        } finally {
          setLoadingSvg(false);
        }
      })();
    } catch (err: any) {
      setError(err.message || 'An error occurred during analysis');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectStandard = (standard: StandardTune) => {
    setSelectedStandard(standard);
    triggerAnalyze({ standard: standard.title });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'search') {
      if (searchResults.length > 0) {
        handleSelectStandard(searchResults[0]);
      } else if (searchQuery.trim()) {
        triggerAnalyze({ standard: searchQuery.trim() });
      }
    } else if (activeTab === 'sample') {
      triggerAnalyze({ sample: selectedSample });
    } else if (activeTab === 'text') {
      if (!textContent.trim()) {
        setError('Please enter an iReal Pro URL or MusicXML content.');
        return;
      }
      triggerAnalyze({ content: textContent.trim() });
    } else if (activeTab === 'upload') {
      if (!selectedFile) {
        setError('Please select a chart file (PDF, photo, .msf setlist, MusicXML, or iReal) to upload.');
        return;
      }
      if (isMSFFile(selectedFile)) {
        handleBatchMSF(selectedFile);
        return;
      }
      triggerAnalyze({ file: selectedFile });
    }
  };

  const handleBatchMSF = async (file: File) => {
    setLoading(true);
    setError(null);
    setBatchStatus('Uploading .msf setlist...');
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (batchFullReport) formData.append('full', 'true');
      if (batchForceVision) formData.append('transcribe', 'true');
      if (apiKey) formData.append('apiKey', apiKey);
      if (visionModel) formData.append('model', visionModel);

      const startRes = await fetch('/api/batch/msf/start', { method: 'POST', body: formData });
      if (!startRes.ok) {
        const errText = await startRes.text();
        throw new Error(errText || 'Failed to start batch processing .msf setlist');
      }

      const startData = await startRes.json();
      const jobId: string = startData.jobId;
      setBatchStatus(`Started "${startData.setlistName}" (${startData.total} songs)...`);

      while (true) {
        await new Promise((r) => setTimeout(r, 1000));
        const statusRes = await fetch(`/api/batch/status/${encodeURIComponent(jobId)}`);
        if (!statusRes.ok) {
          throw new Error('Lost connection while checking batch progress');
        }
        const st = await statusRes.json();
        if (st.status === 'error') {
          throw new Error(st.error || 'Batch processing failed');
        }
        if (st.status === 'done') {
          const dlRes = await fetch(`/api/batch/download/${encodeURIComponent(jobId)}`);
          if (!dlRes.ok) {
            throw new Error('Failed to download generated companion bundle');
          }
          const blob = await dlRes.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${file.name.replace(/\.msf$/i, '').replace(/\s+/g, '_')}_companion_bundle.zip`;
          a.click();
          URL.revokeObjectURL(url);
          setBatchStatus(`Done! Generated ${st.succeeded} of ${st.total} companion PDFs + MobileSheets CSV import bundle.`);
          break;
        }
        const songHint = st.currentSong ? ` — ${st.currentSong}` : '';
        setBatchStatus(`Processing ${st.completed} / ${st.total} songs${songHint}...`);
      }
    } catch (err: any) {
      setError(err.message || 'Batch .msf processing failed');
      setBatchStatus(null);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadXml = () => {
    if (!scoreXml) return;
    const blob = new Blob([scoreXml], { type: 'application/vnd.recordare.musicxml+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(analysis?.title || 'tune').replace(/\s+/g, '_')}_guide_tones.musicxml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async (full = false, overrideKey?: string, skipKeyPrompt = false) => {
    if (!analysis) return;
    const effectiveKey = overrideKey !== undefined ? overrideKey : apiKey;
    if (full && !effectiveKey && !skipKeyPrompt) {
      setPendingKeyInput('');
      setShowKeyPromptModal(true);
      return;
    }
    setDownloadingPdf(true);
    try {
      let res: Response;
      if (scoreXml) {
        res = await fetch('/api/companion/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: scoreXml,
            full,
            modes: showModesOnScore,
            roman: showRomanOnScore,
            melodyDegrees: showMelodyDegrees,
            apiKey: effectiveKey || undefined,
            model: visionModel || undefined,
          }),
        });
      } else if (activeTab === 'upload' && selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        if (full) formData.append('full', 'true');
        if (showModesOnScore) formData.append('modes', 'true');
        if (showRomanOnScore) formData.append('roman', 'true');
        if (showMelodyDegrees) formData.append('melodyDegrees', 'true');
        if (transposeSemitones !== '0') formData.append('transpose', transposeSemitones);
        if (effectiveKey) formData.append('apiKey', effectiveKey);
        if (visionModel) formData.append('model', visionModel);
        res = await fetch('/api/companion/pdf', { method: 'POST', body: formData });
      } else {
        const jsonBody = JSON.stringify({
          sample: activeTab === 'sample' ? selectedSample : undefined,
          content: activeTab === 'text' ? textContent.trim() : undefined,
          standard: activeTab === 'search' ? (selectedStandard?.title || analysis.title) : undefined,
          full,
          modes: showModesOnScore,
          roman: showRomanOnScore,
          melodyDegrees: showMelodyDegrees,
          transpose: transposeSemitones !== '0' ? transposeSemitones : undefined,
          apiKey: effectiveKey || undefined,
          model: visionModel || undefined,
        });
        res = await fetch('/api/companion/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: jsonBody,
        });
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || 'LilyPond compilation error. Ensure LilyPond is installed on the host.');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${analysis.title.replace(/\s+/g, '_')}_${full ? 'full_companion' : 'guide_tones'}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`PDF Error: ${err.message}`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Music className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-none">
                jazz-tools
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Harmonic Journey & Voice-Led Guide Tone Engine
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setShowKeySettings((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium border transition-colors ${
                apiKey
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
              title="Bring Your Own Gemini API Key (stored only in your browser)"
            >
              <Key className="w-3.5 h-3.5" />
              {apiKey ? 'Gemini Key Set' : 'Set Gemini Key'}
            </button>
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
              1,400 Standards &bull; Web &bull; LilyPond
            </span>
          </div>
        </div>
        {showKeySettings && (
          <div className="border-t border-slate-200 bg-slate-50/90">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1 flex items-center gap-2">
                <Key className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    let val = e.target.value.trim();
                    if (val.includes('=')) {
                      val = val.split('=').pop()?.trim() || val;
                    }
                    val = val.replace(/^["'`]|["'`]$/g, '').trim();
                    setApiKey(val);
                    if (val) {
                      localStorage.setItem('gemini_api_key', val);
                    } else {
                      localStorage.removeItem('gemini_api_key');
                    }
                  }}
                  placeholder="Gemini API Key (AIzaSy...) — stored only in browser localStorage for LLM summaries & PDF transcription"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white font-mono"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={visionModel}
                  onChange={(e) => setVisionModel(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
                >
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
                  <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
                </select>
                {apiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setApiKey('');
                      localStorage.removeItem('gemini_api_key');
                    }}
                    className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg border border-red-200 font-medium"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {/* Input Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50/75 overflow-x-auto">
            <button
              onClick={() => setActiveTab('search')}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'search'
                  ? 'border-blue-600 text-blue-600 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="w-4 h-4" />
              Search Standards (1,400)
            </button>
            <button
              onClick={() => setActiveTab('sample')}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'sample'
                  ? 'border-blue-600 text-blue-600 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Play className="w-4 h-4" />
              Demo Tunes
            </button>
            <button
              onClick={() => setActiveTab('text')}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'text'
                  ? 'border-blue-600 text-blue-600 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-4 h-4" />
              iReal URL / XML Text
            </button>
            <button
              onClick={() => setActiveTab('upload')}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'border-blue-600 text-blue-600 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-4 h-4" />
              Upload File
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {activeTab === 'search' && (
              <div className="space-y-4">
                {/* Search Box */}
                <div className="relative">
                  <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search 1,400 jazz standards by title or composer (e.g. Autumn Leaves, Giant Steps, Bill Evans, Jobim)..."
                    className="w-full pl-11 pr-10 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm placeholder:text-slate-400 shadow-sm"
                  />
                  {searching && (
                    <RefreshCw className="w-4 h-4 animate-spin absolute right-3.5 top-3.5 text-slate-400" />
                  )}
                </div>

                {/* Popular Standards Chips */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-1">Popular:</span>
                  {POPULAR_STANDARDS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setSearchQuery(name);
                        triggerAnalyze({ standard: name });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                    >
                      {name}
                    </button>
                  ))}
                </div>

                {/* Search Results Grid */}
                {searchResults.length > 0 && (
                  <div className="pt-2">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                      {searchQuery ? `Matching Standards (${searchResults.length})` : 'Catalog Preview'}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto p-1 border border-slate-100 rounded-xl bg-slate-50/50">
                      {searchResults.map((item) => {
                        const isSelected = analysis?.title.toLowerCase() === item.title.toLowerCase();
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectStandard(item)}
                            className={`p-2.5 rounded-xl text-left border transition-all flex items-center justify-between group ${
                              isSelected
                                ? 'bg-blue-50 border-blue-300 shadow-xs'
                                : 'bg-white hover:bg-blue-50/50 border-slate-200/80 hover:border-blue-200'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <div className="flex items-center gap-1.5">
                                <p className={`text-sm font-semibold truncate ${isSelected ? 'text-blue-900' : 'text-slate-800'}`}>
                                  {item.title}
                                </p>
                                {item.hasMelody && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 flex-shrink-0" title="Includes full melody staff">
                                    🎵 Melody
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 truncate">{item.composer || 'Jazz Standard'}</p>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {item.key && (
                                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-slate-100 text-slate-600">
                                  {item.key}
                                </span>
                              )}
                              <Play className={`w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity ${isSelected ? 'opacity-100 text-blue-600' : 'text-slate-400'}`} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'sample' && (
              <div className="flex flex-wrap gap-3 items-center">
                <span className="text-xs font-semibold text-slate-500 uppercase">Select Standard:</span>
                {samples.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSample(s.id);
                      triggerAnalyze({ sample: s.id });
                    }}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                      selectedSample === s.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    <span>{s.title}</span>
                    <span className="text-xs opacity-75">by {s.composer}</span>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'text' && (
              <div className="space-y-2">
                <textarea
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Paste an irealb:// link, playlist html, song name, or MusicXML score content..."
                  rows={4}
                  className="w-full text-xs font-mono p-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            )}

            {activeTab === 'upload' && (
              <div className="space-y-4">
                <div
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                    selectedFile ? 'border-blue-400 bg-blue-50/30' : 'border-slate-300 hover:bg-slate-50'
                  }`}
                  onClick={() => document.getElementById('file-upload')?.click()}
                >
                  <input
                    type="file"
                    accept=".musicxml,.xml,.html,.htm,.pdf,.png,.jpg,.jpeg,.webp,.msf"
                    onChange={(e) => {
                      setSelectedFile(e.target.files?.[0] || null);
                      setBatchStatus(null);
                    }}
                    className="hidden"
                    id="file-upload"
                  />
                  <div className="flex flex-col items-center justify-center">
                    {selectedFile && isVisualFile(selectedFile) ? (
                      <Camera className="w-10 h-10 text-blue-600 mb-2" />
                    ) : (
                      <Upload className="w-10 h-10 text-slate-400 mb-2" />
                    )}
                    <span className="text-sm font-semibold text-blue-600 hover:underline">
                      {selectedFile ? selectedFile.name : 'Click or drop Lead Sheet or MobileSheets Setlist (.msf)'}
                    </span>
                    <p className="text-xs text-slate-500 mt-1">
                      Supports MobileSheets .msf setlists, scanned PDFs, photos (.png, .jpg, .webp), .musicxml, and .html
                    </p>
                  </div>
                </div>

                {selectedFile && isMSFFile(selectedFile) && (
                  <div className="bg-blue-50/80 border border-blue-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-blue-900 font-semibold text-xs uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      MobileSheets Setlist Batch (.msf)
                    </div>
                    <p className="text-xs text-blue-800">
                      Extracts all charts from your <span className="font-mono font-semibold">.msf</span> setlist, generates companion PDFs, and packages them into a <span className="font-mono font-semibold">.zip</span> with a MobileSheets CSV import file so you can import them alongside your originals.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-4 pt-1 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={batchFullReport}
                          onChange={(e) => setBatchFullReport(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Include Harmonic Overview pages (Full Companion PDF)</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={batchForceVision}
                          onChange={(e) => setBatchForceVision(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Always transcribe embedded PDFs via Gemini Vision (uses your Gemini Key)</span>
                      </label>
                    </div>
                    {batchStatus && (
                      <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {batchStatus}
                      </p>
                    )}
                  </div>
                )}

                {selectedFile && isVisualFile(selectedFile) && (
                  <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      Visual Chart Transcription (Gemini Vision AI)
                    </div>
                    <p className="text-xs text-amber-800">
                      This lead sheet image or PDF will be transcribed into measure-by-measure jazz harmony, voice-led with guide tones, and analyzed for harmonic modulation.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-1">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Gemini API Key (Google AI Studio)
                        </label>
                        <div className="relative">
                          <Key className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                          <input
                            type="password"
                            value={apiKey}
                            onChange={(e) => {
                              let val = e.target.value.trim();
                              if (val.includes('=')) {
                                val = val.split('=').pop()?.trim() || val;
                              }
                              val = val.replace(/^["'`]|["'`]$/g, '').trim();
                              setApiKey(val);
                              localStorage.setItem('gemini_api_key', val);
                            }}
                            placeholder="AIzaSy... (persisted in browser)"
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white font-mono"
                          />
                        </div>
                        {apiKey && !apiKey.startsWith('AIza') && !apiKey.startsWith('ya29.') && (
                          <p className="text-[11px] text-amber-700 mt-1.5 font-medium leading-tight">
                            ⚠️ Notice: Provide a Google AI Studio key (<span className="font-mono font-bold">AIzaSy...</span>) or OAuth token (<span className="font-mono font-bold">ya29...</span>), or leave blank if ADC is configured via <span className="font-mono">gcloud auth application-default login</span>.
                          </p>
                        )}
                      </div>
                      <div className="w-full sm:w-48">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vision Model</label>
                        <select
                          value={visionModel}
                          onChange={(e) => setVisionModel(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
                        >
                          <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast & Accurate)</option>
                          <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep Reasoning)</option>
                          <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl font-medium text-sm shadow-sm transition-all flex items-center gap-2"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    Analyze & Voice Lead
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Error analyzing tune</p>
              <p className="text-xs mt-1 text-red-600">{error}</p>
            </div>
          </div>
        )}

        {/* Results Section */}
        {analysis && (
          <div className="space-y-6">
            {/* Tune Header & Quick Actions */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-slate-900">
                  {analysis.title}
                </h2>
                {analysis.composer && (
                  <p className="text-sm text-slate-500 mt-0.5">by {analysis.composer}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                    Key: {analysis.key || 'Modal/C'}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                    Time: {analysis.timeSignature ? `${analysis.timeSignature[0]}/${analysis.timeSignature[1]}` : '4/4'}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                    {analysis.measureCount} Measures
                  </span>
                  {analysis.form && (
                    <span className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold">
                      Form: {analysis.form}
                    </span>
                  )}
                  {analysis.hasMelody ? (
                    <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-1 border border-emerald-200 shadow-xs">
                      🎵 Full Melody Included ({analysis.melodyNotesCount} notes)
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 text-xs font-medium">
                      Chord Chart (Voice-Led Guide Tones)
                    </span>
                  )}
                </div>
              </div>

              {/* Download / Export Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={transposeSemitones}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTransposeSemitones(next);
                    triggerAnalyze(lastPayload, next);
                  }}
                  title="Transpose instrument / key"
                  className="px-2.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-700 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="0">Concert (C)</option>
                  <option value="2">B♭ Horn (+2)</option>
                  <option value="9">E♭ Horn (+9)</option>
                  <option value="1">+1 st</option>
                  <option value="3">+3 st</option>
                  <option value="4">+4 st</option>
                  <option value="5">+5 st</option>
                  <option value="6">+6 st</option>
                  <option value="7">+7 st</option>
                  <option value="8">+8 st</option>
                  <option value="10">+10 st</option>
                  <option value="11">+11 st</option>
                </select>
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    showModesOnScore
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Show compact chord-scale / mode tags below the guide-tone staff"
                >
                  <input
                    type="checkbox"
                    checked={showModesOnScore}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      setShowModesOnScore(next);
                      if (scoreXml) {
                        setLoadingSvg(true);
                        try {
                          const p = new URLSearchParams();
                          if (next) p.set('modes', '1');
                          if (showRomanOnScore) p.set('roman', '1');
                          const q = p.toString() ? `?${p.toString()}` : '';
                          const svgRes = await fetch(`/api/companion/svg${q}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ content: scoreXml }),
                          });
                          if (svgRes.ok) {
                            const svgJson = await svgRes.json();
                            setSvgPages(svgJson.pages || null);
                          }
                        } finally {
                          setLoadingSvg(false);
                        }
                      }
                    }}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Modes on Score
                </label>
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    showRomanOnScore
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Show Roman numeral labels (ii-7, V7, IΔ7) below the guide-tone staff"
                >
                  <input
                    type="checkbox"
                    checked={showRomanOnScore}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      setShowRomanOnScore(next);
                      if (scoreXml) {
                        setLoadingSvg(true);
                        try {
                          const p = new URLSearchParams();
                          if (showModesOnScore) p.set('modes', '1');
                          if (next) p.set('roman', '1');
                          if (showMelodyDegrees) p.set('melodyDegrees', '1');
                          const q = p.toString() ? `?${p.toString()}` : '';
                          const svgRes = await fetch(`/api/companion/svg${q}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ content: scoreXml }),
                          });
                          if (svgRes.ok) {
                            const svgJson = await svgRes.json();
                            setSvgPages(svgJson.pages || null);
                          }
                        } finally {
                          setLoadingSvg(false);
                        }
                      }
                    }}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Roman Numerals
                </label>
                {analysis.hasMelody && (
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      showMelodyDegrees
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                    title="Show chord-degree labels (9, #11, 13) above melody notes"
                  >
                    <input
                      type="checkbox"
                      checked={showMelodyDegrees}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        setShowMelodyDegrees(next);
                        if (scoreXml) {
                          setLoadingSvg(true);
                          try {
                            const p = new URLSearchParams();
                            if (showModesOnScore) p.set('modes', '1');
                            if (showRomanOnScore) p.set('roman', '1');
                            if (next) p.set('melodyDegrees', '1');
                            const q = p.toString() ? `?${p.toString()}` : '';
                            const svgRes = await fetch(`/api/companion/svg${q}`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ content: scoreXml }),
                            });
                            if (svgRes.ok) {
                              const svgJson = await svgRes.json();
                              setSvgPages(svgJson.pages || null);
                            }
                          } finally {
                            setLoadingSvg(false);
                          }
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Melody Degrees
                  </label>
                )}
                <button
                  onClick={handleDownloadXml}
                  disabled={!scoreXml}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  MusicXML
                </button>
                <button
                  onClick={() => handleDownloadPdf(false)}
                  disabled={downloadingPdf}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  {downloadingPdf ? 'Compiling PDF...' : 'LilyPond PDF'}
                </button>
                <button
                  onClick={() => handleDownloadPdf(true)}
                  disabled={downloadingPdf}
                  title="Includes Score + Harmonic Summary, Trajectory, Devices & Measure Table"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {downloadingPdf ? 'Compiling PDF...' : 'Full Companion PDF'}
                </button>
              </div>
            </div>

            {/* Web Audio Guide-Tone Player */}
            <GuideTonePlayer
              measures={analysis.measures}
              timeSignature={analysis.timeSignature}
              onPositionChange={(bar, cIdx) => {
                setActiveBar(bar);
                setActiveChordIdx(cIdx);
              }}
            />

            {/* Harmonic Journey Bar */}
            <HarmonicJourney spans={analysis.journeySpans} />

            {/* Identified Devices */}
            <DevicesList devices={analysis.devices} />

            {/* Publication Score & Interactive MusicXML Viewer */}
            {(scoreXml || svgPages || loadingSvg) && (
              <ScoreViewer
                xmlContent={scoreXml}
                svgPages={svgPages}
                hasMelody={analysis.hasMelody}
                loadingSvg={loadingSvg}
              />
            )}

            {/* Measure & Chords Table */}
            <ChordsTable measures={analysis.measures} activeBar={activeBar} activeChordIdx={activeChordIdx} />
          </div>
        )}
      </main>

      {/* Gemini API Key Prompt Modal for Full Companion PDF */}
      {showKeyPromptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Add Gemini Key for LLM Summary?</h3>
                <p className="text-xs text-slate-500">Stored only in your browser&apos;s localStorage (BYOK)</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Enter your Google AI Studio Gemini API key to include an LLM-generated harmonic narrative in the PDF, or skip to use the built-in deterministic summary.
            </p>
            <div className="space-y-2">
              <div className="relative">
                <Key className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="password"
                  autoFocus
                  value={pendingKeyInput}
                  onChange={(e) => setPendingKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowKeyPromptModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKeyPromptModal(false);
                  handleDownloadPdf(true, '', true);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-xl"
              >
                Skip LLM
              </button>
              <button
                type="button"
                disabled={!pendingKeyInput.trim()}
                onClick={() => {
                  let val = pendingKeyInput.trim();
                  if (val.includes('=')) val = val.split('=').pop()?.trim() || val;
                  val = val.replace(/^["'`]|["'`]$/g, '').trim();
                  setApiKey(val);
                  if (val) localStorage.setItem('gemini_api_key', val);
                  setShowKeyPromptModal(false);
                  handleDownloadPdf(true, val, true);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 rounded-xl shadow-sm"
              >
                Save &amp; Generate PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
