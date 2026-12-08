import Link from 'next/link';
import { FallbackProfilePhoto } from './FallbackProfilePhoto';
import { AmanahImage } from '@/components/shared/amanah';

export function ProfilePhoto({
  name,
  photoUrl,
  username,
  fallbackAvatarClassName,
}: {
  name: string;
  username: string | null;
  photoUrl?: string | null;
  fallbackAvatarClassName?: string;
}) {
  return (
    <Link href={username ? `/${username}` : '#'}>
      {photoUrl ? (
        <AmanahImage
          src={photoUrl}
          alt=""
          variant="avatar"
          className="h-full w-full cursor-pointer rounded-full bg-muted object-cover text-transparent"
        />
      ) : (
        <FallbackProfilePhoto name={name} className={fallbackAvatarClassName} />
      )}
    </Link>
  );
}
