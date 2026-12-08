import { WireEventSchema, type WireEvent } from '@/lib/analytics-events';

let Kafka: any = null;
try {
  Kafka = require('kafkajs').Kafka;
} catch (e) {
  Kafka = null;
}

process.env.KAFKAJS_NO_PARTITIONER_WARNING = '1';

export const EventSchema = WireEventSchema;
export type Event = WireEvent;

class EventProducer {
  private static instance: EventProducer;
  private kafka: any = null;
  private producer: any = null;
  private isConnected = false;
  private eventQueue: Event[] = [];
  private batchSize = 10;
  private flushInterval = 5000;
  private flushTimer: NodeJS.Timeout | null = null;
  private isInitialized = false;

  private constructor() {
    if (!Kafka) return;
    const brokers = process.env.KAFKA_BROKERS
      ? process.env.KAFKA_BROKERS.split(',')
      : ['localhost:9092'];

    this.kafka = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'amanah-service',
      brokers,
    });

    this.producer = this.kafka.producer();
  }

  public static getInstance(): EventProducer {
    if (!EventProducer.instance) {
      EventProducer.instance = new EventProducer();
    }
    return EventProducer.instance;
  }

  public isHealthy(): boolean {
    return this.isConnected;
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized || !this.producer) {
      return;
    }

    try {
      await this.producer.connect();
      this.isConnected = true;
      this.isInitialized = true;
      this.startPeriodicFlush();
    } catch (error) {
      this.isConnected = false;
    }
  }

  private startPeriodicFlush(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flushTimer = setInterval(() => {
      this.flush().catch(() => {});
    }, this.flushInterval);
  }

  public async sendEvent(event: Event): Promise<boolean> {
    try {
      const validationResult = EventSchema.safeParse(event);
      if (!validationResult.success) {
        return false;
      }

      this.eventQueue.push(event);

      if (this.eventQueue.length >= this.batchSize) {
        await this.flush();
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  public async sendEventImmediate(event: Event): Promise<boolean> {
    if (!this.producer) return false;
    try {
      const validationResult = EventSchema.safeParse(event);
      if (!validationResult.success) {
        return false;
      }

      if (!this.isConnected) {
        await this.initialize();
      }

      const topic = process.env.KAFKA_TOPIC || process.env.KAFKA_EVENTS_TOPIC || 'events';
      const record = {
        topic,
        messages: [
          {
            key: event.user_id || event.anonymous_id || 'anonymous',
            value: JSON.stringify(event),
            timestamp: new Date(event.timestamp).getTime().toString(),
          },
        ],
      };

      await this.producer.send(record);
      return true;
    } catch (error) {
      return false;
    }
  }

  public async flush(): Promise<void> {
    if (this.eventQueue.length === 0 || !this.producer) {
      return;
    }

    if (!this.isConnected) {
      await this.initialize();
    }

    if (!this.isConnected) {
      return;
    }

    const eventsToFlush = [...this.eventQueue];
    this.eventQueue = [];

    const topic = process.env.KAFKA_TOPIC || process.env.KAFKA_EVENTS_TOPIC || 'events';
    const messages = eventsToFlush.map((event) => ({
      key: event.user_id || event.anonymous_id || 'anonymous',
      value: JSON.stringify(event),
      timestamp: new Date(event.timestamp).getTime().toString(),
    }));

    try {
      await this.producer.send({
        topic,
        messages,
      });
    } catch (error) {
      this.eventQueue = [...eventsToFlush, ...this.eventQueue];
    }
  }

  public async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }

    await this.flush();

    if (this.producer && this.isConnected) {
      try {
        await this.producer.disconnect();
        this.isConnected = false;
      } catch (error) {
      }
    }
  }
}

export const eventProducer = EventProducer.getInstance();
export const sendEvent = (event: Event) => eventProducer.sendEvent(event);
export const sendEventImmediate = (event: Event) => eventProducer.sendEventImmediate(event);
export const isProducerHealthy = async () => {
  await eventProducer.initialize();
  return eventProducer.isHealthy();
};
