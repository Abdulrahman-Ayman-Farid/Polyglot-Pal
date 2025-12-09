import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Language, TranscriptItem } from '../types';
import { createPcmBlob, decodeAudioData, base64ToUint8Array } from '../utils/audioUtils';
import AudioVisualizer from './AudioVisualizer';
import ChatMessage from './ChatMessage';
import { 
  MicrophoneIcon, 
  StopIcon, 
  SpeakerWaveIcon, 
  XMarkIcon,
  LanguageIcon 
} from '@heroicons/react/24/solid';

const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-09-2025';

interface LanguageTutorProps {
  onBack: () => void;
  selectedLanguage: Language;
}

const LanguageTutor: React.FC<LanguageTutorProps> = ({ onBack, selectedLanguage }) => {
  // State
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [isMicOn, setIsMicOn] = useState(true);

  // Refs for audio and session management
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputNodeRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  
  // Transcripts accumulation refs (to handle streaming updates)
  const currentInputTransRef = useRef('');
  const currentOutputTransRef = useRef('');

  // Helper to append/update transcript
  const updateTranscript = useCallback((role: 'user' | 'model', text: string, isComplete: boolean) => {
    setTranscripts(prev => {
      const last = prev[prev.length - 1];
      // If the last message is from the same role and incomplete, update it
      if (last && last.role === role && !last.isComplete) {
        return [
          ...prev.slice(0, -1),
          { ...last, text, isComplete, timestamp: new Date() }
        ];
      }
      // Otherwise add new message
      return [
        ...prev,
        { id: Date.now().toString(), role, text, isComplete, timestamp: new Date() }
      ];
    });
  }, []);

  const cleanupAudio = useCallback(() => {
    // Stop all playing sources
    if (audioSourcesRef.current) {
      for (const source of audioSourcesRef.current) {
        try { source.stop(); } catch (e) { /* ignore */ }
      }
      audioSourcesRef.current.clear();
    }

    // Close contexts
    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }

    // Reset refs
    sessionPromiseRef.current = null;
    inputSourceRef.current = null;
    processorRef.current = null;
    outputNodeRef.current = null;
    outputAnalyserRef.current = null;
    nextStartTimeRef.current = 0;
    
    currentInputTransRef.current = '';
    currentOutputTransRef.current = '';
  }, []);

  const connect = async () => {
    setError(null);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Initialize Audio Contexts
      // Input: 16kHz for Gemini
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      // Output: 24kHz from Gemini
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      inputAudioContextRef.current = inputCtx;
      outputAudioContextRef.current = outputCtx;

      // Setup output path for visualizer
      const outputNode = outputCtx.createGain();
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 512;
      outputNode.connect(analyser);
      analyser.connect(outputCtx.destination);
      
      outputNodeRef.current = outputNode;
      outputAnalyserRef.current = analyser;

      // Get Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // System Instructions based on language
      const systemInstruction = `You are a friendly, patient, and encouraging language tutor helping the user practice ${selectedLanguage}. 
      Speak naturally but clearly. 
      Correct significant grammatical errors gently by rephrasing correctly before continuing the conversation. 
      Keep your responses concise (under 40 words) to encourage back-and-forth dialogue. 
      If the user speaks a different language, politely remind them to practice ${selectedLanguage}.`;

      // Config
      const config = {
        systemInstruction: systemInstruction,
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      };

      // Connect to Live API
      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        config,
        callbacks: {
          onopen: () => {
            console.log('Session connected');
            setIsConnected(true);
            
            // Setup Input Processing
            const source = inputCtx.createMediaStreamSource(stream);
            inputSourceRef.current = source;
            
            // 4096 buffer size, 1 input channel, 1 output channel
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (!isMicOn) return; // Mute logic
              
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createPcmBlob(inputData);
              
              if (sessionPromiseRef.current) {
                 sessionPromiseRef.current.then(session => {
                    session.sendRealtimeInput({ media: pcmBlob });
                 });
              }
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            // 1. Handle Audio Output
            const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              try {
                const audioBuffer = await decodeAudioData(
                  base64ToUint8Array(base64Audio),
                  outputCtx,
                  24000,
                  1
                );

                const source = outputCtx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputNode);

                // Schedule playback
                // Ensure nextStartTime is at least currentTime
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
                source.start(nextStartTimeRef.current);
                
                // Advance cursor
                nextStartTimeRef.current += audioBuffer.duration;
                
                // Track source for cleanup
                audioSourcesRef.current.add(source);
                source.onended = () => audioSourcesRef.current.delete(source);
              } catch (err) {
                console.error("Error decoding audio:", err);
              }
            }

            // 2. Handle Transcription
            const outTrans = msg.serverContent?.outputTranscription;
            if (outTrans?.text) {
              currentOutputTransRef.current += outTrans.text;
              updateTranscript('model', currentOutputTransRef.current, false);
            }

            const inTrans = msg.serverContent?.inputTranscription;
            if (inTrans?.text) {
              currentInputTransRef.current += inTrans.text;
              updateTranscript('user', currentInputTransRef.current, false);
            }

            // 3. Handle Turn Completion (Commit transcripts)
            if (msg.serverContent?.turnComplete) {
              if (currentInputTransRef.current) {
                 updateTranscript('user', currentInputTransRef.current, true);
                 currentInputTransRef.current = '';
              }
              if (currentOutputTransRef.current) {
                 updateTranscript('model', currentOutputTransRef.current, true);
                 currentOutputTransRef.current = '';
              }
            }

            // 4. Handle Interruption
            if (msg.serverContent?.interrupted) {
              // Stop all currently playing audio
              audioSourcesRef.current.forEach(s => {
                try { s.stop(); } catch (e) {}
              });
              audioSourcesRef.current.clear();
              nextStartTimeRef.current = 0; // Reset cursor
              
              // Mark current output as complete/interrupted
              if (currentOutputTransRef.current) {
                  updateTranscript('model', currentOutputTransRef.current + " ...", true);
                  currentOutputTransRef.current = '';
              }
            }
          },
          onclose: () => {
            console.log("Session closed");
            setIsConnected(false);
            cleanupAudio();
          },
          onerror: (err) => {
            console.error("Session error:", err);
            setError("Connection error. Please try again.");
            setIsConnected(false);
            cleanupAudio();
          }
        }
      });
      
      sessionPromiseRef.current = sessionPromise;

    } catch (e: any) {
      console.error(e);
      setError(e.message || "Failed to start session");
      cleanupAudio();
    }
  };

  const disconnect = async () => {
    if (sessionPromiseRef.current) {
      const session = await sessionPromiseRef.current;
      session.close();
    }
    // Cleanup is handled in onclose, but we force it here just in case
    cleanupAudio();
    setIsConnected(false);
    onBack();
  };

  const toggleMic = () => {
    setIsMicOn(prev => !prev);
  };

  // Initial connect on mount
  useEffect(() => {
    connect();
    // Cleanup on unmount
    return () => {
      // We can't await in cleanup, so we trigger the close and let side effects handle it
      if (sessionPromiseRef.current) {
        sessionPromiseRef.current.then(s => s.close());
      }
      cleanupAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount

  // Auto-scroll transcript
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  return (
    <div className="flex flex-col h-full relative">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 p-4 bg-slate-900/80 backdrop-blur-md flex justify-between items-center border-b border-slate-700">
        <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-sm font-medium text-green-400">Live • {selectedLanguage}</span>
        </div>
        <button 
          onClick={disconnect}
          className="p-2 hover:bg-slate-700 rounded-full transition-colors text-slate-400 hover:text-white"
        >
          <XMarkIcon className="w-6 h-6" />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col pt-16 pb-32 overflow-hidden">
        
        {/* Visualizer Area */}
        <div className="h-48 flex items-center justify-center px-4 shrink-0">
          <div className="w-full max-w-2xl bg-slate-800/50 rounded-xl border border-slate-700/50 p-4 shadow-inner">
             <AudioVisualizer 
               analyser={outputAnalyserRef.current} 
               isActive={isConnected} 
               color="#818cf8" // Indigo 400
             />
          </div>
        </div>

        {/* Transcript Area */}
        <div className="flex-1 overflow-y-auto px-4 py-4 scrollbar-hide">
            <div className="max-w-2xl mx-auto flex flex-col justify-end min-h-full">
              {transcripts.length === 0 && (
                <div className="text-center text-slate-500 my-auto">
                    <p className="mb-2 text-xl">👋</p>
                    <p>Start speaking to practice {selectedLanguage}!</p>
                </div>
              )}
              {transcripts.map((item) => (
                <ChatMessage key={item.id} item={item} />
              ))}
              <div ref={transcriptEndRef} />
            </div>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-slate-900 to-transparent z-20">
         <div className="max-w-md mx-auto flex justify-center items-center gap-6">
            
            <button 
              onClick={toggleMic}
              className={`p-4 rounded-full shadow-lg transition-all transform hover:scale-105 active:scale-95 ${
                isMicOn 
                  ? 'bg-white text-slate-900 hover:bg-slate-200' 
                  : 'bg-red-500 text-white hover:bg-red-600'
              }`}
            >
              {isMicOn ? <MicrophoneIcon className="w-8 h-8" /> : <div className="relative"><MicrophoneIcon className="w-8 h-8" /><div className="absolute inset-0 flex items-center justify-center"><div className="w-full h-0.5 bg-white rotate-45"></div></div></div>}
            </button>
            
            <button 
                onClick={disconnect}
                className="p-4 rounded-full bg-slate-800 text-red-400 hover:bg-slate-700 hover:text-red-300 border border-slate-700 shadow-lg transition-all"
            >
                <StopIcon className="w-8 h-8" />
            </button>
         </div>
         {error && (
             <div className="mt-4 text-center text-red-400 text-sm bg-red-900/20 py-2 rounded">
                 {error}
             </div>
         )}
      </div>
    </div>
  );
};

export default LanguageTutor;