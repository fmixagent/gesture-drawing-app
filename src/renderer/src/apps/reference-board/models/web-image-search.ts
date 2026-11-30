// Providers whose API needs a key entered by the user
export type ApiKeyProvider = 'brave' | 'pexels' | 'unsplash';

export type ImageSearchProvider = 'openverse' | 'wikimedia' | ApiKeyProvider;

export const IMAGE_SEARCH_PROVIDERS: ImageSearchProvider[] = [
  'openverse',
  'wikimedia',
  'brave',
  'pexels',
  'unsplash',
];

export const API_KEY_PROVIDERS: ApiKeyProvider[] = ['brave', 'pexels', 'unsplash'];

export const isApiKeyProvider = (provider: ImageSearchProvider): provider is ApiKeyProvider =>
  (API_KEY_PROVIDERS as ImageSearchProvider[]).includes(provider);

export const IMAGE_SEARCH_PROVIDER_INFO: Record<
  ImageSearchProvider,
  { label: string; description: string; apiKeyUrl?: string }
> = {
  openverse: {
    label: 'Openverse',
    description: 'Openly licensed images from Flickr, Wikimedia, museums... No API key needed',
  },
  wikimedia: {
    label: 'Wikimedia Commons',
    description: 'Freely licensed images of Wikimedia Commons. No API key needed',
  },
  brave: {
    label: 'Brave',
    description: 'Images from the whole web',
    apiKeyUrl: 'https://api-dashboard.search.brave.com',
  },
  pexels: {
    label: 'Pexels',
    description: 'Free stock photos',
    apiKeyUrl: 'https://www.pexels.com/api',
  },
  unsplash: {
    label: 'Unsplash',
    description: 'Free stock photos',
    apiKeyUrl: 'https://unsplash.com/developers',
  },
};

export interface WebImageResult {
  // Unique among all the providers
  id: string;
  provider: ImageSearchProvider;
  title: string;
  // Small image displayed in the search results
  thumbnailUrl: string;
  // Image added to the board
  imageUrl: string;
  width?: number;
  height?: number;
  author?: string;
  // Page of the image on the provider (or the site it was found on)
  pageUrl?: string;
  // Unsplash asks to call this endpoint when one of its images is used
  downloadTrackingUrl?: string;
}

export interface WebImageSearchPage {
  results: WebImageResult[];
  // Page to request to get more results, null when there are no more
  nextPage: number | null;
}

export interface WebImageSearchSettings {
  apiKeys: Record<ApiKeyProvider, string>;
  enabledProviders: ImageSearchProvider[];
}

export const DEFAULT_WEB_IMAGE_SEARCH_SETTINGS: WebImageSearchSettings = {
  apiKeys: { brave: '', pexels: '', unsplash: '' },
  enabledProviders: ['openverse', 'wikimedia'],
};
