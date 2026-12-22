// Symboles des compétences et des centres d'intérêt, et leur rendu tramé.
// Chaque symbole est décrit par une fonction de distance (SDF) : elle renvoie la distance
// entre un point et la surface du volume. L'espace va de -1 à 1 environ, y vers le haut.
// Ces fonctions sont appelées des dizaines de milliers de fois par image : d'où les boucles
// simples, et Math.sqrt plutôt que Math.hypot, bien plus lent.
import type { CompetenceId } from '../types/portfolio';
import { ACCENT, bayer8, INK } from './dither';

export type SymbolId = CompetenceId | 'musique' | 'cinema' | 'cuisine' | 'echecs';

type Distance = (x: number, y: number, z: number) => number;
// p : assemblage de 0 (en morceaux) à 1 (monté) ; time : secondes.
// Les positions des pièces sont calculées une fois par image, puis réutilisées.
type Symbol3D = (p: number, time: number) => Distance;

const VIEW = 1.3; // demi-largeur visible
const FAR = 4;
const TILE = 8;
const AMBIENT = 0.05;

let accent = false; // vrai si la dernière distance calculée concerne la pièce turquoise
let tone = 1; // clarté de la matière à cet endroit : 1 pour du blanc, moins pour du sombre

const clamp = (v: number) => Math.max(0, Math.min(1, v));

// Avancement d'une pièce : elles se mettent en place l'une après l'autre
function piece(p: number, index: number, total: number): number {
  const t = clamp(p * 2 - index / total);
  return 1 - (1 - t) ** 3;
}

function box(x: number, y: number, z: number, w: number, h: number, d: number): number {
  const qx = Math.abs(x) - w;
  const qy = Math.abs(y) - h;
  const qz = Math.abs(z) - d;
  if (qx <= 0 && qy <= 0 && qz <= 0) return Math.max(qx, qy, qz);
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  const oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oy * oy + oz * oz);
}

function torus(across: number, along: number, height: number, radius: number, thickness: number): number {
  const ring = Math.sqrt(across * across + along * along) - radius;
  return Math.sqrt(ring * ring + height * height) - thickness;
}

// Cylindre d'axe vertical
function disk(x: number, y: number, z: number, radius: number, half: number): number {
  return box(Math.sqrt(x * x + z * z), y, 0, radius, half, 1);
}

// Tige entre deux points
function rod(x: number, y: number, z: number, a: number[], b: number[], radius: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const k = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  const qx = px - dx * k, qy = py - dy * k, qz = pz - dz * k;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - radius;
}

const BARS = [
  { height: 0.3, from: 3 },
  { height: 0.52, from: 0 },
  { height: 0.76, from: 4 },
  { height: 1.02, from: 1 },
  { height: 1.3, from: 2 },
];
const NODES = [
  [0.85, 0.35, 0.1],
  [-0.8, 0.45, 0.25],
  [-0.45, -0.75, -0.3],
  [0.55, -0.65, 0.4],
  [0.05, 0.75, -0.6],
];

const SYMBOLS: Record<SymbolId, Symbol3D> = {
  // Réaliser : des blocs qui s'assemblent, le dernier flotte au-dessus de sa place
  c1(p, time) {
    const cubes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const t = piece(p, i, 8);
      const spread = 0.38 * (1 + (1 - t) * 0.9) + (i === 7 ? 0.1 + 0.05 * Math.sin(time * 1.6) : 0);
      return { x: i & 1 ? spread : -spread, y: i & 4 ? spread : -spread, z: i & 2 ? spread : -spread, size: 0.33 * t };
    });
    return (x, y, z) => {
      let nearest = Infinity;
      for (let i = 0; i < 8; i++) {
        const c = cubes[i];
        const d = box(x - c.x, y - c.y, z - c.z, c.size, c.size, c.size);
        if (d < nearest) {
          nearest = d;
          accent = i === 7;
        }
      }
      return nearest;
    };
  },

  // Optimiser : des barres en désordre qui se rangent de la plus petite à la plus grande
  c2(p) {
    const bars = BARS.map(({ height, from }, i) => {
      const t = piece(p, i, 5);
      // Les barres s'écartent en profondeur pour se croiser sans se toucher
      return { x: (from + (i - from) * t - 2) * 0.4, z: Math.sin(Math.PI * t) * (i % 2 ? 0.45 : -0.45), half: height / 2 };
    });
    return (x, y, z) => {
      let nearest = Infinity;
      for (let i = 0; i < 5; i++) {
        const b = bars[i];
        const d = box(x - b.x, y + 0.7 - b.half, z - b.z, 0.15, b.half, 0.24);
        if (d < nearest) {
          nearest = d;
          accent = i === 4;
        }
      }
      return nearest;
    };
  },

  // Administrer : un réseau de machines reliées à un nœud central
  c3(p) {
    const nodes = NODES.map(([x, y, z], i) => {
      const t = Math.max(0.01, piece(p, i, 5));
      return { x: x * t, y: y * t, z: z * t, radius: 0.21 * t, length2: (x * x + y * y + z * z) * t * t };
    });
    return (x, y, z) => {
      let nearest = Math.sqrt(x * x + y * y + z * z) - 0.31;
      accent = true;
      for (let i = 0; i < 5; i++) {
        const n = nodes[i];
        // k : position le long de la tige, du centre (0) à la machine (1)
        const k = clamp((x * n.x + y * n.y + z * n.z) / n.length2);
        const rx = x - n.x * k, ry = y - n.y * k, rz = z - n.z * k;
        const sx = x - n.x, sy = y - n.y, sz = z - n.z;
        const d = Math.min(
          Math.sqrt(rx * rx + ry * ry + rz * rz) - 0.055,
          Math.sqrt(sx * sx + sy * sy + sz * sz) - n.radius
        );
        if (d < nearest) {
          nearest = d;
          accent = false;
        }
      }
      return nearest;
    };
  },

  // Gérer : une base de données, trois disques qui s'empilent
  c4(p, time) {
    const disks = [0, 1, 2].map((i) => {
      const t = piece(p, i, 3);
      return { y: (i - 1) * (0.53 + 0.03 * Math.sin(time * 1.3)) + (1 - t) * 0.7, t };
    });
    return (x, y, z) => {
      const r = Math.sqrt(x * x + z * z);
      let nearest = Infinity;
      for (let i = 0; i < 3; i++) {
        const { y: cy, t } = disks[i];
        const d = box(r, y - cy, 0, 0.72 * t, 0.17 * t, 1) - 0.03;
        if (d < nearest) {
          nearest = d;
          accent = i === 2;
        }
      }
      return nearest;
    };
  },

  // Conduire : une boussole dont l'aiguille finit par trouver son cap
  c5(p, time) {
    const angle = 0.6 + (1 - piece(p, 0, 2)) * 7 + Math.sin(time * 1.1) * 0.09;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return (x, y, z) => {
      const ring = torus(x, y, z, 0.92, 0.1);
      const across = x * cos - y * sin;
      const along = x * sin + y * cos;
      // Octaèdre étiré ; divisé par sa plus forte pente pour rester une distance valable
      const needle = (Math.abs(across) / 0.21 + Math.abs(along) / 0.74 + Math.abs(z) / 0.17 - 1) / 7.7;
      accent = needle < ring && along > 0;
      return Math.min(ring, needle);
    };
  },

  // Collaborer : deux anneaux qui se rejoignent et se tiennent
  c6(p) {
    const gap = 0.33 + (1 - piece(p, 0, 2)) * 0.6;
    return (x, y, z) => {
      const left = torus(x + gap, y, z, 0.55, 0.16);
      const right = torus(x - gap, z, y, 0.55, 0.16);
      accent = right < left;
      return Math.min(left, right);
    };
  },

  // Musique : un vinyle qui tourne, le bras de lecture se pose dessus
  musique(p, time) {
    const lift = 1 - piece(p, 0, 2);
    const cosT = Math.cos(0.4), sinT = Math.sin(0.4); // disque incliné vers l'observateur
    const cosS = Math.cos(time * 2), sinS = Math.sin(time * 2);
    const pivot = [0.98, 0.22, -0.72];
    const tip = [0.42 + lift * 0.6, 0.09 + lift * 0.35, 0.12];
    return (x, y, z) => {
      const ly = y * cosT + z * sinT;
      const lz = z * cosT - y * sinT;
      const lx = x + 0.12;
      const record = disk(lx, ly, lz, 0.95, 0.035);
      const arm = Math.min(rod(x, ly, lz, pivot, tip, 0.05), disk(x - pivot[0], ly - 0.05, lz - pivot[2], 0.14, 0.17));
      accent = false;
      tone = 1;
      if (arm < record) return arm;
      const r = Math.sqrt(lx * lx + lz * lz);
      if (r < 0.38) {
        // Étiquette en deux moitiés, pour que la rotation se voie
        accent = r > 0.07 && lx * cosS + lz * sinS > 0;
        tone = r > 0.07 ? 1 : 0;
      } else {
        // Disque sombre, bord clair et deux reflets en éventail
        const shine = Math.abs(lx * 0.8 - lz * 0.6) > r * 0.93;
        tone = r > 0.88 ? 1 : shine ? 0.75 : 0.14;
      }
      return record;
    };
  },

  // Cinéma : une bobine qui arrive en roulant et déroule son film
  cinema(p, time) {
    const t = piece(p, 0, 2);
    const shift = (1 - t) * -2;
    const angle = -(shift / 0.85) - time * 0.7;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const holes = [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return [Math.cos(a) * 0.55, Math.sin(a) * 0.55];
    });
    const length = 0.62 * t;
    return (x, y, z) => {
      const cx = x - shift;
      const cy = y - 0.12;
      const rx = cx * cos - cy * sin;
      const ry = cx * sin + cy * cos;
      let reel = disk(rx, z, ry, 0.92, 0.07);
      for (let i = 0; i < 5; i++) {
        const hx = rx - holes[i][0], hy = ry - holes[i][1];
        reel = Math.max(reel, 0.23 - Math.sqrt(hx * hx + hy * hy));
      }
      const hub = disk(rx, z, ry, 0.2, 0.13);
      const film = box(x - shift - length, y + 0.77, z, length, 0.03, 0.07);
      accent = hub < reel && hub < film;
      return Math.min(reel, hub, film);
    };
  },

  // Cuisine : une marmite dont le couvercle se pose, puis tressaute à la vapeur
  cuisine(p, time) {
    const t = piece(p, 0, 2);
    const boil = Math.max(0, Math.sin(time * 2.2)) * 0.07;
    const lidY = 0.27 + (1 - t) * 0.65 + boil;
    const tilt = Math.sin(time * 4.4) * boil * 1.2;
    return (x, y, z) => {
      const body = disk(x, y + 0.24, z, 0.72, 0.42) - 0.04;
      const handles = torus(Math.abs(x) - 0.82, z, y + 0.08, 0.15, 0.055);
      const ly = y - lidY - x * tilt;
      const lid = disk(x, ly, z, 0.74, 0.04) - 0.03;
      const knob = Math.sqrt(x * x + (ly - 0.2) ** 2 + z * z) - 0.15;
      const rest = Math.min(body, handles, knob);
      accent = lid < rest;
      return Math.min(rest, lid);
    };
  },

  // Échecs : un pion avance d'une case sur un coin d'échiquier
  echecs(p) {
    const SQUARE = 0.58;
    const t = piece(p, 0, 2);
    const pz = SQUARE * (t - 1);
    const py = -0.56 + Math.sin(Math.PI * t) * 0.35;
    return (x, y, z) => {
      const board = box(x, y + 0.65, z, SQUARE * 1.5, 0.08, SQUARE * 1.5);
      const qy = y - py, qz = z - pz;
      const r = Math.sqrt(x * x + qz * qz);
      const base = box(r, qy - 0.1, 0, 0.3, 0.07, 1) - 0.03;
      const body = Math.max((r - (0.27 - 0.18 * clamp(qy / 0.75))) * 0.9, Math.abs(qy - 0.38) - 0.36);
      const collar = box(r, qy - 0.7, 0, 0.19, 0.03, 1) - 0.02;
      const head = Math.sqrt(r * r + (qy - 0.98) ** 2) - 0.27;
      const pawn = Math.min(base, body, collar, head);
      accent = pawn < board;
      tone = accent || (Math.floor(x / SQUARE + 0.5) + Math.floor(z / SQUARE + 0.5)) & 1 ? 1 : 0.08;
      return Math.min(board, pawn);
    };
  },
};

// Angle de vue de départ : [rotation, inclinaison]. Les objets plats sont montrés plus de face.
const DEFAULT_ANGLE = [-0.65, 0.42];
const ANGLES: Partial<Record<SymbolId, number[]>> = {
  musique: [-0.3, 0.5],
  cinema: [-0.35, 0.12],
  echecs: [-0.65, 0.55],
};

// Dessine un symbole dans une image carrée de size x size points
export function renderSymbol(pixels: Uint32Array, size: number, id: SymbolId, assembly: number, time: number) {
  tone = 1;
  const distance = SYMBOLS[id](assembly, time);
  // Balancement plutôt que tour complet : le symbole reste toujours reconnaissable
  const [startYaw, startPitch] = ANGLES[id] ?? DEFAULT_ANGLE;
  const yaw = startYaw + Math.sin(time * 0.6) * (ANGLES[id] ? 0.2 : 0.35);
  const pitch = startPitch + Math.sin(time * 0.43) * 0.1;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch), sinX = Math.sin(pitch);
  // Axes de l'écran et lumière, ramenés dans le repère du volume
  const turn = (x: number, y: number, z: number) => {
    const y1 = y * cosX + z * sinX;
    const z1 = -y * sinX + z * cosX;
    return [x * cosY + z1 * sinY, y1, -x * sinY + z1 * cosY];
  };
  const [rx, ry, rz] = turn(1, 0, 0);
  const [ux, uy, uz] = turn(0, 1, 0);
  const [bx, by, bz] = turn(0, 0, 1); // vers l'observateur
  const [lx, ly, lz] = turn(-0.5, 0.55, 0.67);
  const cell = (2 * VIEW) / size;

  for (let tileY = 0; tileY < size; tileY += TILE) {
    for (let tileX = 0; tileX < size; tileX += TILE) {
      // Un rayon par carreau de 8 x 8 écarte le vide et donne un point de départ aux autres
      const reach = (TILE / 2) * cell * Math.SQRT2;
      const cx = (tileX + TILE / 2) * cell - VIEW;
      const cy = VIEW - (tileY + TILE / 2) * cell;
      let start = 0;
      for (let step = 0; step < 40 && start < FAR; step++) {
        const w = 2 - start;
        const free = distance(rx * cx + ux * cy + bx * w, ry * cx + uy * cy + by * w, rz * cx + uz * cy + bz * w) - reach;
        if (free < 0.02) break;
        start += free;
      }
      if (start >= FAR) continue;

      for (let row = tileY; row < Math.min(size, tileY + TILE); row++) {
        for (let column = tileX; column < Math.min(size, tileX + TILE); column++) {
          const sx = (column + 0.5) * cell - VIEW;
          const sy = VIEW - (row + 0.5) * cell;
          let t = start;
          let d = 1;
          let x = 0, y = 0, z = 0;
          for (let step = 0; step < 32 && t < FAR; step++) {
            const w = 2 - t;
            x = rx * sx + ux * sy + bx * w;
            y = ry * sx + uy * sy + by * w;
            z = rz * sx + uz * sy + bz * w;
            d = distance(x, y, z);
            if (d < 0.01) break;
            t += d;
          }
          if (d >= 0.03) continue;

          const color = accent ? ACCENT : INK;
          const albedo = tone;
          const e = 0.01;
          const nx = distance(x + e, y, z) - distance(x - e, y, z);
          const ny = distance(x, y + e, z) - distance(x, y - e, z);
          const nz = distance(x, y, z + e) - distance(x, y, z - e);
          const facing = (nx * lx + ny * ly + nz * lz) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          const light = AMBIENT + (facing > 0 ? facing ** 1.4 * 0.95 : 0);
          if (light * albedo > bayer8(column, row)) pixels[row * size + column] = color;
        }
      }
    }
  }
}
