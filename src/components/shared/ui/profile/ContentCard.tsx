export type ContentCardType = 'video' | 'text' | 'image';
export type PostType = ContentCardType;

export type PostCardData = ContentCardData;

export interface ContentCardData {
  id: number;
  type: ContentCardType;
  image?: string;
  title?: string;
  text?: string;
  author?: string;
  date: string;
}

interface ContentCardProps {
  data: ContentCardData;
  className?: string;
}

export default function ContentCard({ data, className = '' }: ContentCardProps) {
  const { type, image, title, text, author, date } = data;

  if (type === 'text') {
    return (
      <div className={`flex flex-col gap-4 ${className}`}>
        <p className="text-base font-normal leading-6 tracking-[-0.32px] text-black">{text}</p>
        <span className="text-sm font-normal text-black">{date}</span>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {image && (
        <img src={image} alt={title || 'Content image'} className="h-[200px] w-full rounded-2xl object-cover" />
      )}
      <div className="flex flex-col gap-2">
        {title && <h3 className="text-xl font-normal leading-6 tracking-[-0.4px] text-black">{title}</h3>}
        <div className="flex flex-wrap items-center gap-2">
          {author && (
            <>
              <span className="text-sm font-normal text-black">{author}</span>
              <div className="h-[13px] w-px shrink-0 bg-black" />
            </>
          )}
          <span className="text-sm font-normal text-black">{date}</span>
        </div>
      </div>
    </div>
  );
}
