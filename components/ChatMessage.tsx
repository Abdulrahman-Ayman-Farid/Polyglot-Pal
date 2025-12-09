import React from 'react';
import { TranscriptItem } from '../types';

interface ChatMessageProps {
  item: TranscriptItem;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ item }) => {
  const isUser = item.role === 'user';
  
  return (
    <div className={`flex w-full mb-4 ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div 
        className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-sm ${
          isUser 
            ? 'bg-blue-600 text-white rounded-br-sm' 
            : 'bg-slate-800 text-slate-100 rounded-bl-sm border border-slate-700'
        }`}
      >
        <div className="text-xs opacity-50 mb-1 font-medium uppercase tracking-wide">
          {isUser ? 'You' : 'Tutor'}
        </div>
        <p className="whitespace-pre-wrap leading-relaxed">
          {item.text}
          {!item.isComplete && <span className="animate-pulse">|</span>}
        </p>
      </div>
    </div>
  );
};

export default ChatMessage;