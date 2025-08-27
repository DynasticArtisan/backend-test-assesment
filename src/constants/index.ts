export const REDIS_URL = `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`;
export const REDIS_CACHE_KEYS = {
    RECOMMENDATIONS: 'recommendations'
} as const;