# Installer Stop Redirections sur iPhone et iPad (Safari)

Usage personnel, sans App Store. Il faut le Mac, Xcode (déjà installé) et un câble pour l'iPhone ou l'iPad.
Compte environ 15 minutes la première fois.

## Une seule fois sur le Mac : connecter ton compte Apple à Xcode

1. Ouvre **Xcode**.
2. Menu **Xcode › Réglages…** (ou `Cmd` + `,`), onglet **Comptes** (Accounts).
3. Clique **+** en bas à gauche, choisis **Apple ID**, connecte-toi avec ton compte Apple habituel.

Un compte gratuit suffit. Avec un compte gratuit, l'app doit être réinstallée tous les **7 jours** (voir plus bas). Avec le compte développeur payant (99 €/an), elle tient un an.

## Une seule fois sur l'iPhone (puis sur l'iPad)

1. Branche l'iPhone au Mac avec le câble et déverrouille-le. S'il demande **« Faire confiance à cet ordinateur ? »**, réponds **Se fier** et tape ton code.
2. Active le **Mode développeur** : **Réglages › Confidentialité et sécurité › Mode développeur** (tout en bas), active-le, laisse l'iPhone redémarrer, puis confirme **Activer**.
   Si la ligne « Mode développeur » n'apparaît pas, fais d'abord une fois l'étape « Installer l'app » ci-dessous : elle apparaîtra ensuite.

## Installer l'app

1. Dans le Finder, ouvre le dossier `safari/Stop Redirections` et double-clique **`Stop Redirections.xcodeproj`**. Xcode s'ouvre.
2. Dans la colonne de gauche, clique tout en haut sur **Stop Redirections** (l'icône bleue).
3. Au milieu, sous **TARGETS**, clique **Stop Redirections**, puis l'onglet **Signing & Capabilities**.
   - Coche **Automatically manage signing** si ce n'est pas coché.
   - Dans **Team**, choisis ton nom suivi de **(Personal Team)**.
4. Refais exactement la même chose pour la deuxième cible, **Stop Redirections Extension**.
5. Tout en haut de la fenêtre, au centre, clique sur le nom de l'appareil et choisis **ton iPhone** dans la liste.
6. Clique le bouton **▶** (en haut à gauche). La première fois, ça prend une minute.
7. La première fois seulement, l'iPhone refuse d'ouvrir l'app (« Développeur non fiable »). Sur l'iPhone : **Réglages › Général › VPN et gestion de l'appareil**, touche ton adresse Apple sous « App de développeur », puis **Faire confiance**. Reclique ensuite **▶** dans Xcode.

Si Xcode affiche une erreur rouge disant que l'identifiant `com.rimiscky.StopRedirections` n'est pas disponible : dans **Signing & Capabilities**, remplace-le par exemple par `com.tonprenom.StopRedirections` pour la première cible, et `com.tonprenom.StopRedirections.Extension` pour la deuxième (la deuxième doit commencer par la première).

## Activer l'extension dans Safari

1. Sur l'iPhone : **Réglages › Apps › Safari › Extensions › Stop Redirections**.
2. Active **Autoriser l'extension**.
3. Touche **Tous les sites web** et choisis **Autoriser**.
4. (Facultatif) Active **Autoriser en navigation privée**.

C'est prêt. Tu peux fermer l'app Stop Redirections : elle ne sert qu'à installer l'extension.

## L'utiliser

- Dans Safari, touche l'icône à **gauche de l'adresse** (les petites lignes), puis **Stop Redirections** : tu vois ce qui a été bloqué sur l'onglet, avec **Ouvrir** pour rouvrir un élément bloqué par erreur, **Autoriser ce site** et l'interrupteur général.
- Un **chiffre rouge** à côté de « Stop Redirections » dans ce menu indique ce qui a été bloqué.
- Quand un site de la liste noire est bloqué, Safari affiche son propre message : **« L'URL a été bloquée par un bloqueur de contenu »**. C'est normal. Pour l'ouvrir quand même : menu Stop Redirections › **Ouvrir**.

## Sur l'iPad

Même chose : branche l'iPad, fais l'étape « Mode développeur », choisis l'iPad à l'étape 5, clique **▶**, puis active l'extension dans ses Réglages.

## Tous les 7 jours (compte gratuit)

Avec un compte Apple gratuit, l'app cesse de s'ouvrir au bout de 7 jours et l'extension s'arrête. Pour la relancer : branche l'appareil, ouvre le projet dans Xcode, choisis l'appareil et clique **▶**. Tes réglages (sites autorisés) sont gardés.

## Différences avec la version Chrome / Brave / Edge

- Pas de page « Page bloquée » avec « Ouvrir quand même » : Safari sur iPhone n'accepte que le blocage simple. On passe donc par le menu de l'extension pour rouvrir.
- Safari limite la taille de la liste noire. L'extension en charge le maximum accepté (environ 80 000 à 100 000 sites : **tous** les sites de pop-ups publicitaires en priorité, puis une partie des sites dangereux).
- Les pop-ups vers un autre site, ouvertes sans vrai clic sur un lien, sont bloquées comme sur ordinateur.
