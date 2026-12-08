'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ProfileFooter() {
  const t = useTranslations('auth');

  const footerLinks = [
    { label: t('termsAndConditions'), href: '#' },
    { label: 'Privacy and Policy', href: '#' },
    { label: 'About Us', href: '#' },
    { label: 'Customer', href: '#' },
    { label: 'Help', href: '/support' },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-8 border-t border-gray-100 pb-4 pt-8">
      {footerLinks.map((link) => (
        <Link key={link.label} href={link.href} className="text-xs font-light text-foreground hover:underline">
          {link.label}
        </Link>
      ))}
    </div>
  );
}
