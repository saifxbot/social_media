'use client';

export default function BackgroundCircles() {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className="absolute -right-60 -top-60 h-[600px] w-[600px] rounded-full opacity-20"
        style={{
          background: 'radial-gradient(circle, #C3A670 0%, transparent 70%)',
        }}
      />
      <div
        className="absolute -left-60 -top-60 h-[600px] w-[600px] rounded-full opacity-30"
        style={{
          background: 'radial-gradient(circle, #5FA0FA 0%, transparent 70%)',
        }}
      />
    </div>
  );
}
