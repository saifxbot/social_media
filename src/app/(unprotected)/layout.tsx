import { Feather } from '@/svg_components';
import { LogoText } from '@/components/shared/misc';
import Link from 'next/link';
import React from 'react';
import { ThemeSwitch } from '@/components/shared/misc';
import { SiteFooter } from '@/components/shared/site/SiteFooter';
import { HomeMobileDropdownMenu } from './HomeMobileDropdownMenu';

function HomeNavLink({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    // Text-only hover in the brand color, matching how every other link on the
    // site (footer, auth pages) reacts to hover — no background swap.
    <Link
      href={href}
      className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
      {children}
    </Link>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      {/* Sticky Navigation */}
      <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          {/* Logo */}
          <Link href="/" title="Home page" className="flex items-center gap-2">
            <Feather className="h-8 w-8 stroke-primary" />
            <LogoText className="text-xl" />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden items-center gap-1 md:flex">
            <HomeNavLink href="/terms">Terms</HomeNavLink>
            <HomeNavLink href="/privacy-policy">Privacy</HomeNavLink>
            <HomeNavLink href="/contact">Contact</HomeNavLink>
          </div>

          {/* Right side actions */}
          <div className="flex items-center gap-3">
            <ThemeSwitch />
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/login"
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:opacity-90 hover:shadow-md">
                Sign Up
              </Link>
            </div>
            <div className="sm:hidden">
              <HomeMobileDropdownMenu />
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="w-full flex-1">{children}</div>

      {/* Footer — shared across every page on this layout, including Terms/Privacy/Contact */}
      <SiteFooter />
    </div>
  );
}
