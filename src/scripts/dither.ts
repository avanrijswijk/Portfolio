// Éléments communs aux images et aux volumes tramés du site

export const INK = 0xffededed; // #ededed (ABGR)
export const ACCENT = 0xffb6d80b; // #0bd8b6 (ABGR)

const BAYER8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

// Seuil de la trame à une position donnée, entre 0 et 1
export function bayer8(x: number, y: number): number {
  return BAYER8[((y & 7) << 3) | (x & 7)];
}

// Contenu de l'événement « dithered », émis par une couverture quand sa trame est prête
export interface DitheredDetail {
  pixels: Uint32Array;
  width: number;
}
