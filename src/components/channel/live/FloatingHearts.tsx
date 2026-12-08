'use client';

import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';

interface HeartInstance {
  id: number;
  x: number; // Percentage offset from left
  scale: number;
  color: string;
}

const COLORS = [
  '#FF2D55', // Red
  '#FF9500', // Orange
  '#4CD964', // Green
  '#5AC8FA', // Light Blue
  '#5856D6', // Purple
  '#FF2D55', // Hot Pink
];

export function FloatingHearts({ triggerCount }: { triggerCount: number }) {
  const [hearts, setHearts] = useState<HeartInstance[]>([]);

  useEffect(() => {
    if (triggerCount === 0) return;

    // Spawn a heart instance
    const id = Date.now() + Math.random();
    const newHeart: HeartInstance = {
      id,
      x: Math.random() * 60 + 20, // 20% to 80% to center floating hearts over the button area
      scale: Math.random() * 0.4 + 0.8, // Scale between 0.8 - 1.2
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };

    setHearts((prev) => [...prev, newHeart]);

    // Cleanup heart after animation completes (1.8 seconds match the CSS duration)
    const timer = setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1800);

    return () => clearTimeout(timer);
  }, [triggerCount]);

  return (
    <div className="pointer-events-none absolute inset-0 z-50 overflow-hidden">
      <style>{`
        @keyframes floatUp {
          0% {
            transform: translateY(100%) scale(0.5);
            opacity: 0;
          }
          15% {
            opacity: 1;
            transform: translateY(70%) scale(1.1);
          }
          100% {
            transform: translateY(-110%) translateX(var(--sway)) scale(0.7);
            opacity: 0;
          }
        }
        .floating-heart {
          position: absolute;
          bottom: 10px;
          animation: floatUp 1.6s cubic-bezier(0.25, 1, 0.5, 1) forwards;
        }
      `}</style>
      {hearts.map((heart) => {
        const sway = Math.floor(Math.random() * 60 - 30); // Sway left/right -30px to 30px
        return (
          <div
            key={heart.id}
            className="floating-heart"
            style={{
              left: `${heart.x}%`,
              transform: `scale(${heart.scale})`,
              color: heart.color,
              fill: heart.color,
              // @ts-ignore
              '--sway': `${sway}px`,
            }}>
            <Heart size={20} className="drop-shadow-md" />
          </div>
        );
      })}
    </div>
  );
}
