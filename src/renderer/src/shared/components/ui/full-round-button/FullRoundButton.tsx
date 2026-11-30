import React from 'react';

interface FullRoundButtonProps {
  icon?: React.ReactNode;
  onClick?: () => void;
}

const FullRoundButton: React.FC<FullRoundButtonProps> = ({ icon, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-gray-800 text-[1rem] text-gray-200 transition-all duration-200 ease-in-out hover:bg-gray-200 hover:text-gray-800"
    >
      {icon}
    </button>
  );
};

export default FullRoundButton;
