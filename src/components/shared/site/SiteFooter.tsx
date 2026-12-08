import Link from 'next/link';
import { Feather } from '@/svg_components';
import { Twitter, Instagram, Youtube } from 'lucide-react';

// TODO(marketing): swap these for the platform's real social profile URLs.
const SOCIAL_LINKS = [
  { name: 'Twitter', href: '#', Icon: Twitter },
  { name: 'Instagram', href: '#', Icon: Instagram },
  { name: 'YouTube', href: '#', Icon: Youtube },
];

/**
 * Shared footer for the public (marketing) site. Rendered once from the
 * (unprotected) layout so every page under it — home, Terms, Privacy, Contact —
 * gets it automatically instead of each page needing its own copy.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-border px-4 py-12">
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {/* Brand */}
          <div className="col-span-2 sm:col-span-1">
            <div className="mb-4 flex items-center gap-2">
              <Feather className="h-8 w-8 stroke-primary" />
              <span className="text-xl font-bold text-primary">Amanah</span>
            </div>
            <p className="text-sm text-muted-foreground">Your one-stop social world for the Islamic community.</p>
          </div>

          {/* Links */}
          <div>
            <h4 className="mb-3 font-semibold">Platform</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/feed" className="hover:text-primary">
                  Feed
                </Link>
              </li>
              <li>
                <Link href="/feed" className="hover:text-primary">
                  Videos
                </Link>
              </li>
              <li>
                <Link href="/discover" className="hover:text-primary">
                  Discover
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 font-semibold">Company</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/terms" className="hover:text-primary">
                  Terms
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-primary">
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-primary">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 font-semibold">Connect</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {SOCIAL_LINKS.map(({ name, href, Icon }) => (
                <li key={name}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 hover:text-primary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-8 text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} Amanah. Your one-stop social world. All rights reserved. 🕌</p>
        </div>
      </div>
    </footer>
  );
}
