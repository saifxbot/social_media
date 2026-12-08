import { qdrantClient, POSTS_COLLECTION } from './qdrantClient';
import { embedText } from './embeddings';
import { extractKeywordsWithAI, ExtractedMetadata } from './extractKeywords';

export interface PostPayload {
  postId: number;
  userId: string;
  content: string;
  keywords: string[];
  tags: string[];
  createdAt: string;
}

/**
 * Index a post in Qdrant with embeddings and metadata
 */
export async function indexPost(post: {
  id: number;
  content: string | null;
  userId: string;
  createdAt: Date;
}): Promise<string> {
  if (!post.content || post.content.trim().length === 0) {
    console.log(`Post ${post.id} has no content, skipping indexing`);
    return '';
  }

  // Generate embedding
  const vector = await embedText(post.content);

  // Extract keywords and tags
  const metadata: ExtractedMetadata = await extractKeywordsWithAI(post.content);

  // Point ID must be unsigned integer for Qdrant
  const pointId = post.id;

  // Upsert to Qdrant
  await qdrantClient.upsert(POSTS_COLLECTION, {
    wait: true,
    points: [
      {
        id: pointId,
        vector,
        payload: {
          postId: post.id,
          userId: post.userId,
          content: post.content,
          keywords: metadata.keywords,
          tags: metadata.tags,
          createdAt: post.createdAt.toISOString(),
        } satisfies PostPayload,
      },
    ],
  });

  console.log(`Post ${post.id} indexed with ${metadata.keywords.length} keywords and ${metadata.tags.length} tags`);

  return pointId.toString();
}

/**
 * Delete a post from Qdrant
 */
export async function deletePostFromIndex(postId: number): Promise<void> {
  await qdrantClient.delete(POSTS_COLLECTION, {
    wait: true,
    points: [postId],
  });

  console.log(`Post ${postId} removed from index`);
}

/**
 * Search similar posts by text query
 */
export async function searchSimilarPosts(
  query: string,
  options: {
    limit?: number;
    userId?: string;
    tags?: string[];
  } = {},
): Promise<PostPayload[]> {
  const { limit = 10, userId, tags } = options;

  // Generate query embedding
  const queryVector = await embedText(query);

  // Build filter
  const filter: Record<string, unknown> = {};
  const mustConditions: Record<string, unknown>[] = [];

  if (userId) {
    mustConditions.push({
      key: 'userId',
      match: { value: userId },
    });
  }

  if (tags && tags.length > 0) {
    mustConditions.push({
      key: 'tags',
      match: { any: tags },
    });
  }

  if (mustConditions.length > 0) {
    filter.must = mustConditions;
  }

  // Search
  const results = await qdrantClient.search(POSTS_COLLECTION, {
    vector: queryVector,
    limit,
    filter: mustConditions.length > 0 ? filter : undefined,
    with_payload: true,
  });

  return results.map((result) => result.payload as unknown as PostPayload);
}

/**
 * Find posts by keywords
 */
export async function findPostsByKeywords(keywords: string[], limit: number = 10): Promise<PostPayload[]> {
  const results = await qdrantClient.scroll(POSTS_COLLECTION, {
    filter: {
      must: [
        {
          key: 'keywords',
          match: { any: keywords },
        },
      ],
    },
    limit,
    with_payload: true,
  });

  return results.points.map((point) => point.payload as unknown as PostPayload);
}

/**
 * Find posts by tags
 */
export async function findPostsByTags(tags: string[], limit: number = 10): Promise<PostPayload[]> {
  const results = await qdrantClient.scroll(POSTS_COLLECTION, {
    filter: {
      must: [
        {
          key: 'tags',
          match: { any: tags },
        },
      ],
    },
    limit,
    with_payload: true,
  });

  return results.points.map((point) => point.payload as unknown as PostPayload);
}
