import React from 'react';

interface WelcomeScreenProps {
  onStart: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onStart }) => {
  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center p-4">
      <div className="relative z-10 text-center max-w-2xl">
        <h1 className="font-cinzel text-6xl md:text-8xl text-transparent bg-clip-text bg-gradient-to-b from-[#ffd700] via-[#fffacd] to-[#b8860b] mb-4 drop-shadow-[0_0_25px_rgba(255,215,0,0.3)]">
          MERRY CHRISTMAS
        </h1>
        
        <p className="font-playfair text-gray-400 text-lg md:text-xl italic mb-12 leading-relaxed">
          Experience the magic of the holidays through your fingertips.
          <br/>
          <span className="text-sm text-gray-600 mt-2 block not-italic font-sans">
            (Camera access required for gesture control)
          </span>
        </p>

        <button
          onClick={onStart}
          className="group relative px-12 py-4 bg-transparent overflow-hidden rounded-full transition-all hover:scale-105 active:scale-95"
        >
          {/* Button Glow Background */}
          <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-red-900 via-red-600 to-red-900 opacity-80 group-hover:opacity-100 transition-opacity duration-300 blur-md"></div>
          <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-red-800 via-red-500 to-red-800 opacity-100 rounded-full border border-red-400/50"></div>
          
          {/* Button Text */}
          <span className="relative z-10 font-cinzel text-white text-xl tracking-[0.2em] font-bold group-hover:text-yellow-100 transition-colors">
            START MAGIC
          </span>
        </button>
      </div>

      {/* Decorative background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-2 h-2 bg-yellow-500 rounded-full animate-ping opacity-20"></div>
        <div className="absolute bottom-1/3 right-1/4 w-3 h-3 bg-red-500 rounded-full animate-ping opacity-20 delay-700"></div>
        <div className="absolute top-1/2 left-1/2 w-96 h-96 bg-yellow-500/5 rounded-full blur-[100px] transform -translate-x-1/2 -translate-y-1/2"></div>
      </div>
    </div>
  );
};
