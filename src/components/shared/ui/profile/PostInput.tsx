'use client';

import { Link2, Mic } from 'lucide-react';

interface PostInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onSend?: () => void;
  onMicClick?: () => void;
}

export default function PostInput({
  value,
  onChange,
  placeholder = 'Insights, reflections, and ideas are welcome',
  onSend,
  onMicClick,
}: PostInputProps) {
  return (
    <div className="relative flex h-[60px] w-full items-center gap-3 rounded-full bg-white px-4 shadow-[0_5px_20px_0_rgba(0,0,0,0.10)]">
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-200">
        <Link2 className="h-5 w-5 text-black" />
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm font-light text-slate-900 outline-none placeholder:text-slate-500"
      />
      <button type="button" onClick={onMicClick} className="flex h-10 w-10 shrink-0 items-center justify-center">
        <Mic className="h-5 w-5 text-black" />
      </button>
      <button className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-white transition-colors hover:bg-primary/90">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" color="#5ea0fb" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
        </svg>
      </button>
    </div>
  );
}
