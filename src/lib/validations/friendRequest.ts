import { z } from 'zod';

export const sendFriendRequestSchema = z.object({
  receiverId: z.string(),
});

export const friendRequestRespondSchema = z.object({
  action: z.enum(['accept', 'decline', 'cancel']),
});
