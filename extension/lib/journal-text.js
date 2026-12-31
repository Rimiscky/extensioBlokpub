// Textes du journal, partagés par la fenêtre de l'icône et la page du journal.
export const KIND = { tab: 'Nouvel onglet', redirect: 'La page a changé de site' };
export const REASON = {
  link: 'lien cliqué par toi',
  redirected: 'parti d’une adresse acceptée, puis redirigé ailleurs',
  'no-click': 'pas juste après un clic',
  'other-link': 'juste après un clic sur un lien vers un autre site',
  form: 'envoi d’un formulaire',
  'allowed-site': 'site que tu as autorisé',
  'opened-anyway': 'site que tu as choisi d’ouvrir quand même',
  disabled: 'extension désactivée',
  unknown: 'raison inconnue',
};
export const hostOf = (url) => { try { return new URL(url).hostname; } catch { return url; } };
