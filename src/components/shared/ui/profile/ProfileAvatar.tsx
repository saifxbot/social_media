interface ProfileAvatarProps {
  initials: string;
  className?: string;
}

export default function ProfileAvatar({ initials, className = '' }: ProfileAvatarProps) {
  return (
    <div className={`flex items-center justify-center rounded-full bg-white shadow ${className}`}>
      <span className="font-medium leading-none text-amanah-blue">{initials}</span>
    </div>
  );
}
