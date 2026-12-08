'use client';

import { ForwardArrow } from '@/svg_components';

interface GenerateIdeasBannerProps {
  message?: string;
  buttonText?: string;
  onButtonClick?: () => void;
}

export default function GenerateIdeasBanner({
  message = 'Need inspiration? Let AI help you craft the perfect post',
  buttonText = 'Generate Ideas',
  onButtonClick,
}: GenerateIdeasBannerProps) {
  return (
    <div
      className="relative flex h-[60px] w-full items-center justify-between rounded-full px-6"
      style={{
        background: 'linear-gradient(180deg, #5FA0FA -25.58%, #253C5D 110.33%)',
      }}>
      <span className="text-sm font-light text-white">{message}</span>
      <button
        onClick={onButtonClick}
        className="ml-4 flex h-10 shrink-0 items-center gap-2 rounded-full border-2 border-primary bg-primary px-6 text-sm font-medium text-white">
        <span className="text-yellow-300">✨</span> {buttonText}
        <ForwardArrow className="h-5 w-5" stroke="white" />
      </button>
    </div>
  );
}
