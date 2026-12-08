/**
 * Seed Marketplace listings for local testing.
 *
 * Creates:
 *   - Seed seller accounts (mp-seed.amanah.local) with ACTIVE listings the target
 *     can browse, message, and buy
 *   - Listings on the target user (ACTIVE / DRAFT / SOLD / EXPIRED) so Selling /
 *     My listings has something to manage
 *
 * Safe to re-run: wipes previous mp-seed users and any target listings tagged by
 * this script. Does not touch seedTestData.mjs users (@seed.amanah.local).
 *
 * Usage:
 *   node scripts/seedMarketplace.mjs
 *   node scripts/seedMarketplace.mjs --target=you@mail.com
 *   SEED_TARGET=someusername node scripts/seedMarketplace.mjs
 */

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { faker } from '@faker-js/faker';
import { subDays } from 'date-fns';
import { createId } from '@paralleldrive/cuid2';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const SEED_DOMAIN = 'mp-seed.amanah.local';
const SEED_MARK = 'Seed listing for local testing.';
const LISTING_LIFETIME_DAYS = 30;
const SELLER_COUNT = 6;
const LISTINGS_PER_SEED_SELLER = 3;
const TARGET_ACTIVE = 5;

const CATEGORIES = [
  'VEHICLES',
  'PROPERTY_RENTALS',
  'APPAREL',
  'ELECTRONICS',
  'HOME_GOODS',
  'HOBBIES',
  'FAMILY',
  'GARDEN_OUTDOOR',
  'SPORTS_OUTDOORS',
  'BOOKS_MEDIA',
  'TOYS_GAMES',
  'PETS_SUPPLIES',
  'FOOD',
  'OTHER',
];

const SUBCATEGORIES = {
  VEHICLES: ['Cars', 'Motorcycles', 'Trucks & Vans', 'Bicycles', 'Parts & Accessories'],
  PROPERTY_RENTALS: ['Apartments', 'Houses', 'Rooms', 'Shops', 'Offices'],
  APPAREL: ['Menswear', 'Womenswear', 'Kidswear', 'Shoes', 'Bags'],
  ELECTRONICS: ['Mobile Phones', 'Laptops', 'TVs', 'Cameras', 'Gaming'],
  HOME_GOODS: ['Furniture', 'Kitchen', 'Appliances', 'Decor'],
  HOBBIES: ['Musical Instruments', 'Art & Crafts', 'Collectibles'],
  FAMILY: ['Baby Gear', 'Toys', 'Kids Furniture'],
  GARDEN_OUTDOOR: ['Plants', 'Garden Tools', 'Outdoor Furniture'],
  SPORTS_OUTDOORS: ['Fitness Equipment', 'Cricket', 'Football', 'Cycling'],
  BOOKS_MEDIA: ['Books', 'Textbooks', 'Movies', 'Video Games'],
  TOYS_GAMES: ['Action Figures', 'Board Games', 'Puzzles'],
  PETS_SUPPLIES: ['Pet Food', 'Cages & Tanks', 'Grooming'],
  FOOD: ['Prepared Food', 'Baked Goods', 'Groceries'],
  OTHER: [],
};

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'];

const CITIES = [
  { name: 'Karachi', lat: 24.8607, lng: 67.0011 },
  { name: 'Lahore', lat: 31.5204, lng: 74.3587 },
  { name: 'Islamabad', lat: 33.6844, lng: 73.0479 },
  { name: 'Rawalpindi', lat: 33.5651, lng: 73.0169 },
  { name: 'Faisalabad', lat: 31.4504, lng: 73.135 },
];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const avatarUrl = (seed) => `https://picsum.photos/seed/${seed}-avatar/200/200`;
const coverUrl = (seed) => `https://picsum.photos/seed/${seed}-cover/1200/300`;
const listingImage = (seed, i) => `https://picsum.photos/seed/${seed}-l${i}/800/600`;

function attributesFor(category) {
  const city = pick(CITIES).name;
  if (category === 'VEHICLES') {
    return [
      { key: 'make', value: pick(['Toyota', 'Honda', 'Suzuki', 'Kia']) },
      { key: 'model', value: pick(['Corolla', 'Civic', 'Cultus', 'Sportage']) },
      { key: 'year', value: String(rand(2012, 2024)) },
      { key: 'mileage', value: String(rand(15_000, 180_000)) },
      { key: 'transmission', value: pick(['Manual', 'Automatic']) },
      { key: 'fuelType', value: pick(['Petrol', 'Diesel', 'Hybrid', 'CNG']) },
      { key: 'registeredIn', value: city },
    ];
  }
  if (category === 'PROPERTY_RENTALS') {
    return [
      { key: 'listingType', value: pick(['Rent', 'Sale']) },
      { key: 'bedrooms', value: String(rand(1, 5)) },
      { key: 'bathrooms', value: String(rand(1, 4)) },
      { key: 'areaSize', value: String(rand(600, 2500)) },
      { key: 'furnishing', value: pick(['Unfurnished', 'Semi-furnished', 'Furnished']) },
    ];
  }
  if (category === 'ELECTRONICS') {
    return [
      { key: 'brand', value: pick(['Samsung', 'Apple', 'Xiaomi', 'Dell']) },
      { key: 'storage', value: pick(['64GB', '128GB', '256GB', '512GB']) },
      { key: 'warranty', value: pick(['No warranty', 'Under warranty', 'Expired']) },
    ];
  }
  if (category === 'APPAREL') {
    return [
      { key: 'brand', value: faker.company.name() },
      { key: 'size', value: pick(['S', 'M', 'L', 'XL']) },
      { key: 'gender', value: pick(['Men', 'Women', 'Unisex', 'Kids']) },
    ];
  }
  return [{ key: 'brand', value: faker.company.name() }];
}

function priceFor(category) {
  if (category === 'VEHICLES') return rand(400_000, 4_500_000);
  if (category === 'PROPERTY_RENTALS') return rand(25_000, 25_000_000);
  if (category === 'ELECTRONICS') return rand(8_000, 250_000);
  return rand(500, 80_000);
}

async function createListing(sellerId, { status = 'ACTIVE', createdAt = new Date() } = {}) {
  const category = pick(CATEGORIES);
  const subs = SUBCATEGORIES[category];
  const city = pick(CITIES);
  const expiresAt =
    status === 'DRAFT' ? null : new Date(createdAt.getTime() + LISTING_LIFETIME_DAYS * 24 * 60 * 60 * 1000);
  const seed = `${sellerId.slice(0, 8)}-${createId().slice(0, 6)}`;

  return prisma.marketplaceListing.create({
    data: {
      sellerId,
      title: `${faker.commerce.productAdjective()} ${faker.commerce.product()}`,
      description: `${SEED_MARK} ${faker.commerce.productDescription()}`,
      price: priceFor(category),
      currency: 'PKR',
      category,
      subcategory: subs.length ? pick(subs) : null,
      condition: pick(CONDITIONS),
      location: city.name,
      latitude: city.lat + (Math.random() - 0.5) * 0.08,
      longitude: city.lng + (Math.random() - 0.5) * 0.08,
      status,
      quantity: rand(1, 3),
      isNegotiable: Math.random() < 0.6,
      soldAt: status === 'SOLD' ? createdAt : null,
      expiresAt: status === 'EXPIRED' ? subDays(createdAt, 1) : expiresAt,
      createdAt,
      images: {
        create: Array.from({ length: rand(1, 4) }, (_, i) => ({
          fileName: listingImage(seed, i),
          position: i,
        })),
      },
      attributes: { create: attributesFor(category) },
    },
  });
}

async function cleanup(targetId) {
  const seedUsers = await prisma.user.findMany({
    where: { email: { endsWith: `@${SEED_DOMAIN}` } },
    select: { id: true },
  });
  const seedIds = seedUsers.map((u) => u.id);

  const listingWhere = {
    OR: [
      ...(seedIds.length ? [{ sellerId: { in: seedIds } }] : []),
      { sellerId: targetId, description: { startsWith: SEED_MARK } },
    ],
  };

  const listings = await prisma.marketplaceListing.findMany({ where: listingWhere, select: { id: true } });
  const listingIds = listings.map((l) => l.id);

  if (listingIds.length) {
    await prisma.marketplaceListing.deleteMany({ where: { id: { in: listingIds } } });
    console.log(`  - removed ${listingIds.length} seeded listings`);
  }

  if (seedIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: seedIds } } });
    console.log(`  - removed ${seedIds.length} seed sellers`);
  }
}

async function main() {
  const targetArg = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || process.env.SEED_TARGET;
  let target = null;
  if (targetArg) {
    target = await prisma.user.findFirst({
      where: { OR: [{ email: targetArg }, { username: targetArg }, { id: targetArg }] },
    });
  }
  if (!target) {
    target = await prisma.user.findFirst({
      where: { NOT: { email: { endsWith: `@${SEED_DOMAIN}` } } },
      orderBy: { createdAt: 'asc' },
    });
  }
  if (!target) throw new Error('No target user found. Create/login a user first, or pass --target=<email>.');
  console.log(`Target user: ${target.name || target.username || target.email} (${target.id})`);

  await cleanup(target.id);

  const sellers = [];
  for (let i = 0; i < SELLER_COUNT; i++) {
    const gender = faker.person.sexType();
    const firstName = faker.person.firstName(gender);
    const lastName = faker.person.lastName();
    const base = faker.internet.userName({ firstName, lastName }).replace(/[.\-]/g, '_').toLowerCase();
    const username = `${base}_${createId().slice(0, 5)}`;
    sellers.push(
      await prisma.user.create({
        data: {
          id: createId(),
          name: `${firstName} ${lastName}`,
          username,
          email: `${username}@${SEED_DOMAIN}`,
          emailVerified: new Date(),
          gender: gender.toUpperCase(),
          bio: faker.person.bio(),
          address: pick(CITIES).name,
          image: avatarUrl(username),
          profilePhoto: avatarUrl(username),
          coverPhoto: coverUrl(username),
          birthDate: faker.date.birthdate({ min: 18, max: 55, mode: 'age' }),
        },
      }),
    );
  }
  console.log(`Created ${sellers.length} seed sellers.`);

  let others = 0;
  for (const seller of sellers) {
    for (let i = 0; i < LISTINGS_PER_SEED_SELLER; i++) {
      await createListing(seller.id, { createdAt: subDays(new Date(), rand(0, 20)) });
      others += 1;
    }
  }

  let mine = 0;
  for (let i = 0; i < TARGET_ACTIVE; i++) {
    await createListing(target.id, { createdAt: subDays(new Date(), rand(0, 12)) });
    mine += 1;
  }
  await createListing(target.id, { status: 'DRAFT' });
  await createListing(target.id, { status: 'SOLD', createdAt: subDays(new Date(), rand(2, 15)) });
  await createListing(target.id, { status: 'EXPIRED', createdAt: subDays(new Date(), 35) });
  mine += 3;

  console.log(`Created ${others} listings from other sellers (Buying / browse).`);
  console.log(`Created ${mine} listings on the target (Selling: ${TARGET_ACTIVE} live, 1 draft, 1 sold, 1 expired).`);
  console.log('\nSeed complete. Sign in as the target user and open Marketplace.');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('Seed failed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
