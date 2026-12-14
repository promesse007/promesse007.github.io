-- ============================================================
-- 004 — Étape 11 : le robot des invités + compteur de visites
--
-- 1) souvenirs.categorie : rangement PROPOSÉ par le robot de
--    visages, analysé sur le téléphone de l'invité (aucune image
--    envoyée pour l'analyse). La valeur est limitée à un
--    identifiant de catégorie connu côté serveur (voir CATS_OK
--    dans api/souvenirs.ts). Elle sert d'aide à la modération :
--    elle ne déplace pas le souvenir, qui reste dans « Souvenirs ».
--
-- 2) compteur_visites : nombre total de visites du site.
--    Volontairement anonyme — ni adresse IP, ni nom, ni
--    identifiant d'appareil. Une seule ligne, incrémentée par
--    POST /visites, lue par GET /admin/visites (jeton d'admin).
-- ============================================================

alter table souvenirs add column if not exists categorie text;

create table if not exists compteur_visites (
  id boolean primary key default true,
  total bigint not null default 0,
  dernier_le timestamptz not null default now()
);
