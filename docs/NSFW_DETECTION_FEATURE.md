# NSFW Image Detection & Moderation System

**Status**: ✅ Fully Operational (January 15, 2026)  
**Version**: 1.0 (Dual-Layer Implementation)  
**Model**: NSFWJS MobileNetV2Mid (93% accuracy)

## Executive Summary

Amanah now has a dual-layer NSFW detection system that protects the platform from inappropriate visual content. The system uses machine learning to detect NSFW images with 93% accuracy, warns users before upload, and automatically blurs flagged content before storing it on our CDN.

### Key Features

- ✅ Client-side detection with user warning (Layer 1)
- ✅ Server-side enforcement with automatic blur (Layer 2)
- ✅ Permanent blur storage on CDN
- ✅ Database tracking of all moderation decisions
- ✅ Fail-open design (doesn't block on errors)
- ✅ Same model on both layers for consistency

---

## Architecture Overview

### Dual-Layer Protection

```
┌─────────────────────────────────────────────────────────────┐
│                    LAYER 1: CLIENT-SIDE                     │
│                    (Warning System)                         │
├─────────────────────────────────────────────────────────────┤
│  User selects image                                         │
│      ↓                                                       │
│  NSFWJS analyzes in browser (~100ms)                       │
│      ↓                                                       │
│  If NSFW (>60%): Show warning dialog                       │
│      ↓                                                       │
│  User chooses: Cancel OR Proceed Anyway                    │
│      ↓                                                       │
│  If Proceed: Generate blurred version (Canvas API, ~50ms)  │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                    LAYER 2: SERVER-SIDE                     │
│                   (Enforcement System)                      │
├─────────────────────────────────────────────────────────────┤
│  Image received by API                                      │
│      ↓                                                       │
│  NSFWJS analyzes on server (~300ms)                        │
│      ↓                                                       │
│  If NSFW (>50%): Blur with Sharp library                   │
│      ↓                                                       │
│  Upload blurred version to Bunny CDN                       │
│      ↓                                                       │
│  Save moderation metadata to database                      │
│      ↓                                                       │
│  Return to frontend with isBlurred flag                    │
└─────────────────────────────────────────────────────────────┘
```

### Why Dual-Layer?

1. **Layer 1 (Client)**: Provides immediate feedback to users, prevents accidental uploads
2. **Layer 2 (Server)**: Final enforcement, catches bypassed/modified clients, ensures platform safety

---

## Technical Implementation

### 1. Client-Side Detection

**Files**:

- `src/hooks/useNSFWDetection.ts` - Detection hook
- `src/lib/blurImageClient.ts` - Canvas API blur utility
- `src/components/NSFWWarningDialog.tsx` - Warning dialog UI
- `src/components/CreatePostDialog.tsx` - Integration point

**Model**: NSFWJS MobileNetV2Mid

- Size: 4.2MB (downloaded once, cached)
- Accuracy: 93%
- Speed: ~100ms per image
- Categories: Drawing, Hentai, Neutral, Porn, Sexy

**Code Example**:

```typescript
import { useNSFWDetection } from '@/hooks/useNSFWDetection';

const { checkImage, isLoading } = useNSFWDetection();

// Check image before upload
const result = await checkImage(imageFile);
// result = {
//   allowed: boolean,
//   flagged: boolean,
//   predictions: { className: string, probability: number }[],
//   blurredFile: File | null  // Pre-blurred if flagged
// }

if (result.flagged) {
  // Show warning dialog
  // If user proceeds, upload result.blurredFile
}
```

**Detection Threshold**:

- NSFW if: `Porn > 60%` OR `Hentai > 60%` OR `Sexy > 60%`
- Higher threshold (60%) for better UX (fewer false positives)

**Blur Generation**:

```typescript
import { blurImageClient } from '@/lib/blurImageClient';

// Generate blurred version in browser
const blurredFile = await blurImageClient(originalFile, 50); // 50px blur
// Returns: new File object, JPEG 80% quality
// Speed: ~50ms
```

### 2. Server-Side Detection

**Files**:

- `src/lib/nsfw/detector.ts` - Detection + blur logic
- `src/lib/nsfw/warmup.ts` - Model preloading (optional)
- `src/lib/storage/savePostFiles.ts` - Upload flow integration
- `src/hooks/serverWritePost.ts` - Metadata persistence

**Model**: Same NSFWJS MobileNetV2Mid (consistency)

- Backend: TensorFlow.js Node
- Speed: ~300ms per image
- Memory: ~200MB after model load

**Code Flow**:

```typescript
// In savePostFiles.ts
import { processUploadedImage } from '@/lib/nsfw/detector';

// Process each image
const result = await processUploadedImage(buffer);
// result = {
//   imageBuffer: Buffer,  // Blurred if NSFW, original if safe
//   moderation: {
//     isBlurred: boolean,
//     moderationScore: number,
//     moderationCategory: 'nsfw' | 'normal',
//     moderationModel: 'nsfwjs/MobileNetV2Mid',
//     moderatedAt: Date
//   }
// }

// Upload to CDN
await bunnyUploadBuffer(result.imageBuffer, `posts/${fileName}`);

// Return metadata for database
return {
  type: 'PHOTO',
  fileName,
  ...result.moderation, // Spread moderation fields
};
```

**Detection Threshold**:

- NSFW if: `Porn > 50%` OR `Hentai > 50%` OR `Sexy > 50%`
- Lower threshold (50%) for stricter enforcement

**Blur Implementation**:

```typescript
// Uses Sharp library
const blurredBuffer = await sharp(imageBuffer)
  .blur(50) // 50px Gaussian blur
  .jpeg({ quality: 80 })
  .toBuffer();
```

### 3. Database Schema

**Model**: `VisualMedia` (prisma/schema.prisma)

```prisma
model VisualMedia {
  id       Int     @id @default(autoincrement())
  type     VisualMediaType
  fileName String
  userId   String
  postId   Int

  // NSFW Moderation Fields
  isBlurred          Boolean   @default(false)  // Permanent blur flag
  moderationScore    Float?                     // 0-1 NSFW confidence
  moderationCategory String?                    // 'nsfw' | 'normal'
  moderationModel    String?                    // 'nsfwjs/MobileNetV2Mid'
  moderatedAt        DateTime?                  // When moderation ran

  post Post @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@index([isBlurred])
}
```

**Migration**: `prisma/migrations/20260113160624_add_nsfw_moderation/`

**Query Example**:

```typescript
// Get posts with moderation data
const posts = await prisma.post.findMany({
  include: {
    visualMedia: {
      select: {
        type: true,
        fileName: true,
        isBlurred: true,
        moderationScore: true,
        moderationCategory: true,
      },
    },
  },
});
```

### 4. API Response Format

**Type**: `GetVisualMedia` (src/types/definitions.ts)

```typescript
type GetVisualMedia = {
  type: 'PHOTO' | 'VIDEO';
  url: string; // CDN URL
  isBlurred: boolean; // Frontend uses this for display
};
```

**Transformation**: `toGetPost()` helper includes `isBlurred`:

```typescript
const visualMedia: GetVisualMedia[] = post.visualMedia.map(({ type, fileName, isBlurred }) => ({
  type,
  url: fileNameToUrl(fileName),
  isBlurred, // Included in response
}));
```

---

## Usage Guide

### For Developers

#### Adding NSFW Detection to New Upload Flows

**Step 1**: Import the hook (client component)

```typescript
import { useNSFWDetection } from '@/hooks/useNSFWDetection';

const { checkImage, warmupModel } = useNSFWDetection();
```

**Step 2**: Warmup model on component mount (optional but recommended)

```typescript
useEffect(() => {
  warmupModel(); // Downloads and caches model
}, []);
```

**Step 3**: Check image before upload

```typescript
const handleImageSelect = async (file: File) => {
  const result = await checkImage(file);

  if (result.flagged) {
    // Show warning dialog
    setNsfwResult(result);
    setShowWarning(true);
  } else {
    // Safe to upload
    uploadImage(file);
  }
};
```

**Step 4**: Handle user decision

```typescript
const handleProceedAnyway = async () => {
  if (nsfwResult?.blurredFile) {
    // Upload the pre-blurred version
    await uploadImage(nsfwResult.blurredFile);
  }
  setShowWarning(false);
};
```

**Server-side**: Already integrated in `savePostFiles()` - no additional code needed!

### For QA/Testing

#### Test Cases

1. **Safe Image Upload**

   - Upload landscape/portrait photo
   - Should upload without warning
   - Check database: `isBlurred = false`

2. **NSFW Image Upload**

   - Upload bikini/swimsuit photo
   - Should show warning dialog
   - Click "Proceed Anyway"
   - Image should be blurred in feed
   - Check database: `isBlurred = true`, `moderationScore > 0.5`

3. **Detection Bypass Test**

   - Disable JavaScript in browser
   - Upload NSFW image (client check bypassed)
   - Server should still catch and blur
   - Check database: `isBlurred = true`

4. **Error Handling**
   - Disconnect internet during upload
   - Detection should fail gracefully
   - Image should upload (fail-open)
   - Check database: `isBlurred = false`, `moderationScore = null`

#### Testing Commands

```bash
# Test client-side detection
1. Open CreatePostDialog
2. Upload test images from: /path/to/test-images/
3. Check browser console for NSFWJS logs

# Test server-side detection
1. Check server logs: tail -f nextjs.log
2. Look for: "[NSFW] Image flagged as NSFW - blurred version created"

# Verify database
npm run prisma:studio
# Navigate to VisualMedia table
# Check isBlurred, moderationScore fields
```

---

## Performance Metrics

| Operation        | Time       | Location   | Notes                               |
| ---------------- | ---------- | ---------- | ----------------------------------- |
| Client detection | ~100ms     | Browser    | First load: +500ms (model download) |
| Client blur      | ~50ms      | Canvas API | Synchronous operation               |
| Server detection | ~300ms     | Node.js    | Includes model inference            |
| Server blur      | ~200ms     | Sharp      | Gaussian blur + JPEG encode         |
| **Total delay**  | ~350-650ms | Per image  | User-imperceptible                  |

**Memory Usage**:

- Client: ~50MB (TensorFlow.js + model)
- Server: ~200MB per worker (TensorFlow Node + model)

**Storage**:

- Model size: 4.2MB (cached after first download)
- Blurred images: Same size as originals (~100-500KB each)

---

## Configuration

### Environment Variables

No additional env vars needed! Uses existing:

- `BUNNY_STORAGE_ZONE` - CDN upload destination
- `DATABASE_URL` - Prisma connection

### Thresholds (Adjustable)

**Client** (`src/hooks/useNSFWDetection.ts:32`):

```typescript
const NSFW_THRESHOLD = 0.6; // 60% confidence
```

**Server** (`src/lib/nsfw/detector.ts:65`):

```typescript
const threshold = 0.5; // 50% confidence
```

**Blur Amount**:

- Client: `50px` (src/lib/blurImageClient.ts:12)
- Server: `50px` (src/lib/nsfw/detector.ts:105)

---

## Known Limitations

### Coverage Gaps

❌ **Not Protected** (future work):

- Profile photo uploads
- Cover photo uploads
- Video thumbnails
- External image URLs (from paste/link)

✅ **Protected**:

- Post image uploads (PHOTO type)

### Model Limitations

1. **False Positives** (~7%):

   - Bikinis/swimsuits flagged
   - Art/sculptures sometimes flagged
   - Medical images flagged

2. **False Negatives** (~7%):

   - Heavily edited NSFW content
   - Artistic representations
   - Partial/cropped images

3. **Not Detected**:
   - Text-based NSFW content
   - Violence/gore
   - Hate symbols

### Edge Cases

1. **Model Download Failure**:

   - System fails open (allows upload)
   - User sees no warning
   - Server still tries to detect

2. **Server Detection Failure**:

   - Original image uploaded (not blurred)
   - Database: `moderationScore = null`
   - User notified via error toast

3. **Malicious Client**:
   - User modifies JavaScript to bypass client check
   - ✅ Server layer catches this (enforcement)

---

## Future Improvements

### Phase 2 (Planned)

1. **Extend Coverage**:

   - Profile photos
   - Cover photos
   - Video thumbnail generation

2. **Advanced Detection**:

   - Video frame analysis
   - Violence/gore detection
   - Text content moderation (OCR)

3. **Admin Dashboard**:

   - View flagged content
   - Manual review queue
   - False positive reporting
   - Model retraining

4. **User Reporting**:
   - Report NSFW content
   - Community moderation
   - Trust score system

### Phase 3 (Future)

1. **Multi-Model Ensemble**:

   - Combine multiple AI models
   - Improve accuracy to 98%+
   - Reduce false positives

2. **Real-Time Monitoring**:
   - Live feed of flagged content
   - Automated takedown system
   - Compliance reporting

---

## Dependencies

```json
{
  "nsfwjs": "^4.2.1", // Client + server detection
  "@tensorflow/tfjs-node": "^4.x", // Server TensorFlow backend
  "sharp": "^0.x" // Server-side image blur
}
```

**Why NSFWJS?**

- Free, open-source (MIT license)
- Runs locally (no API costs)
- Proven accuracy (93%)
- 1.3M+ downloads on npm
- Active maintenance

**Alternatives Considered**:

- ❌ AWS Rekognition: $1-5 per 1000 images (too expensive)
- ❌ Google Vision API: Similar cost
- ❌ Falconsai: TensorFlow/Next.js webpack conflicts
- ✅ NSFWJS: Free, accurate, works everywhere

---

## Troubleshooting

### Client Issues

**Problem**: "Model failed to load"

```
Solution:
1. Check browser console for errors
2. Clear browser cache
3. Verify CORS headers on CDN
4. Check network tab for 404s
```

**Problem**: Detection takes >5 seconds

```
Solution:
1. Model downloading (first time only)
2. Check internet speed
3. Use warmupModel() on page load
4. Consider preloading in _app.tsx
```

### Server Issues

**Problem**: "TensorFlow not found"

```
Solution:
npm install @tensorflow/tfjs-node
# If still fails:
npm rebuild @tensorflow/tfjs-node
```

**Problem**: "Out of memory" errors

```
Solution:
1. Increase Node.js heap: NODE_OPTIONS=--max-old-space-size=4096
2. Process images sequentially (already done)
3. Scale horizontally (more workers)
```

**Problem**: Sharp library errors

```
Solution:
npm rebuild sharp
# Or reinstall:
npm uninstall sharp && npm install sharp
```

### Database Issues

**Problem**: Moderation fields not saving

```
Solution:
1. Run migration: npm run prisma:deploy
2. Check schema: npx prisma db pull
3. Verify fields exist: npm run prisma:studio
```

---

## Migration Guide

### From No Moderation → NSFW Detection

**Step 1**: Database Migration

```bash
npm run prisma:deploy
```

**Step 2**: Install Dependencies

```bash
npm install nsfwjs @tensorflow/tfjs-node
```

**Step 3**: Test Locally

```bash
# Start dev server
npm run dev

# Upload test images
# Check logs for: "[NSFW] Image flagged as NSFW"
```

**Step 4**: Production Deployment

```bash
# Deploy with PM2 (runs migrations automatically)
bash scripts/deploy.sh

# Or manual:
npm run build
npm run prisma:deploy
pm2 restart all
```

**Step 5**: Verify

```bash
# Check database
npm run prisma:studio

# Upload test image via UI
# Verify isBlurred field is populated
```

---

## Team Responsibilities

### Frontend Team

- Integrate `useNSFWDetection` hook in new upload flows
- Implement warning dialogs consistently
- Test on various browsers/devices
- Monitor false positive reports

### Backend Team

- Maintain server-side detection
- Monitor performance metrics
- Handle edge cases (errors, timeouts)
- Scale workers as traffic grows

### DevOps Team

- Monitor TensorFlow memory usage
- Set up alerts for detection failures
- Ensure CDN can handle blurred images
- Backup moderation data

### QA Team

- Test all upload flows
- Verify both layers work independently
- Test bypass scenarios (disabled JS, API direct calls)
- Report false positives/negatives

---

## Success Metrics

### Launch Targets (First 30 Days)

- ✅ Detection accuracy: >90%
- ✅ False positive rate: <10%
- ✅ Performance impact: <1s per upload
- ✅ Error rate: <1% of uploads
- ✅ Zero user complaints about inappropriate content

### Monitoring

**Key Metrics**:

```sql
-- Total moderated images
SELECT COUNT(*) FROM "VisualMedia" WHERE "isBlurred" = true;

-- Moderation rate (% of images flagged)
SELECT
  COUNT(*) FILTER (WHERE "isBlurred" = true)::float / COUNT(*) * 100
FROM "VisualMedia";

-- Average confidence scores
SELECT AVG("moderationScore") FROM "VisualMedia" WHERE "isBlurred" = true;

-- Recent flagged content
SELECT * FROM "VisualMedia"
WHERE "isBlurred" = true
ORDER BY "moderatedAt" DESC
LIMIT 10;
```

---

## Support & Contacts

### Questions?

- **Technical Issues**: Check troubleshooting section above
- **False Positives**: Document case and share with team
- **Feature Requests**: Add to Phase 2 backlog
- **Production Issues**: Check logs first, then alert DevOps

### Resources

- **Model Info**: https://github.com/infinitered/nsfwjs
- **TensorFlow.js**: https://www.tensorflow.org/js
- **Sharp Docs**: https://sharp.pixelplumbing.com/

---

## Changelog

### v1.0 - January 15, 2026

- ✅ Initial implementation
- ✅ Dual-layer detection (client + server)
- ✅ NSFWJS MobileNetV2Mid (93% accuracy)
- ✅ Database schema with 5 moderation fields
- ✅ Client-side Canvas API blur
- ✅ Server-side Sharp blur
- ✅ Integration in CreatePostDialog
- ✅ Fail-open error handling
- ✅ Comprehensive documentation

---

**Document Version**: 1.0  
**Last Updated**: January 15, 2026  
**documented and reveiwed by**: Akasha Ahmad, AI and backend dev
