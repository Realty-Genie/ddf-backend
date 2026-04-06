import { OAuth2Client } from 'google-auth-library';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

const client = new OAuth2Client();

/**
 * Middleware to validate Google Cloud Platform OIDC tokens.
 * Used to secure endpoints so they can only be called by Google Cloud Scheduler
 * or other GCP services configured with OIDC authentication.
 */
export const validateGcpOidc = async (req: Request, res: Response, next: NextFunction) => {
    // Check for a skip-auth header in local development ONLY
    if (env.NODE_ENV === 'development' && req.headers['x-skip-auth'] === 'true') {
        console.log('Skipping OIDC validation (Development Mode)');
        return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ 
            message: 'Unauthorized: Missing or invalid Authorization header. Expected "Bearer <OIDC_TOKEN>"' 
        });
    }

    const idToken = authHeader.split(' ')[1];

    if (!idToken) {
        return res.status(401).json({ message: 'Unauthorized: ID Token missing' });
    }

    try {
        // Verify the token signature and audience (aud)
        const ticket = await (client.verifyIdToken as any)({
            idToken: idToken,
            audience: env.SERVICE_URL,
        });

        const payload = ticket.getPayload();
        
        // Ensure the token was issued by Google's accounts system
        if (!payload || (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com')) {
             return res.status(401).json({ message: 'Unauthorized: Invalid token issuer' });
        }

        // Successfully verified
        next();
    } catch (error) {
        console.error('OIDC Verification Failed:', error instanceof Error ? error.message : error);
        res.status(401).json({ message: 'Unauthorized: ID Token verification failed' });
    }
};
