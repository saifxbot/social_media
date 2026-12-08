export type PostLiker = {
  userId: string;
  name: string;
  username: string;
  profilePhoto: string | null;
  likedAt: string;
};

export type PostLikersResponse = {
  likers: PostLiker[];
  total: number;
  page: number;
  limit: number;
};
