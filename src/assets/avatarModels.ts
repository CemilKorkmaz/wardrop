// Optimized, fully offline 3D mannequins (female/male).
// Source: user-provided Mannequin_female.FBX and Mannequin_male.FBX.
// Converted to GLB, centered, scaled and simplified for the Kombin scene.
import type { AvatarGender } from '../types';
import { FEMALE_MANNEQUIN_MODEL, MALE_MANNEQUIN_MODEL } from './mannequinModels';

export const AVATAR_MODELS: Record<AvatarGender, string> = {
  female: FEMALE_MANNEQUIN_MODEL,
  male: MALE_MANNEQUIN_MODEL,
};
