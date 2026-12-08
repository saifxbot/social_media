'use client';

import { AIPostSuggestions } from '@/components/ai';
import { CreatePostModalLauncher } from '../posts';

export default function ShareThoughts() {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-[32px] font-normal leading-[1.4] text-black sm:text-[40px]">
        Feel free to share
        <br />
        your thoughts
      </h2>

      <CreatePostModalLauncher />

      <AIPostSuggestions />
    </div>
  );
}
