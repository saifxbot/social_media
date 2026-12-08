import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { faker } from '@faker-js/faker';
import { subHours } from 'date-fns';
import { createId } from '@paralleldrive/cuid2';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// The avatars that ship in the repo, at `public/images/avatars/avatar-N.png`.
// Seeding must not point at a CDN folder — a checkout with the placeholder
// BUNNY_CDN_BASE resolves those to `your-zone-name.b-cdn.net` and every avatar 403s.
const AVATAR_COUNT = 20;
const allAvatars = () => Array.from({ length: AVATAR_COUNT }, (_, i) => i + 1);

let avatars = allAvatars();

function getRandomItemAndRemove(array) {
  // Generate a random index
  const randomIndex = Math.floor(Math.random() * array.length);

  // Get the item at the random index
  const item = array[randomIndex];

  // Remove the item from the array
  array.splice(randomIndex, 1);

  // Return the removed item
  return item;
}

function generateRandomBoolean(probability) {
  // Generate a random number between 0 and 1
  const random = Math.random();

  // Calculate the threshold based on the probability rate
  const threshold = probability / 100;

  // Return true if the random number is less than the threshold, otherwise false
  return random < threshold;
}

function createRandomUser() {
  const gender = faker.person.sexType();
  const firstName = faker.person.firstName(gender);
  const lastName = faker.person.lastName();
  const fullName = `${firstName} ${lastName}`;
  const id = createId();
  const username = faker.internet.userName({ firstName, lastName }).replace(/[.-]/g, '_').toLowerCase();
  const email = faker.internet.email({ firstName, lastName });
  const birthDate = faker.date.birthdate({ min: 18, max: 65, mode: 'age' });
  const bio = faker.person.bio();
  const website = faker.internet.domainName();
  const phoneNumber = faker.phone.number();
  const address = faker.location.streetAddress({ useFullAddress: true });
  const relationshipStatus = faker.helpers.arrayElement(['SINGLE', 'IN_A_RELATIONSHIP', 'ENGAGED', 'MARRIED']);

  // Get a random profile picture, then remove it from the pool so a batch of users
  // spreads across the whole set instead of repeating the same few avatars.
  const randomProfilePhoto = getRandomItemAndRemove(avatars);
  // Reset avatars array when all values are consumed
  if (avatars.length === 0) avatars = allAvatars();
  const profilePhotoPath = `images/avatars/avatar-${randomProfilePhoto}.png`;

  // Create fake posts
  const fakePosts = Array.from({ length: 3 }).map((item, i) => ({
    userId: id,
    content: faker.lorem.sentence(),
    createdAt: subHours(new Date(), i),
  }));

  return {
    user: {
      id,
      username,
      name: fullName,
      email,
      gender: gender.toUpperCase(),
      birthDate,
      bio,
      website,
      phoneNumber,
      address,
      profilePhoto: profilePhotoPath,
      relationshipStatus,
    },
    posts: fakePosts,
  };
}

async function main() {
  const fakeUsers = Array.from({ length: 100 }, createRandomUser);

  for (const fakeUser of fakeUsers) {
    const user = await prisma.user.create({
      data: fakeUser.user,
    });
    const post = await prisma.post.createMany({
      data: fakeUser.posts,
    });

    console.log(user);
    console.log(post);
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
