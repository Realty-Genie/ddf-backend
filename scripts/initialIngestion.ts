import { connectDB, disconnectDB } from "../db/db";
import { connectRedis, disconnectRedis } from "../redis/redis";
import { runInitialIngest } from "../services/initIngestion.service";
/**
 * Main entry point for the initial ingestion script.
 * Standardizes the startup/shutdown flow for DB and Redis.
 */
const startIngestion = async () => {
    try {
        console.log("Connecting to services...");
        await connectDB();
        connectRedis();
        
        console.log("Starting initial property ingestion...");
        await runInitialIngest();

        console.log("✅ Ingestion successfully completed. Disconnecting...");
        await disconnectDB();
        await disconnectRedis();
        process.exit(0);
    } catch (error) {
        console.error("Fatal Error during initial ingestion script:", error);
        process.exit(1);
    }
};

startIngestion();
