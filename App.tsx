import React, { useState } from 'react';
import LanguageTutor from './components/LanguageTutor';
import { Language } from './types';
import { SparklesIcon } from '@heroicons/react/24/solid';

const App: React.FC = () => {
  const [sessionActive, setSessionActive] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(Language.SPANISH);

  const startSession = () => {
    setSessionActive(true);
  };

  const endSession = () => {
    setSessionActive(false);
  };

  if (sessionActive) {
    return (
      <div className="h-screen w-screen bg-slate-900 text-white overflow-hidden">
        <LanguageTutor onBack={endSession} selectedLanguage={selectedLanguage} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full space-y-8">
        
        <div className="text-center space-y-4">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-xl mb-4">
                <SparklesIcon className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-violet-400">
                Polyglot Pal
            </h1>
            <p className="text-slate-400 text-lg">
                Your real-time AI conversation partner.
                <br />
                Pick a language and start talking.
            </p>
        </div>

        <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300 uppercase tracking-wider">Target Language</label>
                <div className="grid grid-cols-2 gap-3">
                    {Object.values(Language).map((lang) => (
                        <button
                            key={lang}
                            onClick={() => setSelectedLanguage(lang)}
                            className={`px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                                selectedLanguage === lang 
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20 ring-1 ring-blue-400' 
                                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600 hover:text-white'
                            }`}
                        >
                            {lang}
                        </button>
                    ))}
                </div>
            </div>

            <button
                onClick={startSession}
                className="w-full py-4 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-xl font-bold text-lg shadow-lg shadow-blue-900/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
                Start Conversation
            </button>
        </div>

        <div className="text-center text-xs text-slate-600">
            Powered by Gemini 2.5 Flash Native Audio
        </div>

      </div>
    </div>
  );
};

export default App;