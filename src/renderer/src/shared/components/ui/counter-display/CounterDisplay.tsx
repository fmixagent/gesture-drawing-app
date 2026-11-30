import React from 'react';

interface CounterDisplayProps {
  time: number; // seconds
  totalTime: number; // seconds
}

const CounterDisplay: React.FC<CounterDisplayProps> = ({ time }) => {
  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
  };
  return (
    <div className="flex h-full w-full items-center justify-center text-3xl text-gray-200">
      {formatTime(time)}
    </div>
  );
};

export default CounterDisplay;
