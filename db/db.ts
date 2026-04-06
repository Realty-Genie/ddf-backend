import mongoose from 'mongoose';
import { env } from '../config/env';

export const connectDB = async () => {
    const MongoDBURL = env.MONGODB_URI;
    if (!MongoDBURL) {
        throw new Error("MongoDB URL is not defined");
    }
    try {
        await mongoose.connect(MongoDBURL);
        console.log("MongoDB connected");
    } catch (error) {
        console.error("MongoDB connection error:", error);
        throw error;
    }
};

export const disconnectDB = async () => {
    try {
        await mongoose.disconnect();
        console.log("MongoDB disconnected");
    } catch (error) {
        console.error("Error disconnecting from MongoDB:", error);
    }
};