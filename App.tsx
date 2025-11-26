
import React, { useState, useRef } from 'react';
import { Upload, FileText, CheckCircle, AlertCircle, Copy, Download, Briefcase, Cpu, ArrowRight, Edit3, Mail, FileOutput, BarChart3, Trash2, ArrowUp, ArrowDown, Plus, Globe } from 'lucide-react';
import { analyzeCV } from './services/geminiService';
import { AnalysisResponse, AnalysisStatus, FileData, CVSection } from './types';
import RadialProgress from './components/RadialProgress';

const App: React.FC = () => {
  const [apiKey, setApiKey] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [cvFile, setCvFile] = useState<FileData | null>(null);
  
  // Analyzing State
  const [analyzingMode, setAnalyzingMode] = useState<'cv' | 'letter' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  
  // Results State
  const [result, setResult] = useState<AnalysisResponse>({});
  
  // Editable States
  const [editableSections, setEditableSections] = useState<CVSection[]>([]);
  const [editableCoverLetter, setEditableCoverLetter] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert("File size too large. Please upload under 5MB.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      setCvFile({
        base64: base64String,
        mimeType: file.type,
        name: file.name
      });
    };
    reader.readAsDataURL(file);
  };

  const validateInputs = () => {
    if (!apiKey) {
      alert("Please enter your Google API Key.");
      return false;
    }
    if (!cvFile || !jobDescription) {
      alert("Please upload a CV and provide a Job Description.");
      return false;
    }
    return true;
  };

  const handleOptimizeCV = async () => {
    if (!validateInputs()) return;

    setAnalyzingMode('cv');
    setErrorMsg('');
    // Clear previous CV result to avoid confusion
    setResult(prev => ({ ...prev, matchScore: undefined, draftCVContent: undefined, cvSections: undefined, groundingMetadata: undefined }));
    setEditableSections([]);

    try {
      // Always include rewrite (true) now that we handle sections robustly
      const data = await analyzeCV(apiKey, cvFile!, jobDescription, { mode: 'cv', includeRewrite: true });
      setResult(prev => ({ ...prev, ...data }));
      
      if (data.cvSections && data.cvSections.length > 0) {
        setEditableSections(data.cvSections);
      } else if (data.draftCVContent) {
        // Fallback if no sections returned
        setEditableSections([{ sectionTitle: "Full CV", content: data.draftCVContent }]);
      } else {
        // Fallback if neither exists (rare edge case with new logic)
        setEditableSections([{ sectionTitle: "Error", content: "The AI completed the analysis but did not return the CV sections." }]);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "An unexpected error occurred during CV optimization.");
    } finally {
      setAnalyzingMode(null);
    }
  };

  const handleCreateCoverLetter = async () => {
    if (!validateInputs()) return;

    setAnalyzingMode('letter');
    setErrorMsg('');
    // Clear previous letter result
    setResult(prev => ({ ...prev, coverLetter: undefined, groundingMetadata: undefined }));
    setEditableCoverLetter('');

    try {
      const data = await analyzeCV(apiKey, cvFile!, jobDescription, { mode: 'letter', includeRewrite: false });
      setResult(prev => ({ ...prev, ...data }));
      if (data.coverLetter) setEditableCoverLetter(data.coverLetter);
    } catch (err: any) {
      setErrorMsg(err.message || "An unexpected error occurred during Cover Letter generation.");
    } finally {
      setAnalyzingMode(null);
    }
  };

  // Section Management Helper functions
  const updateSectionTitle = (index: number, newTitle: string) => {
    const newSections = [...editableSections];
    newSections[index].sectionTitle = newTitle;
    setEditableSections(newSections);
  };

  const updateSectionContent = (index: number, newContent: string) => {
    const newSections = [...editableSections];
    newSections[index].content = newContent;
    setEditableSections(newSections);
  };

  const deleteSection = (index: number) => {
    if (window.confirm("Are you sure you want to delete this section?")) {
        const newSections = editableSections.filter((_, i) => i !== index);
        setEditableSections(newSections);
    }
  };

  const moveSection = (index: number, direction: 'up' | 'down') => {
    const newSections = [...editableSections];
    if (direction === 'up' && index > 0) {
        [newSections[index], newSections[index - 1]] = [newSections[index - 1], newSections[index]];
    } else if (direction === 'down' && index < newSections.length - 1) {
        [newSections[index], newSections[index + 1]] = [newSections[index + 1], newSections[index]];
    }
    setEditableSections(newSections);
  };
  
  const addNewSection = () => {
    setEditableSections([...editableSections, { sectionTitle: "NEW SECTION", content: "" }]);
  };

  const getCombinedCVText = () => {
    return editableSections.map(s => `${s.sectionTitle.toUpperCase()}\n${s.content}`).join('\n\n');
  };

  const copyToClipboard = (text: string) => {
    if (text) {
      navigator.clipboard.writeText(text);
      alert("Content copied to clipboard!");
    }
  };

  const downloadTxt = (text: string, filename: string) => {
    if (text) {
      const element = document.createElement("a");
      const file = new Blob([text], {type: 'text/plain'});
      element.href = URL.createObjectURL(file);
      element.download = filename;
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
    }
  };

  const hasCVResult = result.matchScore !== undefined;
  const hasLetterResult = result.coverLetter !== undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-12 transition-colors duration-300">
      {/* Header */}
      <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-50 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-8 h-8 text-blue-400" />
            <div>
              <h1 className="text-xl font-bold tracking-tight">ATS Master</h1>
              <p className="text-xs text-slate-400">AI-Powered Career Strategist</p>
            </div>
          </div>
          
          <div className="w-full md:w-auto">
             <input
              type="password"
              placeholder="Paste Google Gemini API Key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full md:w-64 px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Inputs */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Step 1: Upload CV */}
          <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4 text-slate-800">
              <Upload className="w-5 h-5 text-blue-600" /> 1. Upload CV
            </h2>
            <div 
              className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:bg-slate-50 transition cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <input 
                type="file" 
                accept=".pdf,.png,.jpg,.jpeg" 
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
              />
              {cvFile ? (
                <div className="flex flex-col items-center text-green-600">
                  <CheckCircle className="w-10 h-10 mb-2" />
                  <span className="font-medium text-sm truncate max-w-full">{cvFile.name}</span>
                  <span className="text-xs text-slate-500 mt-1">Click to change</span>
                </div>
              ) : (
                <div className="flex flex-col items-center text-slate-500">
                  <FileText className="w-10 h-10 mb-2 text-slate-400" />
                  <span className="font-medium text-sm">Drop PDF or Image here</span>
                  <span className="text-xs mt-1">or click to browse</span>
                </div>
              )}
            </div>
          </section>

          {/* Step 2: Job Description */}
          <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-[400px] flex flex-col">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4 text-slate-800">
              <Briefcase className="w-5 h-5 text-blue-600" /> 2. Job Description
            </h2>
            <textarea
              className="flex-1 w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none placeholder-slate-400"
              placeholder="Paste the target Job Description here..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
            ></textarea>
          </section>

          {/* Actions */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-4">
            <button
              onClick={handleOptimizeCV}
              disabled={!!analyzingMode}
              className={`w-full py-4 rounded-lg font-bold text-lg shadow-md transition flex items-center justify-center gap-2 ${
                analyzingMode
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {analyzingMode === 'cv' ? (
                <>Performing Elite Analysis...</>
              ) : (
                <>Optimize CV <ArrowRight className="w-5 h-5" /></>
              )}
            </button>

            <button
              onClick={handleCreateCoverLetter}
              disabled={!!analyzingMode}
              className={`w-full py-3 rounded-lg font-bold text-md shadow-sm transition flex items-center justify-center gap-2 border-2 ${
                analyzingMode
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-500 hover:text-blue-600'
              }`}
            >
              {analyzingMode === 'letter' ? (
                <>Writing Letter...</>
              ) : (
                <>Draft Cover Letter <Mail className="w-5 h-5" /></>
              )}
            </button>
          </div>

          {errorMsg && (
            <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p className="text-sm">{errorMsg}</p>
            </div>
          )}
        </div>

        {/* Right Column: Results */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* Default State */}
          {!hasCVResult && !hasLetterResult && !analyzingMode && (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 p-12 bg-white rounded-xl border border-slate-200 border-dashed">
              <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                <Cpu className="w-12 h-12 text-slate-300" />
              </div>
              <h3 className="text-xl font-semibold text-slate-600">Ready to Optimize</h3>
              <p className="text-center max-w-md mt-2">
                Upload your CV and paste a JD. Select an action to begin the elite ATS simulation.
              </p>
            </div>
          )}

          {/* Token Usage Stats */}
          {result.tokenUsage && (
            <div className="bg-slate-800 text-slate-300 px-6 py-3 rounded-xl flex flex-wrap gap-6 items-center text-xs font-mono shadow-sm border border-slate-700">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-white">TOKEN USAGE:</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-slate-500">Input:</span>
                <span className="text-white">{result.tokenUsage.promptTokens}</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-slate-500">Output:</span>
                <span className="text-white">{result.tokenUsage.responseTokens}</span>
              </div>
              <div className="flex items-center gap-1 border-l border-slate-600 pl-4">
                <span className="text-slate-500">Total:</span>
                <span className="text-blue-300 font-bold">{result.tokenUsage.totalTokens}</span>
              </div>
            </div>
          )}

          {/* REAL-TIME INTELLIGENCE (GROUNDING) SOURCES */}
          {result.groundingMetadata?.groundingChunks && result.groundingMetadata.groundingChunks.length > 0 && (
             <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 animate-in fade-in">
                <h3 className="text-blue-800 font-bold text-sm flex items-center gap-2 mb-2">
                    <Globe className="w-4 h-4" /> Real-Time Intelligence Sources
                </h3>
                <div className="flex flex-wrap gap-2">
                    {result.groundingMetadata.groundingChunks.map((chunk, idx) => 
                        chunk.web && chunk.web.uri ? (
                            <a 
                                key={idx} 
                                href={chunk.web.uri} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-xs bg-white text-blue-600 px-3 py-1 rounded-full border border-blue-200 hover:bg-blue-600 hover:text-white transition truncate max-w-[200px]"
                            >
                                {chunk.web.title || "Web Source"}
                            </a>
                        ) : null
                    )}
                </div>
             </div>
          )}

          {/* CV ANALYSIS RESULTS */}
          {hasCVResult && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              
              {/* Score Card */}
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="flex-1">
                  <h2 className="text-2xl font-bold text-slate-900 mb-2">ATS Gap Analysis</h2>
                  <p className="text-slate-600 text-sm">
                    We compared your profile against <strong>{(result.matchingKeywords?.length || 0) + (result.missingMustHaves?.length || 0)} critical skills</strong> found in the job description.
                  </p>
                  <div className="mt-6 grid grid-cols-2 gap-4">
                    <div className="p-4 bg-green-50 rounded-lg border border-green-100">
                      <span className="block text-2xl font-bold text-green-700">{result.matchingKeywords?.length || 0}</span>
                      <span className="text-xs font-semibold text-green-800 uppercase tracking-wide">Matches Found</span>
                    </div>
                    <div className="p-4 bg-red-50 rounded-lg border border-red-100">
                      <span className="block text-2xl font-bold text-red-700">{result.missingMustHaves?.length || 0}</span>
                      <span className="text-xs font-semibold text-red-800 uppercase tracking-wide">Critical Gaps</span>
                    </div>
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <RadialProgress score={result.matchScore || 0} />
                </div>
              </div>

              {/* Keywords Analysis */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 {/* Missing */}
                 <div className="bg-white p-6 rounded-xl shadow-sm border border-red-100">
                    <h3 className="text-red-700 font-bold flex items-center gap-2 mb-4">
                      <AlertCircle className="w-5 h-5" /> Missing Must-Haves
                    </h3>
                    <ul className="space-y-2">
                      {result.missingMustHaves?.map((kw, idx) => (
                        <li key={idx} className="flex items-center gap-2 text-sm text-slate-700 bg-red-50 px-3 py-2 rounded">
                          <span className="w-2 h-2 rounded-full bg-red-500"></span> {kw}
                        </li>
                      ))}
                      {result.missingMustHaves?.length === 0 && <li className="text-sm text-slate-500 italic">No matching gaps found!</li>}
                    </ul>
                 </div>

                 {/* Matching */}
                 <div className="bg-white p-6 rounded-xl shadow-sm border border-green-100">
                    <h3 className="text-green-700 font-bold flex items-center gap-2 mb-4">
                      <CheckCircle className="w-5 h-5" /> Matches Found
                    </h3>
                    <ul className="flex flex-wrap gap-2">
                      {result.matchingKeywords?.map((kw, idx) => (
                        <li key={idx} className="text-xs font-medium text-green-800 bg-green-100 px-2 py-1 rounded-full border border-green-200">
                          {kw}
                        </li>
                      ))}
                    </ul>
                 </div>
              </div>

              {/* Pointers */}
              <div className="bg-slate-800 text-white p-6 rounded-xl shadow-sm border border-slate-700">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-white">
                  <div className="bg-blue-500 p-1 rounded">🚀</div> Recommended Strategy
                </h3>
                <div className="space-y-4">
                  {result.pointers?.map((pointer, idx) => (
                    <div key={idx} className="bg-slate-700/50 p-4 rounded-lg border border-slate-600">
                      <div className="text-xs font-bold text-blue-400 uppercase mb-1">Missing: {pointer.keyword}</div>
                      <p className="text-sm text-slate-300">"{pointer.suggestion}"</p>
                    </div>
                  ))}
                  {result.pointers?.length === 0 && <p className="text-slate-400 text-sm">Your CV is well aligned. No major additions needed.</p>}
                </div>
              </div>

              {/* SECTION-BASED EDITORS */}
              {editableSections.length > 0 && (
                <div className="space-y-6">
                   <div className="flex justify-between items-center">
                     <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                       <Edit3 className="w-5 h-5 text-blue-600" /> Rewritten CV Sections
                     </h3>
                     <div className="flex gap-2">
                       <button onClick={addNewSection} className="flex items-center gap-1 text-sm bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded">
                         <Plus className="w-4 h-4" /> Add Section
                       </button>
                       <button onClick={() => copyToClipboard(getCombinedCVText())} className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 text-slate-700 shadow-sm">
                         <Copy className="w-4 h-4" /> Copy Full CV
                       </button>
                       <button onClick={() => downloadTxt(getCombinedCVText(), 'optimized_cv.txt')} className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 shadow-sm">
                         <Download className="w-4 h-4" /> Download Full CV
                       </button>
                     </div>
                   </div>
                   
                   {editableSections.map((section, idx) => (
                      <div key={idx} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden transition-all hover:shadow-md">
                        {/* Section Header */}
                        <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex items-center justify-between">
                          <input 
                            value={section.sectionTitle}
                            onChange={(e) => updateSectionTitle(idx, e.target.value)}
                            className="bg-transparent font-bold text-slate-700 text-sm uppercase tracking-wide focus:outline-none focus:text-blue-600 border-none p-0 w-1/2"
                            placeholder="SECTION TITLE"
                          />
                          <div className="flex items-center gap-1">
                             <button onClick={() => moveSection(idx, 'up')} disabled={idx === 0} className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30">
                               <ArrowUp className="w-4 h4" />
                             </button>
                             <button onClick={() => moveSection(idx, 'down')} disabled={idx === editableSections.length - 1} className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30">
                               <ArrowDown className="w-4 h4" />
                             </button>
                             <button onClick={() => deleteSection(idx)} className="p-1 text-red-400 hover:text-red-600 ml-2">
                               <Trash2 className="w-4 h-4" />
                             </button>
                          </div>
                        </div>
                        {/* Section Content */}
                        <textarea
                          value={section.content}
                          onChange={(e) => updateSectionContent(idx, e.target.value)}
                          className="w-full min-h-[200px] p-6 font-serif text-black leading-relaxed text-sm border-none focus:outline-none focus:ring-0 resize-y bg-white"
                          placeholder={`Enter ${section.sectionTitle} content here...`}
                        />
                      </div>
                   ))}
                </div>
              )}
            </div>
          )}

          {/* COVER LETTER RESULTS */}
          {hasLetterResult && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-700 font-serif flex items-center gap-2"><Mail className="w-4 h-4" /> Tailored Cover Letter</h3>
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Edit3 className="w-3 h-3" /> Editable
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => copyToClipboard(editableCoverLetter)} className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 text-slate-700">
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                    <button onClick={() => downloadTxt(editableCoverLetter, 'cover_letter.txt')} className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700">
                      <Download className="w-3 h-3" /> Download .txt
                    </button>
                  </div>
                </div>
                <textarea
                  value={editableCoverLetter}
                  onChange={(e) => setEditableCoverLetter(e.target.value)}
                  className="w-full min-h-[600px] p-8 bg-white font-serif text-slate-900 leading-relaxed text-sm border-none focus:outline-none focus:ring-0 resize-y"
                  placeholder="Your tailored cover letter will appear here..."
                />
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
