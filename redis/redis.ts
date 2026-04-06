import ioredis, { Redis } from 'ioredis';
import { env } from '../config/env';

let redisInstance: Redis | null = null;

export const connectRedis = (): Redis => {
    if (!redisInstance) {
        const redisUrl = env.REDIS_URL;
        if (!redisUrl) {
            throw new Error("Redis URL is not defined");
        }

        redisInstance = new ioredis(redisUrl);

        redisInstance.on('connect', () => {
            console.log("Redis connected");
        });
        redisInstance.on('close', () => {
            console.log("Redis disconnected");
        });
        redisInstance.on('error', (err) => {
            console.log("Redis error", err);
        });
    }
    
    return redisInstance;
}

export const getRedis = (): Redis => {
    if (!redisInstance) {
        return connectRedis();
    }
    return redisInstance;
}

export const disconnectRedis = async () => {
    if (redisInstance) {
        try {
            await redisInstance.quit();
            console.log("Redis connection closed gracefully");
        } catch (error) {
            console.error("Error closing Redis connection:", error);
            redisInstance.disconnect();
        } finally {
            redisInstance = null;
        }
    }
};