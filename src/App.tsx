import React, { useState, useCallback, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { GoogleGenAI } from "@google/genai";
import { 
  Upload, 
  User, 
  Users, 
  Sparkles, 
  Download, 
  Share2, 
  History, 
  Trash2, 
  Camera, 
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---

interface SwapResult {
  id: string;
  url: string;
  timestamp: number;
  mode: 'single' | 'multiple';
}

// --- Constants ---

const MODEL_NAME = "gemini-2.5-flash-image";

// --- Components ---

const ImageUpload = ({ 
  label, 
  image, 
  onUpload, 
  icon: Icon,
  description 
}: { 
  label: string; 
  image: string | null; 
  onUpload: (base64: string) => void;
  icon: React.ElementType;
  description: string;
}) => {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        onUpload(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  }, [onUpload]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop, 
    accept: { 'image/*': [] },
    multiple: false 
  } as any);

  return (
    <div className="flex flex-col gap-3">
      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 flex items-center gap-2">
        <Icon size={12} />
        {label}
      </label>
      <div 
        {...getRootProps()} 
        className={cn(
          "relative aspect-[4/3] rounded-3xl border border-zinc-800 transition-all cursor-pointer overflow-hidden flex flex-col items-center justify-center gap-3",
          isDragActive ? "border-emerald-500 bg-emerald-500/5" : "bg-zinc-900/50 hover:bg-zinc-900",
          image && "border-zinc-700"
        )}
      >
        <input {...getInputProps()} />
        {image ? (
          <>
            <img 
              src={image} 
              alt={label} 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-black/60 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center">
              <p className="text-white text-xs font-bold uppercase tracking-widest">Change Image</p>
            </div>
          </>
        ) : (
          <div className="text-center p-6">
            <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center mx-auto mb-4">
              <Upload className="text-zinc-500" size={20} />
            </div>
            <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Upload Image</p>
            <p className="text-[10px] text-zinc-600 mt-2">{description}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default function App() {
  const [targetImage, setTargetImage] = useState<string | null>(null);
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [mode, setMode] = useState<'single' | 'multiple'>('single');
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [history, setHistory] = useState<SwapResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Load history from local storage
  useEffect(() => {
    const saved = localStorage.getItem('remakeface_history');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
  }, []);

  // Save history to local storage
  useEffect(() => {
    localStorage.setItem('remakeface_history', JSON.stringify(history));
  }, [history]);

  const handleSwap = async () => {
    if (!targetImage || !sourceImage) {
      setError("Please upload both a target image and a source face.");
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // Extract base64 data (remove prefix)
      const targetBase64 = targetImage.split(',')[1];
      const sourceBase64 = sourceImage.split(',')[1];

      const prompt = mode === 'single' 
        ? "Perform a high-quality face swap. Replace the face in the first image (target) with the specific facial features, structure, and identity of the person in the second image (source). Crucially: 1. Maintain the target's original head pose, lighting, and expression. 2. Seamlessly blend skin tones and textures at the edges. 3. Ensure the eyes and mouth alignment is perfect for a realistic look. Output only the final edited image."
        : "Perform a high-quality face swap for all people in the first image. Replace every face in the first image with the face from the second image. Ensure seamless blending, realistic skin tone matching, and perfect alignment for each person. Output only the final edited image.";

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            {
              inlineData: {
                data: targetBase64,
                mimeType: "image/png"
              }
            },
            {
              inlineData: {
                data: sourceBase64,
                mimeType: "image/png"
              }
            },
            {
              text: prompt
            }
          ]
        }
      });

      let resultUrl = null;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          resultUrl = `data:image/png;base64,${part.inlineData.data}`;
          break;
        }
      }

      if (resultUrl) {
        setResult(resultUrl);
        const newResult: SwapResult = {
          id: Date.now().toString(),
          url: resultUrl,
          timestamp: Date.now(),
          mode
        };
        setHistory(prev => [newResult, ...prev]);
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#10B981', '#ffffff', '#059669']
        });
      } else {
        throw new Error("No image was generated. Please try again with different photos.");
      }
    } catch (err: any) {
      console.error("Swap failed:", err);
      setError(err.message || "An unexpected error occurred. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadImage = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `remakeface-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const shareImage = async (url: string) => {
    if (navigator.share) {
      try {
        const response = await fetch(url);
        const blob = await response.blob();
        const file = new File([blob], 'remakeface.png', { type: 'image/png' });
        await navigator.share({
          files: [file],
          title: 'RemakeFace AI Face Swap',
          text: 'Check out this face swap I made with RemakeFace AI!',
        });
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      alert("Sharing is not supported on this browser. You can download the image instead.");
    }
  };

  const deleteHistoryItem = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-zinc-950/80 backdrop-blur-xl border-b border-zinc-900">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500 rounded-2xl flex items-center justify-center text-zinc-950 shadow-lg shadow-emerald-500/20">
              <Sparkles size={20} />
            </div>
            <h1 className="text-xl font-display font-bold tracking-tight">FaceFusion Pro</h1>
          </div>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#swap" className="text-xs font-bold uppercase tracking-widest text-zinc-400 hover:text-emerald-500 transition-colors">Studio</a>
            <a href="#history" className="text-xs font-bold uppercase tracking-widest text-zinc-400 hover:text-emerald-500 transition-colors">Gallery</a>
            <a href="https://youtube.com/@RISHU" target="_blank" rel="noopener noreferrer" className="text-xs font-bold uppercase tracking-widest text-emerald-500 hover:text-emerald-400 transition-colors flex items-center gap-2">
              Subscribe to RISHU 👻
            </a>
          </nav>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] font-bold uppercase tracking-widest text-emerald-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Unlimited Access
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12 md:py-20">
        {/* Hero Section */}
        <section className="mb-24">
          <div className="max-w-3xl">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase tracking-widest mb-6"
            >
              <Sparkles size={10} />
              Advanced AI Engine
            </motion.div>
            <motion.h2 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-5xl md:text-8xl font-display font-bold tracking-tighter leading-[0.9] mb-8"
            >
              SWIPE FACES <br />
              <span className="text-emerald-500">INSTANTLY.</span>
            </motion.h2>
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-zinc-400 text-lg md:text-xl font-light leading-relaxed max-w-xl"
            >
              Experience the next generation of face swapping. Seamless blending, realistic textures, and zero credits.
            </motion.p>
          </div>
        </section>

        {/* App Interface */}
        <div id="swap" className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left Column: Controls */}
          <div className="lg:col-span-4 space-y-10">
            <div className="space-y-8">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500">Configuration</h3>
                <div className="flex p-1 bg-zinc-900 rounded-xl border border-zinc-800">
                  <button 
                    onClick={() => setMode('single')}
                    className={cn(
                      "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                      mode === 'single' ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                    )}
                  >
                    Single
                  </button>
                  <button 
                    onClick={() => setMode('multiple')}
                    className={cn(
                      "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                      mode === 'multiple' ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                    )}
                  >
                    Multi
                  </button>
                </div>
              </div>

              <div className="space-y-8">
                <ImageUpload 
                  label="01. Target Photo"
                  image={targetImage}
                  onUpload={setTargetImage}
                  icon={ImageIcon}
                  description="The photo you want to edit"
                />

                <ImageUpload 
                  label="02. Source Face"
                  image={sourceImage}
                  onUpload={setSourceImage}
                  icon={User}
                  description="The face to swipe in"
                />

                {error && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] font-bold uppercase tracking-widest flex items-start gap-3"
                  >
                    <AlertCircle size={14} className="shrink-0" />
                    {error}
                  </motion.div>
                )}

                <button
                  onClick={handleSwap}
                  disabled={isProcessing || !targetImage || !sourceImage}
                  className={cn(
                    "w-full py-5 rounded-2xl font-display font-bold text-lg transition-all flex items-center justify-center gap-3 overflow-hidden relative group",
                    isProcessing || !targetImage || !sourceImage
                      ? "bg-zinc-900 text-zinc-600 cursor-not-allowed border border-zinc-800"
                      : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
                  )}
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      <span className="uppercase tracking-widest text-sm">Processing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={20} />
                      <span className="uppercase tracking-widest text-sm">Perform Swipe</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Info Card */}
            <div className="p-8 rounded-[2rem] bg-zinc-900/50 border border-zinc-800">
              <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-6">Pro Tips</h4>
              <ul className="space-y-4">
                {[
                  { title: "Lighting", desc: "Use photos with similar lighting for best results." },
                  { title: "Resolution", desc: "Higher quality photos yield sharper swaps." },
                  { title: "Angle", desc: "Front-facing photos work most accurately." }
                ].map((tip, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="text-emerald-500 font-display font-bold text-xs">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-200">{tip.title}</p>
                      <p className="text-[10px] text-zinc-500 leading-relaxed mt-1">{tip.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right Column: Result */}
          <div className="lg:col-span-8">
            <div className="bg-zinc-900/30 border border-zinc-900 rounded-[3rem] p-6 md:p-12 min-h-[700px] flex flex-col relative overflow-hidden">
              {/* Decorative elements */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 blur-[100px] rounded-full" />
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-emerald-500/5 blur-[100px] rounded-full" />

              <div className="flex items-center justify-between mb-10 relative z-10">
                <div className="flex items-center gap-4">
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Result Preview</h3>
                </div>
                {result && (
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => downloadImage(result)}
                      className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-emerald-500 hover:border-emerald-500/50 transition-all flex items-center justify-center"
                      title="Download"
                    >
                      <Download size={18} />
                    </button>
                    <button 
                      onClick={() => shareImage(result)}
                      className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-emerald-500 hover:border-emerald-500/50 transition-all flex items-center justify-center"
                      title="Share"
                    >
                      <Share2 size={18} />
                    </button>
                    <button 
                      onClick={() => setResult(null)}
                      className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-500 hover:border-red-500/50 transition-all flex items-center justify-center"
                      title="Reset"
                    >
                      <RotateCcw size={18} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 rounded-[2rem] bg-zinc-950 border border-zinc-900 overflow-hidden relative z-10 group">
                <AnimatePresence mode="wait">
                  {result ? (
                    <motion.div 
                      key="result-container"
                      initial={{ opacity: 0, x: 100 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -100 }}
                      transition={{ type: "spring", damping: 20, stiffness: 100 }}
                      className="w-full h-full relative"
                    >
                      <img 
                        src={result} 
                        alt="Result" 
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                      {/* Swipe overlay indicator */}
                      <motion.div 
                        initial={{ x: "-100%" }}
                        animate={{ x: "200%" }}
                        transition={{ duration: 1.5, ease: "easeInOut" }}
                        className="absolute inset-y-0 w-32 bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent skew-x-12 pointer-events-none"
                      />
                    </motion.div>
                  ) : isProcessing ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-8"
                    >
                      <div className="relative">
                        <div className="w-24 h-24 border-2 border-emerald-500/20 rounded-full animate-[spin_3s_linear_infinite]" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Loader2 className="text-emerald-500 animate-spin" size={40} />
                        </div>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-bold uppercase tracking-[0.3em] text-zinc-200">Processing Swipe</p>
                        <p className="text-[10px] text-zinc-500 mt-2 uppercase tracking-widest">Generating high-fidelity result...</p>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 p-12 text-center"
                    >
                      <div className="w-24 h-24 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-8">
                        <ImageIcon size={32} className="text-zinc-700" />
                      </div>
                      <h4 className="text-sm font-bold uppercase tracking-[0.2em] text-zinc-300">Ready for Swipe</h4>
                      <p className="text-[10px] text-zinc-500 mt-4 max-w-xs leading-relaxed uppercase tracking-widest">
                        Upload your target and source images to begin the AI transformation process.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* History Section */}
        <section id="history" className="mt-40">
          <div className="flex items-end justify-between mb-12">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">Archive</span>
              </div>
              <h3 className="text-4xl font-display font-bold tracking-tight">RECENT SWIPES</h3>
            </div>
            {history.length > 0 && (
              <button 
                onClick={() => {
                  if (confirm("Clear all history?")) {
                    setHistory([]);
                  }
                }}
                className="text-[10px] font-bold uppercase tracking-widest text-red-500 hover:text-red-400 transition-colors flex items-center gap-2"
              >
                <Trash2 size={12} />
                Clear Archive
              </button>
            )}
          </div>

          {history.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
              {history.map((item) => (
                <motion.div 
                  layout
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="group relative aspect-[3/4] bg-zinc-900 rounded-[2rem] border border-zinc-800 overflow-hidden hover:border-emerald-500/50 transition-all duration-500"
                >
                  <img 
                    src={item.url} 
                    alt="History item" 
                    className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-500 flex flex-col justify-end p-6">
                    <div className="flex gap-3 mb-4">
                      <button 
                        onClick={() => downloadImage(item.url)}
                        className="w-10 h-10 rounded-xl bg-white text-zinc-950 flex items-center justify-center hover:bg-emerald-500 transition-colors"
                      >
                        <Download size={18} />
                      </button>
                      <button 
                        onClick={() => setResult(item.url)}
                        className="w-10 h-10 rounded-xl bg-white text-zinc-950 flex items-center justify-center hover:bg-emerald-500 transition-colors"
                      >
                        <ImageIcon size={18} />
                      </button>
                      <button 
                        onClick={() => deleteHistoryItem(item.id)}
                        className="w-10 h-10 rounded-xl bg-white text-zinc-950 flex items-center justify-center hover:bg-red-500 transition-colors"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] text-zinc-400 uppercase tracking-[0.2em] font-bold">
                        {new Date(item.timestamp).toLocaleDateString()}
                      </span>
                      <span className="text-[8px] text-emerald-500 uppercase tracking-[0.2em] font-bold">
                        {item.mode}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="bg-zinc-900/20 border border-zinc-900 rounded-[3rem] p-20 text-center">
              <div className="w-20 h-20 bg-zinc-900 rounded-full flex items-center justify-center mx-auto mb-6 border border-zinc-800">
                <History className="text-zinc-700" size={32} />
              </div>
              <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest">Archive Empty</p>
              <p className="text-zinc-600 text-[10px] mt-2 uppercase tracking-widest">Your swiped faces will be stored here.</p>
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-zinc-950 border-t border-zinc-900 mt-40 py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-8 h-8 bg-emerald-500 rounded-xl flex items-center justify-center text-zinc-950">
                  <Sparkles size={16} />
                </div>
                <span className="font-display font-bold tracking-tight text-xl">FaceFusion Pro</span>
              </div>
              <p className="text-zinc-500 text-xs uppercase tracking-[0.2em] leading-loose max-w-sm">
                Advanced AI Face Swapping Technology. <br />
                Crafted for precision and realism. <br />
                <span className="text-emerald-500 font-bold mt-2 block">Subscribe to RISHU 👻</span>
              </p>
            </div>
            <div className="flex md:justify-end gap-12">
              <div>
                <h5 className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400 mb-6">Legal</h5>
                <ul className="space-y-4">
                  <li><a href="#" className="text-[10px] text-zinc-600 hover:text-emerald-500 transition-colors uppercase tracking-widest font-bold">Privacy</a></li>
                  <li><a href="#" className="text-[10px] text-zinc-600 hover:text-emerald-500 transition-colors uppercase tracking-widest font-bold">Terms</a></li>
                </ul>
              </div>
              <div>
                <h5 className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400 mb-6">Social</h5>
                <ul className="space-y-4">
                  <li><a href="#" className="text-[10px] text-zinc-600 hover:text-emerald-500 transition-colors uppercase tracking-widest font-bold">Twitter</a></li>
                  <li><a href="#" className="text-[10px] text-zinc-600 hover:text-emerald-500 transition-colors uppercase tracking-widest font-bold">Instagram</a></li>
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-20 pt-12 border-t border-zinc-900 flex flex-col md:flex-row justify-between items-center gap-6">
            <p className="text-[10px] text-zinc-600 uppercase tracking-widest font-bold">
              &copy; {new Date().getFullYear()} FaceFusion Pro AI. All rights reserved.
            </p>
            <div className="flex items-center gap-6">
              <span className="text-[10px] text-zinc-600 uppercase tracking-widest font-bold">Status: Operational</span>
              <span className="text-[10px] text-zinc-600 uppercase tracking-widest font-bold">Region: Global</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
