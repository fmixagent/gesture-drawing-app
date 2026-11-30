// Type definition for the API exposed by the Electron preload script (see src/preload/index.ts)
interface Window {
  api: {
    goFullscreen: () => void;
    exitFullscreen: () => void;
    onEnterFullscreen: (callback: () => void) => void;
    onLeaveFullscreen: (callback: () => void) => void;
    selectDirectory: () => Promise<string | null>;
    readDirFileNames: (path: string) => Promise<string[]>;
    isDirectory: (path: string) => boolean;

    getStoreValue: (key: string) => Promise<string>;
    setStoreValue: (key: string, value: string) => Promise<void>;
    deleteStoreValue: (key: string) => Promise<void>;

    getCategoryStoreValue: (category: string, key: string) => Promise<string>;
    setCategoryStoreValue: (category: string, key: string, value: string) => Promise<void>;
    deleteCategoryStoreValue: (category: string, key: string) => Promise<void>;
    getAllCategoryStoreValues: (category: string) => Promise<string[]>;
    getPathForFile: (file: File) => string;
    // Ctrl/Cmd + R forwarded by the main process. Returns a function removing the listener.
    onRedoShortcut: (callback: () => void) => () => void;
    // GET request to an image search API (Openverse, Wikimedia Commons, Brave, Pexels or
    // Unsplash), done by the main process
    // (only those API hosts are allowed). The body is the parsed JSON, or the raw text.
    fetchImageSearchApi: (
      url: string,
      headers: Record<string, string>
    ) => Promise<{ status: number; body: unknown }>;
  };
}
