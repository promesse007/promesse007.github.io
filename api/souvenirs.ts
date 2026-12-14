// ============================================================
// api/souvenirs.ts — API des souvenirs du mariage
// Bosseno Josiane & Olakiba Armand
//
// Déployée comme Neon Function « souvenirs » (branche production).
// • POST /souvenirs                  — un invité dépose son souvenir
//   (photo obligatoirement en attente : jamais publique d'emblée)
// • GET  /souvenirs                  — lecture publique : PUBLIÉS uniquement
// • GET  /photo/:id                  — les octets de la photo
//   (publie = public ; attente = administrateur seulement)
// • GET  /admin/souvenirs            — tout, y compris « attente » (admin)
// • POST /admin/souvenirs/:id/publier — modération
// • POST /admin/souvenirs/:id/refuser — modération (supprime le souvenir)
// • GET  /contenu                    — configuration publique du site
// • GET/PUT /admin/contenu           — lecture et enregistrement en ligne (admin)
// • POST /admin/media                — téléversement d'une photo du site (admin)
// • GET  /media/:id                  — image publique gérée dans l'admin
// • GET  /admin/confirmations         — réponses et enfants des mariés (admin)
// • POST /admin/connexion             — le mot de passe est VÉRIFIÉ ICI,
//   le navigateur reçoit un jeton signé valable 12 h (jamais le hash)
// • GET  /admin/session               — valide le jeton en cours
// • POST /admin/mot-de-passe          — change le mot de passe (admin)
// • GET  /jaimes                      — les compteurs « J'aime » (public)
// • POST /jaimes                      — ajouter ou retirer son j'aime (public)
// • GET  /notifications/cle           — la clé publique Web Push (public)
// • POST /notifications/abonnement    — s'abonner ou se désabonner (public)
// • POST /admin/notifier              — prévenir tous les abonnés (admin)
//
// Les j'aime sont des compteurs anonymes (une cible, un nombre) :
// ni compte, ni adresse, ni empreinte d'appareil ne sont conservés.
//
// L'administrateur s'authentifie avec l'en-tête X-Admin-Jeton (fourni par
// /admin/connexion) ou, en secours, X-Admin-Cle (la clé ADMIN_SECRET).
// Aucun empreinte de mot de passe n'est publiée dans les fichiers du site :
// le hash vit dans la base (admin_config) ou dans l'environnement secret.
// Les photos sont gardées DANS la base (bytea) pour le premier jet ;
// l'Object Storage Neon pourra les reprendre plus tard sans rien refaire.
// ============================================================
import { Hono } from "hono";
import { attachDatabasePool } from "@neon/functions";
import { Pool } from "pg";
import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import * as webpush from "web-push";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
attachDatabasePool(pool);

const CLE_ADMIN = process.env.ADMIN_SECRET || "";
/* « sel:empreinte:tours » — valeur de repli tant qu'aucun mot de passe
   n'a été changé depuis l'administration. Rien de public : l'environnement
   de la fonction n'est lisible que par Neon. */
const MDP_INITIAL = process.env.ADMIN_MDP_PBKDF2 || "";
const DUREE_JETON = 12 * 60 * 60;                       /* 12 heures */
const ESSAIS_MAXIMUM = Number(process.env.ADMIN_ESSAIS_MAX || 5);
const FENETRE_ESSAIS = Number(process.env.ADMIN_FENETRE_ESSAIS_MS || 10 * 60 * 1000);

const TAILLE_MAX = 8 * 1024 * 1024;          // 8 Mo par photo
const MIME_OK = new Set(["image/jpeg", "image/png", "image/webp"]);

/* Catégories de l'album (identifiants de galerie.js). Le robot de
   visages en propose une à l'invité, analysée sur SON téléphone :
   on ne retient ici que ces identifiants, jamais rien d'autre. */
const CATS_OK = new Set([
  "preparatifs", "portraits", "civil", "familles", "amis",
  "joie", "groupe", "festivites", "meilleurs",
]);

/* ---------- CORS : le site peut être servi de plusieurs domaines ---------- */
function cors() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Cle, X-Admin-Jeton",
    "Access-Control-Max-Age": "86400",
  };
}

const app = new Hono();

const MAX_CONTENU = 3 * 1024 * 1024;
const MAX_MEDIA = 8 * 1024 * 1024;
const MEDIA_MIME_OK = new Set(["image/jpeg", "image/png", "image/webp"]);

function uuidValide(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

/* Liste les médias réellement référencés dans le contenu (source de vérité). */
function collecterMediaIds(noeud: unknown, vus: Set<string>): void {
  if (typeof noeud === "string") {
    const m = noeud.match(/\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i);
    if (m) vus.add(m[1]);
  } else if (Array.isArray(noeud)) {
    noeud.forEach((x) => collecterMediaIds(x, vus));
  } else if (noeud && typeof noeud === "object") {
    for (const valeur of Object.values(noeud as Record<string, unknown>)) {
      collecterMediaIds(valeur, vus);
    }
  }
}

app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") {
    return c.body(null, 204, cors());
  }
  await next();
  c.header("Access-Control-Allow-Origin", "*");
});

/* ------------- vérification de l'administrateur ------------- */

type ReglagesMdp = { sel: string; empreinte: string; iterations: number };

/* Table où vit l'empreinte du mot de passe (créée à la première demande). */
let tableAdminPromesse: Promise<void> | null = null;
function tableAdmin(): Promise<void> {
  if (!tableAdminPromesse) {
    tableAdminPromesse = pool
      .query(
        `create table if not exists admin_config (
           id boolean primary key default true,
           mdp_pbkdf2 text not null,
           maj_le timestamptz not null default now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableAdminPromesse = null; throw e; });
  }
  return tableAdminPromesse;
}

function lireReglages(valeur: unknown): ReglagesMdp | null {
  if (typeof valeur !== "string") return null;
  const parties = valeur.split(":");
  if (parties.length !== 3) return null;
  const [sel, empreinte, tours] = parties;
  const iterations = Number(tours);
  if (!/^[0-9a-f]{16,64}$/i.test(sel)) return null;
  if (!/^[0-9a-f]{64}$/i.test(empreinte)) return null;
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 2000000) return null;
  return { sel, empreinte: empreinte.toLowerCase(), iterations };
}

/* Empreinte courante : la base d'abord (mot de passe changé depuis
   l'administration), l'environnement ensuite (valeur d'origine). */
async function reglagesMdp(): Promise<ReglagesMdp | null> {
  try {
    await tableAdmin();
    const r = await pool.query(`select mdp_pbkdf2 from admin_config where id = true`);
    if (r.rows.length) {
      const cfg = lireReglages(r.rows[0].mdp_pbkdf2);
      if (cfg) return cfg;
    }
  } catch {
    /* base injoignable : on retombe sur l'environnement */
  }
  return lireReglages(MDP_INITIAL);
}

/* Comparaison à temps constant (pas de fuite par la durée). */
function memeValeur(a: string, b: string): boolean {
  const ga = Buffer.from(String(a), "utf8");
  const gb = Buffer.from(String(b), "utf8");
  if (ga.length !== gb.length) return false;
  return timingSafeEqual(ga, gb);
}

function verifierMotDePasse(mdp: string, cfg: ReglagesMdp): boolean {
  const calcule = pbkdf2Sync(String(mdp), cfg.sel, cfg.iterations, 32, "sha256").toString("hex");
  return memeValeur(calcule, cfg.empreinte);
}

/* ---------- jeton signé : il remplace le hash côté navigateur ---------- */
function signatureJeton(expiration: number): string {
  return createHash("sha256").update(`${CLE_ADMIN}|jeton|${expiration}`).digest("hex");
}
function creerJeton(): { jeton: string; expire: number } {
  const expire = Math.floor(Date.now() / 1000) + DUREE_JETON;
  return { jeton: `${expire}.${signatureJeton(expire)}`, expire };
}
function jetonValide(valeur: unknown): boolean {
  if (typeof valeur !== "string" || !CLE_ADMIN) return false;
  const point = valeur.indexOf(".");
  if (point < 1) return false;
  const expiration = Number(valeur.slice(0, point));
  if (!Number.isFinite(expiration) || expiration * 1000 < Date.now()) return false;
  return memeValeur(valeur.slice(point + 1), signatureJeton(expiration));
}

/* ---------- limitation des essais sur /admin/connexion ---------- */
type Tentative = { essais: number; depuis: number };
const tentatives = new Map<string, Tentative>();

function ipDe(c: any): string {
  const enTete = c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "";
  return enTete.split(",")[0].trim() || "inconnu";
}
function purgerTentatives(): void {
  const maintenant = Date.now();
  for (const [cle, t] of tentatives) {
    if (maintenant - t.depuis > FENETRE_ESSAIS) tentatives.delete(cle);
  }
}
function limiteConnexion(cle: string): { autorise: boolean; residue: number } {
  purgerTentatives();
  const t = tentatives.get(cle);
  if (!t || t.essais < ESSAIS_MAXIMUM) return { autorise: true, residue: 0 };
  const reste = t.depuis + FENETRE_ESSAIS - Date.now();
  return { autorise: false, residue: Math.max(1, Math.ceil(reste / 1000)) };
}
function noterEchec(cle: string): number {
  purgerTentatives();
  const t = tentatives.get(cle) || { essais: 0, depuis: Date.now() };
  if (t.essais === 0) t.depuis = Date.now();
  t.essais += 1;
  tentatives.set(cle, t);
  return Math.max(0, ESSAIS_MAXIMUM - t.essais);
}

function estAdmin(c: any): boolean {
  if (jetonValide(c.req.header("X-Admin-Jeton"))) return true;
  const cle = c.req.header("X-Admin-Cle");
  return Boolean(CLE_ADMIN) && Boolean(cle) && memeValeur(cle, CLE_ADMIN);
}

/* ============ POST /admin/connexion — le mot de passe, ici ============ */
app.post("/admin/connexion", async (c) => {
  const ip = ipDe(c);
  const limite = limiteConnexion(ip);
  if (!limite.autorise) {
    return c.json(
      { erreur: "Trop d'essais. La porte se rouvre dans " +
          Math.max(1, Math.ceil(limite.residue / 60)) + " minute(s).",
        residue: limite.residue },
      429,
      { "Cache-Control": "no-store" }
    );
  }

  let entree: any;
  try { entree = await c.req.json(); }
  catch { return c.json({ erreur: "Données illisibles." }, 400); }

  const mdp = typeof entree?.mdp === "string" ? entree.mdp : "";
  if (!mdp || mdp.length > 512) return c.json({ erreur: "Mot de passe manquant." }, 400);

  const cfg = await reglagesMdp();
  if (!cfg) {
    return c.json({ erreur: "Le mot de passe n'est pas encore configuré sur le serveur." }, 503);
  }

  if (!verifierMotDePasse(mdp, cfg)) {
    const restants = noterEchec(ip);
    return c.json(
      { erreur: restants > 0
          ? "Mot de passe incorrect — " + restants + " essai(s) avant le blocage temporaire."
          : "Porte bloquée : réessayez plus tard.",
        residue: 0 },
      401,
      { "Cache-Control": "no-store" }
    );
  }

  tentatives.delete(ip);
  const { jeton, expire } = creerJeton();
  return c.json({ ok: true, jeton, expire }, 200, { "Cache-Control": "no-store" });
});

/* ============ POST /souvenirs — dépôt d'un invité ============ */
app.post("/souvenirs", async (c) => {
  const taille = Number(c.req.raw.headers.get("content-length") || "0");
  if (taille > TAILLE_MAX + 4096) {
    return c.json({ erreur: "Photo trop volumineuse (maximum 8 Mo)." }, 413);
  }

  let formulaire: Record<string, any>;
  try {
    formulaire = await c.req.parseBody();
  } catch {
    return c.json({ erreur: "Formulaire illisible." }, 400);
  }

  const auteur = String(formulaire.auteur || "Invité").trim().slice(0, 60) || "Invité";
  const legende = String(formulaire.legende || "").trim().slice(0, 240);
  const moment  = String(formulaire.moment || "").trim().slice(0, 120);
  const datePrise = String(formulaire.date_prise || "").trim().slice(0, 10);
  if (datePrise && !/^\d{4}-\d{2}-\d{2}$/.test(datePrise)) {
    return c.json({ erreur: "Date invalide (format attendu : année-mois-jour)." }, 400);
  }

  /* Rangement proposé par le robot de visages : l'invité l'a fait
     analyser sur son propre téléphone (aucune image n'est envoyée
     pour l'analyse). On ne garde qu'un identifiant de catégorie
     connu — tout autre valeur est ignorée. */
  const categorieBrute = String(formulaire.categorie || "").trim().toLowerCase();
  const categorie = CATS_OK.has(categorieBrute) ? categorieBrute : "";

  const fichier = formulaire.photo;
  let type: "photo" | "texte" = "texte";
  let photoDonnees: Buffer | null = null;
  let photoType: string | null = null;

  if (fichier && typeof fichier === "object" && "arrayBuffer" in fichier) {
    type = "photo";
    const mime = String((fichier as any).type || "").toLowerCase();
    if (!MIME_OK.has(mime)) {
      return c.json({ erreur: "Format accepté : JPEG, PNG ou WebP." }, 415);
    }
    const octets = Buffer.from(await (fichier as any).arrayBuffer());
    if (octets.length === 0) {
      return c.json({ erreur: "Fichier photo vide." }, 400);
    }
    if (octets.length > TAILLE_MAX) {
      return c.json({ erreur: "Photo trop volumineuse (maximum 8 Mo)." }, 413);
    }
    photoDonnees = octets;
    photoType = mime === "image/jpg" ? "image/jpeg" : mime;
  }

  if (!photoDonnees && !legende) {
    return c.json({ erreur: "Joignez une photo ou écrivez une légende." }, 400);
  }

  const r = await pool.query(
    `insert into souvenirs (auteur, type, photo_donnees, photo_type, legende, moment, date_prise, categorie)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id, cree_le`,
    [auteur, type, photoDonnees, photoType, legende, moment, datePrise || null, categorie || null]
  );

  return c.json(
    { ok: true, id: r.rows[0].id, statut: "attente",
      message: "Merci ! Votre souvenir arrivera sur le site dès que les mariés l'auront accepté." },
    201
  );
});

/* ============ GET /souvenirs — les PUBLIÉS, pour tout le monde ============ */
app.get("/souvenirs", async (c) => {
  const r = await pool.query(
    `select id, auteur, type, legende, moment, categorie,
            to_char(date_prise, 'YYYY-MM-DD') as date_prise,
            cree_le
       from souvenirs
      where statut = 'publie'
      order by cree_le desc`
  );
  return c.json(r.rows.map((s: any) => ({
    id: s.id,
    auteur: s.auteur,
    type: s.type,
    legende: s.legende || "",
    moment: s.moment || "",
    date_prise: s.date_prise || "",
    categorie: s.categorie || "",
    cree_le: s.cree_le,
    photo_url: s.type === "photo" ? "/photo/" + s.id : null,
  })));
});

/* ============ GET /photo/:id — les octets de la photo ============ */
app.get("/photo/:id", async (c) => {
  if (!/^[0-9a-f-]{36}$/i.test(c.req.param("id"))) {
    return c.text("Identifiant invalide.", 400);
  }
  const r = await pool.query(
    `select photo_donnees, photo_type, statut from souvenirs where id = $1`,
    [c.req.param("id")]
  );
  if (!r.rows.length) return c.text("Souvenir introuvable.", 404);
  const s = r.rows[0];
  if (s.statut !== "publie" && !estAdmin(c)) {
    return c.text("Souvenir en attente de modération.", 403);
  }
  if (!s.photo_donnees) return c.text("Pas de photo pour ce souvenir.", 404);
  const octets = s.photo_donnees as Buffer;
  const entetes = cors();
  entetes["Content-Type"] = s.photo_type || "image/jpeg";
  entetes["Cache-Control"] =
    s.statut === "publie" ? "public, max-age=3600" : "no-store";
  return c.body(new Uint8Array(octets), 200, entetes);
});

/* ============ Zone administrateur ============ */
function gardeAdmin(c: any, suite: () => any) {
  if (!estAdmin(c)) return c.text("Accès refusé (jeton absent, expiré ou faux).", 401);
  return suite();
}

/* ============ GET /admin/session — le jeton est-il encore bon ? ============ */
app.get("/admin/session", (c) =>
  gardeAdmin(c, () => c.json({ ok: true }, 200, { "Cache-Control": "no-store" }))
);

/* ============ POST /visites — compteur de visites (public) ============
   Un simple nombre, rien d'autre : ni adresse IP, ni nom, ni
   identifiant d'appareil n'est envoyé ni conservé. Le site n'en
   envoie qu'une seule fois par session de navigation (script.js). */
app.post("/visites", async (c) => {
  try {
    await pool.query(
      `insert into compteur_visites (id, total, dernier_le)
       values (true, 1, now())
       on conflict (id) do update
         set total = compteur_visites.total + 1, dernier_le = now()`
    );
  } catch {
    /* table absente : le site continue tranquillement, sans compteur */
    return c.json({ ok: false }, 503, { "Cache-Control": "no-store" });
  }
  return c.json({ ok: true }, 200, { "Cache-Control": "no-store" });
});

/* ============ GET /admin/visites — le total (admin) ============ */
app.get("/admin/visites", async (c) =>
  gardeAdmin(c, async () => {
    try {
      const r = await pool.query(`select total, dernier_le from compteur_visites where id = true`);
      return c.json(
        {
          total: r.rows.length ? Number(r.rows[0].total) : 0,
          dernier_le: r.rows.length ? r.rows[0].dernier_le : null,
        },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch {
      return c.json({ erreur: "Compteur indisponible." }, 503);
    }
  })
);

/* ============ POST /admin/mot-de-passe — changement côté serveur ============
   Rien à télécharger ni à repousser : le nouveau mot de passe est
   enregistré dans la base, et l'ancien hash public devient inutilisable. */
app.post("/admin/mot-de-passe", async (c) =>
  gardeAdmin(c, async () => {
    let entree: any;
    try { entree = await c.req.json(); }
    catch { return c.json({ erreur: "Données illisibles." }, 400); }

    const ancien = typeof entree?.ancien === "string" ? entree.ancien : "";
    const nouveau = typeof entree?.nouveau === "string" ? entree.nouveau : "";
    if (!ancien || !nouveau) return c.json({ erreur: "Remplissez les deux mots de passe." }, 400);
    if (nouveau.length < 10) {
      return c.json({ erreur: "Le nouveau mot de passe doit faire au moins 10 caractères." }, 400);
    }
    if (nouveau.length > 512) return c.json({ erreur: "Mot de passe trop long." }, 400);

    const cfg = await reglagesMdp();
    if (!cfg) return c.json({ erreur: "Mot de passe non configuré sur le serveur." }, 503);
    if (!verifierMotDePasse(ancien, cfg)) {
      return c.json({ erreur: "Le mot de passe actuel est incorrect." }, 401);
    }

    const sel = randomBytes(16).toString("hex");
    const iterations = 210000;
    const empreinte = pbkdf2Sync(nouveau, sel, iterations, 32, "sha256").toString("hex");
    try {
      await tableAdmin();
      await pool.query(
        `insert into admin_config (id, mdp_pbkdf2, maj_le)
         values (true, $1, now())
         on conflict (id) do update set mdp_pbkdf2 = excluded.mdp_pbkdf2, maj_le = now()`,
        [`${sel}:${empreinte}:${iterations}`]
      );
    } catch {
      return c.json({ erreur: "Enregistrement impossible sur le serveur." }, 500);
    }
    return c.json({ ok: true }, 200, { "Cache-Control": "no-store" });
  })
);

app.get("/admin/souvenirs", async (c) =>
  gardeAdmin(c, async () => {
    const r = await pool.query(
      `select id, auteur, type, legende, moment, statut, categorie,
              to_char(date_prise, 'YYYY-MM-DD') as date_prise,
              cree_le, modere_le,
              (photo_donnees is not null and statut = 'attente') as apercu_attente
         from souvenirs
        order by case statut when 'attente' then 0 else 1 end, cree_le desc`
    );
    return c.json(r.rows.map((s: any) => ({
      id: s.id,
      auteur: s.auteur,
      type: s.type,
      legende: s.legende || "",
      moment: s.moment || "",
      date_prise: s.date_prise || "",
      categorie: s.categorie || "",
      statut: s.statut,
      cree_le: s.cree_le,
      modere_le: s.modere_le,
      apercu: s.apercu_attente ? "/photo/" + s.id : null,
    })));
  })
);

app.post("/admin/souvenirs/:id/publier", async (c) =>
  gardeAdmin(c, async () => {
    const r = await pool.query(
      `update souvenirs set statut = 'publie', modere_le = now()
        where id = $1 and (type = 'texte' or photo_donnees is not null) returning id`,
      [c.req.param("id")]
    );
    if (!r.rows.length) return c.text("Souvenir introuvable (ou déjà lu).", 404);

    /* On prévient les invités abonnés. La publication reste valable
       même si une notification échoue : jamais l'inverse. */
    try {
      const s = await pool.query(`select auteur, legende from souvenirs where id = $1`, [c.req.param("id")]);
      const auteur = s.rows[0]?.auteur ? String(s.rows[0].auteur) : "vos proches";
      const legende = s.rows[0]?.legende ? String(s.rows[0].legende) : "Venez le voir sur l'album.";
      await prevenirAbonnes(
        "Un nouveau souvenir de " + auteur,
        legende.slice(0, 140),
        "#souvenirs"
      );
    } catch {
      /* une notification rate : le souvenir est déjà publié */
    }
    return c.json({ ok: true, statut: "publie" });
  })
);

/* ============ POST /admin/notifier — un mot à tous les abonnés ============
   Utilisé depuis l'administration pour envoyer un rappel
   (« demain la bénédiction à 12 h ») à tous les téléphones abonnés. */
app.post("/admin/notifier", async (c) =>
  gardeAdmin(c, async () => {
    let entree: any;
    try { entree = await c.req.json(); }
    catch { return c.json({ erreur: "Données illisibles." }, 400); }

    const titre = String(entree?.titre || "").trim().slice(0, 80);
    const message = String(entree?.message || "").trim().slice(0, 200);
    const url = String(entree?.url || "#souvenirs").slice(0, 200);
    if (!titre || !message) {
      return c.json({ erreur: "Titre et message sont obligatoires." }, 400);
    }
    try {
      const resultat = await prevenirAbonnes(titre, message, url);
      return c.json({ ok: true, ...resultat }, 200, { "Cache-Control": "no-store" });
    } catch (e: any) {
      return c.json({ erreur: "Envoi impossible : " + (e?.message || "erreur serveur") }, 500);
    }
  })
);

app.post("/admin/souvenirs/:id/refuser", async (c) =>
  gardeAdmin(c, async () => {
    await pool.query(`delete from souvenirs where id = $1`, [c.req.param("id")]);
    return c.json({ ok: true, statut: "refuse" });
  })
);

/* ============ Historique privé et enfants des mariés ============ */
app.get("/admin/confirmations", async (c) =>
  gardeAdmin(c, async () => {
    const [reponses, enfants] = await Promise.all([
      pool.query(
        `select id, nom, telephone, cote, presence, adultes, enfants, cree_le
           from confirmations_presence order by cree_le desc`
      ),
      pool.query(`select id, nom, cote, age, cree_le from enfants_maries order by cote, cree_le`),
    ]);
    return c.json({ reponses: reponses.rows, enfants_maries: enfants.rows }, 200, { "Cache-Control": "no-store" });
  })
);

app.delete("/admin/confirmations/:id", async (c) =>
  gardeAdmin(c, async () => {
    const id = c.req.param("id");
    if (!uuidValide(id)) return c.json({ erreur: "Identifiant invalide." }, 400);
    const r = await pool.query(`delete from confirmations_presence where id = $1 returning id`, [id]);
    if (!r.rows.length) return c.json({ erreur: "Réponse introuvable." }, 404);
    return c.json({ ok: true });
  })
);

app.post("/admin/enfants-maries", async (c) =>
  gardeAdmin(c, async () => {
    let entree: any;
    try { entree = await c.req.json(); }
    catch { return c.json({ erreur: "Données illisibles." }, 400); }
    const nom = String(entree?.nom || "").trim().slice(0, 60);
    const cote = String(entree?.cote || "");
    const age = entree?.age === null || entree?.age === "" || entree?.age === undefined ? null : Number(entree.age);
    if (!nom) return c.json({ erreur: "Indiquez le prénom de l'enfant." }, 400);
    if (cote !== "josiane" && cote !== "armand") return c.json({ erreur: "Choisissez Josiane ou Armand." }, 400);
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 30)) return c.json({ erreur: "Âge invalide." }, 400);
    const r = await pool.query(
      `insert into enfants_maries (nom, cote, age) values ($1, $2, $3) returning id, nom, cote, age, cree_le`,
      [nom, cote, age]
    );
    return c.json({ ok: true, enfant: r.rows[0] }, 201);
  })
);

app.delete("/admin/enfants-maries/:id", async (c) =>
  gardeAdmin(c, async () => {
    const id = c.req.param("id");
    if (!uuidValide(id)) return c.json({ erreur: "Identifiant invalide." }, 400);
    const r = await pool.query(`delete from enfants_maries where id = $1 returning id`, [id]);
    if (!r.rows.length) return c.json({ erreur: "Enfant introuvable." }, 404);
    return c.json({ ok: true });
  })
);

/* ============ Contenu éditorial en ligne ============ */
app.get("/contenu", async (c) => {
  const r = await pool.query(`select payload from site_content where singleton = true`);
  if (!r.rows.length) return c.json(null);
  const publicPayload = { ...r.rows[0].payload };
  // La liste d'invités ne sort jamais de la route protégée.
  delete publicPayload.invites;
  return c.json(publicPayload, 200, { "Cache-Control": "no-store" });
});

app.get("/admin/contenu", async (c) =>
  gardeAdmin(c, async () => {
    const r = await pool.query(`select payload, updated_at from site_content where singleton = true`);
    return c.json(r.rows[0] || { payload: null, updated_at: null });
  })
);

app.put("/admin/contenu", async (c) =>
  gardeAdmin(c, async () => {
    const taille = Number(c.req.raw.headers.get("content-length") || "0");
    if (taille > MAX_CONTENU) return c.json({ erreur: "Le contenu dépasse la taille autorisée." }, 413);

    let entree: any;
    try {
      entree = await c.req.json();
    } catch {
      return c.json({ erreur: "Données illisibles." }, 400);
    }
    const payload = entree && entree.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return c.json({ erreur: "Configuration du site invalide." }, 400);
    }
    // La liste d'invités reste privée (localStorage) : jamais enregistrée ici.
    delete payload.invites;
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_CONTENU) {
      return c.json({ erreur: "Le contenu dépasse la taille autorisée." }, 413);
    }
    const vusMedias = new Set<string>();
    collecterMediaIds(payload, vusMedias);
    const assets: string[] = Array.from(vusMedias);
    if (assets.length > 500) return c.json({ erreur: "Trop de photos dans la configuration." }, 400);
    payload.assets = assets;

    const actuel = await pool.query(`select payload from site_content where singleton = true`);
    const anciens: string[] = Array.isArray(actuel.rows[0]?.payload?.assets)
      ? actuel.rows[0].payload.assets.filter((id: any) => typeof id === "string" && uuidValide(id))
      : [];

    await pool.query(
      `insert into site_content (singleton, payload, updated_at)
       values (true, $1::jsonb, now())
       on conflict (singleton) do update set payload = excluded.payload, updated_at = now()`,
      [JSON.stringify(payload)]
    );

    const supprimes = anciens.filter((id) => !assets.includes(id));
    if (supprimes.length) {
      await pool.query(`delete from site_assets where id = any($1::uuid[])`, [supprimes]);
    }
    return c.json({ ok: true, updated_at: new Date().toISOString(), photos_supprimees: supprimes.length });
  })
);

/* ============ Photos ajoutées dans l'administration ============ */
app.post("/admin/media", async (c) =>
  gardeAdmin(c, async () => {
    let formulaire: Record<string, any>;
    try {
      formulaire = await c.req.parseBody();
    } catch {
      return c.json({ erreur: "Fichier illisible." }, 400);
    }
    const fichier = formulaire.fichier;
    if (!fichier || typeof fichier !== "object" || !("arrayBuffer" in fichier)) {
      return c.json({ erreur: "Choisissez une image à envoyer." }, 400);
    }
    const mime = String((fichier as any).type || "").toLowerCase();
    if (!MEDIA_MIME_OK.has(mime)) return c.json({ erreur: "Format accepté : JPEG, PNG ou WebP." }, 415);
    const donnees = Buffer.from(await (fichier as any).arrayBuffer());
    if (!donnees.length) return c.json({ erreur: "Le fichier est vide." }, 400);
    if (donnees.length > MAX_MEDIA) return c.json({ erreur: "Image trop volumineuse (8 Mo maximum)." }, 413);
    const nom = String(formulaire.nom || "photo.jpg").replace(/[^a-z0-9._-]/gi, "_").slice(0, 120) || "photo.jpg";
    const r = await pool.query(
      `insert into site_assets (file_name, mime_type, file_data) values ($1, $2, $3) returning id`,
      [nom, mime, donnees]
    );
    return c.json({ ok: true, id: r.rows[0].id }, 201);
  })
);

app.get("/media/:id", async (c) => {
  const id = c.req.param("id");
  if (!uuidValide(id)) return c.text("Identifiant invalide.", 400);
  const r = await pool.query(`select mime_type, file_data from site_assets where id = $1`, [id]);
  if (!r.rows.length) return c.text("Photo introuvable.", 404);
  return c.body(new Uint8Array(r.rows[0].file_data), 200, {
    ...cors(),
    "Content-Type": r.rows[0].mime_type,
    "Cache-Control": "public, max-age=3600, immutable",
    "X-Content-Type-Options": "nosniff",
  });
});

/* ============ J'AIME — un compteur anonyme par cible ============
   Deux colonnes, pas de compte ni d'appareil : la table ne garde
   que « combien de fois » une photo ou un message a été aimé. */
let tableJaimesPromesse: Promise<void> | null = null;
function tableJaimes(): Promise<void> {
  if (!tableJaimesPromesse) {
    tableJaimesPromesse = pool
      .query(
        `create table if not exists jaimes (
           cible text primary key,
           total integer not null default 0,
           maj_le timestamptz not null default now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableJaimesPromesse = null; throw e; });
  }
  return tableJaimesPromesse;
}

/* « photo:images/galerie/studio-01.webp » ou « souvenir:<uuid> » */
const CIBLE_VALIDE = /^[a-z0-9][a-z0-9:./_-]{0,119}$/i;

/* 60 gestes par minute et par adresse : un clic ne devient pas une crue. */
const gestesJaimes = new Map<string, { n: number; debut: number }>();
function limiteJaimes(cle: string): boolean {
  const maintenant = Date.now();
  if (gestesJaimes.size > 4000) {
    for (const [k, v] of gestesJaimes) if (maintenant - v.debut > 60000) gestesJaimes.delete(k);
  }
  const t = gestesJaimes.get(cle);
  if (!t || maintenant - t.debut > 60000) {
    gestesJaimes.set(cle, { n: 1, debut: maintenant });
    return true;
  }
  t.n += 1;
  return t.n <= 60;
}

app.get("/jaimes", async (c) => {
  await tableJaimes();
  const r = await pool.query(`select cible, total from jaimes`);
  const compteurs: Record<string, number> = {};
  for (const ligne of r.rows) compteurs[ligne.cible] = Number(ligne.total) || 0;
  return c.json(compteurs, 200, { "Cache-Control": "public, max-age=30" });
});

app.post("/jaimes", async (c) => {
  await tableJaimes();
  if (!limiteJaimes(ipDe(c))) {
    return c.json({ erreur: "Trop de gestes d'affilée — réessayez dans une minute." }, 429);
  }
  let entree: any;
  try { entree = await c.req.json(); }
  catch { return c.json({ erreur: "Données illisibles." }, 400); }

  const cible = String(entree?.cible || "");
  if (!CIBLE_VALIDE.test(cible)) return c.json({ erreur: "Cible invalide." }, 400);
  const retirer = entree?.action === "retirer";

  if (retirer) {
    const r = await pool.query(
      `update jaimes set total = greatest(total - 1, 0), maj_le = now()
        where cible = $1 returning total`,
      [cible]
    );
    const total = r.rows.length ? Number(r.rows[0].total) : 0;
    /* retombé à zéro : la ligne disparaît (rien ne subsiste de
       ce que plus personne n'a aimé) */
    if (r.rows.length && total === 0) {
      await pool.query(`delete from jaimes where cible = $1 and total = 0`, [cible]);
    }
    return c.json({ ok: true, cible, total },
      200, { "Cache-Control": "no-store" });
  }

  const r = await pool.query(
    `insert into jaimes (cible, total) values ($1, 1)
     on conflict (cible) do update set total = jaimes.total + 1, maj_le = now()
     returning total`,
    [cible]
  );
  return c.json({ ok: true, cible, total: Number(r.rows[0].total) },
    200, { "Cache-Control": "no-store" });
});

/* ============ NOTIFICATIONS (Web Push) ============
   L'invité s'abonne une fois depuis son téléphone ; ensuite les
   mariés publient un souvenir et le téléphone sonne, même si le
   site n'est pas ouvert. Les clés VAPID vivent dans l'environnement
   de la fonction (déployées depuis .env, jamais publiées). */
const VAPID_CLE_PUBLIQUE = process.env.VAPID_PUBLIC_KEY || "";
const VAPID_CLE_PRIVEE = process.env.VAPID_PRIVATE_KEY || "";
const VAPID_SUJET = process.env.VAPID_SUBJECT || "mailto:josiane.armand.album@gmail.com";
let pushPret = false;
if (VAPID_CLE_PUBLIQUE && VAPID_CLE_PRIVEE) {
  try {
    webpush.setVapidDetails(VAPID_SUJET, VAPID_CLE_PUBLIQUE, VAPID_CLE_PRIVEE);
    pushPret = true;
  } catch {
    pushPret = false;
  }
}

let tablePushPromesse: Promise<void> | null = null;
function tablePush(): Promise<void> {
  if (!tablePushPromesse) {
    tablePushPromesse = pool
      .query(
        `create table if not exists push_abonnements (
           endpoint text primary key,
           cle_p256dh text not null,
           cle_auth text not null,
           appareil text,
           cree_le timestamptz not null default now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tablePushPromesse = null; throw e; });
  }
  return tablePushPromesse;
}

const abonnesIps = new Map<string, { n: number; debut: number }>();
function limiteAbonnement(cle: string): boolean {
  const maintenant = Date.now();
  const t = abonnesIps.get(cle);
  if (!t || maintenant - t.debut > 60000) {
    abonnesIps.set(cle, { n: 1, debut: maintenant });
    return true;
  }
  t.n += 1;
  return t.n <= 20;
}

app.get("/notifications/cle", (c) =>
  c.json({ cle: pushPret ? VAPID_CLE_PUBLIQUE : null, actif: pushPret },
    200, { "Cache-Control": "public, max-age=3600" })
);

app.post("/notifications/abonnement", async (c) => {
  await tablePush();
  if (!limiteAbonnement(ipDe(c))) {
    return c.json({ erreur: "Trop de demandes d'abonnement — réessayez dans une minute." }, 429);
  }
  let entree: any;
  try { entree = await c.req.json(); }
  catch { return c.json({ erreur: "Données illisibles." }, 400); }

  const endpoint = String(entree?.endpoint || "");
  const p256dh = String(entree?.keys?.p256dh || "");
  const auth = String(entree?.keys?.auth || "");
  const retirer = entree?.retirer === true;

  if (!/^https:\/\//.test(endpoint) || endpoint.length > 512) {
    return c.json({ erreur: "Abonnement invalide." }, 400);
  }
  if (retirer) {
    await pool.query(`delete from push_abonnements where endpoint = $1`, [endpoint]);
    return c.json({ ok: true, abonne: false });
  }
  if (!pushPret) return c.json({ erreur: "Les notifications ne sont pas encore configurées." }, 503);
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,100}$/.test(auth)) {
    return c.json({ erreur: "Abonnement invalide." }, 400);
  }
  const appareil = String(entree?.appareil || "").slice(0, 80);
  await pool.query(
    `insert into push_abonnements (endpoint, cle_p256dh, cle_auth, appareil)
     values ($1, $2, $3, $4)
     on conflict (endpoint) do update
       set cle_p256dh = excluded.cle_p256dh,
           cle_auth = excluded.cle_auth,
           appareil = excluded.appareil`,
    [endpoint, p256dh, auth, appareil]
  );
  return c.json({ ok: true, abonne: true }, 201, { "Cache-Control": "no-store" });
});

/* Envoie la même notification à tous les abonnés. Les abonnements
   morts (404/410) sont retirés de la base au passage. */
async function prevenirAbonnes(titre: string, message: string, url: string) {
  if (!pushPret) return { envoyes: 0, erreurs: 0, total: 0, saute: "notifications non configurées" };
  await tablePush();
  const r = await pool.query(`select endpoint, cle_p256dh, cle_auth from push_abonnements`);
  const payload = JSON.stringify({ titre, message, url });
  let envoyes = 0;
  let erreurs = 0;
  const morts: string[] = [];

  await Promise.all(
    r.rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.cle_p256dh, auth: row.cle_auth } },
          payload
        );
        envoyes += 1;
      } catch (e: any) {
        erreurs += 1;
        const statut = e?.statusCode;
        if (statut === 404 || statut === 410 || statut === 400) morts.push(row.endpoint);
      }
    })
  );

  if (morts.length) {
    await pool.query(`delete from push_abonnements where endpoint = any($1::text[])`, [morts]);
  }
  return { envoyes, erreurs, total: r.rows.length };
}

/* ============ Santé ============ */
app.get("/", (c) => c.text("API des souvenirs — Bosseno Josiane & Olakiba Armand ♥"));

/* ============ GET /health — contrôle de vie (sonde, uptime) ============
   Répond sans base ni secret : un 200 JSON suffit à dire « je vis ». */
app.get("/health", (c) =>
  c.json(
    { ok: true, service: "souvenirs", reponse: new Date().toISOString() },
    200,
    { "Cache-Control": "no-store" }
  )
);

export default app;
