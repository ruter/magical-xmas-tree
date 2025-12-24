import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { WebcamController } from './WebcamController';
import { ThreeScene } from './ThreeScene';
import { GestureType, RotationVector } from '../types';

export const Experience: React.FC = () => {
  const [gesture, setGesture] = useState<GestureType>(GestureType.NONE);
  const [rotation, setRotation] = useState<RotationVector>({ x: 0, y: 0 });

  // Mouse Control States
  const [cameraZoom, setCameraZoom] = useState(32);
  const [mouseRotation, setMouseRotation] = useState<RotationVector>({ x: 0, y: 0 });
  const [isMouseExploding, setIsMouseExploding] = useState(false);
  const isRightClickDown = useRef(false);

  // Touch Control States
  const touchStartRef = useRef<{ id: number; x: number; y: number }[]>([]);
  const touchDistRef = useRef<number | null>(null);
  const touchCenterRef = useRef<{ x: number; y: number } | null>(null);

  const [photos, setPhotos] = useState<string[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [featuredPhoto, setFeaturedPhoto] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Combine Webcam and Mouse Inputs
  const effectiveGesture = isMouseExploding ? GestureType.EXPLODE : gesture;
  const effectiveRotation = {
    x: rotation.x + mouseRotation.x,
    y: rotation.y + mouseRotation.y
  };

  // Mouse Event Handlers
  const handleWheel = (e: React.WheelEvent) => {
    // Scroll Up (negative delta) -> Zoom In (decrease Z)
    // Scroll Down (positive delta) -> Zoom Out (increase Z)
    setCameraZoom((prev) => {
      const newZoom = prev + e.deltaY * 0.05;
      return Math.max(5, Math.min(newZoom, 100)); // Clamp zoom
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) { // Left Click
      setIsMouseExploding(true);
    } else if (e.button === 2) { // Right Click
      isRightClickDown.current = true;
    }
  };

  const handleMouseUp = () => {
    setIsMouseExploding(false);
    isRightClickDown.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isRightClickDown.current) {
      setMouseRotation(prev => ({
        x: prev.x + e.movementX * 0.005, // Horizontal move -> Y rotation (Spin)
        y: Math.max(-1, Math.min(1, prev.y + e.movementY * 0.005)) // Vertical move -> X rotation (Tilt)
      }));
    }
  };

  // Prevent Context Menu on Right Click
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  // Touch Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];

      // Store initial distance for zoom
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      touchDistRef.current = Math.hypot(dx, dy);

      // Store initial center for rotation
      touchCenterRef.current = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchDistRef.current !== null && touchCenterRef.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];

      // 1. Zoom Logic (Pinch)
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      const newDist = Math.hypot(dx, dy);

      const scaleFactor = 0.05; // Sensitivity
      const distDelta = touchDistRef.current - newDist; // Positive = Pinch In (Zoom Out behavior?), actually:
      // dist decreases -> pinch in -> expected to zoom out (increase Z)?
      // dist increases -> spread out -> expected to zoom in (decrease Z)?
      // Let's align with Wheel:
      // Wheel Down (+deltaY) -> Zoom Out (Increase Z)
      // Pinch In (newDist < oldDist) -> Zoom Out (Increase Z)?
      // Usually spread = zoom in (view gets closer), pinch = zoom out (view gets farther)

      setCameraZoom((prev) => {
        // If distDelta > 0 (Pinch In), we add to Zoom (Increase Z = Move Away)
        // If distDelta < 0 (Spread Out), we subtract from Zoom (Decrease Z = Move Closer)
        const newZoom = prev + distDelta * scaleFactor;
        return Math.max(5, Math.min(newZoom, 100));
      });

      touchDistRef.current = newDist; // Update for continuous delta

      // 2. Rotation Logic (Two-Finger Drag)
      const newCenterX = (t1.clientX + t2.clientX) / 2;
      const newCenterY = (t1.clientY + t2.clientY) / 2;

      const moveX = newCenterX - touchCenterRef.current.x;
      const moveY = newCenterY - touchCenterRef.current.y;

      setMouseRotation(prev => ({
        x: prev.x + moveX * 0.005,
        y: Math.max(-1, Math.min(1, prev.y + moveY * 0.005))
      }));

      touchCenterRef.current = { x: newCenterX, y: newCenterY };
    }
  };

  const handleTouchEnd = () => {
    touchDistRef.current = null;
    touchCenterRef.current = null;
  };

  // File Upload Handler
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      const newPhotos: string[] = [];
      Array.from(event.target.files).forEach((file) => {
        // Explicitly cast to Blob because TS inference for Array.from(FileList) might return unknown
        const url = URL.createObjectURL(file as Blob);
        newPhotos.push(url);
      });
      setPhotos(prev => [...prev, ...newPhotos]);
      setShowSettings(false); // Close modal on upload
    }
  };

  // Logic for Yeah Gesture -> Show Featured Photo
  useEffect(() => {
    if (effectiveGesture === GestureType.YEAH && photos.length > 0) {
      // Pick a random photo if one isn't already active
      if (!featuredPhoto) {
        const randomPhoto = photos[Math.floor(Math.random() * photos.length)];
        setFeaturedPhoto(randomPhoto);
      }
    } else {
      // Hide photo when gesture stops
      setFeaturedPhoto(null);
    }
  }, [effectiveGesture, photos, featuredPhoto]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = 0.3;
      audioRef.current.play().catch(e => console.log("Audio autoplay prevented:", e));
    }
  }, []);

  return (
    <div
      className="w-full h-screen relative bg-black cursor-move"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseUp}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <audio
        ref={audioRef}
        loop
        src="https://cdn.pixabay.com/download/audio/2022/01/07/audio_00632d431d.mp3?filename=we-wish-you-a-merry-christmas-128994.mp3"
      />

      {/* 3D Scene */}
      <div className="absolute inset-0 z-0">
        <Canvas camera={{ position: [0, 0, 32], fov: 45 }} dpr={[1, 2]}>
          <Suspense fallback={null}>
            <ThreeScene
              gesture={effectiveGesture}
              rotationOffset={effectiveRotation}
              photos={photos}
              cameraZoom={cameraZoom}
            />
          </Suspense>
        </Canvas>
      </div>

      {/* Featured Photo Overlay (Polaroid Style) */}
      {featuredPhoto && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in duration-300">
          <div className="bg-white p-4 pb-12 shadow-[0_0_50px_rgba(255,255,255,0.8)] rotate-[-6deg] transform transition-transform">
            <div className="relative border-4 border-[#ff0000]/10 overflow-hidden">
              {/* Frosted Sugar Effect Overlay */}
              <div className="absolute inset-0 border-[12px] border-white/80 backdrop-blur-[2px] pointer-events-none z-10 mix-blend-overlay opacity-50"></div>
              <img src={featuredPhoto} alt="Featured" className="max-w-md max-h-[60vh] object-cover" />
            </div>
            <div className="text-center mt-4 font-playfair text-gray-800 text-2xl font-bold tracking-widest">
              Merry Christmas!
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="absolute top-8 left-0 w-full text-center z-10 pointer-events-none select-none">
        <h1 className="font-cinzel text-5xl md:text-8xl text-transparent bg-clip-text bg-gradient-to-b from-[#ffd700] via-[#ffe5b4] to-[#d4af37] drop-shadow-[0_0_25px_rgba(255,215,0,0.6)] tracking-widest animate-pulse-slow">
          MERRY CHRISTMAS
        </h1>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md" onMouseDown={(e) => e.stopPropagation()}>
          <div className="bg-[#111] border border-[#d4af37] p-8 rounded-lg max-w-md w-full text-center shadow-[0_0_30px_rgba(255,215,0,0.2)]">
            <h2 className="font-cinzel text-2xl text-[#d4af37] mb-6">Upload Memories</h2>
            <p className="text-gray-400 mb-6 font-playfair italic">
              Add photos to the Christmas Tree. <br /> Make the gesture "Yeah" (✌️) to reveal them.
            </p>

            <label className="cursor-pointer block w-full py-4 border-2 border-dashed border-gray-600 rounded-lg hover:border-[#d4af37] hover:bg-[#d4af37]/10 transition-colors">
              <span className="text-gray-300 font-mono text-sm">Click to Select Photos</span>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              onClick={() => setShowSettings(false)}
              className="mt-6 px-6 py-2 bg-transparent border border-red-500 text-red-500 rounded hover:bg-red-500 hover:text-white transition-colors font-mono text-sm"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* Control Panel (Bottom Left) */}
      <div className="absolute bottom-8 left-8 z-20 flex flex-col gap-4" onMouseDown={(e) => e.stopPropagation()}>

        {/* Status Lights */}
        <div className="hidden md:flex gap-2 mb-2 select-none">
          {/* Explode Indicator */}
          <div className={`
            px-3 py-1 rounded border border-white/20 font-mono text-xs transition-all duration-300 backdrop-blur-md
            ${effectiveGesture === GestureType.EXPLODE
              ? 'bg-red-500/30 text-red-100 shadow-[0_0_15px_rgba(239,68,68,0.6)] border-red-400'
              : 'bg-black/40 text-gray-500'}
          `}>
            EXP
          </div>

          {/* Tree Indicator */}
          <div className={`
            px-3 py-1 rounded border border-white/20 font-mono text-xs transition-all duration-300 backdrop-blur-md
            ${effectiveGesture === GestureType.TREE
              ? 'bg-green-500/30 text-green-100 shadow-[0_0_15px_rgba(34,197,94,0.6)] border-green-400'
              : 'bg-black/40 text-gray-500'}
          `}>
            TREE
          </div>

          {/* Yeah Indicator */}
          <div className={`
            px-3 py-1 rounded border border-white/20 font-mono text-xs transition-all duration-300 backdrop-blur-md
            ${effectiveGesture === GestureType.YEAH
              ? 'bg-yellow-500/30 text-yellow-100 shadow-[0_0_15px_rgba(255,215,0,0.6)] border-yellow-400'
              : 'bg-black/40 text-gray-500'}
          `}>
            YEAH
          </div>
        </div>

        <div className="flex gap-4 items-end">
          {/* Monitor Frame */}
          <div className="hidden md:block relative group">
            <div className="absolute -top-6 left-0 text-[10px] text-[#ffd700] font-mono opacity-60">
              GESTURE_INPUT_MONITOR
            </div>
            <WebcamController
              onGestureChange={setGesture}
              onRotationChange={setRotation}
              currentGesture={effectiveGesture}
            />
            {/* Golden border overlay for monitor */}
            <div className="absolute inset-0 border border-[#ffd700]/30 rounded-lg pointer-events-none shadow-[0_0_10px_rgba(255,215,0,0.1)]"></div>

            {/* Axis indicators */}
            <div className="absolute right-2 top-2 flex flex-col gap-1 pointer-events-none opacity-50">
              <div className="w-16 h-0.5 bg-green-500/50 relative overflow-hidden">
                <div className="absolute top-0 bottom-0 bg-green-400 w-1 h-full" style={{ left: `${(rotation.x + 1) * 50}%` }}></div>
              </div>
              <div className="w-16 h-0.5 bg-red-500/50 relative overflow-hidden">
                <div className="absolute top-0 bottom-0 bg-red-400 w-1 h-full" style={{ left: `${(rotation.y + 1) * 50}%` }}></div>
              </div>
            </div>
          </div>

          {/* Settings Button */}
          <button
            onClick={() => setShowSettings(true)}
            className="w-12 h-12 rounded-full border border-[#d4af37]/50 bg-black/50 text-[#d4af37] flex items-center justify-center hover:bg-[#d4af37] hover:text-black transition-all hover:scale-110 active:scale-95 shadow-[0_0_15px_rgba(255,215,0,0.2)]"
            title="Upload Photos"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
            </svg>
          </button>
        </div>

      </div>
    </div>
  );
};