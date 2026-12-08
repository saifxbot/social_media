'use client';

import { createContext, useContext } from 'react';

// Plain serializable shape — all Date fields converted to ISO strings before
// crossing the server→client boundary so Next.js can serialize the props.
export interface ProfileContextData {
  name: string;
  username: string;
  bio: string | null;
  followerCount: number | null;
  followingCount: number | null;
  birthDate: string | null; // ISO string
  relationshipStatus: string | null;
  phoneNumber: string | null;
  coverPhoto: string | null;
  profilePhoto: string | null;
  gender?: string | null;
  levelOfEducation?: string | null;
  studyField?: string | null;
  position?: string | null;
  company?: string | null;
}

const ProfileContext = createContext<ProfileContextData | null>(null);

export function ProfileProvider({
  profile,
  children,
}: {
  profile: ProfileContextData | null;
  children: React.ReactNode;
}) {
  return <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  return useContext(ProfileContext);
}
