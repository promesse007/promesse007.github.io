// ============================================================
// neon.ts — Infrastructure de « l'album de mariage Josiane & Armand »
// Projet Neon : album-mariage-josiane-armand (small-shadow-12631119)
// • un Function Hono « souvenirs » : dépôt par les invités (en attente),
//   lecture publique (publiés), modération par l'administrateur (secret).
// Les photos sont gardées dans la base (bytea) pour l'instant ;
// l'Object Storage Neon est possible plus tard sans tout refaire.
// ============================================================
import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  functions: {
    souvenirs: {
      name: "Souvenirs des invités (API)",
      source: "api/souvenirs.ts",
      env: {
        // ∅ DEFINI DANS .env (git-ignoré) : clé que seule l'administration connaît
        ADMIN_SECRET: process.env.ADMIN_SECRET!,
        // ∅ DEFINI DANS .env : empreinte PBKDF2 du mot de passe, vérifiée
        //    côté serveur (plus aucune empreinte publiée dans le site)
        ADMIN_MDP_PBKDF2: process.env.ADMIN_MDP_PBKDF2!,
        // ∅ DEFINI DANS .env : clés VAPID des notifications (Web Push).
        //    Elles signent les messages envoyés aux téléphones abonnés ;
        //    la clé publique est lisible par tous, la privée ne quitte
        //    jamais l'environnement de la fonction.
        VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY!,
        VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY!,
        VAPID_SUBJECT: process.env.VAPID_SUBJECT || "mailto:josiane.armand.album@gmail.com",
      },
    },
  },
});
