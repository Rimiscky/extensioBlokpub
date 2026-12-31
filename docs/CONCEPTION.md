# Bloqueur de redirections — plan de conception

Usage strictement personnel (ordinateurs de Rimiscky, peut-être la famille plus tard). Jamais publié sur une boutique : l'extension s'installe à la main (« mode développeur »).

## Ce que fait l'extension

1. **Bloque les nouveaux onglets non voulus.** Quand un clic sur une page (bouton pause d'une vidéo, bouton « suivant », n'importe où) ouvre un onglet vers un **autre site**, l'onglet est fermé tout de suite, sauf si tu as cliqué sur un vrai lien qui mène à ce site.
2. **Bloque les redirections de la page.** Si la page où tu es se fait emmener vers un autre site juste après un clic, sans que tu aies cliqué sur un lien vers ce site, l'extension la ramène en arrière.
3. **Bloque les sites publicitaires connus.** Une liste de dizaines de milliers de sites de pub et de sites dangereux, tenue à jour par des bénévoles, est téléchargée automatiquement. Si une page essaie d'ouvrir un de ces sites, c'est bloqué même si les règles 1 et 2 l'auraient laissé passer.
4. **Compteur sur l'icône.** Un petit chiffre sur l'icône de l'extension montre combien de choses ont été bloquées sur l'onglet en cours.
5. **Liste et « ouvrir quand même ».** En cliquant sur l'icône, tu vois ce qui a été bloqué et tu peux rouvrir un élément bloqué par erreur en un clic.
6. **« Autoriser ce site ».** Un bouton dans la même fenêtre pour faire confiance au site en cours (paiement, connexion Google, banque). L'extension ne bloque plus rien sur ce site. On peut retirer l'autorisation au même endroit.
7. **Interrupteur général** pour tout couper d'un clic si un site ne marche plus.

Rien n'est envoyé nulle part : pas de compte, pas de statistiques, tout reste sur l'ordinateur. Seul échange réseau : le téléchargement des listes.

## Navigateurs

| Navigateur | Comment | Quand |
|---|---|---|
| Brave, Chrome, Edge, Perplexity (Comet) | Une seule extension, format actuel « Manifest V3 » | Étape 1 |
| Safari (Mac) | La même extension convertie avec Xcode sur le Mac | Étape 2 |

Les quatre premiers sont tous construits sur Chromium, donc le même dossier s'installe partout.

## Mise à jour des listes (rien à faire de ton côté)

- **HaGeZi « Pop-Up Ads »** : environ 70 000 domaines spécialisés dans les pop-ups et redirections publicitaires. C'est exactement ton problème.
- **HaGeZi « Threat Intelligence Feeds » (version mini)** : environ 170 000 domaines d'arnaques, faux téléchargements, logiciels malveillants. Ce sont les « sites bizarres ».

Ces deux listes sont mises à jour plusieurs fois par jour par leur auteur. L'extension les retélécharge **une fois par jour** en arrière-plan. Si le téléchargement échoue (pas d'internet), elle garde la dernière version. Une copie de départ est livrée avec l'extension pour qu'elle protège dès l'installation.

Ces listes servent uniquement à bloquer **l'ouverture d'une page entière** (nouvel onglet ou redirection). Elles ne bloquent pas les pubs à l'intérieur des pages : ce n'est pas le but, et Brave le fait déjà.

## Choix techniques (pour mémoire)

- Un petit script injecté dans chaque page remplace `window.open` et surveille les clics, pour savoir si un nouvel onglet vient d'un vrai lien ou d'un script caché.
- Le cœur de l'extension (service worker) surveille les nouveaux onglets ouverts par une page (`webNavigation.onCreatedNavigationTarget`) et les ferme s'ils partent vers un autre site sans vrai lien.
- Les listes passent par `declarativeNetRequest` (le système de blocage officiel de Chrome), regroupées en quelques règles pour rester sous les limites.
- « Même site » = même domaine principal (`video.exemple.com` et `www.exemple.com` sont le même site).
- Langue de l'interface : français.

## Ajouts de la version 1.1

- **Journal de ce qui passe** (`webNavigation` + `webRequest`, `storage.local`) : départ, étapes, arrivée et raison. 7 jours, 200 entrées, sans paramètres d'adresse ni navigation privée.
- **Jugement à l'arrivée** : un onglet ouvert sans vrai lien vers une page du même site, qui file ensuite ailleurs, est fermé.
- **Jugement au départ** : une redirection déclenchée par un clic est annulée même si le serveur met longtemps à répondre.
- **Lien qui change d'adresse pendant le clic** : il ne compte plus comme un vrai lien.
- **Régie Adcash** : les pages d'arrivée sont reconnues à l'identifiant de clic dans l'adresse, pas au nom du site, qui change tout le temps.
- La version Safari n'a pas encore ces ajouts.

## Limites honnêtes

- Aucun bloqueur n'arrête 100 % des pubs : certains sites changent de méthode souvent. Le compteur et le bouton « ouvrir quand même » sont là pour corriger les rares erreurs.
- La règle 2 (ramener la page en arrière) est la plus délicate : certains sites légitimes redirigent après un clic (connexion, paiement). C'est à ça que sert « Autoriser ce site ».
- Installée à la main, l'extension ne se met pas à jour toute seule. Les **listes** se mettent à jour seules ; le **code** de l'extension, seulement si on le change ensemble (il suffira alors de remplacer le dossier).
- Safari demande un Mac avec Xcode (gratuit) et, sans compte développeur payant, il faudra réautoriser l'extension de temps en temps dans Safari.

## Installation (résumé, détaillé à la livraison)

1. Télécharger le dossier de l'extension.
2. Ouvrir la page des extensions du navigateur (`brave://extensions`, `chrome://extensions`, `edge://extensions`, et l'équivalent dans Comet).
3. Activer « Mode développeur ».
4. Cliquer « Charger l'extension non empaquetée » et choisir le dossier.
