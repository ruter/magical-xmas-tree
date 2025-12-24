import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { InstancedMesh, Object3D, Color, Vector3, MathUtils, Group, TextureLoader } from 'three';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Environment, Float } from '@react-three/drei';
import { GestureType, RotationVector } from '../types';
import { Snow } from './Snow';

interface ThreeSceneProps {
  gesture: GestureType;
  rotationOffset: RotationVector;
  photos: string[];
  cameraZoom: number;
}

const SPHERE_COUNT = 2000;
const CUBE_COUNT = 2000;
const TOTAL_COUNT = SPHERE_COUNT + CUBE_COUNT;
const DUMMY = new Object3D();

// --- Colors Configuration ---
const SPHERE_COLORS = [
  new Color('#FFD700').multiplyScalar(1.5), // Gold (Brightened)
  new Color('#FDB931').multiplyScalar(1.2), // Warm Gold
  new Color('#8B0000').multiplyScalar(2),   // Deep Red (Boosted for glow)
  new Color('#DC143C'), // Crimson
];

const CUBE_COLORS = [
  new Color('#FFD700').multiplyScalar(1.5), // Gold
  new Color('#006400').multiplyScalar(2),   // Deep Green (Boosted)
  new Color('#2E8B57').multiplyScalar(1.5), // Sea Green
  new Color('#50C878'), // Emerald
];

const PhotoParticle: React.FC<{ url: string; index: number; isTree: boolean; time: number; rotationOffset: RotationVector; groupRotation: RotationVector }> = ({ url, index, isTree, time, rotationOffset, groupRotation }) => {
  const meshRef = useRef<any>(null);
  const texture = useLoader(TextureLoader, url);

  const { targetTree, targetNebula } = useMemo(() => {
    // Generate a specific position for this photo
    // We place photos more prominently
    const hNorm = 0.2 + (Math.random() * 0.6); // Middle 60% of tree height
    const height = 30;
    const y = (hNorm * height) - (height / 2);

    // Tree Position
    const maxRadius = 10;
    const radius = Math.pow(1 - hNorm, 0.8) * maxRadius + 1; // Slightly outside
    const angle = index * 1.5 + Math.random();
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;

    // Nebula Position
    const r = 10 + Math.random() * 15;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const nx = r * Math.sin(phi) * Math.cos(theta);
    const ny = r * Math.sin(phi) * Math.sin(theta);
    const nz = r * Math.cos(phi);

    return {
      targetTree: new Vector3(tx, y - 2, tz),
      targetNebula: new Vector3(nx, ny, nz)
    };
  }, [index]);

  useFrame((state, delta) => {
    if (meshRef.current) {
      const target = isTree ? targetTree : targetNebula;

      // Floating motion
      const noise = Math.sin(time * 0.5 + index) * 0.5;
      const finalTarget = target.clone().add(new Vector3(0, noise, 0));

      // Use parent group rotation logic implicitly by being in the group
      meshRef.current.position.lerp(finalTarget, delta * 2);

      // Make the photo always face the camera (Billboard effect)
      meshRef.current.lookAt(state.camera.position);
    }
  });

  return (
    <mesh ref={meshRef} scale={[0.8, 0.8, 0.8]}>
      {/* Thinner box */}
      <boxGeometry args={[1, 1, 0.05]} />
      <meshStandardMaterial map={texture} roughness={0.2} metalness={0.1} emissiveMap={texture} emissiveIntensity={0.5} />
      {/* Border backing - adjusted for thinner profile */}
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[1.08, 1.08, 0.02]} />
        <meshStandardMaterial color="#fff" roughness={1} />
      </mesh>
    </mesh>
  );
};

export const ThreeScene: React.FC<ThreeSceneProps> = ({ gesture, rotationOffset, photos, cameraZoom }) => {
  const groupRef = useRef<Group>(null);
  const sphereRef = useRef<InstancedMesh>(null);
  const cubeRef = useRef<InstancedMesh>(null);
  const starRef = useRef<any>(null);

  // Pre-calculate positions and colors
  const { nebulaPositions, treePositions, sphereColors, cubeColors } = useMemo(() => {
    const nebula = new Float32Array(TOTAL_COUNT * 3);
    const tree = new Float32Array(TOTAL_COUNT * 3);
    const sColors = new Float32Array(SPHERE_COUNT * 3);
    const cColors = new Float32Array(CUBE_COUNT * 3);

    // 1. Generate Tree Positions (Ordered Spiral)
    const tempTreePositions: Vector3[] = [];
    for (let i = 0; i < TOTAL_COUNT; i++) {
      const hNorm = i / TOTAL_COUNT; // 0 to 1 (Bottom to Top)
      const height = 30; // Taller tree
      const y = (hNorm * height) - (height / 2);

      const maxRadius = 10;
      // Use power to make cone shape slightly curved or linear
      const radius = Math.pow(1 - hNorm, 0.8) * maxRadius;

      const angle = i * 0.5; // Dense spiral

      const jitter = 0.8;
      const tx = Math.cos(angle) * radius + (Math.random() - 0.5) * jitter;
      const tz = Math.sin(angle) * radius + (Math.random() - 0.5) * jitter;

      tempTreePositions.push(new Vector3(tx, y - 2, tz));
    }

    // 2. Shuffle Tree Positions so cubes and spheres are mixed
    for (let i = tempTreePositions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tempTreePositions[i], tempTreePositions[j]] = [tempTreePositions[j], tempTreePositions[i]];
    }

    // 3. Assign positions and Generate Nebula
    for (let i = 0; i < TOTAL_COUNT; i++) {
      // Tree: Flatten shuffled vector
      tree[i * 3] = tempTreePositions[i].x;
      tree[i * 3 + 1] = tempTreePositions[i].y;
      tree[i * 3 + 2] = tempTreePositions[i].z;

      // Nebula: Random Sphere/Galaxy distribution
      // Use Gaussian-like distribution for core density + random outliers
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      // Mix of core and outer shell
      const r = (Math.random() < 0.8 ? Math.random() * 15 : 15 + Math.random() * 25);

      nebula[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      nebula[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      nebula[i * 3 + 2] = r * Math.cos(phi);

      // Colors
      if (i < SPHERE_COUNT) {
        const color = SPHERE_COLORS[Math.floor(Math.random() * SPHERE_COLORS.length)];
        color.toArray(sColors, i * 3);
      } else {
        const color = CUBE_COLORS[Math.floor(Math.random() * CUBE_COLORS.length)];
        const cubeIndex = i - SPHERE_COUNT;
        color.toArray(cColors, cubeIndex * 3);
      }
    }

    return { nebulaPositions: nebula, treePositions: tree, sphereColors: sColors, cubeColors: cColors };
  }, []);

  // Initialize Colors
  useEffect(() => {
    if (sphereRef.current) {
      for (let i = 0; i < SPHERE_COUNT; i++) {
        sphereRef.current.setColorAt(i, new Color(sphereColors[i * 3], sphereColors[i * 3 + 1], sphereColors[i * 3 + 2]));
      }
      sphereRef.current.instanceColor!.needsUpdate = true;
    }
    if (cubeRef.current) {
      for (let i = 0; i < CUBE_COUNT; i++) {
        cubeRef.current.setColorAt(i, new Color(cubeColors[i * 3], cubeColors[i * 3 + 1], cubeColors[i * 3 + 2]));
      }
      cubeRef.current.instanceColor!.needsUpdate = true;
    }
  }, [sphereColors, cubeColors]);

  useFrame((state, delta) => {
    // 1. Handle Zoom (Camera Distance)
    // Smoothly interpolate current z to target zoom
    state.camera.position.z = MathUtils.lerp(state.camera.position.z, cameraZoom, delta * 3);

    // 2. Gesture Logic
    const isTree = gesture === GestureType.TREE || gesture === GestureType.YEAH || gesture === GestureType.NONE;
    const time = state.clock.getElapsedTime();

    if (groupRef.current) {
      // Rotation Control Logic
      const autoRotateSpeed = 0.1;
      const targetRotY = time * autoRotateSpeed + (rotationOffset.x * Math.PI);
      const targetRotX = rotationOffset.y * (Math.PI / 3);

      groupRef.current.rotation.x = MathUtils.lerp(groupRef.current.rotation.x, targetRotX, delta * 2);
      groupRef.current.rotation.y = MathUtils.lerp(groupRef.current.rotation.y, targetRotY, delta * 2);
    }

    if (starRef.current) {
      starRef.current.rotation.y -= delta * 0.5;
      const treeTopY = 13;
      const targetY = isTree ? treeTopY : 0;
      const targetScale = isTree ? 2.5 : 0.01;

      starRef.current.position.y = MathUtils.lerp(starRef.current.position.y, targetY, delta * 2);
      starRef.current.scale.lerp(new Vector3(targetScale, targetScale, targetScale), delta * 3);
    }

    const updateMesh = (mesh: InstancedMesh, startIndex: number, count: number, isCube: boolean) => {
      for (let j = 0; j < count; j++) {
        const globalIndex = startIndex + j;

        mesh.getMatrixAt(j, DUMMY.matrix);
        DUMMY.matrix.decompose(DUMMY.position, DUMMY.quaternion, DUMMY.scale);

        const tx = isTree ? treePositions[globalIndex * 3] : nebulaPositions[globalIndex * 3];
        const ty = isTree ? treePositions[globalIndex * 3 + 1] : nebulaPositions[globalIndex * 3 + 1];
        const tz = isTree ? treePositions[globalIndex * 3 + 2] : nebulaPositions[globalIndex * 3 + 2];

        const noiseFreq = 0.5;
        const noiseAmp = isTree ? 0.05 : 0.8;
        const noiseX = Math.cos(time * noiseFreq + globalIndex * 0.01) * noiseAmp;
        const noiseY = Math.sin(time * noiseFreq + globalIndex * 0.02) * noiseAmp;
        const noiseZ = Math.sin(time * noiseFreq + globalIndex * 0.03) * noiseAmp;

        const targetPos = new Vector3(tx + noiseX, ty + noiseY, tz + noiseZ);

        const speed = isTree ? 3.0 : 1.5;
        DUMMY.position.lerp(targetPos, delta * speed);

        const rotSpeed = isCube ? 1.0 : 0.2;
        DUMMY.rotation.x += delta * rotSpeed;
        DUMMY.rotation.z += delta * rotSpeed;

        const scaleBase = isCube ? 0.25 : 0.3;
        const twinkle = Math.sin(time * 2 + globalIndex) * 0.05 + Math.cos(time * 3 + globalIndex) * 0.05;
        const scale = Math.max(0.1, scaleBase + twinkle);

        DUMMY.scale.set(scale, scale, scale);
        DUMMY.updateMatrix();
        mesh.setMatrixAt(j, DUMMY.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    if (sphereRef.current) updateMesh(sphereRef.current, 0, SPHERE_COUNT, false);
    if (cubeRef.current) updateMesh(cubeRef.current, SPHERE_COUNT, CUBE_COUNT, true);
  });

  return (
    <>
      <color attach="background" args={['#020202']} />
      <Environment preset="city" />
      <ambientLight intensity={0.1} />
      <pointLight position={[10, 10, 10]} intensity={1.5} color="#ffaa00" distance={50} decay={2} />
      <pointLight position={[-10, 0, -10]} intensity={1.5} color="#0055ff" distance={50} decay={2} />
      <pointLight position={[0, -15, 0]} intensity={0.8} color="#ff0000" distance={30} decay={2} />

      <group ref={groupRef}>
        <instancedMesh ref={sphereRef} args={[undefined, undefined, SPHERE_COUNT]}>
          <sphereGeometry args={[0.5, 16, 16]} />
          <meshStandardMaterial roughness={0.1} metalness={1.0} envMapIntensity={2.0} />
        </instancedMesh>

        <instancedMesh ref={cubeRef} args={[undefined, undefined, CUBE_COUNT]}>
          <boxGeometry args={[0.7, 0.7, 0.7]} />
          <meshStandardMaterial roughness={0.15} metalness={0.9} envMapIntensity={1.8} />
        </instancedMesh>

        {/* Render Uploaded Photos as particles */}
        {photos.map((url, i) => (
          <PhotoParticle
            key={i}
            url={url}
            index={i}
            isTree={gesture === GestureType.TREE || gesture === GestureType.YEAH || gesture === GestureType.NONE}
            time={0} // passed via context usually but we use useFrame inside
            rotationOffset={rotationOffset}
            groupRotation={rotationOffset} // not fully used yet
          />
        ))}

      </group>

      <Float speed={2} rotationIntensity={0.5} floatIntensity={0.5}>
        <mesh ref={starRef} position={[0, 0, 0]}>
          <octahedronGeometry args={[1.5, 0]} />
          <meshBasicMaterial color="#FFD700" />
          <pointLight color="#FFD700" intensity={2} distance={15} decay={2} />
        </mesh>
      </Float>

      <Snow />

      <EffectComposer enableNormalPass={false}>
        <Bloom luminanceThreshold={0.4} mipmapBlur intensity={0.6} radius={0.7} />
      </EffectComposer>
    </>
  );
};