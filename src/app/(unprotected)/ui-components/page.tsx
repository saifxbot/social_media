'use client';

import { type ReactNode, useContext, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Compass,
  Heart,
  HeartPulse,
  Image as ImageIcon,
  LogIn,
  Moon,
  Settings,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { ThemeContext } from '@/contexts/ThemeContext';
import { DiscoverCardSkeleton, DiscoverCategoryItem, DiscoverEmptyState, SponsoredCard } from '@/components/discovery';
import {
  AmanahAvatar,
  AmanahAdCard,
  AmanahAvatarGroup,
  AmanahBadge,
  AmanahBusinessPageCard,
  AmanahBusinessStatCard,
  AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahCampaignCard,
  AmanahCheckbox,
  AmanahChip,
  AmanahEmptyState,
  AmanahGalleryCard,
  AmanahIcon,
  AmanahChannelCard,
  AmanahCommentRow,
  AmanahConversationHeader,
  AmanahConversationItem,
  AmanahEngagementBar,
  AmanahFeaturedVideoCard,
  AmanahFollowRow,
  AmanahHeroVideo,
  AmanahMediaTile,
  AmanahInput,
  AmanahMediaCard,
  AmanahMediaViewer,
  AmanahMenu,
  AmanahMenuItem,
  AmanahMenuSeparator,
  AmanahMessageBubble,
  AmanahMessageComposer,
  AmanahNavItem,
  AmanahNotificationItem,
  AmanahPhotoCard,
  AmanahPlaylistCard,
  AmanahPostCard,
  AmanahProfileCompletionCard,
  AmanahProfileHeader,
  AmanahProfileIntro,
  AmanahSegmentedControl,
  AmanahSelect,
  AmanahSettingsRow,
  AmanahSettingsSection,
  AmanahShortsCard,
  AmanahSkeleton,
  AmanahSocialButton,
  AmanahSpinner,
  AmanahSwitch,
  AmanahTab,
  AmanahTabList,
  AmanahTabPanel,
  AmanahTabs,
  AmanahTextarea,
  AmanahTypography,
  AmanahVideoCard,
} from '@/components/shared/amanah';
import styles from './showcase.module.css';

const avatar = '/images/avatars/avatar-9.png';
const photo = '/images/sponsors/061a261f794dbd3d95980fd30661b8ba683812a7.png';
const gallery = [
  { id: 1, src: photo, alt: 'Amanah gallery preview' },
  { id: 2, src: '/images/sponsors/fca7ef9630d89f97281dbe0c64a17123abf365f6.png', alt: 'Gallery item' },
  {
    id: 3,
    src: '/images/sponsors/bc943eeb8d0c264a26738a30a9793ab4ad1bc9a1.png',
    alt: 'Video item',
    type: 'video' as const,
  },
  { id: 4, src: '/images/sponsors/907e713f2f55bee2b84e60134dba8b5250da43f2.png', alt: 'Gallery item' },
  { id: 5, src: '/images/sponsors/65b7b811019d78e670c894b969d220b3535dff4a.png', alt: 'Hidden gallery item' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <AmanahTypography as="h2" variant="heading">
        {title}
      </AmanahTypography>
      {children}
    </section>
  );
}

export default function UiComponentsPage() {
  const { theme, handleThemeChange } = useContext(ThemeContext);
  const [isDark, setIsDark] = useState(false);
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [segment, setSegment] = useState('signin');
  const [navActive, setNavActive] = useState('discover');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');
  const [discoverCategory, setDiscoverCategory] = useState('discover');

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, [theme]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      handleThemeChange('dark');
    } else {
      document.documentElement.classList.remove('dark');
      handleThemeChange('light');
    }
  };

  return (
    <main dir={direction}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <AmanahTypography as="h1" variant="display">
              Amanah Shared UI
            </AmanahTypography>
            <AmanahTypography muted>Focused sprint review · light, dark, LTR and RTL</AmanahTypography>
          </div>
          <div className={styles.controls}>
            <AmanahButton
              variant="outline"
              size="small"
              onClick={() => setDirection(direction === 'ltr' ? 'rtl' : 'ltr')}>
              {direction.toUpperCase()}
            </AmanahButton>
            <AmanahButton
              variant="ghost"
              size="small"
              leadingIcon={isDark ? <Sun size={16} /> : <Moon size={16} />}
              onClick={toggleTheme}>
              {isDark ? 'Light' : 'Dark'}
            </AmanahButton>
          </div>
        </header>

        <Section title="Buttons">
          <div className={styles.row}>
            <AmanahButton>Primary</AmanahButton>
            <AmanahButton variant="secondary">Secondary</AmanahButton>
            <AmanahButton variant="outline">Outline</AmanahButton>
            <AmanahButton variant="ghost">Ghost</AmanahButton>
            <AmanahButton variant="danger">Danger</AmanahButton>
            <AmanahButton loading>Loading</AmanahButton>
            <AmanahButton disabled>Disabled</AmanahButton>
            <AmanahButton size="large" trailingIcon={<ArrowRight size={18} />}>
              Continue
            </AmanahButton>
          </div>
          <div className={styles.row}>
            {/* Figma renders the official Google glyph here; the showcase uses a
                neutral icon rather than approximating the brand mark. */}
            <AmanahSocialButton icon={<LogIn size={20} />} fullWidth={false}>
              Or sign in with Google
            </AmanahSocialButton>
            <AmanahSocialButton fullWidth={false} loading>
              Signing in
            </AmanahSocialButton>
            <AmanahSocialButton fullWidth={false} disabled>
              Unavailable
            </AmanahSocialButton>
          </div>
        </Section>

        <Section title="Cards">
          <div className={styles.grid}>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Post card</AmanahTypography>
              <AmanahPostCard
                authorName="Amanah Community"
                authorAvatar={avatar}
                timestamp="12 minutes ago"
                content="A reusable post card composed from shared Amanah primitives."
                like={{ count: 124, selected: true }}
                comment={{ count: 18 }}
                repost={{ count: 7 }}
                media={<img src={photo} alt="Post preview" className={styles.media} />}
              />
            </div>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Photo card</AmanahTypography>
              <AmanahPhotoCard
                src={photo}
                alt="Amanah photo preview"
                title="Photo card"
                caption="Wide content variant with an optional action."
                action={
                  <AmanahButton variant="ghost" size="small">
                    View
                  </AmanahButton>
                }
              />
            </div>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Video card</AmanahTypography>
              <AmanahVideoCard
                thumbnail={photo}
                alt="Video preview"
                title="Building stronger communities together"
                duration="03:24"
                authorName="Amanah Media"
                authorAvatar={avatar}
                metadata="2.4K views · 1 hour ago"
              />
            </div>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Gallery card</AmanahTypography>
              <AmanahGalleryCard items={gallery} />
            </div>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Loading post card</AmanahTypography>
              <AmanahPostCard authorName="Loading state" timestamp="" loading />
            </div>
            <div className={styles.cardItem}>
              <AmanahTypography variant="title">Outlined card</AmanahTypography>
              <AmanahCard variant="outlined">
                <AmanahCardBody>
                  <AmanahTypography variant="title">Base card</AmanahTypography>
                  <AmanahTypography muted className="mt-2">
                    Composable surface for content required by the reviewed components.
                  </AmanahTypography>
                </AmanahCardBody>
              </AmanahCard>
            </div>
          </div>
        </Section>

        <Section title="Channel cards (Figma-literal geometry)">
          <AmanahTypography variant="label" muted className="mb-2">
            Latest Video · card 1049×349 — player 488×253, text column 438, 24px between them
          </AmanahTypography>
          <AmanahFeaturedVideoCard
            className="mb-8"
            heading="Latest Video"
            thumbnail={photo}
            thumbnailAlt="Latest video preview"
            title="Studying the Deen is not a luxury it is a responsibility"
            description="It's not something we turn to only in hard times, or when life slows down, or when it feels convenient. It's a lifelong duty upon every believer because without knowledge, faith becomes fragile, worship becomes empty habits, and belief becomes culture instead of conviction."
            date="Nov 28, 2025"
            time="5:07 / 15:28"
            progress={0.33}
            buffered={0.5}
            like={{ count: 13 }}
            comment={{ count: 3 }}
            repost={{ count: 0 }}
            liked
          />

          <AmanahTypography variant="label" muted className="mb-2">
            Video · 3 columns, 24px gap — cell 333.67×424
          </AmanahTypography>
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <AmanahMediaCard
                key={i}
                variant="video"
                thumbnail={photo}
                thumbnailAlt="Video preview"
                duration="20:25"
                title="Studying the Deen is not a luxury it is a responsibility"
                description="It's not something we turn to only in hard times, or when life slows down, or when it feels convenient. It's a lifelong duty upon every believer because without knowledge, faith bec…"
                date="Nov 28, 2025"
                like={{ count: 13 }}
                comment={{ count: 3 }}
                repost={{ count: 0 }}
                liked
              />
            ))}
          </div>

          <AmanahTypography variant="label" muted className="mb-2 mt-8">
            Short · 5 columns, 24px gap — cell 190×442, no description, no date
          </AmanahTypography>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <AmanahMediaCard
                key={i}
                variant="short"
                thumbnail={photo}
                thumbnailAlt="Short preview"
                title="Studying the Deen is not a luxury it is a responsibility"
                like={{ count: 13 }}
                comment={{ count: 3 }}
                repost={{ count: 0 }}
                liked
              />
            ))}
          </div>

          <AmanahTypography variant="label" muted className="mb-2 mt-8">
            Post · full width, no media — block 1049×148
          </AmanahTypography>
          <div className="flex flex-col gap-8">
            {[0, 1].map((i) => (
              <AmanahMediaCard
                key={i}
                variant="post"
                title="Studying the Deen is not a luxury it is a responsibility"
                description="It's not something we turn to only in hard times, or when life slows down, or when it feels convenient. It's a lifelong duty upon every believer because without knowledge, faith bec…"
                date="Nov 28, 2025"
                like={{ count: 13 }}
                comment={{ count: 3 }}
                repost={{ count: 0 }}
                liked
              />
            ))}
          </div>

          <AmanahTypography variant="label" muted className="mb-2 mt-8">
            Engagement bar on its own — 20px tall, 16px between items
          </AmanahTypography>
          <div className={styles.row}>
            <AmanahEngagementBar like={{ count: 13 }} comment={{ count: 3 }} repost={{ count: 0 }} liked />
            <AmanahEngagementBar
              like={{ count: 0, onClick: () => {} }}
              comment={{ count: 12, onClick: () => {} }}
              repost={{ count: 4, onClick: () => {} }}
            />
          </div>
        </Section>

        <Section title="Channel cards — Channels page">
          <AmanahTypography variant="label" muted className="mb-2">
            333.67×351 · 3 columns, 24px gap · 24px inset on every side
          </AmanahTypography>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { name: 'Erza Bilalli', handle: 'Erzabbb', verified: true },
              { name: 'Twinies', handle: 'twinies19', verified: false },
              { name: 'Zeida Mahmut', handle: 'Zeeidaa', verified: true },
            ].map((c) => (
              <AmanahChannelCard
                key={c.handle}
                cover={photo}
                coverAlt={`${c.name} channel cover`}
                name={c.name}
                handle={c.handle}
                verified={c.verified}
                bio="In remembrance of Allah, hearts find peace."
                onFollow={() => {}}
              />
            ))}
          </div>
        </Section>

        <Section title="Discover grid — media tiles">
          <AmanahTypography variant="label" muted className="mb-2">
            230×230 square · 3 columns, 24px gap · type badge top-trailing
          </AmanahTypography>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <AmanahMediaTile src={photo} alt="Video item" type="video" onOpen={() => {}} />
            <AmanahMediaTile src={photo} alt="Video item" type="video" onOpen={() => {}} />
            <AmanahMediaTile src={photo} alt="Image item" type="image" onOpen={() => {}} />
            <AmanahMediaTile src={photo} alt="Loading item" type="video" loading />
          </div>
        </Section>

        <Section title="Discover — categories, sponsored and states">
          <AmanahTypography variant="label" muted>
            Reusable category unit, sponsored card, loading skeleton and empty state used by the Discover page.
          </AmanahTypography>

          <div className="flex flex-wrap items-start gap-8 rounded-2xl bg-white p-6 dark:bg-white/5">
            <DiscoverCategoryItem
              label="Discover"
              icon={<Compass className="h-5 w-5 text-blue-500" />}
              color="bg-blue-50"
              selected={discoverCategory === 'discover'}
              onSelect={() => setDiscoverCategory('discover')}
            />
            <DiscoverCategoryItem
              label="Health"
              icon={<HeartPulse className="h-5 w-5 text-red-400" />}
              color="bg-red-50"
              selected={discoverCategory === 'health'}
              onSelect={() => setDiscoverCategory('health')}
            />
            <DiscoverCategoryItem
              label="Shop"
              icon={<ShoppingBag className="h-5 w-5 text-purple-400" />}
              color="bg-purple-50"
              selected={discoverCategory === 'shop'}
              onSelect={() => setDiscoverCategory('shop')}
            />
          </div>

          <div className={styles.grid}>
            <div className="max-w-[260px]">
              <AmanahTypography variant="label" muted className="mb-2">
                Sponsored card
              </AmanahTypography>
              <SponsoredCard name="Tana" image="/images/sponsors/bc943eeb8d0c264a26738a30a9793ab4ad1bc9a1.png" />
            </div>
            <div>
              <AmanahTypography variant="label" muted className="mb-2">
                Discover card skeleton
              </AmanahTypography>
              <DiscoverCardSkeleton />
            </div>
          </div>

          <DiscoverEmptyState />
        </Section>

        <Section title="Ads — shared UI only">
          <AmanahTypography variant="label" muted className="mb-4">
            Presentation components only. They are not connected to campaign or delivery APIs.
          </AmanahTypography>
          <div className="grid gap-6 lg:grid-cols-2">
            <AmanahAdCard
              advertiserName="Amanah Business"
              advertiserAvatar={avatar}
              image={photo}
              headline="Reach the right community"
              description="A privacy-conscious campaign preview using the Amanah visual language."
              callToAction="Learn more"
            />
            <AmanahCampaignCard
              name="Ramadan awareness campaign"
              objective="Brand awareness"
              status="ACTIVE"
              budget="$2,000"
              spent="$860"
              impressions="42.8K"
              clicks="1,240"
              action={
                <AmanahButton size="small" variant="outline">
                  View campaign
                </AmanahButton>
              }
            />
          </div>
        </Section>

        <Section title="Business Pages — shared UI only">
          <AmanahTypography variant="label" muted className="mb-4">
            Reusable page discovery and dashboard primitives. They are not wired into Business Pages screens yet.
          </AmanahTypography>
          <div className="grid gap-6 lg:grid-cols-2">
            <AmanahBusinessPageCard
              name="Al-Noor Organic Market"
              category="Food & Beverage"
              logo={avatar}
              coverPhoto={photo}
              location="Dubai, UAE"
              description="Premium organic and halal-certified groceries from trusted local farms."
              followerLabel="12.4K followers"
              onFollow={() => {}}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <AmanahBusinessStatCard
                label="Page views"
                value="24.8K"
                change="+12.5% this month"
                icon={<BarChart3 className="h-5 w-5" />}
              />
              <AmanahBusinessStatCard label="Followers" value="12.4K" change="+420 this month" />
              <AmanahBusinessStatCard label="Post reach" value="38.2K" change="Last 30 days" />
              <AmanahBusinessStatCard label="Engagement" value="8.6%" change="+1.2% this month" />
            </div>
          </div>
        </Section>

        <Section title="Follow row — one person, loop it yourself">
          <AmanahTypography variant="label" muted className="mb-2">
            The shared unit is a single person. Avatar 44×44 · gap 18 · name 12/16 on two lines · &quot;Follow&quot;
            14/16 underlined
          </AmanahTypography>
          <AmanahFollowRow name="Erza Bilalli" onAction={() => {}} />
          <AmanahFollowRow name="Zeida Mahmut" actionLabel="Following" onAction={() => {}} />
          <div className="w-[235px] rounded-[var(--amanah-radius-media)] bg-[var(--amanah-surface)] p-4">
            <div className="flex flex-col gap-4">
              <AmanahFollowRow name="Adam Al-Sharif" onAction={() => {}} />
            </div>
          </div>
        </Section>

        <Section title="Media viewer — video / reel detail overlay">
          <AmanahTypography muted className="mb-3">
            Built from an exported screen, not from file metadata — spacing is marked [approx] in the source. The
            engagement bar is the same component the channel cards use.
          </AmanahTypography>
          <AmanahButton onClick={() => setViewerOpen(true)}>Open media viewer</AmanahButton>
          <AmanahMediaViewer
            open={viewerOpen}
            onClose={() => setViewerOpen(false)}
            src={photo}
            alt="Video preview"
            title="Studying the Deen is not a luxury it is a responsibility"
            date="Nov 28, 2025"
            like={{ count: 13 }}
            comment={{ count: 3 }}
            repost={{ count: 0 }}
            liked>
            {[0, 1, 2].map((i) => (
              <AmanahCommentRow key={i} authorName="Adam Al-Sharif">
                Real peace doesn&apos;t come from having control over life it comes from trusting.
              </AmanahCommentRow>
            ))}
          </AmanahMediaViewer>
        </Section>

        <Section title="Featured hero video">
          <AmanahHeroVideo
            src="https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"
            poster={photo}
            title="Studying the Deen is not a luxury it is a responsibility"
          />
        </Section>

        <Section title="Notifications — modal and page">
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
            <div className="overflow-hidden rounded-[var(--amanah-radius-lg)] bg-[var(--amanah-bg)]">
              <AmanahTypography variant="title" className="p-4">
                Modal
              </AmanahTypography>
              <AmanahNotificationItem
                variant="modal"
                avatarName="Ashwin Bose"
                actorName="Ashwin Bose"
                message="has sent you a friend request"
                time="2m"
                unread
                onAccept={() => {}}
                onDecline={() => {}}
                onMenuClick={() => {}}
              />
              <AmanahNotificationItem
                variant="modal"
                avatarName="Patrick"
                actorName="Patrick"
                message="added a comment on Islamic History"
                description="Our history carries wisdom. When we remember it, we understand who we are."
              />
            </div>
            <div className="overflow-hidden rounded-[var(--amanah-radius-lg)] bg-[var(--amanah-bg)]">
              <AmanahTypography variant="title" className="p-4">
                Page
              </AmanahTypography>
              <AmanahNotificationItem
                variant="page"
                avatarName="Ashwin Bose"
                actorName="Ashwin Bose"
                message="has sent you a friend request"
                time="5h"
                unread
                onAccept={() => {}}
                onDecline={() => {}}
                onMenuClick={() => {}}
              />
              <AmanahNotificationItem
                variant="page"
                title="New Feature Alert!"
                description="We’re pleased to introduce the latest enhancements in our templating experience."
                time="15h"
                actionLabel="Try now"
                onAction={() => {}}
                onMenuClick={() => {}}
              />
            </div>
          </div>
        </Section>

        <Section title="Messaging — lists, bubbles and composer">
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
            <div className="overflow-hidden rounded-[var(--amanah-radius-lg)] bg-[var(--amanah-bg)]">
              <AmanahConversationItem
                variant="modal"
                name="Ashwin Bose"
                preview="What do you think about this video, m..."
                time="2m"
                unread
                onMenuClick={() => {}}
              />
              <AmanahConversationItem
                variant="page"
                name="Patrick"
                preview="Have you seen the podcast I have uploaded?"
                time="1d"
                onMenuClick={() => {}}
              />
              <AmanahConversationItem
                variant="sidebar"
                name="Amanah Premium"
                preview="We’re pleased to introduce the latest enhancements in our templating experience."
                time="14d"
                actionLabel="Try now"
                onAction={() => {}}
                onMenuClick={() => {}}
              />
            </div>
            <div className="space-y-8 rounded-[var(--amanah-radius-lg)] bg-[var(--amanah-bg)] p-6">
              <AmanahConversationHeader name="Ashwin Bose" onMenuClick={() => {}} />
              <AmanahMessageBubble direction="incoming" time="04:45 PM">
                Oh, hello! All perfectly. I will check it and get back to you soon
              </AmanahMessageBubble>
              <AmanahMessageBubble direction="outgoing" time="04:45 PM">
                Oh, hello! All perfectly. I will check it and get back to you soon
              </AmanahMessageBubble>
              <AmanahMessageBubble
                direction="incoming"
                time="04:45 PM"
                audioSrc="https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3"
                audioDuration="01:24"
              />
              <AmanahMessageComposer
                value={messageDraft}
                onValueChange={setMessageDraft}
                onSend={() => setMessageDraft('')}
                onAttach={() => {}}
                onRecord={() => {}}
              />
            </div>
          </div>
        </Section>

        <Section title="Form controls">
          <div className={styles.formGrid}>
            <AmanahInput label="Display name" placeholder="Enter your name" />
            <AmanahInput label="Email" state="error" message="Enter a valid email address" defaultValue="name@" />
            <AmanahInput label="Username" state="success" message="Username is available" defaultValue="amanah" />
            <AmanahInput label="Loading" loading defaultValue="Checking…" />
            <AmanahSelect label="Category" defaultValue="community">
              <option value="community">Community</option>
              <option value="media">Media</option>
            </AmanahSelect>
            <AmanahInput label="Disabled" disabled defaultValue="Unavailable" />
            <AmanahTextarea label="Message" placeholder="Write a short message" />
            <AmanahCheckbox label="Share with my community" description="You can change this later." defaultChecked />
          </div>
          <div className={styles.row}>
            <AmanahSwitch label="Remember me" defaultChecked />
            <AmanahSwitch label="Email notifications" description="Weekly digest only." />
            <AmanahSwitch label="Disabled" disabled />
            <AmanahSwitch aria-label="Standalone switch" />
          </div>
        </Section>

        <Section title="Segmented control">
          <div className={styles.row}>
            <AmanahSegmentedControl
              label="Account mode"
              value={segment}
              onValueChange={setSegment}
              options={[
                { value: 'signin', label: 'Sign in' },
                { value: 'signup', label: 'Sign up' },
              ]}
            />
            <AmanahSegmentedControl
              label="Range"
              value={segment === 'signin' ? 'day' : 'week'}
              onValueChange={(v) => setSegment(v === 'day' ? 'signin' : 'signup')}
              options={[
                { value: 'day', label: 'Day' },
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month', disabled: true },
              ]}
            />
          </div>
        </Section>

        <Section title="Navigation">
          <div className="flex flex-wrap items-start gap-8">
            <div className="w-[247px] shrink-0 space-y-1">
              {[
                { value: 'discover', label: 'Discover', icon: <Compass size={20} /> },
                { value: 'notifications', label: 'Notifications', icon: <Bell size={20} /> },
                { value: 'settings', label: 'Settings', icon: <Settings size={20} /> },
                { value: 'disabled', label: 'Disabled', icon: <Heart size={20} /> },
              ].map((item) => (
                <AmanahNavItem
                  key={item.value}
                  icon={item.icon}
                  active={navActive === item.value}
                  disabled={item.value === 'disabled'}
                  onClick={() => setNavActive(item.value)}>
                  {item.label}
                </AmanahNavItem>
              ))}
            </div>
            <AmanahMenu>
              <AmanahMenuItem selected>Newest first</AmanahMenuItem>
              <AmanahMenuItem>Oldest first</AmanahMenuItem>
              <AmanahMenuItem>Most liked</AmanahMenuItem>
              <AmanahMenuSeparator />
              <AmanahMenuItem disabled>Unavailable</AmanahMenuItem>
            </AmanahMenu>
          </div>
        </Section>

        <Section title="Tabs">
          <AmanahTabs defaultValue="posts">
            <AmanahTabList>
              <AmanahTab value="posts">Posts</AmanahTab>
              <AmanahTab value="photos">Photos</AmanahTab>
              <AmanahTab value="videos">Videos</AmanahTab>
              <AmanahTab value="disabled" disabled>
                Disabled
              </AmanahTab>
            </AmanahTabList>
            <AmanahTabPanel value="posts" className={styles.panel}>
              Post tab content
            </AmanahTabPanel>
            <AmanahTabPanel value="photos" className={styles.panel}>
              Photo tab content
            </AmanahTabPanel>
            <AmanahTabPanel value="videos" className={styles.panel}>
              Video tab content
            </AmanahTabPanel>
          </AmanahTabs>
        </Section>

        <Section title="Profile & Community Components">
          <div className="space-y-6">
            <AmanahProfileHeader
              name="Sarah Jenkins"
              username="sarah_j"
              avatarUrl={avatar}
              coverPhotoUrl={photo}
              verified
              followerCount={1420}
              followingCount={310}
              subscriptionCount={24}
              canViewSubscriptions
              actions={
                <AmanahButton variant="primary" size="small">
                  Follow
                </AmanahButton>
              }
            />

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="md:col-span-2">
                <AmanahProfileIntro
                  bio="Product Designer & Tech Explorer. Building thoughtful UI systems for the future."
                  items={[
                    { label: 'Work', value: 'Lead Designer at Amanah' },
                    { label: 'Lives in', value: 'London, UK' },
                    { label: 'Website', value: 'https://amanah.app', isLink: true },
                    { label: 'Education', value: 'MSc in Interaction Design' },
                  ]}
                />
              </div>
              <div>
                <AmanahProfileCompletionCard
                  percentage={75}
                  items={[
                    { id: '1', label: 'Basic details', completed: true },
                    { id: '2', label: 'Profile picture', completed: true },
                    { id: '3', label: 'Cover photo', completed: true },
                    { id: '4', label: 'Add a bio', completed: false },
                  ]}
                />
              </div>
            </div>
          </div>
        </Section>

        <Section title="Media & Video Formats">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <AmanahTypography variant="title" className="mb-2">
                Shorts Card (9:16)
              </AmanahTypography>
              <AmanahShortsCard
                title="Behind the scenes of our latest video release!"
                thumbnail={photo}
                views={14200}
                duration="0:45"
              />
            </div>
            <div>
              <AmanahTypography variant="title" className="mb-2">
                Playlist Card
              </AmanahTypography>
              <AmanahPlaylistCard
                title="Full UI Design System Tutorials"
                videoCount={12}
                thumbnail={photo}
                visibility="PUBLIC"
              />
            </div>
            <div className="sm:col-span-2">
              <AmanahTypography variant="title" className="mb-2">
                Empty State View
              </AmanahTypography>
              <div className="rounded-2xl border border-[var(--amanah-border)] p-4">
                <AmanahEmptyState
                  title="No videos found"
                  description="You haven't uploaded any videos yet. Start creating content now."
                  actionLabel="Upload Video"
                />
              </div>
            </div>
          </div>
        </Section>

        <Section title="Settings & Form Controls">
          <AmanahSettingsSection
            title="Notification Preferences"
            description="Manage when and how you receive alerts across Amanah.">
            <AmanahSettingsRow
              title="New Channel Subscriptions"
              description="Receive notifications whenever someone subscribes to your channel."
              action={<AmanahSwitch defaultChecked />}
            />
            <AmanahSettingsRow
              title="Comments & Mentions"
              description="Notify when other users reply or mention you in conversations."
              action={<AmanahSwitch defaultChecked />}
            />
            <AmanahSettingsRow
              title="Marketing Updates"
              description="Receive occasional product announcements and feature newsletters."
              action={<AmanahSwitch />}
              divider={false}
            />
          </AmanahSettingsSection>
        </Section>

        <Section title="Supporting primitives">
          <div className={styles.primitives}>
            <AmanahAvatar name="Amanah User" src={avatar} status="online" />
            <AmanahAvatar name="Amanah User" size="large" />
            <AmanahAvatarGroup
              avatars={[
                { name: 'One', src: avatar },
                { name: 'Two' },
                { name: 'Three' },
                { name: 'Four' },
                { name: 'Five' },
              ]}
              max={3}
            />
            <AmanahBadge>Primary</AmanahBadge>
            <AmanahBadge variant="success">Success</AmanahBadge>
            <AmanahBadge variant="danger">Error</AmanahBadge>
            <AmanahChip selected>Selected</AmanahChip>
            <AmanahChip>Chip</AmanahChip>
            <AmanahSpinner />
            <AmanahIcon size={24} label="Photo">
              <ImageIcon />
            </AmanahIcon>
            <AmanahIcon size={24} label="Favorite">
              <Heart />
            </AmanahIcon>
          </div>
          <div className={styles.skeletons}>
            <AmanahSkeleton className="h-4 w-2/3" />
            <AmanahSkeleton className="h-4 w-1/2" />
          </div>
        </Section>
      </div>
    </main>
  );
}
