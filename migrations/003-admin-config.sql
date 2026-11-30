-- ============================================================
-- 003 — Empreinte du mot de passe de l'administration
--
-- L'ancien système publiait l'empreinte PBKDF2 dans acces-config.js
-- (fichier public). La vérification se fait désormais côté serveur :
-- ce tableau garde l'empreinte courante, écrite uniquement par la
-- route POST /admin/mot-de-passe (protégée par le jeton d'admin).
--
-- Format de mdp_pbkdf2 : « sel:empreinte:tours »
-- ============================================================
create table if not exists admin_config (
  id boolean primary key default true,
  mdp_pbkdf2 text not null,
  maj_le timestamptz not null default now()
);
