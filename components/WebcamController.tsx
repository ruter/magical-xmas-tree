import React, { useEffect, useRef, useState } from 'react';
// MediaPipe ESM imports often fail named exports in browsers; import default and destructure
import HandsPkg from '@mediapipe/hands';
import DrawingUtilsPkg from '@mediapipe/drawing_utils';
import { GestureType, HandLandmark, RotationVector } from '../types';

// Safe extraction of MediaPipe classes/functions from the default export
const Hands = (HandsPkg as any).Hands || HandsPkg;
const drawConnectors = (DrawingUtilsPkg as any).drawConnectors || DrawingUtilsPkg;
const drawLandmarks = (DrawingUtilsPkg as any).drawLandmarks || DrawingUtilsPkg;

interface WebcamControllerProps {
  onGestureChange: (gesture: GestureType) => void;
  onRotationChange: (rotation: RotationVector) => void;
  currentGesture: GestureType;
}

// Manually define connections since the ESM export can be flaky
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8], // Index
  [5, 9], [9, 10], [10, 11], [11, 12], // Middle
  [9, 13], [13, 14], [14, 15], [15, 16], // Ring
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20] // Pinky & Palm base
];

export const WebcamController: React.FC<WebcamControllerProps> = ({ onGestureChange, onRotationChange, currentGesture }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const detectGesture = (landmarks: HandLandmark[]): GestureType => {
    // MediaPipe Hands Landmarks:
    // 0: Wrist
    // 4: Thumb Tip, 3: IP, 2: MCP, 1: CMC
    // 8: Index Tip, 6: PIP
    // 12: Middle Tip, 10: PIP
    // 16: Ring Tip, 14: PIP
    // 20: Pinky Tip, 18: PIP

    const isFingerExtended = (tipIdx: number, pipIdx: number) => {
      // Y increases downwards. If tip.y < pip.y, finger is up/extended
      return landmarks[tipIdx].y < landmarks[pipIdx].y;
    };

    // Check 4 fingers (Index to Pinky)
    const indexExt = isFingerExtended(8, 6);
    const middleExt = isFingerExtended(12, 10);
    const ringExt = isFingerExtended(16, 14);
    const pinkyExt = isFingerExtended(20, 18);
    
    // Count extended fingers (excluding thumb for simplicity in this specific interaction)
    const extendedCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;

    // Logic: 
    // If 3 or more fingers extended -> Open Hand -> EXPLODE
    // If 0 or 1 finger extended -> Fist -> TREE
    // If exactly 2 fingers extended (Index & Middle) -> Yeah -> YEAH

    if (indexExt && middleExt && !ringExt && !pinkyExt) {
      return GestureType.YEAH;
    } else if (extendedCount >= 3) {
      return GestureType.EXPLODE;
    } else if (extendedCount <= 1) {
      return GestureType.TREE;
    }

    return GestureType.NONE;
  };

  const calculateRotation = (landmarks: HandLandmark[]): RotationVector => {
    // Use the middle finger MCP (9) and Wrist (0) average as the hand center
    const midX = (landmarks[9].x + landmarks[0].x) / 2;
    const midY = (landmarks[9].y + landmarks[0].y) / 2;

    // MediaPipe coords: x [0, 1], y [0, 1]
    // Center is 0.5, 0.5
    // We want output -1 to 1
    // Note: Camera is mirrored visually, so moving hand Right (screen) -> x decreases (if not flipped) 
    // But usually MP gives normalized coords.
    // Let's return the delta from center.
    
    return {
      x: (midX - 0.5) * 2, // -1 (left) to 1 (right)
      y: (midY - 0.5) * 2  // -1 (top) to 1 (bottom)
    };
  };

  useEffect(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const hands = new Hands({
      locateFile: (file: string) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
      },
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    hands.onResults((results: any) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw standard video frame logic, but we want a transparent aesthetic
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // We don't draw the video image itself to keep it looking like a "scanner"
      // Just the skeleton
      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        for (const landmarks of results.multiHandLandmarks) {
          drawConnectors(ctx, landmarks, HAND_CONNECTIONS, {
            color: '#00FF00',
            lineWidth: 2,
          });
          drawLandmarks(ctx, landmarks, {
            color: '#FF0000',
            lineWidth: 1,
            radius: 3
          });

          // Detect gesture
          const simpleLandmarks = landmarks as unknown as HandLandmark[];
          const gesture = detectGesture(simpleLandmarks);
          onGestureChange(gesture);

          // Calculate Rotation based on hand position
          const rotation = calculateRotation(simpleLandmarks);
          onRotationChange(rotation);
        }
      } else {
        // No hands detected
         onGestureChange(GestureType.NONE);
         // Reset rotation slowly or keep last? Let's set to 0 to auto-rotate
         onRotationChange({ x: 0, y: 0 });
      }
      ctx.restore();
    });

    // Native Camera Implementation (Replacing @mediapipe/camera_utils)
    let animationFrameId: number;
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          }
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          // Wait for metadata to load to ensure dimensions are correct
          await new Promise((resolve) => {
            if (videoRef.current) {
              videoRef.current.onloadedmetadata = () => resolve(true);
            }
          });
          
          await videoRef.current.play();
          setCameraActive(true);

          const processFrame = async () => {
            if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) return;
            
            // Limit processing if needed, but requestAnimationFrame usually handles it well.
            // Ensure video has enough data
            if (videoRef.current.readyState >= 2) {
               await hands.send({ image: videoRef.current });
            }
            
            animationFrameId = requestAnimationFrame(processFrame);
          };

          processFrame();
        }
      } catch (error) {
        console.error("Error accessing camera:", error);
      }
    };

    startCamera();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      hands.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-48 h-36 border border-white/20 rounded-lg overflow-hidden bg-black/50 backdrop-blur-sm shadow-[0_0_15px_rgba(0,255,0,0.2)]">
      {/* Hidden video element for processing */}
      <video
        ref={videoRef}
        className="hidden"
        playsInline
        muted
      />
      
      {/* Visual Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute top-0 left-0 w-full h-full transform -scale-x-100" // Mirror effect
        width={640}
        height={480}
      />
      
      {!cameraActive && (
        <div className="absolute inset-0 flex items-center justify-center text-green-500 text-xs font-mono animate-pulse">
          INITIALIZING SENSORS...
        </div>
      )}

      <div className="absolute bottom-1 right-2 text-[10px] text-green-400 font-mono opacity-70">
        SYS.HAND_TRACKING_V1
      </div>
    </div>
  );
};