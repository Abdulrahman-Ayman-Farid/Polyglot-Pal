export enum Language {
  SPANISH = 'Spanish',
  FRENCH = 'French',
  GERMAN = 'German',
  JAPANESE = 'Japanese',
  MANDARIN = 'Mandarin Chinese',
  ENGLISH = 'English',
  ITALIAN = 'Italian',
  KOREAN = 'Korean'
}

export interface TranscriptItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  isComplete: boolean;
  timestamp: Date;
}

export interface VoiceConfig {
  voiceName: string;
}
