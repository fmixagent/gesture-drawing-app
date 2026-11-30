import React, { useEffect } from 'react';
import {
  ArrowsFullscreen,
  Folder,
  FullscreenExit,
  GearFill,
  HouseFill,
} from 'react-bootstrap-icons';
import PlayerControls from './components/smart/player-controls/PlayerControls';
import CounterDisplay from '@renderer/shared/components/ui/counter-display/CounterDisplay';
import useCountdownTimer from './hooks/use-countdown-counter';
import CircularProgressBar from '@renderer/shared/components/ui/circular-progress-bar/CircularProgressBar';
import { UserConfiguration } from './models/userConfiguration';
import storeService from './service/store-service';
import ConfigurationPanel from './components/smart/configuration-panel/ConfigurationPanel';
import SesssionProgression from './components/smart/session-progression/SessionProgression';
import useImagesShown from './hooks/use-images-shown';
import useFullscreen from '@renderer/shared/hooks/use-fullscreen';
import AppContextProvider from './context-providers/app-context';
import FmixlabLogo from '@renderer/shared/components/ui/fmixlab-logo/FmixlabLogo';
import { navigateTo } from '@renderer/shared/hooks/use-hash-route';

const TIMEOUT_MOVING_DURATION = 3000;
let TIMEOUT_ID: any;

function GestureDrawing(): React.JSX.Element {
  const [userConfiguration, setUserConfiguration] = React.useState<UserConfiguration>(
    new UserConfiguration()
  );
  // Image management
  const { images, srcImage, resetSrcImage, onPrevious, onNext } = useImagesShown(userConfiguration);

  const onTimerStart = (): void => {
    console.log('onTimerStart///', JSON.stringify(userConfiguration));
    onNext();
  };

  const {
    timer,
    isActive: isCounterActive,
    countdownTime,
    setIsInfiniteLoop,
    startTimer,
    pauseTimer,
    stopTimer,
    resetTimer,
    resetTimerWithoutStopping,
  } = useCountdownTimer(onTimerStart);

  // Listen for fullscreen events via Electron IPC if needed

  // Fullscreen management
  const { isFullscreen, onToggleFullscreen } = useFullscreen();

  // UserConfiguration management
  useEffect(() => {
    const storedUserConfig = async (): Promise<void> => {
      const userConfig = await storeService.getUserConfig();
      setUserConfiguration(userConfig);
    };
    storedUserConfig();
  }, []);

  const [isConfigurationPanelOpen, setIsConfigurationPanelOpen] = React.useState<boolean>(false);
  const onToggleConfigurationPanel = (): void => {
    const isOpen = !isConfigurationPanelOpen;
    isOpen && pauseTimer();
    setIsConfigurationPanelOpen((prev) => !prev);
  };
  const onChangeConfiguration = (newConfiguration: UserConfiguration): void => {
    console.log('//STORED CONFIG CHANGED: ', newConfiguration);
    setUserConfiguration(newConfiguration);
    storeService.setUserConfig(newConfiguration);
  };

  // Player controls management
  const onPlayTImer = (): void => {
    startTimer();
  };
  const onPauseTimer = (): void => {
    pauseTimer();
  };
  const onStopTimer = (): void => {
    setCurrentSessionStretchIndex(0);
    setSessionProgressInSeconds(0);
    resetSrcImage();
    userConfiguration.timeStretchSelected
      ? resetTimer(userConfiguration.timeStretchSelected.duration)
      : resetTimer(
          userConfiguration.sessionSelected
            ? userConfiguration.sessionSelected.sequence[0].duration
            : countdownTime
        );
  };

  useEffect(() => {
    if (!userConfiguration.folderSelected) return;

    stopTimer({ resetTimer: true });
  }, [userConfiguration.folderSelected]);

  useEffect(() => {
    if (!userConfiguration.bucketSelected) return;

    stopTimer({ resetTimer: true });
  }, [userConfiguration.bucketSelected]);

  // Reset timer and image when time stretch changes
  useEffect(() => {
    if (!userConfiguration.timeStretchSelected) return;

    stopTimer({ resetTimer: true });
    resetTimer(userConfiguration.timeStretchSelected.duration);
    setIsInfiniteLoop(true);
  }, [userConfiguration.timeStretchSelected]);

  // Reset timer and image when time stretch changes
  const [currentSessionStretchIndex, setCurrentSessionStretchIndex] = React.useState<number>(0);
  useEffect(() => {
    if (!userConfiguration.sessionSelected) return;

    stopTimer({ resetTimer: true });
    resetTimer(userConfiguration.sessionSelected.sequence[currentSessionStretchIndex].duration);
    setIsInfiniteLoop(false);
  }, [userConfiguration.sessionSelected]);

  // Session management
  const [sessionProgressInSeconds, setSessionProgressInSeconds] = React.useState<number>(0);
  useEffect(() => {
    // Update the session progression in seconds
    if (userConfiguration.sessionSelected) {
      const elapsedSessionTime = userConfiguration.sessionSelected.sequence
        .slice(0, currentSessionStretchIndex)
        .reduce((acc, stretch) => acc + stretch.duration, 0);
      const elapsedTime = elapsedSessionTime + (countdownTime - timer);
      setSessionProgressInSeconds(elapsedTime); // Add the elapsed time of the current stretch
      elapsedTime === 1 && onNext(); // Show the first image at the start of the session

      if (timer === 0) {
        const updateCurrentSessionIndex = currentSessionStretchIndex + 1;
        const sessionFinished =
          updateCurrentSessionIndex >= userConfiguration.sessionSelected.sequence.length;

        if (sessionFinished) {
          setSessionProgressInSeconds(0);
          setCurrentSessionStretchIndex(0);
          stopTimer({ resetTimer: true });
          return;
        }

        onNext(); // Move to the next image when the timer reaches 0
        setCurrentSessionStretchIndex(updateCurrentSessionIndex);
        const currentStretch =
          userConfiguration.sessionSelected.sequence[updateCurrentSessionIndex];
        resetTimerWithoutStopping(currentStretch.duration);
      }
    }
  }, [timer]);

  // PLAYER CONTROLS
  const [showPlayerControls, setShowPlayerControls] = React.useState<boolean>(true);

  const onMouseMove = (): void => {
    setShowPlayerControls(true);
    TIMEOUT_ID && clearTimeout(TIMEOUT_ID);
    TIMEOUT_ID = setTimeout(() => {
      setShowPlayerControls(false);
    }, TIMEOUT_MOVING_DURATION);
  };

  const onMouseEnter = (): void => {
    setShowPlayerControls(true);
  };

  const onmouseleave = (): void => {
    setShowPlayerControls(false);
  };

  return (
    <div
      className="relative flex h-dvh w-dvw bg-gray-800"
      onMouseMove={onMouseMove}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onmouseleave}
    >
      {/* Bt userConfiguration */}
      <button
        type="button"
        className="absolute top-2 left-2 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-md bg-gray-800 text-gray-200 opacity-40 shadow duration-300 ease-in-out hover:bg-gray-700 hover:opacity-100"
        onClick={onToggleConfigurationPanel}
        title={`${isConfigurationPanelOpen ? 'Close sidebar' : 'Open sidebar'}`}
      >
        <GearFill className="h-5 w-5" />
      </button>

      {/* Bt back to the suite landing page */}
      <button
        type="button"
        className="absolute top-2 left-14 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-md bg-gray-800 text-gray-200 opacity-40 shadow duration-300 ease-in-out hover:bg-gray-700 hover:opacity-100"
        onClick={() => navigateTo('/')}
        title="Back to fmixlab suite"
      >
        <HouseFill className="h-5 w-5" />
      </button>

      {/* User configuration panel */}
      <div className="pointer-events-none absolute top-0 left-0 z-30 h-full w-full">
        <div
          className={`absolute top-0 h-full w-[30%] ${isConfigurationPanelOpen ? 'pointer-events-auto left-0 opacity-100' : 'pointer-events-none -left-[30%] opacity-0'} transition-all duration-300 ease-in-out`}
        >
          <ConfigurationPanel
            userConfiguration={userConfiguration}
            onChange={onChangeConfiguration}
            onClose={onToggleConfigurationPanel}
          />
        </div>
        <div
          onClick={onToggleConfigurationPanel}
          className={`h-full w-full transition-all duration-400 ease-in-out ${isConfigurationPanelOpen ? 'pointer-events-auto bg-black/50' : 'pointer-events-none bg-black/0'}`}
        ></div>
      </div>

      {/* Bt fullscreen */}
      <button
        type="button"
        className="transtion absolute top-2 right-2 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-md bg-gray-800 text-gray-200 opacity-40 shadow duration-300 ease-in-out hover:bg-gray-700 hover:opacity-100"
        onClick={onToggleFullscreen}
        title={`${isFullscreen ? 'Exit Fullscreen' : 'Go Fullscreen'}`}
      >
        {isFullscreen ? (
          <FullscreenExit className="h-5 w-5" />
        ) : (
          <ArrowsFullscreen className="h-5 w-5" />
        )}
      </button>

      {/* Timer */}
      <div
        className={`pointer-events-none absolute right-2 bottom-18 h-40 w-40 transition-opacity duration-300 ease-in-out`}
      >
        <div className="absolute h-full w-full">
          <div className="relative h-40 w-40 rounded-md">
            <div
              className={`h-full w-full ${isCounterActive ? 'opacity-100' : 'opacity-50 grayscale'} transition-all duration-500 ease-in-out`}
            >
              <CounterDisplay time={timer} totalTime={countdownTime} />
              <div className="absolute inset-0 flex items-center justify-center p-3">
                <CircularProgressBar percentage={(countdownTime - timer / countdownTime) * 100} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Image container */}
      {srcImage ? (
        <div className="flex h-full w-full object-contain">
          <img alt="logo" className="h-full w-full object-contain" src={srcImage} />
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-500">
          {!userConfiguration.folderSelected && !userConfiguration.bucketSelected ? (
            <span>
              In the userConfiguration panel select a folder or bucket with images to pick from
              there a random one.
            </span>
          ) : images.length === 0 ? (
            <span>
              The {userConfiguration.folderSelected ? 'folder' : 'bucket'} selected doesn&apos;t
              contain any image
            </span>
          ) : (
            <div className="flex flex-col items-center justify-start gap-2">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-500">
                <div className="h-auto w-10 text-gray-900">
                  <FmixlabLogo />
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                <span className="font-bold">fmixlab</span>
                <span>|</span>
                <span>Gestures</span>
              </div>
              <div className="w-70 py-10 text-center">
                <p>
                  Choose a folder or bucket with your samples images, choose your time stretches or
                  session and <strong>just start drawing</strong>
                </p>
              </div>

              {(userConfiguration.folderSelected || userConfiguration.bucketSelected) && (
                <div className="flex flex-col items-center justify-center gap-1">
                  <div className="flex items-center justify-center gap-2 border-b border-dotted border-gray-600 pb-1">
                    <Folder />
                    <span>
                      {userConfiguration.folderSelected ?? userConfiguration.bucketSelected?.name}
                    </span>
                  </div>
                  <span className="font-bold">{images.length} photos</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="absolute bottom-0 left-0 z-10 w-full">
        <div className="flex flex-col">
          <div
            className={`flex w-full items-center justify-center bg-gray-900/20 py-3 ${showPlayerControls ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'} transition-opacity duration-300 ease-in-out`}
          >
            <PlayerControls
              isActive={isCounterActive}
              onPlay={onPlayTImer}
              onPause={onPauseTimer}
              onStop={onStopTimer}
              onNext={onNext}
              onPrevious={onPrevious}
            />
          </div>
          {/* Session */}
          {userConfiguration?.sessionSelected && (
            <SesssionProgression
              session={userConfiguration.sessionSelected}
              progression={sessionProgressInSeconds}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function GestureDrawingApp(): React.JSX.Element {
  return (
    <AppContextProvider>
      <GestureDrawing />
    </AppContextProvider>
  );
}

export default GestureDrawingApp;
