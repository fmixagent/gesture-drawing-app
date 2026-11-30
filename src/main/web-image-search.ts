import { ipcMain, net } from 'electron';

// Hosts of the image search APIs used by the reference board. The renderer can't call them
// itself: its Content-Security-Policy blocks external requests and the Brave API has no CORS.
const ALLOWED_HOSTS = [
  'api.openverse.org',
  'commons.wikimedia.org',
  'api.search.brave.com',
  'api.pexels.com',
  'api.unsplash.com',
];

export interface WebImageSearchResponse {
  status: number;
  // Parsed JSON body, or the raw text when it isn't JSON
  body: unknown;
}

const fetchImageSearchApi = async (
  requestUrl: string,
  headers: Record<string, string>
): Promise<WebImageSearchResponse> => {
  const url = new URL(requestUrl);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.includes(url.hostname)) {
    throw new Error(`Image search host not allowed: ${url.hostname}`);
  }
  const response = await net.fetch(url.toString(), { method: 'GET', headers });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON (e.g. a plain text error)
  }
  return { status: response.status, body };
};

export const registerWebImageSearchHandlers = (): void => {
  ipcMain.handle('web-image-search:fetch', (_event, url: string, headers: Record<string, string>) =>
    fetchImageSearchApi(url, headers)
  );
};
