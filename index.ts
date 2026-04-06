import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import { env } from "./config/env";
import { connectDB, disconnectDB } from "./db/db";
import { connectRedis, disconnectRedis } from "./redis/redis";
import propertyRoute from "./routes/property.route";
import syncRoute from "./routes/sync.route";
const app = express();


app.use(helmet());
app.use(cors({
    origin: env.CORS_ORIGIN || '*',
    credentials: true
}));
app.use(compression());
app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));


const limiter = rateLimit({
    windowMs: 5 * 60 * 1000, 
    limit: env.NODE_ENV === 'development' ? 90000 : 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: "Too many requests from this IP, please try again after 5 minutes",
});
app.use(limiter);

// ── Simple request logger ──
app.use((req, _res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});

app.get("/health", (req, res) => {
    res.status(200).json({ 
        status: "healthy", 
        timestamp: new Date().toISOString(),
        environment: env.NODE_ENV 
    });
});


app.use("/api/v1", propertyRoute);
app.use('/api/v1/sync', syncRoute);

const startServer = async () => {
    try {
        await connectDB();
        connectRedis();
        
        const server = app.listen(env.PORT, () => {
            console.log(`Server is running in ${env.NODE_ENV} mode on port ${env.PORT}`);
        });

        
        const shutdown = async () => {
            console.log("\nReceived shutdown signal. Closing connections...");
            
            server.close(async () => {
                console.log("HTTP server closed.");
                try {
                    await disconnectDB();
                    await disconnectRedis();
                    console.log("Shutdown complete.");
                    process.exit(0);
                } catch (err) {
                    console.error("Error during shutdown:", err);
                    process.exit(1);
                }
            });

            // Safety timeout
            setTimeout(() => {
                console.error("Shutdown timed out, forcing exit.");
                process.exit(1);
            }, 10000);
        };

        process.on('SIGTERM', shutdown);
        process.on('SIGINT', shutdown);

    } catch (err) {
        console.error("Failed to start server:", err);
        process.exit(1);
    }
};

startServer();