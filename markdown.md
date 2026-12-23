# Mission : déployer ChessCoach en HTTPS sur ce Mac mini

Tu tournes sur un Mac mini, derrière une Freebox Ultra. Déploie sur cette machine l'application web **ChessCoach** et rends-la accessible sur internet en HTTPS, de façon permanente, en t'intégrant à l'infrastructure déjà en place.

- Dépôt : `https://github.com/MatthieuTURMO/ChessCoach.git`
- Branche : `main`

## Résultat attendu

1. Le site répond en HTTPS sur internet, avec un certificat valide renouvelé automatiquement.
2. Il sert le build de production de la branche `main`.
3. Il revient seul après un redémarrage du Mac.
4. Les services déjà hébergés sur la machine fonctionnent comme avant.

## Ce qu'il faut savoir sur l'application

- **Site 100 % statique** (React, Vite) : ni backend, ni base de données, ni variable d'environnement, ni secret. Il suffit de servir le dossier `dist/`. N'expose jamais `npm run dev` ni `npm run preview` sur internet.
- **Node 24.15 ou plus récent** est nécessaire pour compiler, pas pour servir le site. La version de référence est dans `.node-version`. Sur macOS, cette version doit être active dans le `PATH` : le lanceur `scripts/run.cjs` ne sait retrouver seul une version installée par fnm que sous Windows.
- `npm run build` vérifie les types, copie le moteur Stockfish dans `public/engine/` et compile dans `dist/`.
- **HTTPS est indispensable au fonctionnement** : l'application utilise `crypto.randomUUID()`, que les navigateurs réservent aux contextes sécurisés. En HTTP sur une IP locale, elle plante. Ce n'est pas un bug à corriger.
- **Chemins relatifs** (`base: './'`) : le site fonctionne à la racine d'un domaine, d'un sous-domaine, ou dans un sous-dossier dont l'URL finit par `/`.
- Stockfish tourne dans le navigateur, en WebAssembly et sur un seul thread : les en-têtes COOP/COEP sont inutiles. Le fichier `.wasm` doit être servi en `application/wasm`.
- Le navigateur appelle directement `https://api.chess.com` et, si l'utilisateur l'active, `https://explorer.lichess.org`. Si l'infrastructure impose déjà une CSP, elle doit autoriser ces domaines, les workers et WebAssembly.
- Les parties sont stockées dans le navigateur (IndexedDB), séparément pour chaque adresse. Changer d'URL plus tard fait donc perdre l'accès aux parties enregistrées : choisis une adresse durable.

## Étape 1 : état des lieux, sans rien modifier

Appuie-toi sur le contexte que tu as déjà de cette machine, puis vérifie l'état réel :

- serveur web ou reverse proxy en place, sites servis, emplacement des configurations ;
- processus qui écoutent sur les ports 80 et 443 ;
- mode d'exposition actuel : redirection de ports sur la Freebox, tunnel, autre ;
- domaine, DNS et gestion des certificats ;
- façon dont les services démarrent (launchd, Homebrew, Docker…) ;
- version de Node et gestionnaire de versions ;
- emplacement habituel des projets.

## Étape 2 : choisir l'exposition

**Réutilise ce qui existe.** Si un reverse proxy, un tunnel ou un domaine sert déjà d'autres sites, ajoute ChessCoach à côté, de préférence sur un sous-domaine dédié (par exemple `chess.<domaine>`). N'installe pas un second serveur web en parallèle.

S'il n'y a rien de réutilisable, la solution par défaut est Caddy, qui gère seul les certificats, avec une redirection des ports 80 et 443 de la Freebox vers le Mac. Points à vérifier dans ce cas :

- **IPv4 partagée** : Free peut attribuer une IPv4 partagée entre plusieurs abonnés, avec une plage de ports limitée qui exclut 80 et 443. Il faut alors demander une adresse IPv4 fixe « full stack » dans l'espace abonné, ou passer par un tunnel.
- **Freebox OS** : bail DHCP statique pour le Mac, puis redirections TCP 80 et 443. Vérifie que l'accès distant à Freebox OS n'occupe pas déjà ces ports.
- **IPv6** : ne publie un enregistrement AAAA que si le Mac est réellement joignable en IPv6 depuis l'extérieur.
- **macOS** : le pare-feu doit laisser passer le serveur web, et la mise en veille automatique doit être désactivée.

## Étape 3 : installer et compiler

Clone le dépôt à l'emplacement habituel des projets. S'il y est déjà, vérifie qu'il ne contient pas de modifications locales avant de le mettre à jour. Puis, dans le dépôt :

```bash
git switch main
git pull --ff-only
npm ci
npm test
npm run build
```

Si les tests ou la compilation échouent, arrête-toi et montre l'erreur. Ne modifie pas le code de l'application et ne pousse rien sur GitHub : chaque push sur `main` déclenche aussi un déploiement GitHub Pages.

## Étape 4 : servir le site

- Sers uniquement le contenu de `dist/`, jamais la racine du dépôt. Une copie dans un dossier dédié évite que le site soit cassé pendant une recompilation.
- Redirige HTTP vers HTTPS.
- Cache : longue durée pour `assets/` (noms de fichiers avec empreinte), `Cache-Control: no-cache` pour le reste, dont `index.html`.
- Sauvegarde toute configuration existante avant de la modifier, valide la nouvelle, puis recharge le service sans l'arrêter si c'est possible.
- Assure le démarrage automatique au boot, même sans ouverture de session, avec le mécanisme déjà utilisé sur la machine. Si FileVault est activé, signale-le : le Mac attend alors un déverrouillage après un redémarrage.

## Étape 5 : vérifier

- `curl -I` sur l'URL publique : code 200 et certificat valide ; en HTTP : redirection vers HTTPS.
- `engine/stockfish-19-lite-single.wasm` répond 200 avec le type `application/wasm`.
- `.git/config` et `package.json` ne sont pas accessibles depuis l'URL publique.
- Dans un navigateur, si tu en as un à disposition : la page s'affiche sans erreur dans la console, une partie démarre et Stockfish répond à un coup. Sinon, demande-moi de le faire.
- Accès **depuis l'extérieur du réseau local**. Un test depuis le Mac ne prouve pas que le site est joignable d'internet : si tu n'as pas de moyen de tester de l'extérieur, demande-moi d'ouvrir l'URL sur mon téléphone en 4G/5G, Wi-Fi coupé.
- Les autres sites et services de la machine répondent toujours.
- Le service est bien enregistré pour démarrer au boot. Ne redémarre pas le Mac sans mon accord.

## Quand me demander

Avance seul sur tout ce qui est réversible et propre à ChessCoach. Demande-moi avant de :

- choisir le nom de domaine ou le sous-domaine, si l'existant ne permet pas de trancher ;
- modifier la Freebox ou les DNS, ou souscrire un service. Si tu n'y as pas accès, donne-moi les valeurs exactes à saisir et l'endroit où le faire ;
- arrêter, remplacer ou reconfigurer un service existant ;
- redémarrer le Mac.

Ne me demande jamais de coller un mot de passe ou un jeton dans la conversation, et n'en écris aucun dans le dépôt.

## Compte rendu final

Termine par un message court avec :

- l'URL publique ;
- ce qui a été installé ou modifié, avec les chemins, et comment revenir en arrière ;
- les commandes pour mettre à jour le site après un changement sur `main` ;
- ce qui n'a pas pu être vérifié ou qu'il me reste à faire.
