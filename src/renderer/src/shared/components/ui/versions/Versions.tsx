import { useState } from 'react';

function Versions(): React.JSX.Element {
  const [versions] = useState(window.electron.process.versions);

  const liStyle = 'text-xs md:text-sm lg:text-base font-mono px-2 py-1';

  return (
    <div className="pointer-events-none absolute top-2 z-10 flex h-10 w-full items-center justify-center">
      <ul className="flex h-full flex-row items-center justify-center rounded-full bg-gray-800 px-2 text-white opacity-60">
        <li className={liStyle}>Electron v{versions.electron}</li>
        <li className={liStyle}>Chromium v{versions.chrome}</li>
        <li className={liStyle}>Node v{versions.node}</li>
      </ul>
    </div>
  );
}

export default Versions;
