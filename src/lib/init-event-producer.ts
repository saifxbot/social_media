// This should be imported in your app startup (e.g., in layout.tsx or instrumentation.ts)

import { connectProducer, disconnectProducer } from './event-producer';

let isInitialized = false;
let initializingPromise: Promise<void> | null = null;

export async function initializeEventProducer() {
  // Skip if Kafka is not explicitly configured (avoids noisy retries in dev)
  if (!process.env.KAFKA_BROKERS) {
    return;
  }

  // ✅ Already ready
  if (isInitialized) {
    return;
  }

  // ✅ Initialization already in progress — wait for it
  if (initializingPromise) {
    console.log('⏳ Event producer initialization in progress...');
    return initializingPromise;
  }

  // ✅ Start initialization
  initializingPromise = (async () => {
    try {
      console.log('🚀 Initializing event producer...');
      await connectProducer();

      isInitialized = true;
      console.log('✅ Event producer initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize event producer:', error);
      // Allow app to continue running
    } finally {
      // Clear lock so retries are possible if needed
      initializingPromise = null;
    }
  })();

  return initializingPromise;
}

// Graceful shutdown
export async function shutdownEventProducer() {
  if (!isInitialized) return;

  try {
    console.log('🛑 Shutting down event producer...');
    await disconnectProducer();

    isInitialized = false;
    console.log('✅ Event producer shut down successfully');
  } catch (error) {
    console.error('❌ Error shutting down event producer:', error);
  }
}
