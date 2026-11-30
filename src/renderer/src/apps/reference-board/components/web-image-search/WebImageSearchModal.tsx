import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircleFill, Search, Key } from 'react-bootstrap-icons';
import ModalLayout from '@renderer/shared/components/layout/modal/ModalLayout';
import Button from '@renderer/shared/components/ui/button/Button';
import TextField from '@renderer/apps/gesture-drawing/components/smart/text-field/text-field';
import {
  API_KEY_PROVIDERS,
  ApiKeyProvider,
  DEFAULT_WEB_IMAGE_SEARCH_SETTINGS,
  IMAGE_SEARCH_PROVIDER_INFO,
  IMAGE_SEARCH_PROVIDERS,
  ImageSearchProvider,
  WebImageResult,
  WebImageSearchSettings,
} from '@renderer/apps/reference-board/models/web-image-search';
import webImageSearchService from '@renderer/apps/reference-board/service/web-image-search-service';
import webImageSearchSettingsService from '@renderer/apps/reference-board/service/web-image-search-settings-service';

type NextPages = Partial<Record<ImageSearchProvider, number | null>>;

// Mixes the results of the providers (one of each in turn) instead of listing them one after another
const interleaveResults = (resultLists: WebImageResult[][]): WebImageResult[] => {
  const longest = Math.max(0, ...resultLists.map((results) => results.length));
  return Array.from({ length: longest }, (_, index) =>
    resultLists.map((results) => results[index]).filter(Boolean)
  ).flat();
};

const getErrorMessage = (reason: unknown): string =>
  reason instanceof Error ? reason.message : String(reason);

interface WebImageSearchModalProps {
  onAddImages: (images: WebImageResult[]) => void;
  onClose: () => void;
}

const WebImageSearchModal: React.FC<WebImageSearchModalProps> = ({ onAddImages, onClose }) => {
  const [settings, setSettings] = useState<WebImageSearchSettings>(
    DEFAULT_WEB_IMAGE_SEARCH_SETTINGS
  );
  const [isSettingsLoaded, setIsSettingsLoaded] = useState<boolean>(false);
  const [isApiKeysOpen, setIsApiKeysOpen] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  // Query of the displayed results, used to load more of them
  const [searchedQuery, setSearchedQuery] = useState<string>('');
  const [results, setResults] = useState<WebImageResult[]>([]);
  const [nextPages, setNextPages] = useState<NextPages>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Ignores the responses of a search replaced by a newer one
  const searchIdRef = useRef<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    webImageSearchSettingsService.getSettings().then((storedSettings) => {
      setSettings(storedSettings);
      setIsSettingsLoaded(true);
      // Opens the API keys panel when a selected provider misses its key
      const isMissingApiKey = storedSettings.enabledProviders.some(
        (provider) =>
          webImageSearchService.isProviderAvailable(provider) &&
          !webImageSearchService.hasApiKey(provider, storedSettings.apiKeys)
      );
      isMissingApiKey && setIsApiKeysOpen(true);
    });
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      ev.key === 'Escape' && onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateSettings = (
    update: (prev: WebImageSearchSettings) => WebImageSearchSettings
  ): void => {
    // Changes made before the stored settings are loaded would overwrite them
    if (!isSettingsLoaded) return;
    const next = update(settings);
    setSettings(next);
    webImageSearchSettingsService
      .saveSettings(next)
      .catch((error) => console.error('Error saving the web image search settings', error));
  };

  const onToggleProvider = (provider: ImageSearchProvider): void => {
    updateSettings((prev) => ({
      ...prev,
      enabledProviders: prev.enabledProviders.includes(provider)
        ? prev.enabledProviders.filter((enabled) => enabled !== provider)
        : [...prev.enabledProviders, provider],
    }));
  };

  const onChangeApiKey = (provider: ApiKeyProvider, apiKey: string): void => {
    updateSettings((prev) => ({ ...prev, apiKeys: { ...prev.apiKeys, [provider]: apiKey } }));
  };

  const searchProviders = (enabledProviders = settings.enabledProviders): ImageSearchProvider[] =>
    enabledProviders.filter(webImageSearchService.isProviderAvailable);

  // Searches the given providers (a page each). Returns the new results of each provider.
  const runSearch = async (
    searchQuery: string,
    pages: { provider: ImageSearchProvider; page: number }[]
  ): Promise<{ resultLists: WebImageResult[][]; nextPages: NextPages } | null> => {
    const searchId = ++searchIdRef.current;
    setIsSearching(true);
    setErrors([]);
    const responses = await Promise.allSettled(
      pages.map(({ provider, page }) =>
        webImageSearchService.searchImages(provider, searchQuery, settings.apiKeys, page)
      )
    );
    if (searchId !== searchIdRef.current) return null;
    setIsSearching(false);

    const newNextPages: NextPages = {};
    const resultLists: WebImageResult[][] = [];
    const newErrors: string[] = [];
    responses.forEach((response, index) => {
      const { provider } = pages[index];
      if (response.status === 'fulfilled') {
        resultLists.push(response.value.results);
        newNextPages[provider] = response.value.nextPage;
      } else {
        newErrors.push(getErrorMessage(response.reason));
        newNextPages[provider] = null;
      }
    });
    setErrors(newErrors);
    return { resultLists, nextPages: newNextPages };
  };

  const onSearch = async (): Promise<void> => {
    const searchQuery = query.trim();
    const providers = searchProviders();
    if (!searchQuery || providers.length === 0 || isSearching) return;
    setResults([]);
    setSelectedIds([]);
    setNextPages({});
    setSearchedQuery(searchQuery);
    setHasSearched(true);
    const response = await runSearch(
      searchQuery,
      providers.map((provider) => ({ provider, page: 1 }))
    );
    if (!response) return;
    setResults(interleaveResults(response.resultLists));
    setNextPages(response.nextPages);
  };

  const pendingPages = Object.entries(nextPages)
    .filter((entry): entry is [ImageSearchProvider, number] => typeof entry[1] === 'number')
    .map(([provider, page]) => ({ provider, page }));

  const onLoadMore = async (): Promise<void> => {
    if (pendingPages.length === 0 || isSearching) return;
    const response = await runSearch(searchedQuery, pendingPages);
    if (!response) return;
    setResults((prev) => {
      // A page can repeat images of the previous one when the provider results change
      const knownIds = new Set(prev.map((result) => result.id));
      const newResults = interleaveResults(response.resultLists).filter(
        (result) => !knownIds.has(result.id)
      );
      return [...prev, ...newResults];
    });
    setNextPages((prev) => ({ ...prev, ...response.nextPages }));
  };

  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const onToggleResult = (resultId: string): void => {
    setSelectedIds((prev) =>
      prev.includes(resultId) ? prev.filter((id) => id !== resultId) : [...prev, resultId]
    );
  };

  const onAdd = (): void => {
    // Keeps the selection order
    const resultsById = new Map(results.map((result) => [result.id, result]));
    const selectedResults = selectedIds
      .map((id) => resultsById.get(id))
      .filter((result): result is WebImageResult => !!result);
    if (selectedResults.length === 0) return;
    webImageSearchService.trackImagesUse(selectedResults, settings.apiKeys);
    onAddImages(selectedResults);
  };

  const canSearch = !!query.trim() && searchProviders().length > 0 && !isSearching;

  return createPortal(
    <ModalLayout modalTitle="Search images on the web" onClose={onClose}>
      <section className="flex w-full flex-1 flex-col overflow-hidden text-gray-800">
        {/* Search */}
        <form
          className="flex flex-none items-center gap-2 pt-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            onSearch();
          }}
        >
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            className="h-10 flex-1 rounded-md bg-gray-200 px-3 text-base outline-none focus:ring-1 focus:ring-gray-500"
            placeholder="Search images (e.g. hands reference, horse running...)"
            aria-label="Search images"
          />
          <Button
            label="Search"
            icon={<Search className="mr-2" />}
            onClick={onSearch}
            isDisabled={!canSearch}
          />
        </form>

        {/* Providers */}
        <div className="flex flex-none flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
          <span className="font-bold">Search on:</span>
          {IMAGE_SEARCH_PROVIDERS.map((provider) => {
            const isAvailable = webImageSearchService.isProviderAvailable(provider);
            return (
              <label
                key={provider}
                className={`flex items-center gap-2 ${isAvailable ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                title={
                  isAvailable
                    ? IMAGE_SEARCH_PROVIDER_INFO[provider].description
                    : 'The Brave API can only be called from the desktop version'
                }
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 cursor-pointer accent-gray-900 disabled:cursor-not-allowed"
                  checked={isAvailable && settings.enabledProviders.includes(provider)}
                  disabled={!isAvailable}
                  onChange={() => onToggleProvider(provider)}
                />
                {IMAGE_SEARCH_PROVIDER_INFO[provider].label}
                {isAvailable && !webImageSearchService.hasApiKey(provider, settings.apiKeys) && (
                  <span className="text-xs text-orange-600">(no API key)</span>
                )}
              </label>
            );
          })}
          <div className="flex-1"></div>
          <button
            type="button"
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-gray-600 hover:bg-gray-200"
            onClick={() => setIsApiKeysOpen((prev) => !prev)}
            aria-expanded={isApiKeysOpen}
          >
            <Key />
            API keys
          </button>
        </div>

        {/* API keys */}
        {isApiKeysOpen && (
          <div className="mb-3 flex flex-none flex-col gap-3 rounded-md border border-gray-300 p-3 text-sm">
            <p className="text-gray-600">
              Openverse and Wikimedia Commons work without a key. The other services need their own
              free API key. The keys are only stored on this device.
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {API_KEY_PROVIDERS.filter(webImageSearchService.isProviderAvailable).map(
                (provider) => (
                  <div key={provider} className="flex flex-col gap-1">
                    <TextField
                      id={`api-key-${provider}`}
                      type="password"
                      label={`${IMAGE_SEARCH_PROVIDER_INFO[provider].label} API key`}
                      value={settings.apiKeys[provider]}
                      onChange={(value) => onChangeApiKey(provider, value)}
                    />
                    <a
                      href={IMAGE_SEARCH_PROVIDER_INFO[provider].apiKeyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-700 underline"
                    >
                      Get a {IMAGE_SEARCH_PROVIDER_INFO[provider].label} API key
                    </a>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* Errors */}
        {errors.length > 0 && (
          <ul className="mb-3 flex flex-none flex-col gap-1 rounded-md bg-red-50 p-2 text-sm text-red-700">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}

        {/* Results */}
        <div className="flex-1 overflow-y-auto">
          {results.length > 0 ? (
            <>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
                {results.map((result) => {
                  const isSelected = selectedIdsSet.has(result.id);
                  return (
                    <li key={result.id}>
                      <button
                        type="button"
                        className={`group relative block h-40 w-full cursor-pointer overflow-hidden rounded-md bg-gray-200 outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${isSelected ? 'ring-4 ring-blue-500' : ''}`}
                        onClick={() => onToggleResult(result.id)}
                        title={[result.title, result.author && `by ${result.author}`]
                          .filter(Boolean)
                          .join(' ')}
                        aria-pressed={isSelected}
                      >
                        <img
                          src={result.thumbnailUrl}
                          alt={result.title}
                          loading="lazy"
                          draggable={false}
                          // Some thumbnails can't be loaded (e.g. resized rendition not available)
                          onError={(ev) => {
                            const img = ev.currentTarget;
                            img.src !== result.imageUrl && (img.src = result.imageUrl);
                          }}
                          className={`h-full w-full object-cover transition duration-200 ${isSelected ? 'opacity-80' : 'group-hover:opacity-90'}`}
                        />
                        <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">
                          {IMAGE_SEARCH_PROVIDER_INFO[result.provider].label}
                          {result.author && ` · ${result.author}`}
                        </span>
                        {isSelected && (
                          <CheckCircleFill className="absolute top-2 right-2 h-6 w-6 rounded-full bg-white text-blue-500" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {pendingPages.length > 0 && (
                <div className="flex justify-center py-4">
                  <Button
                    variant="secondary"
                    label={isSearching ? 'Loading...' : 'Load more'}
                    onClick={onLoadMore}
                    isDisabled={isSearching}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-gray-500">
              {isSearching
                ? 'Searching...'
                : hasSearched
                  ? 'No images found'
                  : 'Search images and select the ones to add to the board'}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex flex-none items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>{selectedIds.length} selected</span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                className="cursor-pointer underline"
                onClick={() => setSelectedIds([])}
              >
                Clear selection
              </button>
            )}
          </div>
          <ul className="flex items-center gap-3">
            <li>
              <Button label="Cancel" variant="secondary" onClick={onClose} />
            </li>
            <li>
              <Button
                label="Add to reference board"
                onClick={onAdd}
                isDisabled={selectedIds.length === 0}
              />
            </li>
          </ul>
        </footer>
      </section>
    </ModalLayout>,
    document.body
  );
};

export default WebImageSearchModal;
