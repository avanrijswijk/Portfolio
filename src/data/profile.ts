import type { ProfileData } from '../types/portfolio';

export const PROFILE: ProfileData = {
  fullName: 'Adrian van Rijswijk',
  academicPath: [
    'Étudiant en 3ᵉ année de BUT Informatique (parcours RACDV) à l’IUT du Limousin, Université de Limoges.',
    'Formation axée sur la rigueur algorithmique, la conduite de projets (gestion et méthodes Agiles), l’administration système sous Linux, le génie logiciel et la sécurité.',
  ],
  hobbies:
    'Passionné par la culture musicale et le cinéma, j\'aime également la cuisine et les jeux d\'échecs.',
  lookingFor:
    'À la recherche d’un stage de fin d’études (12 à 16 semaines) orienté Développement Web / Logiciel, Ingénierie Full-Stack ou Culture DevOps.',
  contacts: {
    email: 'adrian.vanrijswijk@gmail.com',
    studentEmail: 'adrian.van-rijswijk@etu.unilim.fr',
    github: 'https://github.com/avanrijswijk',
    linkedin: 'https://www.linkedin.com/in/adrian-vanrijswijk',
    cvUrl: '', // À compléter, ex. '/Portfolio/cv.pdf' (fichier à déposer dans public/)
  },
};
