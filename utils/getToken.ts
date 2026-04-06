import { z } from 'zod';
import { Token } from "../models/token.model";
import { getRedis } from '../redis/redis';
import { env } from '../config/env';

const redis = getRedis();

const tokenSchema = z.object({
    access_token: z.string().describe("The value of the requested access token"),
    expires_in: z.number().describe("The time in which the token expires (in seconds). Should be 3600 by default."),
    token_type: z.string().describe("The type of token. Should always be Bearer."),
    scope: z.string().describe("Should always be DDFApi_Read"),
});

export const getToken = async (forceRefresh: boolean = false) => {
    if (!forceRefresh) {
        try {
            const cachedToken = await redis.get("access_token");
            if(cachedToken){
                console.log("Using cached token as it is not expired")
                return cachedToken;
            }
        } catch (err) {
            // fallback get from db 
            const availableToken = await Token.findOne({ expires_in: { $gt: new Date() } })
            if (availableToken) {
                console.log("Using fallback token from db as it is not expired")
                return availableToken.access_token;
            }
            console.error("Redis read error:", err);
        }
    }

    const CLIENT_ID = env.USER_NAME;
    const CLIENT_SECRET = env.PASSWORD;
    if (!CLIENT_ID || !CLIENT_SECRET) {
        throw new Error("Client ID or Client Secret is not defined")
    }

    try {
        const body = new URLSearchParams({
            grant_type: "client_credentials",
            client_id: CLIENT_ID,
            client_secret: CLIENT_SECRET,
            scope: "DDFApi_Read",
        });

        const res = await fetch("https://identity.crea.ca/connect/token", {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: body.toString(),
        })

        if (!res.ok) {
            throw new Error(`Failed to fetch token: ${res.statusText}`)
        }

        const rawData = await res.json();
        const data = tokenSchema.parse(rawData);

        const token = new Token({
            access_token: data.access_token,
            expires_in: new Date(Date.now() + (data.expires_in - 60) * 1000)
        })
        await token.save();

        const ttl = Math.max(0, data.expires_in - 60);
        await redis.set("access_token", data.access_token, "EX", ttl);

        return data.access_token;
    } catch (e) {
        console.error("Error fetching token:", e);
        throw e;
    }
}