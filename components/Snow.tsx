import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, Points, Texture } from 'three';

const SNOW_COUNT = 1500;
const SNOW_RANGE = 60;

export const Snow: React.FC = () => {
    const pointsRef = useRef<Points>(null);

    // Generate a soft circular texture for snowflakes
    const snowTexture = useMemo(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const context = canvas.getContext('2d');
        if (context) {
            const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
            gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
            gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.8)');
            gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.2)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            context.fillStyle = gradient;
            context.fillRect(0, 0, 32, 32);
        }
        const texture = new Texture(canvas);
        texture.needsUpdate = true;
        return texture;
    }, []);

    // Initialize particles
    const { positions, velocities, sizes } = useMemo(() => {
        const pos = new Float32Array(SNOW_COUNT * 3);
        const vel = new Float32Array(SNOW_COUNT * 3); // x: sway, y: fall speed, z: sway freq
        const sz = new Float32Array(SNOW_COUNT);

        for (let i = 0; i < SNOW_COUNT; i++) {
            // Random start positions
            pos[i * 3] = (Math.random() - 0.5) * SNOW_RANGE; // x
            pos[i * 3 + 1] = (Math.random() - 0.5) * SNOW_RANGE; // y
            pos[i * 3 + 2] = (Math.random() - 0.5) * SNOW_RANGE; // z

            // Velocity: random fall speed and sway
            // Sway amplitude
            vel[i * 3] = (Math.random() - 0.5) * 0.2;
            // Fall speed (downwards positive for calc, but we subtract y)
            vel[i * 3 + 1] = 1.5 + Math.random() * 3.5;
            // Sway frequency
            vel[i * 3 + 2] = Math.random() * 2.0;

            // Random sizes
            sz[i] = 0.5 + Math.random() * 1.5;
        }
        return { positions: pos, velocities: vel, sizes: sz };
    }, []);

    useFrame((state, delta) => {
        if (!pointsRef.current) return;

        // Access the position attribute
        const geom = pointsRef.current.geometry;
        const positionsAttribute = geom.getAttribute('position') as BufferAttribute;

        for (let i = 0; i < SNOW_COUNT; i++) {
            // 1. Fall (Y axis)
            let y = positionsAttribute.getY(i);
            const speed = velocities[i * 3 + 1];
            y -= speed * delta;

            // Reset to top if it falls below range
            if (y < -SNOW_RANGE / 2) {
                y = SNOW_RANGE / 2;

                // Randomize X and Z slightly on respawn to break patterns
                const x = (Math.random() - 0.5) * SNOW_RANGE;
                const z = (Math.random() - 0.5) * SNOW_RANGE;
                positionsAttribute.setX(i, x);
                positionsAttribute.setZ(i, z);
            }
            positionsAttribute.setY(i, y);

            // 2. Sway (X/Z axis) logic - simplified for performance
            // Actually, changing X/Z permanently causes drift. 
            // Better to just let them drift based on velocity? 
            // Or simply add a sine wave offset in shader?
            // Let's doing simple linear drift + wrap in CPU for now.

            let x = positionsAttribute.getX(i);
            const swayVel = velocities[i * 3];
            x += swayVel * delta; // Constant wind/drift

            // Wrap X
            if (x > SNOW_RANGE / 2) x = -SNOW_RANGE / 2;
            if (x < -SNOW_RANGE / 2) x = SNOW_RANGE / 2;

            positionsAttribute.setX(i, x);
        }

        positionsAttribute.needsUpdate = true;

        // Also pass time to shader if we want shader-based sway (optional, sticking to CPU for now)
    });

    return (
        <points ref={pointsRef}>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    count={SNOW_COUNT}
                    array={positions}
                    itemSize={3}
                />
                <bufferAttribute
                    attach="attributes-size"
                    count={SNOW_COUNT}
                    array={sizes}
                    itemSize={1}
                />
            </bufferGeometry>
            {/* Custom ShaderMaterial to support per-particle size and transparency */}
            <shaderMaterial
                transparent={true}
                depthWrite={false}
                blending={AdditiveBlending}
                uniforms={{
                    uTexture: { value: snowTexture }
                }}
                vertexShader={`
          attribute float size;
          varying float vAlpha;
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            
            // Size attenuation: larger when closer
            gl_PointSize = size * (300.0 / -mvPosition.z); 
            
            gl_Position = projectionMatrix * mvPosition;
            
            // Optional: fade out particles at edges using position or depth?
            // keeping simple for now
            vAlpha = 0.8; 
          }
        `}
                fragmentShader={`
          uniform sampler2D uTexture;
          varying float vAlpha;
          void main() {
            vec4 color = texture2D(uTexture, gl_PointCoord);
            if (color.a < 0.1) discard; // precise alpha clip if needed
            gl_FragColor = vec4(1.0, 1.0, 1.0, color.a * vAlpha); 
          }
        `}
            />
        </points>
    );
};
