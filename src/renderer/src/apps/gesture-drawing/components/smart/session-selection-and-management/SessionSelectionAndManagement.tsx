import Button from '@renderer/shared/components/ui/button/Button';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getSessionNameFromSession, Session } from '@renderer/apps/gesture-drawing/models/session';
import CreatableSelectField from '../creatable-select-field/creatable-select-field';
import { useAppContext } from '@renderer/apps/gesture-drawing/context-providers/app-context';
import {
  TimeStretch,
  UserConfiguration,
} from '@renderer/apps/gesture-drawing/models/userConfiguration';
import { ChevronRight, PlusCircleFill, TrashFill } from 'react-bootstrap-icons';
import ModalLayout from '@renderer/shared/components/layout/modal/ModalLayout';
import TextField from '../text-field/text-field';

interface SessionSelectionAndManagementProps {
  userConfiguration: UserConfiguration;
  onChange?: (userConfiguration: UserConfiguration) => void;
}
const SessionSelectionAndManagement: React.FC<SessionSelectionAndManagementProps> = ({
  userConfiguration,
  onChange,
}) => {
  const { sessions, saveSession, deleteSession } = useAppContext();
  const [sessionOptions, setSessionOptions] = useState<{ label: string; value: Session }[]>([]);

  useEffect(() => {
    const removableSessions = sessions.filter((session) => session.isRemovable);
    const nonRemovableSessions = sessions.filter((session) => !session.isRemovable);
    const sortedRemovableSessions = removableSessions.sort((a, b) =>
      a.totalDuration > b.totalDuration ? 1 : -1
    );
    const sortedNonRemovableSessions = nonRemovableSessions.sort((a, b) =>
      a.totalDuration > b.totalDuration ? 1 : -1
    );
    const sortedSessions = [...sortedNonRemovableSessions, ...sortedRemovableSessions];

    const options = sortedSessions.map((session) => ({
      label: getSessionNameFromSession(session),
      value: session,
    }));
    setSessionOptions(options);
  }, [sessions]);

  const onChangeSession = (session: Session): void => {
    const newConfiguration: UserConfiguration = {
      ...userConfiguration,
      sessionSelected: session,
      timeStretchSelected: undefined,
    };
    onChange?.(newConfiguration);
  };

  const [editingSession, setEditingSession] = React.useState<Session | null>(null);

  const onEditSession = (session: Session): void => {
    console.log('Attempting to delete session: ', session);
    if (!session.isRemovable) return;
    setEditingSession(session);
  };

  const onCreateNewSession = (sessionName: string): void => {
    const newSession: Session = {
      ...new Session(),
      id: crypto.randomUUID(),
      sequenceName: sessionName,
    };
    setEditingSession(newSession);
  };

  const onDeleteSession = (session: Session): void => {
    console.log('Attempting to delete session: ', session);
    if (!session.isRemovable) return;
    console.log('Deleting session: ', session);
    deleteSession(session);
    setEditingSession(null);

    if (userConfiguration.sessionSelected?.sequenceName === session.sequenceName) {
      const newConfiguration: UserConfiguration = {
        ...userConfiguration,
        sessionSelected: undefined,
      };
      onChange?.(newConfiguration);
    }
  };

  const onChangeEditingSessionProperty = (property: string, value: any): void => {
    if (!editingSession) return;

    const updatedSession = {
      ...editingSession,
      [property]: value,
    };
    setEditingSession(updatedSession);
  };

  const onCloseEditingSession = (): void => {
    // TODO: confirm modal?
    setEditingSession(null);
  };

  const onSaveEditingSession = (): void => {
    if (!editingSession) return;

    saveSession(editingSession);
    onChangeSession(editingSession);
    setEditingSession(null);
  };

  const [stretchDurationInput, setStretchDurationInput] = React.useState('');
  const onChangeStretchDurationInput = (value: string): void => {
    setStretchDurationInput(value);
  };

  const onAddTimeStretchToSequence = (): void => {
    if (!editingSession || !stretchDurationInput) return;

    const stretchDurationInSeconds = parseFloat(stretchDurationInput) * 60;
    const newStretch: TimeStretch = {
      id: `${editingSession.sequence.length + 1}`,
      label: `${stretchDurationInput} min`,
      duration: stretchDurationInSeconds,
    };

    const updatedSequence = [...editingSession.sequence, newStretch];
    const updatedTotalDuration = updatedSequence.reduce(
      (total, stretch) => total + stretch.duration,
      0
    );

    const updatedSession = {
      ...editingSession,
      sequence: updatedSequence,
      totalDuration: updatedTotalDuration,
    };

    setEditingSession(updatedSession);
    // setStretchDurationInput('');
  };

  const onRemoveTImeStretchFromSequence = (stretchId: string): void => {
    if (!editingSession) return;

    const updatedSequence = editingSession.sequence.filter((stretch) => stretch.id !== stretchId);
    const updatedTotalDuration = updatedSequence.reduce(
      (total, stretch) => total + stretch.duration,
      0
    );
    // Reorder ids
    const reorderedSequence = updatedSequence.map((stretch, index) => ({
      ...stretch,
      id: `${index + 1}`,
    }));

    const updatedSession = {
      ...editingSession,
      sequence: reorderedSequence,
      totalDuration: updatedTotalDuration,
    };

    setEditingSession(updatedSession);
  };

  return (
    <div className="flex flex-col items-start justify-start gap-3">
      <CreatableSelectField
        label="Or select a session"
        labelClassName="text-gray-100 text-sm"
        options={sessionOptions}
        selectedOption={
          userConfiguration.sessionSelected
            ? {
                label: getSessionNameFromSession(userConfiguration.sessionSelected),
                value: userConfiguration.sessionSelected,
              }
            : undefined
        }
        onChange={(option) => {
          onChangeSession(option?.value as Session);
        }}
        isClearable={false}
        placeholder="Select session..."
        onCreateNewOption={onCreateNewSession}
        onOptionDelete={(option) => onDeleteSession(option?.value as Session)}
        onOptionEdit={(option) => onEditSession(option?.value as Session)}
      />
      {userConfiguration.sessionSelected && (
        <ul className="flex flex-wrap items-center justify-start">
          {userConfiguration.sessionSelected.sequence.map((stretch, index) => (
            <li className="group flex items-center justify-start pb-3" key={index}>
              <div className="truncate rounded-md border border-gray-300/20 px-3 py-2 text-gray-400">
                {stretch.label}
              </div>
              <div className="px-2 group-last:hidden">
                <ChevronRight className="text-gray-300" />
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Session modal */}
      {editingSession &&
        createPortal(
          <ModalLayout
            modalTitle={`New session (${editingSession.totalDuration ? editingSession.totalDuration / 60 : 0} min)`}
            onClose={onCloseEditingSession}
          >
            <section className="flex w-full flex-1 flex-col overflow-hidden">
              <main className="flex h-full flex-col justify-between overflow-hidden">
                <div className="flex flex-none py-3">
                  <TextField
                    id="sessionName"
                    label="Session name"
                    value={editingSession?.sequenceName ?? ''}
                    onChange={(value) => onChangeEditingSessionProperty('sequenceName', value)}
                  />
                </div>
                <h1 className="font-bold">Add stretches</h1>
                <div className="flex flex-1 flex-col gap-3 overflow-hidden py-3 pl-2">
                  {/* Add stretch */}
                  <section className="flex-none">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex w-full rounded-md border border-gray-300 bg-gray-50 p-3">
                        <TextField
                          id="stretchDuration"
                          type="number"
                          label="Stretch duration in minutes"
                          value={stretchDurationInput}
                          onChange={onChangeStretchDurationInput}
                        />
                      </div>
                      <button
                        className={`ml-auto flex flex-none cursor-pointer transition-opacity ease-in-out hover:opacity-100 ${!stretchDurationInput ? 'pointer-events-none opacity-20' : 'opacity-70'}`}
                        type="button"
                        onClick={onAddTimeStretchToSequence}
                      >
                        <PlusCircleFill className="h-8 w-8" />
                      </button>
                    </div>
                  </section>
                  {/* Stretch list */}
                  <section className="flex flex-1 flex-col overflow-hidden">
                    <div className="flex w-full flex-1 flex-col overflow-y-auto rounded-md border border-gray-300 bg-gray-200 p-3">
                      {editingSession.sequence.length === 0 ? (
                        <div className="flex h-full w-full flex-col items-center justify-center">
                          <span className="font-bold">No stretches in this session</span>
                          <i>Add some time stretches...</i>
                        </div>
                      ) : (
                        <ul className="flex flex-col gap-3">
                          {editingSession.sequence.map((stretch, index) => (
                            <li
                              key={index}
                              className="flex items-center justify-between bg-white px-2 py-2 last:border-none"
                            >
                              <span>{stretch.duration / 60} min</span>
                              <button
                                className={`ml-auto flex flex-none cursor-pointer opacity-50 transition-opacity duration-200 ease-in-out hover:opacity-100`}
                                type="button"
                                onClick={() => onRemoveTImeStretchFromSequence(stretch.id)}
                              >
                                <TrashFill className="h-5 w-5 text-red-600" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                </div>
              </main>
              <footer className="border-t border-gray-400 pt-5">
                <ul className="flex items-center justify-end gap-3">
                  <li>
                    <Button
                      label="Cancel"
                      variant="secondary"
                      onClick={onCloseEditingSession}
                    ></Button>
                  </li>
                  <li>
                    <Button label="Save" onClick={onSaveEditingSession}></Button>
                  </li>
                </ul>
              </footer>
            </section>
          </ModalLayout>,
          document.body
        )}
    </div>
  );
};

export default SessionSelectionAndManagement;
