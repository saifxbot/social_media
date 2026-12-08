'use client';

import ContentCard, { PostCardData } from '@/components/shared/ui/profile/ContentCard';
import ShareThoughts from './ShareThoughts';

const dummyPosts: PostCardData[] = [
  // Video posts
  {
    id: 1,
    type: 'video',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/471f920f0adf8a475acdd248710b14231b3295d6?width=668',
    title: 'Studying the Deen is not a luxury it is a responsibility',
    author: 'The Islamic Podcast',
    date: 'Nov 28, 2025',
  },
  {
    id: 2,
    type: 'video',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/7fc440aca48c248ad5fe4dfbae9bd95bfbfe61ca?width=667',
    title: 'Studying the Deen is not a luxury it is a responsibility',
    author: 'The Islamic Podcast',
    date: 'Nov 28, 2025',
  },
  {
    id: 3,
    type: 'video',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/7fc440aca48c248ad5fe4dfbae9bd95bfbfe61ca?width=667',
    title: 'Studying the Deen is not a luxury it is a responsibility',
    author: 'The Islamic Podcast',
    date: 'Nov 28, 2025',
  },
  // Text posts
  {
    id: 4,
    type: 'text',
    text: "My peace is in my sujood, my strength is in my du'a, and my trust is in Allah.",
    date: 'Nov 28, 2025',
  },
  {
    id: 5,
    type: 'text',
    text: "My peace is in my sujood, my strength is in my du'a, and my trust is in Allah.",
    date: 'Jan 03, 2022',
  },
  {
    id: 6,
    type: 'text',
    text: "My peace is in my sujood, my strength is in my du'a, and my trust is in Allah.",
    date: 'Aug 20, 2000',
  },
  // Image posts
  {
    id: 7,
    type: 'image',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/85a62d94d3d5f4403979d8603deaff07a61775f3?width=668',
    title: 'My beautiful family',
    date: 'Nov 28, 2025',
  },
  {
    id: 8,
    type: 'image',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/f5fe20137b745306ee17abfbb7920d152082b29f?width=668',
    title: 'Beautiful Mosque in Turkey',
    date: 'Jan 03, 2022',
  },
  {
    id: 9,
    type: 'image',
    image: 'https://api.builder.io/api/v1/image/assets/TEMP/9cadbe985019b1d35b1a4fb6d8ea709a8b8f3f75?width=668',
    title: 'Wedding Day',
    date: 'Aug 20, 2000',
  },
];

export default function HomeContent() {
  const videoPosts = dummyPosts.filter((p) => p.type === 'video');
  const textPosts = dummyPosts.filter((p) => p.type === 'text');
  const imagePosts = dummyPosts.filter((p) => p.type === 'image');

  return (
    <div className="flex flex-col gap-6">
      {/* Share thoughts section */}
      <ShareThoughts />

      {/* Video posts */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {videoPosts.map((post) => (
          <ContentCard key={post.id} data={post} />
        ))}
      </div>

      {/* Text posts */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {textPosts.map((post) => (
          <ContentCard key={post.id} data={post} />
        ))}
      </div>

      {/* Image posts */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {imagePosts.map((post) => (
          <ContentCard key={post.id} data={post} />
        ))}
      </div>
    </div>
  );
}
