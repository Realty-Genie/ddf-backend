import { getToken } from "./getToken";

const REQUEST_TIMEOUT_MS = 10_000;

export async function smartRequest(url: string, options: RequestInit = {}): Promise<Response> {
    let token = await getToken();

    const executeRequest = async (authToken: string): Promise<Response> => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

        const headers = new Headers(options.headers);
        headers.set('Authorization', `Bearer ${authToken}`);

        try {
            return await fetch(url, {
                ...options,
                headers,
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timeout);
        }
    };

    let response = await executeRequest(token);

    if (response.status === 401) {
        console.log("Received 401 Unauthorized. Forcing token refresh...");
        token = await getToken(true);
        response = await executeRequest(token);
    }

    return response;
}
