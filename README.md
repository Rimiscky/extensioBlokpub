# Stop Redirections

Extension personnelle qui empêche les sites (streaming, etc.) d'ouvrir des onglets publicitaires ou de te rediriger vers des sites louches quand tu cliques.

Marche sur **Brave, Chrome, Microsoft Edge et Perplexity Comet**, et sur **Safari pour iPhone et iPad** (voir [safari/INSTALLER-IPHONE-IPAD.md](safari/INSTALLER-IPHONE-IPAD.md)).
Le plan complet est dans [docs/CONCEPTION.md](docs/CONCEPTION.md).

## Installer (5 minutes, une seule fois par navigateur)

1. Télécharge et **décompresse** `stop-redirections.zip`. Range le dossier `stop-redirections` quelque part où il restera (par exemple dans *Documents*). **Ne le supprime pas** : le navigateur le lit à chaque démarrage.
2. Ouvre la page des extensions en tapant dans la barre d'adresse :
   - Brave : `brave://extensions`
   - Chrome : `chrome://extensions`
   - Edge : `edge://extensions`
   - Perplexity Comet : `comet://extensions` (ou Menu › Extensions › Gérer les extensions)
3. Active **« Mode développeur »** (interrupteur en haut à droite ; dans Edge, il est en bas à gauche).
4. Clique **« Charger l'extension non empaquetée »** et choisis le dossier `stop-redirections` (celui qui contient `manifest.json`).
5. Clique l'icône puzzle 🧩 de la barre d'outils, puis l'épingle 📌 à côté de **Stop Redirections** pour garder l'icône visible.

C'est tout. Les listes de sites dangereux se mettent à jour toutes seules chaque jour.

## Utiliser

- Le **chiffre rouge** sur l'icône = ce qui a été bloqué sur l'onglet en cours.
- Clique l'icône pour voir la liste. **« Ouvrir »** rouvre un élément bloqué par erreur.
- **« Autoriser ce site »** : pour un site de confiance (paiement, banque, connexion Google) où quelque chose ne s'ouvre plus. Plus rien n'y est bloqué.
- L'**interrupteur** en haut coupe l'extension partout.
- **« Voir tout et copier la liste »** : ce que l'extension a laissé passer vers un autre site, avec toutes les étapes traversées. Retire les lignes que tu ne veux pas partager, puis « Copier la liste ». Ce journal reste sur l'ordinateur 7 jours, sans les paramètres des adresses, et ignore la navigation privée.
- Si une page affiche **« Page bloquée »**, c'est un site connu pour les pubs forcées ou les arnaques. « Revenir en arrière » ou « Ouvrir quand même ».

## Mettre à jour l'extension elle-même

Remplace le contenu du dossier par la nouvelle version, puis sur la page des extensions clique la flèche ↻ de Stop Redirections.

## Pour les curieux

- `extension/` : le code de l'extension.
- `tests/` : test automatique dans Chromium (`node tests/test.mjs`, avec un serveur `python3 -m http.server 8099` lancé dans `tests/site`) et `node --test tests/journal.test.mjs` (journal et redirections en chaîne, serveur intégré).
- Listes utilisées : [HaGeZi Pop-Up Ads et Threat Intelligence Feeds (mini)](https://github.com/hagezi/dns-blocklists).
