import {
  ApiKeyProvider,
  IMAGE_SEARCH_PROVIDER_INFO,
  isApiKeyProvider,
  ImageSearchProvider,
  WebImageResult,
  WebImageSearchPage,
} from '@renderer/apps/reference-board/models/web-image-search';
import { environment } from '@renderer/shared/environments/environment';

// Anonymous Openverse requests can't ask for more results per page
const OPENVERSE_RESULTS_PER_PAGE = 20;
const WIKIMEDIA_RESULTS_PER_PAGE = 30;
// Widths of the Wikimedia renditions: thumbnail in the results, and image added to the board
// (standard thumbnail sizes, which Wikimedia serves from its cache)
const WIKIMEDIA_THUMBNAIL_WIDTH = 330;
const WIKIMEDIA_IMAGE_WIDTH = 1280;
const BRAVE_RESULTS_COUNT = 50;
const PEXELS_RESULTS_PER_PAGE = 30;
const UNSPLASH_RESULTS_PER_PAGE = 30;

interface ApiResponse {
  status: number;
  body: unknown;
}

// The desktop version calls the APIs from the main process (no CORS nor CSP restrictions there).
// The web version calls them directly, which the Brave API doesn't allow (no CORS headers).
const fetchApi = async (url: string, headers: Record<string, string>): Promise<ApiResponse> => {
  if (!environment.webVersion) return window.api.fetchImageSearchApi(url, headers);
  const response = await fetch(url, { headers });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text };
  }
};

export const isProviderAvailable = (provider: ImageSearchProvider): boolean =>
  !(provider === 'brave' && environment.webVersion);

const getErrorMessage = (provider: ImageSearchProvider, { status, body }: ApiResponse): string => {
  const label = IMAGE_SEARCH_PROVIDER_INFO[provider].label;
  if (status === 401 || status === 403) return `${label}: the API key is not valid`;
  if (status === 429) return `${label}: too many requests, try again later`;
  const detail =
    typeof body === 'object' && body !== null
      ? ((body as { detail?: string }).detail ??
        (body as { error?: { detail?: string; info?: string } }).error?.detail ??
        (body as { error?: { info?: string } }).error?.info ??
        (body as { errors?: string[] }).errors?.join(', ') ??
        (body as { error?: string }).error)
      : undefined;
  return `${label}: the search failed (${status}${typeof detail === 'string' ? ` - ${detail}` : ''})`;
};

const requestJson = async <T>(
  provider: ImageSearchProvider,
  url: string,
  headers: Record<string, string>
): Promise<T> => {
  const response = await fetchApi(url, headers);
  if (response.status < 200 || response.status >= 300) {
    throw new Error(getErrorMessage(provider, response));
  }
  return response.body as T;
};

// Removes the HTML tags of a text (Wikimedia metadata values are HTML)
const stripHtml = (html: string): string =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';

// OPENVERSE (https://api.openverse.org/v1/#tag/images/operation/images_search)
interface OpenverseSearchResponse {
  page_count?: number;
  results?: {
    id: string;
    title?: string | null;
    url?: string | null;
    thumbnail?: string | null;
    width?: number | null;
    height?: number | null;
    creator?: string | null;
    foreign_landing_url?: string | null;
  }[];
}

const searchOpenverse = async (query: string, page: number): Promise<WebImageSearchPage> => {
  const params = new URLSearchParams({
    q: query,
    page: String(page),
    page_size: String(OPENVERSE_RESULTS_PER_PAGE),
  });
  const data = await requestJson<OpenverseSearchResponse>(
    'openverse',
    `https://api.openverse.org/v1/images/?${params}`,
    { Accept: 'application/json' }
  );
  const results = (data.results ?? []).flatMap((image): WebImageResult[] => {
    if (!image.url) return [];
    return [
      {
        id: `openverse-${image.id}`,
        provider: 'openverse',
        title: image.title || `Openverse image ${image.id}`,
        thumbnailUrl: image.thumbnail || image.url,
        imageUrl: image.url,
        width: image.width ?? undefined,
        height: image.height ?? undefined,
        author: image.creator ?? undefined,
        pageUrl: image.foreign_landing_url ?? undefined,
      },
    ];
  });
  return { results, nextPage: page < (data.page_count ?? 0) ? page + 1 : null };
};

// WIKIMEDIA COMMONS (https://www.mediawiki.org/wiki/API:Search and API:Imageinfo)
interface WikimediaSearchResponse {
  continue?: { gsroffset?: number };
  query?: {
    pages?: Record<
      string,
      {
        pageid: number;
        index?: number;
        title: string;
        imageinfo?: {
          url?: string;
          thumburl?: string;
          thumbwidth?: number;
          thumbheight?: number;
          descriptionurl?: string;
          extmetadata?: Record<string, { value?: string }>;
        }[];
      }
    >;
  };
}

const searchWikimedia = async (query: string, page: number): Promise<WebImageSearchPage> => {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '1',
    // Anonymous cross-origin request (web version)
    origin: '*',
    generator: 'search',
    // Photos and other raster images (no drawings like SVG diagrams, no videos or PDFs)
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: String(WIKIMEDIA_RESULTS_PER_PAGE),
    gsroffset: String((page - 1) * WIKIMEDIA_RESULTS_PER_PAGE),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiextmetadatafilter: 'Artist|ObjectName',
    iiurlwidth: String(WIKIMEDIA_IMAGE_WIDTH),
  });
  const data = await requestJson<WikimediaSearchResponse>(
    'wikimedia',
    `https://commons.wikimedia.org/w/api.php?${params}`,
    {}
  );
  const pages = Object.values(data.query?.pages ?? {}).sort(
    (page1, page2) => (page1.index ?? 0) - (page2.index ?? 0)
  );
  const results = pages.flatMap((filePage): WebImageResult[] => {
    const info = filePage.imageinfo?.[0];
    // Rendered as JPEG/PNG at the requested width (the original can be huge, or a TIFF)
    const imageUrl = info?.thumburl;
    if (!info || !imageUrl) return [];
    const thumbnailUrl = imageUrl.replace(
      `/${WIKIMEDIA_IMAGE_WIDTH}px-`,
      `/${WIKIMEDIA_THUMBNAIL_WIDTH}px-`
    );
    const objectName = stripHtml(info.extmetadata?.ObjectName?.value ?? '');
    const fileName = filePage.title.replace(/^File:/, '').replace(/\.[^.]+$/, '');
    return [
      {
        id: `wikimedia-${filePage.pageid}`,
        provider: 'wikimedia',
        title: objectName || fileName,
        thumbnailUrl,
        imageUrl,
        width: info.thumbwidth,
        height: info.thumbheight,
        author: stripHtml(info.extmetadata?.Artist?.value ?? '') || undefined,
        pageUrl: info.descriptionurl,
      },
    ];
  });
  return { results, nextPage: data.continue ? page + 1 : null };
};

// BRAVE (https://api-dashboard.search.brave.com/app/documentation/image-search)
interface BraveImageResponse {
  results?: {
    title?: string;
    url?: string;
    thumbnail?: { src?: string; width?: number; height?: number };
    properties?: { url?: string; width?: number; height?: number };
  }[];
}

// The image search has no pagination: a single page with the most results is requested
const searchBrave = async (query: string, apiKey: string): Promise<WebImageSearchPage> => {
  const params = new URLSearchParams({ q: query, count: String(BRAVE_RESULTS_COUNT) });
  const data = await requestJson<BraveImageResponse>(
    'brave',
    `https://api.search.brave.com/res/v1/images/search?${params}`,
    { Accept: 'application/json', 'X-Subscription-Token': apiKey }
  );
  const results = (data.results ?? []).flatMap((result, index): WebImageResult[] => {
    const imageUrl = result.properties?.url;
    const thumbnailUrl = result.thumbnail?.src ?? imageUrl;
    if (!imageUrl || !thumbnailUrl) return [];
    return [
      {
        id: `brave-${index}-${imageUrl}`,
        provider: 'brave',
        title: result.title ?? '',
        thumbnailUrl,
        imageUrl,
        width: result.properties?.width,
        height: result.properties?.height,
        pageUrl: result.url,
      },
    ];
  });
  return { results, nextPage: null };
};

// PEXELS (https://www.pexels.com/api/documentation/#photos-search)
interface PexelsSearchResponse {
  photos?: {
    id: number;
    width: number;
    height: number;
    url: string;
    alt?: string;
    photographer?: string;
    src: { large2x: string; medium: string };
  }[];
  next_page?: string;
}

const searchPexels = async (
  query: string,
  apiKey: string,
  page: number
): Promise<WebImageSearchPage> => {
  const params = new URLSearchParams({
    query,
    page: String(page),
    per_page: String(PEXELS_RESULTS_PER_PAGE),
  });
  const data = await requestJson<PexelsSearchResponse>(
    'pexels',
    `https://api.pexels.com/v1/search?${params}`,
    { Authorization: apiKey }
  );
  const results = (data.photos ?? []).map(
    (photo): WebImageResult => ({
      id: `pexels-${photo.id}`,
      provider: 'pexels',
      title: photo.alt || `Pexels photo ${photo.id}`,
      thumbnailUrl: photo.src.medium,
      imageUrl: photo.src.large2x,
      width: photo.width,
      height: photo.height,
      author: photo.photographer,
      pageUrl: photo.url,
    })
  );
  return { results, nextPage: data.next_page ? page + 1 : null };
};

// UNSPLASH (https://unsplash.com/documentation#search-photos)
interface UnsplashSearchResponse {
  total_pages?: number;
  results?: {
    id: string;
    width: number;
    height: number;
    description?: string | null;
    alt_description?: string | null;
    urls: { regular: string; small: string };
    user?: { name?: string };
    links?: { html?: string; download_location?: string };
  }[];
}

const unsplashHeaders = (apiKey: string): Record<string, string> => ({
  Authorization: `Client-ID ${apiKey}`,
  'Accept-Version': 'v1',
});

const searchUnsplash = async (
  query: string,
  apiKey: string,
  page: number
): Promise<WebImageSearchPage> => {
  const params = new URLSearchParams({
    query,
    page: String(page),
    per_page: String(UNSPLASH_RESULTS_PER_PAGE),
  });
  const data = await requestJson<UnsplashSearchResponse>(
    'unsplash',
    `https://api.unsplash.com/search/photos?${params}`,
    unsplashHeaders(apiKey)
  );
  const results = (data.results ?? []).map(
    (photo): WebImageResult => ({
      id: `unsplash-${photo.id}`,
      provider: 'unsplash',
      title: photo.alt_description || photo.description || `Unsplash photo ${photo.id}`,
      thumbnailUrl: photo.urls.small,
      imageUrl: photo.urls.regular,
      width: photo.width,
      height: photo.height,
      author: photo.user?.name,
      pageUrl: photo.links?.html,
      downloadTrackingUrl: photo.links?.download_location,
    })
  );
  return { results, nextPage: page < (data.total_pages ?? 0) ? page + 1 : null };
};

const searchImages = async (
  provider: ImageSearchProvider,
  query: string,
  apiKeys: Record<ApiKeyProvider, string>,
  page = 1
): Promise<WebImageSearchPage> => {
  const label = IMAGE_SEARCH_PROVIDER_INFO[provider].label;
  if (!isProviderAvailable(provider)) throw new Error(`${label}: only available on desktop`);
  if (provider === 'openverse') return searchOpenverse(query, page);
  if (provider === 'wikimedia') return searchWikimedia(query, page);

  const key = apiKeys[provider].trim();
  if (!key) throw new Error(`${label}: an API key is required`);
  switch (provider) {
    case 'brave':
      return searchBrave(query, key);
    case 'pexels':
      return searchPexels(query, key, page);
    case 'unsplash':
      return searchUnsplash(query, key, page);
  }
};

// Unsplash API guidelines: a download must be reported when one of its images is used.
// Failures are ignored, the image is added anyway.
const trackImagesUse = (
  images: WebImageResult[],
  apiKeys: Record<ApiKeyProvider, string>
): void => {
  images
    .filter((image) => image.provider === 'unsplash' && image.downloadTrackingUrl)
    .forEach((image) => {
      fetchApi(image.downloadTrackingUrl!, unsplashHeaders(apiKeys.unsplash.trim())).catch(
        (error) => console.warn('Unsplash download tracking failed', error)
      );
    });
};

// Providers without an API key are always ready
const hasApiKey = (
  provider: ImageSearchProvider,
  apiKeys: Record<ApiKeyProvider, string>
): boolean => !isApiKeyProvider(provider) || !!apiKeys[provider].trim();

const webImageSearchService = {
  searchImages,
  hasApiKey,
  trackImagesUse,
  isProviderAvailable,
};

export default webImageSearchService;
