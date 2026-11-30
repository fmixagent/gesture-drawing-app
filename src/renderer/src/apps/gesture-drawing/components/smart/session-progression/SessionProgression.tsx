import { Session } from '@renderer/apps/gesture-drawing/models/session';
import React from 'react';

interface SesssionProgressionProps {
  session: Session;
  progression?: number; // in seconds
}
const SesssionProgression: React.FC<SesssionProgressionProps> = ({ session, progression }) => {
  const durationSession = session.sequence.reduce((acc, item) => acc + item.duration, 0);
  const progressionPercentage = progression ? (progression / durationSession) * 100 : 0;

  return (
    <div className="relative bottom-0 left-0 h-4 w-full">
      <div className="absolute top-0 left-0 z-10 h-1/2 w-full">
        <div
          className="absolute top-0 left-0 z-20 h-full bg-gray-300"
          style={{ width: `${progressionPercentage}%` }}
        ></div>
        <div className="h-full w-full bg-black"></div>
      </div>
      <div className="flex h-full w-full items-center justify-start">
        {session.sequence.map((timeStreth, index) => {
          const widthPercentage = (timeStreth.duration / durationSession) * 100;
          const isOdd = index % 2 === 0;
          return (
            <div
              key={index}
              className={`h-full border-r-[1px] border-gray-300/60 last:border-none ${isOdd ? 'bg-gray-700' : 'bg-gray-700'}`}
              style={{ width: `${widthPercentage}%` }}
            />
          );
        })}
      </div>
    </div>
  );
};

export default SesssionProgression;
