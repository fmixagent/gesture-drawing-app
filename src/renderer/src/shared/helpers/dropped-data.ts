// Helpers to read images dropped from the system or from a browser page.
// DataTransfer is only readable during the drop event, so call them before any await.

// Electron (Chromium) exposes a dragged web image's URL via the non-standard
// 'url' format. Plain browsers never populate it, only the standard
// 'text/uri-list' format or an <img> tag inside 'text/html'.
// Chrome on Android only provides the image as a File (no URL at all) when
// dragging an image, but a dragged link arrives as 'text/plain'.
export const extractDroppedImageUrl = (dataTransfer: DataTransfer): string | null => {
  const electronUrl = dataTransfer.getData('url');
  console.log('//electronUrl: ', electronUrl);
  if (electronUrl) return electronUrl;

  const uriList = dataTransfer.getData('text/uri-list');
  console.log('//uriList: ', uriList);
  if (uriList) {
    const firstUrl = uriList
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (firstUrl) return firstUrl;
  }

  const html = dataTransfer.getData('text/html');
  console.log('//HTML: ', html);
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (match) return match[1];

  const text = dataTransfer.getData('text/plain').trim();
  return /^https?:\/\/\S+$/i.test(text) ? text : null;
};

// Some browsers only expose the dropped files through 'items', not 'files'
export const getDroppedFiles = (dataTransfer: DataTransfer): File[] => {
  if (dataTransfer.files.length > 0) return Array.from(dataTransfer.files);
  return Array.from(dataTransfer.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
};

export const getDroppedFile = (dataTransfer: DataTransfer): File | null =>
  getDroppedFiles(dataTransfer)[0] ?? null;

export const getFileNameFromUrl = (url: string): string => {
  try {
    return new URL(url).pathname.split('/').pop() || url;
  } catch {
    return url;
  }
};
