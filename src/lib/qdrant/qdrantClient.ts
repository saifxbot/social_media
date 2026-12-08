import { QdrantClient } from '@qdrant/js-client-rest';
import { EMBEDDING_SIZE } from './embeddings';

const qdrantUrl = process.env.QDRANT_URL || 'http://localhost:6333';
const qdrantApiKey = process.env.QDRANT_API_KEY;

export const qdrantClient = new QdrantClient({
  url: qdrantUrl,
  apiKey: qdrantApiKey,
});

export const POSTS_COLLECTION = 'posts';
export const VECTOR_SIZE = EMBEDDING_SIZE; // Use embedding model's dimension

// Initialize collection if it doesn't exist
export async function initializePostsCollection() {
  try {
    const collections = await qdrantClient.getCollections();
    const exists = collections.collections.some((c: { name: string }) => c.name === POSTS_COLLECTION);

    if (!exists) {
      await qdrantClient.createCollection(POSTS_COLLECTION, {
        vectors: {
          size: VECTOR_SIZE,
          distance: 'Cosine',
        },
      });

      // Create payload indexes for filtering
      await qdrantClient.createPayloadIndex(POSTS_COLLECTION, {
        field_name: 'userId',
        field_schema: 'keyword',
      });

      await qdrantClient.createPayloadIndex(POSTS_COLLECTION, {
        field_name: 'keywords',
        field_schema: 'keyword',
      });

      await qdrantClient.createPayloadIndex(POSTS_COLLECTION, {
        field_name: 'tags',
        field_schema: 'keyword',
      });

      console.log(`Collection '${POSTS_COLLECTION}' created successfully`);
    }
  } catch (error) {
    console.error('Failed to initialize Qdrant collection:', error);
    throw error;
  }
}
