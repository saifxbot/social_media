export type BusinessPageFollower = {
  userId: string;
  name: string;
  username: string;
  profilePhoto: string | null;
  followedAt: string;
};

export type BusinessPageFollowersResponse = {
  followers: BusinessPageFollower[];
  total: number;
  page: number;
  limit: number;
};
