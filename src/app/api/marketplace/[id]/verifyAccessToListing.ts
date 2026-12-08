import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';

export const verifyAccessToListing = async (listingId: number) => {
  const [user] = await getServerUser();
  if (!user) return false;

  const count = await prisma.marketplaceListing.count({
    where: {
      id: listingId,
      sellerId: user.id,
    },
  });

  return count > 0;
};
