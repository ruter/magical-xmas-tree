export enum GestureType {
  NONE = 'NONE',
  EXPLODE = 'EXPLODE',
  TREE = 'TREE',
  YEAH = 'YEAH'
}

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export interface RotationVector {
  x: number;
  y: number;
}