import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local' });

import { bunnyListFiles } from '../src/lib/bunny';

async function checkThumbnails() {
  console.log('Checking thumbnails on Bunny CDN...\n');

  try {
    const thumbnails = await bunnyListFiles('thumbnails');

    if (thumbnails.length === 0) {
      console.log('❌ No thumbnails found on Bunny CDN storage!');
      console.log('\nThis means the uploads failed or files are in a different location.');
    } else {
      console.log(`✅ Found ${thumbnails.length} thumbnail(s) on Bunny CDN:\n`);
      thumbnails.forEach((file) => {
        console.log(`  - ${file.ObjectName}`);
        console.log(`    Size: ${(file.Length / 1024).toFixed(2)} KB`);
        console.log(`    Date: ${file.DateCreated}`);
        console.log(`    URL: ${process.env.BUNNY_CDN_BASE}/thumbnails/${file.ObjectName}\n`);
      });
    }
  } catch (error) {
    console.error('❌ Error checking Bunny storage:', error);
  }

  process.exit(0);
}

checkThumbnails();
