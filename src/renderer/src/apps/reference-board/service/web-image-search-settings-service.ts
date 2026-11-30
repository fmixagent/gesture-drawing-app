import {
  DEFAULT_WEB_IMAGE_SEARCH_SETTINGS,
  IMAGE_SEARCH_PROVIDERS,
  WebImageSearchSettings,
} from '@renderer/apps/reference-board/models/web-image-search';
import { environment } from '@renderer/shared/environments/environment';

// The API keys are entered by the user and kept on this device only
// (electron-store on desktop, localStorage on the web version)
const SETTINGS_KEY = 'referenceBoardWebImageSearch';

const readStoredValue = async (): Promise<string | null | undefined> =>
  environment.webVersion
    ? localStorage.getItem(SETTINGS_KEY)
    : window.api.getStoreValue(SETTINGS_KEY);

const getSettings = async (): Promise<WebImageSearchSettings> => {
  try {
    const storedValue = await readStoredValue();
    if (!storedValue) return DEFAULT_WEB_IMAGE_SEARCH_SETTINGS;
    const stored = JSON.parse(storedValue) as Partial<WebImageSearchSettings>;
    return {
      apiKeys: { ...DEFAULT_WEB_IMAGE_SEARCH_SETTINGS.apiKeys, ...stored.apiKeys },
      enabledProviders: (
        stored.enabledProviders ?? DEFAULT_WEB_IMAGE_SEARCH_SETTINGS.enabledProviders
      ).filter((provider) => IMAGE_SEARCH_PROVIDERS.includes(provider)),
    };
  } catch (error) {
    console.error('Error reading the web image search settings', error);
    return DEFAULT_WEB_IMAGE_SEARCH_SETTINGS;
  }
};

const saveSettings = async (settings: WebImageSearchSettings): Promise<void> => {
  const value = JSON.stringify(settings);
  if (environment.webVersion) {
    localStorage.setItem(SETTINGS_KEY, value);
  } else {
    await window.api.setStoreValue(SETTINGS_KEY, value);
  }
};

const webImageSearchSettingsService = {
  getSettings,
  saveSettings,
};

export default webImageSearchSettingsService;
