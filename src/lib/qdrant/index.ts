// Re-export all Qdrant utilities
export { qdrantClient, POSTS_COLLECTION, VECTOR_SIZE, initializePostsCollection } from './qdrantClient';
export { embedText, embedTexts, EMBEDDING_SIZE } from './embeddings';
export {
  extractKeywordsWithAI,
  extractHashtags,
  extractBasicKeywords,
  type ExtractedMetadata,
} from './extractKeywords';
export {
  indexPost,
  deletePostFromIndex,
  searchSimilarPosts,
  findPostsByKeywords,
  findPostsByTags,
  type PostPayload,
} from './postIndex';
