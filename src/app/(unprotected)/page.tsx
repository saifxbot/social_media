import { ButtonLink } from '@/components/shared/ui/button';
import { Feather } from '@/svg_components';
import React from 'react';
import Link from 'next/link';

// Feature Card Component
function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="group rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-2xl transition-transform group-hover:scale-110">
        {icon}
      </div>
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}

// Stats Card Component
function StatCard({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <p className="text-3xl font-bold text-primary sm:text-4xl">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

// Testimonial Card Component
function TestimonialCard({
  quote,
  author,
  role,
  avatar,
}: {
  quote: string;
  author: string;
  role: string;
  avatar: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="mb-4 text-muted-foreground">&ldquo;{quote}&rdquo;</p>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-lg">{avatar}</div>
        <div>
          <p className="font-semibold">{author}</p>
          <p className="text-sm text-muted-foreground">{role}</p>
        </div>
      </div>
    </div>
  );
}

export default async function Page() {
  return (
    <main className="overflow-hidden">
      {/* Hero Section */}
      <section className="relative px-4 pb-16 pt-12 sm:pb-24 sm:pt-20">
        {/* Background gradient effects */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-80 w-80 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -right-40 top-20 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-4xl text-center">
          {/* Logo */}
          <div className="mb-8 flex items-center justify-center gap-4">
            <Feather className="h-16 w-16 stroke-primary sm:h-20 sm:w-20" />
            <span className="text-5xl font-bold text-primary sm:text-6xl">Amanah</span>
          </div>

          {/* Tagline badge */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-2">
            <span className="text-lg">🕌</span>
            <span className="text-sm font-medium text-primary">Your one-stop social world for the Ummah</span>
          </div>

          {/* Main headline */}
          <h1 className="mb-6 text-3xl font-bold leading-tight sm:text-5xl lg:text-6xl">
            Connect, Share & Inspire
            <span className="mt-2 block text-primary">The Islamic Community</span>
          </h1>

          {/* Description */}
          <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground sm:text-xl">
            A modern social media platform combining the best of video sharing and social networking, designed
            specifically for Muslims worldwide. Powered by AI for smarter content creation.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <ButtonLink href="/register" size="medium" className="w-full sm:w-auto">
              Get Started Free
            </ButtonLink>
          </div>

          {/* Social proof */}
          <p className="mt-8 text-sm text-muted-foreground">Join thousands of Muslims already connecting on Amanah</p>
        </div>
      </section>

      {/* Stats Section */}
      <section className="border-y border-border bg-card/50 px-4 py-12">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-8 sm:grid-cols-4">
          <StatCard value="10K+" label="Active Users" />
          <StatCard value="50K+" label="Posts Shared" />
          <StatCard value="100K+" label="Videos Watched" />
          <StatCard value="99.9%" label="Uptime" />
        </div>
      </section>

      {/* Features Section */}
      <section className="px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold sm:text-4xl">Everything You Need in One Platform</h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              Amanah combines the best features of modern social media with AI-powered tools to help you create, share,
              and connect meaningfully.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <FeatureCard
              icon="📹"
              title="Video Sharing"
              description="Upload, watch, and share videos with your community. YouTube-like experience with multi-quality streaming."
            />
            <FeatureCard
              icon="📝"
              title="Posts & Stories"
              description="Share your thoughts, images, and updates. Engage with likes, comments, and shares."
            />
            <FeatureCard
              icon="🤖"
              title="AI Assistance"
              description="Get smart suggestions for captions, hashtags, and content optimization powered by AI."
            />
            <FeatureCard
              icon="👥"
              title="Community Building"
              description="Follow creators, build your audience, and discover like-minded Muslims worldwide."
            />
            <FeatureCard
              icon="🔔"
              title="Real-time Notifications"
              description="Stay updated with instant notifications for likes, comments, follows, and mentions."
            />
            <FeatureCard
              icon="🌙"
              title="Dark & Light Modes"
              description="Beautiful themes designed for comfortable viewing day and night."
            />
          </div>
        </div>
      </section>

      {/* Video Platform Preview */}
      <section className="bg-card/50 px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1">
                <span>🎬</span>
                <span className="text-sm font-medium text-primary">Video Platform</span>
              </div>
              <h2 className="mb-4 text-3xl font-bold sm:text-4xl">Share Your Voice Through Video</h2>
              <p className="mb-6 text-muted-foreground">
                Upload and share videos with your community. Our platform supports multiple quality options,
                auto-generated thumbnails, and smooth streaming for the best viewing experience.
              </p>
              <ul className="space-y-3">
                {[
                  'Multi-quality transcoding (720p, 480p)',
                  'Automatic thumbnail generation',
                  'AI-powered title & description suggestions',
                  'Engagement analytics & insights',
                ].map((feature) => (
                  <li key={feature} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs text-primary">
                      ✓
                    </span>
                    <span className="text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <ButtonLink href="/feed" size="medium">
                  Explore Videos
                </ButtonLink>
              </div>
            </div>

            {/* Mock Video Grid Preview */}
            <div className="grid grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="group overflow-hidden rounded-xl bg-muted">
                  <div className="relative aspect-video bg-gradient-to-br from-primary/20 to-primary/5">
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/90">
                        <span className="ml-1 text-white">▶</span>
                      </div>
                    </div>
                    <span className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-0.5 text-xs text-white">
                      {`${Math.floor(Math.random() * 20) + 5}:${String(Math.floor(Math.random() * 60)).padStart(
                        2,
                        '0',
                      )}`}
                    </span>
                  </div>
                  <div className="p-3">
                    <div className="h-3 w-3/4 rounded bg-muted-foreground/20" />
                    <div className="mt-2 h-2 w-1/2 rounded bg-muted-foreground/10" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* AI Features Section */}
      <section className="px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            {/* AI Demo Card */}
            <div className="order-2 lg:order-1">
              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="mb-4 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/20">🤖</span>
                  <span className="font-semibold">AI Writing Assistant</span>
                </div>
                <div className="space-y-3">
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-sm text-muted-foreground">Your draft:</p>
                    <p className="mt-1">&ldquo;Just finished reading an amazing book&rdquo;</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">AI Suggestions:</span>
                    <div className="h-1 flex-1 animate-pulse rounded bg-primary/30" />
                  </div>
                  <div className="space-y-2">
                    {['✨ Make it engaging', '📚 Add book details', '#️⃣ Suggest hashtags'].map((suggestion) => (
                      <button
                        key={suggestion}
                        className="w-full rounded-lg border border-border p-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5">
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1">
                <span>✨</span>
                <span className="text-sm font-medium text-primary">AI-Powered</span>
              </div>
              <h2 className="mb-4 text-3xl font-bold sm:text-4xl">Create Better Content with AI</h2>
              <p className="mb-6 text-muted-foreground">
                Our AI assistant helps you craft the perfect posts, captions, and video descriptions. Get suggestions
                for tone, engagement, and hashtags in seconds.
              </p>
              <ul className="space-y-3">
                {[
                  'Grammar & tone improvements',
                  'Viral hook suggestions',
                  'Hashtag recommendations',
                  'Image caption generator',
                  'Video title optimizer',
                ].map((feature) => (
                  <li key={feature} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs text-primary">
                      ✓
                    </span>
                    <span className="text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="bg-card/50 px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold sm:text-4xl">Loved by the Community</h2>
            <p className="text-muted-foreground">See what Muslims around the world are saying about Amanah</p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <TestimonialCard
              quote="Finally a social platform that understands our community's values. The content here is meaningful and uplifting."
              author="Fatima Ahmed"
              role="Content Creator"
              avatar="👩"
            />
            <TestimonialCard
              quote="The AI suggestions are incredibly helpful. It's made creating content so much easier while keeping my authentic voice."
              author="Omar Hassan"
              role="Islamic Scholar"
              avatar="👨"
            />
            <TestimonialCard
              quote="Love the video platform! High quality streaming and a clean interface. Perfect for sharing educational content."
              author="Aisha Malik"
              role="Educator"
              avatar="👩"
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-4xl">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary/80 p-8 text-center sm:p-12">
            {/* Background pattern */}
            <div className="pointer-events-none absolute inset-0 opacity-10">
              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full border-4 border-white" />
              <div className="absolute -bottom-10 -left-10 h-60 w-60 rounded-full border-4 border-white" />
            </div>

            <div className="relative">
              <h2 className="mb-4 text-3xl font-bold text-white sm:text-4xl">Ready to Join the Community?</h2>
              <p className="mx-auto mb-8 max-w-xl text-white/80">
                Start connecting with Muslims worldwide. Share your story, discover inspiring content, and be part of a
                growing community.
              </p>
              <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Link
                  href="/register"
                  className="inline-flex w-full items-center justify-center rounded-full bg-white px-8 py-3 font-semibold text-primary transition-transform hover:scale-105 sm:w-auto">
                  Create Free Account
                </Link>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center rounded-full border-2 border-white/30 px-8 py-3 font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto">
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
