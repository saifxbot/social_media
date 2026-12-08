/**
 * The second level of the Marketplace category tree.
 *
 * `MarketplaceCategory` (the Prisma enum) is the top level and is what the browse
 * filters and indexes key off. Subcategories are stored as free text on the listing
 * rather than as an enum, so adding one here never needs a migration — the list below
 * is the single source of truth for what the create/edit form offers and what the
 * browse filter accepts.
 */
import { MarketplaceCategory } from '@prisma/client';

export const MARKETPLACE_SUBCATEGORIES: Record<MarketplaceCategory, readonly string[]> = {
  VEHICLES: ['Cars', 'Motorcycles', 'Trucks & Vans', 'Rickshaws', 'Bicycles', 'Boats', 'Parts & Accessories'],
  PROPERTY_RENTALS: ['Apartments', 'Houses', 'Rooms', 'Shops', 'Offices', 'Plots', 'Warehouses'],
  APPAREL: ['Menswear', 'Womenswear', 'Kidswear', 'Shoes', 'Bags', 'Watches', 'Jewellery'],
  ELECTRONICS: ['Mobile Phones', 'Laptops', 'Computers', 'TVs', 'Cameras', 'Audio', 'Gaming', 'Accessories'],
  HOME_GOODS: ['Furniture', 'Kitchen', 'Appliances', 'Decor', 'Bedding', 'Lighting', 'Storage'],
  HOBBIES: ['Musical Instruments', 'Art & Crafts', 'Collectibles', 'Antiques', 'Memorabilia'],
  FAMILY: ['Baby Gear', 'Strollers', 'Car Seats', 'Toys', 'Kids Furniture', 'Health'],
  GARDEN_OUTDOOR: ['Plants', 'Garden Tools', 'Outdoor Furniture', 'BBQ & Grills', 'Pools'],
  SPORTS_OUTDOORS: ['Fitness Equipment', 'Cricket', 'Football', 'Cycling', 'Camping', 'Hunting & Fishing'],
  BOOKS_MEDIA: ['Books', 'Textbooks', 'Magazines', 'Movies', 'Music', 'Video Games'],
  TOYS_GAMES: ['Action Figures', 'Board Games', 'Puzzles', 'Educational Toys', 'Outdoor Toys'],
  PETS_SUPPLIES: ['Pet Food', 'Cages & Tanks', 'Grooming', 'Toys & Beds', 'Accessories'],
  FOOD: ['Prepared Food', 'Baked Goods', 'Fruits and Vegetables', 'Groceries', 'Beverages', 'Snacks', 'Other Food'],
  OTHER: [],
};

/** Rejects a subcategory that does not belong to the category it was submitted with. */
export function isValidSubcategory(category: MarketplaceCategory, subcategory: string | null | undefined): boolean {
  if (!subcategory) return true;
  return MARKETPLACE_SUBCATEGORIES[category].includes(subcategory);
}
