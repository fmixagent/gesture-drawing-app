import { SUITE_APPS } from '@renderer/apps/apps-registry';
import FmixlabLogo from '@renderer/shared/components/ui/fmixlab-logo/FmixlabLogo';
import { navigateTo } from '@renderer/shared/hooks/use-hash-route';

function LandingPage(): React.JSX.Element {
  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-12 overflow-y-auto bg-gray-800 px-4 py-10 text-gray-300">
      {/* Header */}
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gray-500">
          <FmixlabLogo className="h-auto w-12 text-gray-900" />
        </div>
        <h1 className="text-2xl font-bold">fmixlab</h1>
        <p className="max-w-md text-center text-gray-400">Choose an application to start</p>
      </div>

      {/* Applications */}
      <div className="flex w-full max-w-3xl flex-wrap items-stretch justify-center gap-4">
        {SUITE_APPS.map((app) => {
          const AppIcon = app.icon;
          return (
            <button
              key={app.id}
              type="button"
              className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-lg bg-gray-900/40 p-6 text-center shadow transition duration-300 ease-in-out hover:bg-gray-700 sm:w-64"
              onClick={() => navigateTo(app.route)}
              title={`Open ${app.name}`}
            >
              <AppIcon className="h-10 w-10 text-gray-200" />
              <span className="text-lg font-bold text-gray-200">{app.name}</span>
              <span className="text-sm text-gray-400">{app.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default LandingPage;
