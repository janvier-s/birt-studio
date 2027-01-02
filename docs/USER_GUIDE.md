# Guide utilisateur BIRT Studio : passer d'Eclipse BIRT à BIRT Studio

Si vous travaillez depuis des années sur des fichiers `.rptdesign` dans **Eclipse BIRT Report Designer**, vous allez vite retrouver vos repères dans BIRT Studio. L'outil repose sur le **véritable moteur Eclipse BIRT 4.26** (`IDesignEngine`, `rom.def` et `IReportEngine`), mais dans une interface web locale beaucoup plus rapide et moderne.

Plus besoin d'attendre le démarrage d'Eclipse, de parcourir quinze onglets de propriétés, de deviner quel `Cell` ou `Row` anonyme vous venez de sélectionner, ou de modifier du XML à l'aveugle en espérant que le rapport continue de s'ouvrir.

---

## 1. Eclipse BIRT vs BIRT Studio en un coup d'œil

| Ce que vous voulez faire | Dans Eclipse BIRT | Dans BIRT Studio |
|---|---|---|
| **Ouvrir et inspecter un rapport** | Lancer Eclipse, charger le workspace, changer de perspective | Interface locale instantanée, ouverture directe de tout `.rptdesign`, `.rpttemplate` ou `.rptlibrary`, avec historique des fichiers **Récents** |
| **Identifier les lignes, cellules et colonnes** | Tous les `Row`, `Cell` et `Column` sont anonymes (`Row`, `Cell`, `Cell`...) | **Renommez n'importe quel élément** (`F2` ou double-clic), y compris les lignes, cellules, colonnes et groupes, ou tapez **`/renommer`** dans le Chat IA pour tout nommer en un clic |
| **Modifier un libellé ou un texte** | Sélectionner l'élément → Property Editor → General → Text | **Double-cliquez directement sur le canevas visuel** et tapez (`Entrée` pour valider, `Échap` pour annuler) |
| **Déplacer ou réorganiser des éléments** | Manipulation peu pratique dans l'Outline ou couper-coller dans le XML | **Glisser-déposer** dans la **Structure du corps** ou directement sur le **Canevas visuel**, entre cellules, corps du rapport et pages maîtres |
| **Modifier une table ou une grille** | Sous-menus clic droit enfouis dans la vue Layout | Clic droit sur n'importe quelle cellule ou table, ou barre d'outils contextuelle (`+Ligne en-tête/détail/pied`, `+Col`, `Fusionner →`, `Fusionner ↓`, `Scinder`), plus poignées de redimensionnement pour la largeur des colonnes et la hauteur des lignes |
| **En-tête et pied de page maître** | Basculer sur l'onglet Master Page, créer manuellement un Grid dès qu'il y a plus d'un élément | Édition directe de l'en-tête et du pied de page **sur le canevas principal** (`+Label`, `+N° Page`). Si l'emplacement unique de BIRT est déjà occupé, BIRT Studio encapsule automatiquement les éléments dans une grille 1×2 |
| **Trouver une propriété BIRT** | Cliquer un par un sur une vingtaine d'onglets verticaux | **Inspecteur ROM complet** (`rom.def`) avec recherche instantanée sur toutes les propriétés (~100 champs), filtre **Modifiés uniquement**, réinitialisation en un clic et édition sur place des règles (Visibilité, Mise en forme, Map, Filtres, Tris) |
| **Éditer le XML, les scripts JS et le SQL** | Basculer d'un onglet à l'autre (`Layout` / `Script` / `XML Source`) en perdant le contexte | **Code + Visuel côte à côte par défaut** : un clic dans le visuel fait défiler Monaco directement sur `id="..."`. Onglets dédiés **Scripts** et **SQL**. `Cmd+S` applique automatiquement vos modifications en cours, et **même Appliquer XML est annulable avec `Cmd+Z`** |
| **Prévisualiser en PDF / HTML** | Run → View Report → As PDF (nouvelle JVM à chaque fois, 5 à 15 s) | Moteur `IReportEngine` préchauffé (**~336 ms en PDF / ~136 ms en HTML**), gestion des paramètres, case **Auto** pour mettre en pause l'aperçu automatique et bouton **Télécharger** |
| **Explorer et créer des Sources / Jeux de données** | Vue *Data Explorer* séparée et assistants multi-étapes | Onglet **Données** (`Structure \| Données`) dans la barre latérale : création rapide JDBC, Flat File, XML et Scripté, liste des colonnes typées et badges de sécurité **`beforeOpen`** et **`DDL`** |
| **Prévisualiser un jeu de données** | Boîte *Preview Results* qui échoue sans base accessible et sans garde-fou SQL | **Aperçu des données** intégré : **Vraies données**, ou **Lignes inventées** hors ligne (lignes synthétiques typées sans base de données) et **garde DDL** qui bloque `DROP`/`CREATE`/`UPDATE`/`DELETE` par défaut |
| **Lier une colonne à un tableau** | Glisser depuis *Data Explorer* puis ajuster manuellement les liaisons et libellés | **Glisser-déposer une colonne** sur une cellule de Tableau : crée automatiquement le `ComputedColumn`, l'élément `Data` lié et le `Label` d'en-tête correspondant en **un seul `Cmd+Z`** |
| **Groupes, agrégations, tris et filtres d'un tableau** | Onglets *Binding*, *Groups*, *Sorting*, *Filters* dispersés dans le Property Editor | **Atelier Colonnes, totaux et groupes** unifié sur le Tableau sélectionné : agrégations (`SUM`, `COUNT`, `AVG`, `MIN`, `MAX`, `RUNNINGSUM`), groupes (en-tête/pied, tri, sauts de page), tris et filtres au même endroit |
| **Refactorisations et mises en page répétitives** | Clics répétitifs sur des dizaines de cellules | **Agents IA intégrés** reliés en direct à `IDesignEngine` via MCP (y compris sources, jeux de données, aperçus, liaisons et groupes) : chaque modification apparaît immédiatement dans les 4 panneaux et s'annule avec `Cmd+Z` |

---

> **Windows et Linux :** dans ce guide, remplacez `Cmd` par `Ctrl`. L'application montre les raccourcis de votre ordinateur.

### Retrouver les termes d’Eclipse BIRT

Dans **Réglages > Général**, sous **Langue**, choisissez **Français**. L’option **Termes Eclipse BIRT en anglais** est activée par défaut. Vous retrouverez par exemple **Outline**, **Data**, **Properties**, **Body**, **Grid**, **Data Sets**, les types de colonnes (**String**, **Integer**, **Decimal**, **Float**, **Date**, **DateTime**, **Boolean**) ainsi que les onglets et les noms de propriétés (**General**, **Border**, **Height**, **Width**, **Bookmark**, **TOC**...) en anglais dans une interface en français. Les tutos et les consignes données à l’IA reprennent les libellés affichés. Les explications et les commandes restent en français. Désactivez cette option pour afficher tous les termes en français. Ce choix ne modifie ni les noms ni les textes de votre rapport.

### S’entraîner sans modifier son rapport

Cliquez sur le chapeau de diplômé dans la barre d’outils, puis sur **Données et calculs**. Démarrez **Tuto Données** et cliquez sur **S’entraîner sur une facture**. Vous pouvez commencer même si aucun BIRT n’est ouvert. Si vous travaillez déjà sur un rapport, il reste ouvert avec vos modifications.

Dans la facture d’exercice, sélectionnez **Exemple**, dépliez **Lignes**, puis faites glisser la colonne demandée sur le tableau. **Montre-moi** effectue le geste pour vous. **Passer** permet de poursuivre si vous bloquez. Chaque nouvel essai repart d’une facture vierge, sans connexion à votre base.

Cliquez sur **Terminer** pour valider un tuto. Le menu **Aide** affiche votre progression et propose le tuto suivant, ou celui que vous aviez laissé en cours. Il montre aussi les thèmes : cliquez sur l’un d’eux pour ouvrir la liste complète à cet endroit, avec une coche sur les tutos terminés. Refaire le même tuto ne le compte qu’une fois.

### Fermer un BIRT

Cliquez sur **×** à côté du nom du rapport. Un point orange sur **Enregistrer** signale les modifications en attente. Vous pouvez les enregistrer, les abandonner ou annuler la fermeture. Le moteur partage le rapport entre les fenêtres. La fermeture laisse le studio ouvert et le fichier sur le disque.

Pour démarrer sans ouvrir le dernier rapport, choisissez **Réglages > Général > Au démarrage > Aucun BIRT**. Si le moteur a déjà un rapport ouvert, une nouvelle fenêtre le retrouve.

## 2. Dix fonctions puissantes auxquelles les habitués d'Eclipse ne pensent pas

### 1. Renommer automatiquement toute la structure d'un rapport en un clic
Les anciens fichiers `.rptdesign` sont remplis de `Grid`, `Row`, `Cell` et `Label` sans nom.
- **En manuel :** sélectionnez n'importe quel nœud dans la **Structure du corps** (même un `Row`, un `Cell` ou un `Column`) et appuyez sur `F2` (ou double-cliquez dessus) pour lui donner un nom clair, par exemple `Ligne en-tête facture` ou `Cellule total TTC`.
- **En automatique :** ouvrez le panneau **Chat IA** et tapez **`/renommer`** (ou cliquez sur **Renommer les éléments** dans une conversation vide). L'IA analyse le rapport et appelle `birt_batch_rename`, qui renomme tous les éléments en **une seule transaction atomique**, annulable d'un seul `Cmd+Z`.

> **100 % compatible avec Eclipse BIRT :** pour les éléments qui possèdent un nom natif dans la spécification ROM (`Label`, `Table`, `Grid`, `Data`), BIRT Studio utilise la propriété standard `name`. Pour les éléments structurels qui n'en ont pas (`Row`, `Cell`, `Column`), le nom est stocké proprement dans les métadonnées BIRT standard (`bookmarkDisplayName` / `<config-vars>`). Votre fichier `.rptdesign` reste totalement compatible avec Eclipse et les serveurs BIRT de production.

### 2. Modifier le texte directement sur la feuille visuelle
Double-cliquez sur n'importe quel **Label** ou bloc **Text** directement sur le canevas :
- **Label :** appuyez sur `Entrée` (ou cliquez à l'extérieur) pour enregistrer, `Échap` pour annuler.
- **Text :** une petite fenêtre s'ouvre, avec gras, italique, souligné et listes. `Cmd+Entrée` enregistre, `Échap` annule. Le bouton **HTML** montre les balises. Une valeur calculée (`VALUE-OF`) s'affiche comme une étiquette, par exemple `[CUSTOMERNAME]`. Un texte que l'éditeur simple ne sait pas montrer en entier (tableau, styles) s'ouvre directement en HTML, pour ne rien en perdre.
La modification se répercute immédiatement dans la Structure du corps, le XML et l'Aperçu.

### 3. Glisser-déposer partout (dans la Structure comme sur le Canevas)
Saisissez n'importe quel élément (`Label`, `Text`, `Data`, `Image`, `AutoText`, `Grid`, `Table`, `ExtendedItem`) et déposez-le :
- **Avant ou après un voisin** (repérez la ligne bleue horizontale).
- **Dans une cellule (`Cell`), dans le corps du rapport ou dans l'en-tête / pied de page maître** (repérez l'encadré bleu).
Chaque déplacement utilise les commandes natives `SlotHandle.shift` et `SlotHandle.move` de BIRT : aucun XML cassé, et annulation complète avec `Cmd+Z`.

**Ajouter un logo ou une autre image** (PNG, JPEG, GIF, SVG ou BMP)
- **Glissez les fichiers** sur le canevas. Le repère bleu indique où ils seront ajoutés, dans l'ordre.
- **Collez une image** avec `Cmd+V` / `Ctrl+V`. Elle va dans la cellule sélectionnée, après l'élément sélectionné ou à la fin du rapport si rien n'est sélectionné.
- **Pour remplacer une image**, glissez le fichier dessus ou sélectionnez-la avant de coller. Elle garde sa taille et son style. Chaque image ajoutée reste sélectionnée, donc un deuxième collage la remplace. `Cmd+Z` / `Ctrl+Z` annule la dernière opération.

Copier ou couper un élément du rapport remplace le contenu du presse-papiers par un court texte qui identifie cet élément. Le raccourci colle la dernière copie, image ou élément. La commande **Coller** du menu colle uniquement des éléments du rapport.

### 4. Clic droit partout pour la mise en page instantanée
Faites un clic droit sur n'importe quel élément, dans la **Structure du corps** ou sur le **Canevas visuel** :
- **Actions universelles :** Renommer (`F2`), Dupliquer (`Cmd+D`), Copier (`Cmd+C`), Couper (`Cmd+X`), Coller (`Cmd+V`), Monter / Descendre, Supprimer (`⌫`).
- **Sur une cellule (`Cell`) :** Fusionner à droite, Fusionner vers le bas *(les éléments contenus dans les cellules fusionnées sont transférés automatiquement dans la cellule principale, sans perte)*, Scinder la cellule, Insérer une ligne au-dessus / en-dessous, Insérer une colonne à gauche / à droite, Supprimer la ligne, Supprimer la colonne.
- **Sur une table (`Table`) :** Ajouter une ligne d'en-tête, de détail ou de pied, ajouter une colonne.
- **Redimensionnement à la souris :** survolez le bord droit d'une cellule pour ajuster la largeur de sa colonne (`ColumnHandle.width`), ou le bord inférieur d'une ligne pour ajuster sa hauteur (`RowHandle.height`).

**Demander à l'IA :** la commande est dans le clic droit sur un élément (canevas, Structure, **Aperçu**), dans l'inspecteur, et dans la bulle qui apparaît quand vous sélectionnez du texte dans le XML, un script, le SQL ou l'aperçu. Dans le code, `⌘L` fait de même. Une étiquette (par exemple `Facture.rptdesign:14`) s'ajoute au message. La croix la retire, et rien ne part avant l'envoi.

**Corriger un texte depuis l'aperçu :** sélectionnez-le, puis **Modifier le texte**. Le bouton n'apparaît que pour un texte écrit dans le rapport, pas pour une donnée ni une traduction.

**Clic droit dans le XML :** en plus de copier et coller, vous pouvez voir l'élément dans l'aperçu (`⌘⇧J`), aller à la définition d'un style, d'une donnée ou d'un paramètre (`F12`), chercher ses utilisations (`⇧F12`), et renommer (`F2`), dupliquer ou supprimer l'élément.

### 5. Éditer l'en-tête et le pied de page maître sans se battre avec la limite BIRT
Les zones pointillées en haut et en bas de la feuille représentent l'**En-tête de page** et le **Pied de page** de votre `SimpleMasterPage` :
- Cliquez directement sur **`+Label`**, **`+N° Page`** ou **`+Total`** (nombre total de pages, pour « page 1 sur 5 »), ou glissez un élément existant dans la zone.
- **Des pages en paysage après des pages en portrait :** clic droit sur un élément du corps, puis **Changer de Master Page à partir d'ici...** Une nouvelle page maître est créée avec la même taille et les mêmes marges, et le bloc qui contient l'élément commence une nouvelle page. Le bouton **`+Master Page`** de l'en-tête crée la page sans l'utiliser tout de suite.
- Dans BIRT, un en-tête ou un pied de page maître n'accepte qu'**un seul** élément racine. Si la zone est déjà occupée, BIRT Studio encapsule automatiquement l'élément existant et le nouvel élément dans une **grille 1×2** en une seule transaction annulable.

### 6. Rechercher n'importe quelle propriété Eclipse en une seconde
L'inspecteur en bas du panneau central lit l'intégralité des propriétés depuis `rom.def` (BIRT 4.26) :
- Tapez un mot-clé dans **Filtrer les champs** (par exemple `border`, `pageBreak`, `padding`, `suppress`, `format`) pour afficher immédiatement la propriété cherchée sans changer d'onglet.
- Cochez **Modifiés uniquement** pour ne voir que les surcharges locales de l'élément (point bleu = valeur locale ; cliquez sur la flèche `↺` pour revenir à la valeur héritée ou par défaut).
- L'étiquette **pas en PDF** signale un réglage que BIRT ignore dans le PDF (par exemple les petites majuscules, ou les marges d'une cellule).
- Modifiez les **listes de structures** (`Visibilité`, `Mise en forme conditionnelle`, `Map`, `Liaisons de données`, `Filtres`, `Tris`, `Paramètres`) sur place grâce au crayon d'édition ou au bouton `+ Ajouter`.

### 7. Aperçu PDF et HTML quasi instantané avec gestion des paramètres
Cliquez sur **Aperçu** dans la barre supérieure dès que vous souhaitez vérifier le rendu :
- Basculez entre **PDF** (~336 ms) et **HTML** (~136 ms), générés directement depuis votre modèle en mémoire (inutile d'enregistrer avant de tester).
- **Cliquez sur un élément de l'aperçu** pour le sélectionner sur le canevas, dans la Structure, dans l'inspecteur et dans le XML. À l'inverse, un élément sélectionné ailleurs est encadré en bleu dans l'aperçu. Glisser la souris sélectionne du texte, et les liens du rapport restent cliquables.
- En bas à droite du PDF : page, zoom (cliquez sur le pourcentage pour ajuster à la largeur) et ouverture dans un nouvel onglet pour imprimer ou rechercher.
- Si le rapport comporte des paramètres, cliquez sur **Paramètres** pour tester différentes valeurs en direct. Les listes et les cases à cocher sont celles du BIRT.
- Vous travaillez sur un rapport relié à une requête SQL lente ? Décochez **Auto** pour mettre en pause l'aperçu automatique le temps d'enchaîner vos modifications, puis cliquez sur **Générer**.
- Cliquez sur l'icône **Télécharger** pour récupérer le fichier `.pdf` ou `.html` généré, ou pour créer un fichier **Word** (`.docx`), **Excel** (`.xlsx`), **PowerPoint** (`.pptx`) ou un **PDF accessible** (PDF/UA, pour les lecteurs d’écran) avec les mêmes paramètres.
- Un aperçu trop fréquent sur un BIRT lourd ? **Réglages > Apparence > Aperçu > Pause avant l'aperçu automatique**.

#### Word et Excel : ce qui change par rapport au PDF
Les données, les couleurs, les images et les graphiques sont là. La mise en page, elle, n'est pas identique :
- **Word :** les largeurs de colonnes et les espacements bougent, et les pages ne se coupent pas aux mêmes endroits. Les numéros de page sont de vrais champs Word. Les textes mis en forme (élément **Text** en HTML) sont insérés d'une façon que Microsoft Word sait lire, mais que d'autres logiciels peuvent laisser vides.
- **Excel :** les nombres restent des nombres. Chaque saut de page du BIRT commence une nouvelle feuille, soit 63 feuilles pour un de nos rapports d'essai. Pour tout avoir sur une seule : **Réglages > Apparence > Aperçu > Feuilles du fichier Excel**. Les numéros de page y sont fixes.
- Le premier fichier après l'ouverture de BIRT Studio peut prendre une vingtaine de secondes, le temps de lire les polices de l'ordinateur. Les suivants prennent quelques secondes au plus.

L'aperçu se met à jour après chaque modification validée, pas à chaque frappe : tout de suite pour une liste, une case ou une couleur, avec `Entrée` ou un clic ailleurs pour un champ texte, avec `Cmd+S` ou **Appliquer** pour le XML et les scripts.

#### Quand l'aperçu signale une erreur
Chaque erreur est expliquée en une phrase, avec :
- **Voir ...** : sélectionne l'élément en cause. Si BIRT ne sait pas lequel, jusqu'à trois éléments possibles sont proposés après **Peut-être ici**.
- **Ouvrir le script ..., ligne ...** : ouvre le bon script à la bonne ligne.
- **Corriger avec l'IA** : ouvre le chat et envoie aussitôt l'erreur à votre assistant, avec le message de BIRT et l'élément. Ce message peut contenir une valeur de vos données. **Tout corriger avec l'IA** envoie toutes les erreurs affichées.

Quand la génération échoue, les dernières pages réussies restent visibles, en plus clair. Si une police du BIRT manque sur l'ordinateur, l'aperçu PDF la nomme et propose d'ouvrir la page **Polices**.

#### Vérifier avant de livrer

**Vérifier**, dans la barre du haut, ouvre la liste des problèmes du BIRT : liaisons cassées, images et polices manquantes, tableaux plus larges que la page, jeux de données inutilisés.

- Cliquez sur un problème pour aller à l'élément. **Corriger avec l'IA** prépare la demande dans le Chat.
- La liste se met à jour quand vous modifiez le BIRT. Un tableau trop large est aussi marqué sur le canevas.
- Ce contrôle ne remplace pas un aperçu avec de vraies données.

#### BIRT d'Axelor
Un BIRT d'Axelor est généré avec les réglages d'Axelor : langue et fuseau horaire de ses paramètres (`Locale`, `Timezone`), et mots trop longs coupés dans leur cellule. Sans langue indiquée, c'est le français.
- Pour choisir vous-même, pour tous les BIRT : **Réglages > Apparence > Aperçu**, **Langue des nombres et des dates** et **Fuseau horaire**.
- Les valeurs qu'Axelor donne sans qu'elles soient des paramètres du BIRT apparaissent aussi dans **Paramètres**.
- Axelor refuse un BIRT qui contient les accès à une base de données. Un bandeau le signale, et **Retirer du BIRT** les enlève en une seule étape, annulable.
- Les services internes d'Axelor (feuilles de temps, charge de production) n'existent pas ici : l'erreur le dit.
- Pour utiliser les polices de votre serveur, copiez-les dans un dossier et donnez son chemin dans `BIRT_FONTS_DIR` avant de démarrer BIRT Studio.

**Outils pour Axelor** (**Réglages > Général**) choisit quand montrer les contrôles, la commande `/axelor` et le tuto réservés à Axelor :
- **Auto** : quand un BIRT d'Axelor est ouvert.
- **Oui** : toujours.
- **Non** : jamais. **Auditer avant livraison** remplace alors l'audit Axelor, et le tuto reste facultatif.

#### Générations longues et aperçu automatique

- Il n'y a pas de durée maximale. L'aperçu montre l'étape en cours (ouverture du BIRT, données et pages, fichier) et le temps écoulé, avec un bouton **Arrêter**. Quand des pages sont déjà affichées, ce suivi n'apparaît qu'après 2 secondes. En cas d'erreur, l'étape en échec est marquée en rouge.
- Si **Aperçu automatique** est désactivé, un message signale que l'aperçu n'est plus à jour.
- BIRT Studio travaille sur un seul BIRT à la fois. Si un autre onglet en ouvre un autre, le premier onglet vous prévient et ne peut plus modifier le mauvais fichier.

#### Sommaire, comparaison et fenêtre séparée

- **Sommaire** : si le BIRT a une table des matières, ouvrez-la à côté du PDF et cliquez sur une entrée pour aller à sa page.
- **Comparer (avant / après)** : après une modification, faites glisser la ligne entre l'ancien et le nouveau PDF. **Surligner les différences** montre ce qui a changé.
- **Fenêtre séparée** : l'aperçu s'ouvre dans une autre fenêtre, par exemple sur un second écran, et suit chaque nouveau rendu.
- **PDF accessible (PDF/UA)** : pour l'avoir à chaque fois, activez-le dans **Réglages > Apparence > Aperçu**.

#### Annoter le PDF

Montrez ce qu'il faut changer au lieu de le décrire :

- **Annoter une zone** (barre de l'aperçu PDF, ou menu **…** si le volet est étroit) : tracez un cadre, ou cliquez sur un élément, puis écrivez votre note. `Échap` pour arrêter. Un clic droit sur un élément propose aussi **Annoter cet élément**.
- **Annotations** ouvre la liste. Cliquez sur une note pour la montrer dans le PDF, ou sur son texte pour la modifier.
- **Envoyer à l'IA** met les notes cochées dans le Chat. L'IA reçoit le texte et les éléments. Claude Code, Codex et OpenCode reçoivent aussi une petite image de la zone.
- Une note envoyée reste marquée **Envoyée** jusqu'à ce que vous cliquiez sur **Marquer comme fait**.
- Une note suit son élément quand la page change. Si l'élément disparaît, elle affiche **Cible introuvable** et rien n'est perdu.
- Dans l'**éditeur visuel**, une pastille avec le même numéro apparaît sur l'élément concerné. Cliquez dessus pour sélectionner l'élément, lire la note et la marquer comme faite. Une note sur un endroit vide ou sur la page n'a pas de pastille.
- Les notes restent sur cet ordinateur, jamais dans le fichier du BIRT.

#### Annoter ailleurs que dans le PDF

Les notes de tout le BIRT sont dans la même liste **Annotations**, avec un repère : PDF, HTML, Canevas, Propriété ou Code. Cliquez sur une note pour aller à sa cible.

- **Éditeur visuel et structure** : activez **Annoter**, puis cliquez sur un élément. Un clic droit propose aussi **Annoter...**.
- **Aperçu HTML** : activez **Annoter**, puis cliquez sur un élément de la page.
- **Propriétés** : passez la souris sur une propriété, puis cliquez sur **Annoter cette propriété**.
- **Code (XML, scripts, SQL)** : sélectionnez du texte ou placez le curseur sur une ligne, puis choisissez **Annoter la sélection** (barre d'outils ou clic droit). La note suit son texte si les lignes bougent. Les mots de passe des sources de données n'y sont jamais copiés.

#### Sélectionner plusieurs éléments

- `Cmd+clic` (Mac) ou `Ctrl+clic` (Windows et Linux) ajoute ou retire un élément. `Maj+clic` dans la structure prend toutes les lignes entre les deux. `Échap` revient à un seul élément.
- La mise en forme s'applique à toute la sélection, et `Suppr` la supprime. Une seule annulation suffit pour revenir en arrière.

#### Savoir où quelque chose est utilisé

Passez la souris sur un jeu de données, une colonne, un paramètre ou une variable, puis cliquez sur **Où est-ce utilisé ?**. Pour un style, passez par le clic droit. Les éléments concernés sont entourés, et les flèches passent de l'un à l'autre.

#### Relire le PDF avec l'IA

L'inverse des annotations : l'IA lit les pages et vous laisse des notes (colonne décalée, titre coupé, mauvais format de date ou de nombre, zone vide).

- **Relire avec l'IA** (étoiles dans la barre de l'aperçu PDF, ou menu **…** si le volet est étroit) : choisissez l'assistant et les pages, puis cliquez sur **Relire**. Rien ne part avant ce clic. 6 pages au plus à la fois.
- La liste sépare les assistants qui **voient les pages** (Claude Code, Codex, OpenCode, Copilot, selon le modèle) de ceux qui **lisent seulement le texte** (les autres). Ces derniers vérifient le texte et sa place, pas les couleurs, les images ni les traits.
- Les pages, avec les données affichées, partent chez le fournisseur de l'assistant choisi.
- La relecture ne change rien dans le BIRT : l'assistant n'y a aucun outil. **Arrêter** l'interrompt.
- Ses notes portent la marque **IA**. L'IA peut se tromper : supprimez les notes inutiles (une par une, ou toutes avec **Supprimer les notes de l'IA**), puis **Envoyer à l'IA** pour faire corriger celles qui sont cochées.
- Une nouvelle relecture remplace les notes **IA** des mêmes pages qui n'ont pas été envoyées. Une note que vous avez réécrite devient la vôtre et reste.

### 8. Synchronisation Code + Visuel avec annulation du XML brut
BIRT Studio s'ouvre par défaut sur **Code + Visuel + ROM** :
- Un clic sur un élément dans la Structure ou sur le Canevas fait défiler Monaco directement sur son `id="..."`.
- Sélectionnez un élément ayant des scripts (`onCreate`, `onRender`, `beforeFactory`, `onFetch`) puis ouvrez l'onglet **Scripts** du panneau Code pour éditer en JavaScript avec coloration syntaxique. Chaque événement y est expliqué, ceux qui contiennent du code en premier. Dans la liste des données, le bouton **Script** d'un jeu de données ouvre directement son script.
- Sélectionnez un jeu de données (dans **Ressources du BIRT**) puis ouvrez l'onglet **SQL** pour modifier sa requête `queryText`.
- Vous pouvez passer à un autre script ou à un autre élément sans perdre votre texte : un astérisque rouge signale ce qui n'est pas encore appliqué, et la flèche à côté du bouton d'enregistrement l'abandonne.
- Si le rapport a changé au même endroit pendant votre frappe (par l'IA, par exemple), `Cmd+S` n'écrase rien. Une barre montre les deux versions : **Garder mon texte** ou **Prendre le BIRT**. Si l'élément a été supprimé, une barre en haut permet de copier votre texte.
- Appuyez sur **`Cmd+S`** à tout moment : les modifications XML, Script ou SQL en attente sont appliquées automatiquement avant l'enregistrement sur disque.
- Erreur après avoir cliqué sur **Appliquer XML** ? Un simple **`Cmd+Z`** revient à l'état précédent grâce à l'historique XML intégré (20 niveaux) unifié avec le `CommandStack`.

### 9. Des agents IA qui manipulent le vrai modèle BIRT (pas du texte fragile)
Cliquez sur **Chat IA** dans la barre supérieure pour travailler avec votre CLI d'abonnement local (**Claude Code**, **OpenAI Codex**, **Antigravity**, **Mistral Vibe**, **GitHub Copilot**, **OpenCode**, **Kilo Code** ou **Freebuff**). Un agent grisé dans la liste n'est pas encore prouvé sûr : la raison est écrite dessous.
- Un seul bouton, sous le message, règle l'**agent**, le **modèle** et l'**effort** : l'agent à gauche, ses modèles à droite, l'effort en bas. Vos choix sont mémorisés par agent. Quand la liste est longue, cherchez un modèle ou marquez vos favoris avec l'étoile.
- Tapez **`/`** pour voir les commandes : `/expliquer`, `/vérifier`, `/axelor`, `/renommer`, `/formats`, `/traduire`, `/total`, `/style`, `/corriger`, et pour le chat `/idées`, `/nouveau`, `/effacer`, `/historique`, `/modèle`, `/mode`, `/aide`. Vous pouvez préciser la demande : `/vérifier surtout les dates`.
- Dans une conversation vide, **Idées de demandes** (à côté de **Ce que je peux faire**) propose des exemples d'objectifs à confier à l'IA. Un clic place l'exemple dans la zone de message, sans l'envoyer : adaptez-le d'abord. La commande `/idées` les ouvre à tout moment, sans toucher à la conversation. En haut, **Pour ce BIRT** propose jusqu'à trois idées tirées du rapport ouvert : problèmes trouvés par **Vérifier**, total ou groupe manquant, formats différents, éléments sans nom. Elles sont calculées sur votre ordinateur, sans IA.
- Sous sa dernière réponse, l'IA peut proposer un ou deux boutons (**Et ensuite ?**) : un clic écrit la demande dans la zone de message, sans l'envoyer. Pour ne plus les voir : **Réglages > IA > Proposer la suite**.
- Dans **Vérifier**, **Tout corriger avec l'IA** envoie en une fois les problèmes affichés.
- L'IA travaille sur tout le rapport. Pour viser l'élément sélectionné, cliquez sur **Ajouter : nom de l'élément** sous le message : le bouton montre le nom de l'élément, ou le premier texte d'une cellule sans nom.
- **+** commence une nouvelle conversation. L'horloge ouvre l'**historique** : cherchez, rouvrez, épinglez ou supprimez une conversation. L'historique reste dans ce navigateur.
- **Ce que je peux faire**, dans une conversation vide, explique les capacités de l'IA et propose des questions pour commencer.
- **+** ouvre une nouvelle conversation dans un nouvel onglet, sans toucher aux autres (six au plus). La gomme, à droite, efface la conversation de l'onglet ; elle reste dans l'historique.
- Les onglets se voient : l'IA connaît les derniers messages de vos autres onglets ; une icône en haut de la conversation indique leur nombre et son infobulle les nomme. Pour l'éteindre : **Réglages**, **IA**, **Les conversations se voient**. Sous une réponse, **Continuer dans Agir** (ou **Continuer dans Comprendre**) l'emporte dans l'autre mode.
- Le mode se choisit pour chaque onglet, en haut au centre :
  - **Agir** (vert) : l'IA crée et modifie dans votre rapport.
  - **Comprendre** (violet) : l'IA répond, sans rien changer.
  - **Développeur** : l'IA modifie BIRT Studio lui-même. Ce mode est caché. Pour l'activer : **Réglages**, **IA**, **Assistant**, puis **Mode Développeur**. L'IA pourra modifier les fichiers de BIRT Studio et lancer des commandes sur votre ordinateur.
- Les réponses montrent le code dans une boîte, avec un bouton **Copier** qui reste visible et un bouton pour couper ou non les longues lignes.
- L'IA n'a pas de terminal. Si une commande peut aider, elle vous la donne, et vous la lancez vous-même : voir [Le terminal, avec l'IA](#le-terminal-avec-lia).
- En mode **Agir**, le bouton **Permissions**, sous le message, règle ce que l'IA a le droit de faire :
  - **Lecture seule** : elle lit le rapport et répond.
  - **Demander avant chaque changement** (par défaut) : une carte montre l'ancienne et la nouvelle valeur. Cliquez sur **Refuser**, **Autoriser** ou **Tout autoriser pour cette réponse**.
  - **Appliquer directement** : elle modifie le rapport ouvert, et vous pouvez annuler.
- Dans tous les cas, BIRT Studio vous demande avant d'enregistrer, de supprimer, de lancer une requête qui peut écrire dans la base, d'écrire un script, de changer une connexion ou d'utiliser un fichier hors de vos rapports. Sans réponse de votre part, c'est refusé.
- **Utilisez un compte de base de données en lecture seule.** C'est la seule protection complète : une requête `SELECT` peut appeler une fonction qui écrit, et BIRT Studio ne peut pas le voir.
- Cliquez sur **Tester** pour vérifier la connexion. En cas d'échec, le bandeau explique quoi faire et propose si besoin **Se connecter**, qui ouvre la connexion de l'agent dans le terminal.
- **OpenCode** a trois sources, à choisir au-dessus de ses modèles (**Go**, **Gratuit**, **API**) :
  - **OpenCode Go** : les modèles de votre abonnement.
  - **OpenCode gratuit** : utilisable sans abonnement ni connexion. Certains modèles gratuits recueillent des retours pour s'améliorer : évitez-les avec des données clients. S'ils sont bloqués, retirez la règle `provider.use` / `opencode` / `deny` de `~/.config/opencode/opencode.jsonc`, puis cliquez sur **Actualiser les modèles**.
  - **OpenCode API (autres fournisseurs)** : OpenAI, OpenRouter, Mistral, etc., facturés ou décomptés par chaque fournisseur. Aucun modèle n'y est choisi à votre place : utilisez le champ de recherche, puis choisissez-en un.
- **Freebuff** n'est pas proposé : rien ne permet de lui interdire le terminal et vos fichiers.
- Chaque réponse garde le nom de l'agent et du modèle qui l'a écrite, même si vous changez ensuite de modèle.
- En mode **Développeur**, une carte liste les fichiers modifiés à la fin de chaque demande. **Annuler ces modifications** les remet dans l'état exact d'avant la demande. Si le code des autorisations a changé, la carte le signale : vérifiez-le avant de redémarrer.
- Contrairement à un copier-coller XML dans un chat classique, l'agent appelle des **outils MCP** en direct sur `IDesignEngine` : il peut inspecter les propriétés, renommer toute la structure, styler des éléments, déplacer ou dupliquer des blocs, modifier les colonnes/cellules d'une table et lancer un rendu PDF pour vérifier qu'il n'y a aucune erreur.
- Un résultat ne vous convient pas ? Cliquez sur **Arrêter** pendant la génération ou appuyez sur **`Cmd+Z`** pour tout annuler proprement.

- Les **Réglages** de l'IA (bouton engrenage en haut à droite, puis **IA**) ont quatre onglets :
  - **Assistant** : vos **Instructions**, ajoutées à chaque demande, les autorisations, la sélection jointe à chaque message, l'historique.
  - **Agents** : tester, se connecter, choisir les modèles favoris et les agents affichés dans le chat.
  - **Outils (MCP)** : utiliser BIRT Studio depuis un autre outil.
  - **Contexte** : tout ce que l'IA reçoit avec un message, partie par partie, avec sa taille.
  - **Utilisation** : ce qu'il reste de vos abonnements (Claude Code, Codex, Antigravity, Copilot), avec l'heure de remise à zéro. Les lire ne consomme rien. En dessous : messages et modifications des 7 derniers jours, comptés par BIRT Studio seulement. Le petit anneau sous le message montre la limite la plus utilisée de l'agent choisi. Il passe du vert au rouge. Cliquez dessus pour voir tous vos abonnements.
- Les autres pages des **Réglages** : **Général** (langue, démarrage, dossiers de BIRT, aperçu des données), **Apparence** et **À propos**. Un champ de recherche trouve un réglage par son nom, et une petite flèche remet sa valeur de départ.
- **Apparence** a six onglets : **Application** (thèmes comme BIRT Studio, celui de départ, GitHub, Charcoal, Dracula, Islands ou Nord, un pour le mode clair et un pour le mode sombre, couleur d'accent, couleurs du thème à remplacer une par une, couleurs de la grenouille Birtie, police, taille du texte, zoom de toute l'application, angles), **Éditeur de code** (thème du code s'il doit être différent, police, taille, affichage, curseur, saisie, avec un exemple en direct), **Visuel**, **Aperçu**, **Panneaux** et **Terminal**.
- **Général**, **Terminal** : ajoute un vrai terminal à l'application. Il est éteint au départ, car ses commandes peuvent changer ou supprimer vos fichiers. Le bouton en haut l'ouvre et le ferme, et il commence dans le dossier du rapport. Avec plusieurs terminaux, une liste à droite montre s'ils sont côte à côte ou empilés : cliquez sur un nom pour y aller, ou sur son icône, qui devient une croix, pour le fermer. Les boutons à droite : diviser côte à côte, diviser l'un sous l'autre, nouveau terminal, fermer ce terminal, réglages, réduire. **Réduire** laisse tout tourner ; **Fermer ce terminal** arrête ce qu'il fait. Huit terminaux au plus. L'IA ne peut pas l'utiliser : une commande n'y est écrite que si vous cliquez, et c'est vous qui appuyez sur Entrée. Voir [Le terminal, avec l'IA](#le-terminal-avec-lia).
- **Noms des panneaux** : clic droit sur les icônes des panneaux, en haut, puis **Afficher les noms**.
- **Libellés des boutons de barre d'outils** : dans **Réglages > Apparence > Panneaux**, activez **Libellés des boutons de barre d'outils** pour afficher le nom sous chaque icône des barres d'outils Visuel et Code, comme sur Mac ou dans Word. Un panneau étroit replie les boutons en trop dans un menu.
- Le menu **...** du code, du visuel et de l'aperçu ouvre directement les réglages de ce panneau. La barre latérale a son engrenage.

#### Corriger une demande
Sous votre dernier message, le crayon permet de le corriger et de le renvoyer, et la flèche ronde demande une autre réponse. L'ancienne réponse est remplacée. Les changements qu'elle a déjà faits dans le BIRT restent : annulez-les d'abord si vous n'en voulez pas.

#### Envoyer un message pendant une réponse

Continuez à écrire pendant que l'IA répond : vos messages attendent sous **En attente**, puis partent un par un après chaque réponse. Vous pouvez les modifier, les retirer ou changer leur ordre. Si vous arrêtez la réponse, la liste passe **En pause** et rien ne part sans votre accord.

#### Le terminal, avec l'IA

L'IA s'occupe du rapport ouvert. Le terminal sert pour ce qui est autour : chercher dans tous les rapports d'un dossier, voir l'historique Git, tester une connexion à une base, copier un dossier. Pour modifier un seul rapport, vous n'en avez pas besoin.

1. Demandez par exemple : *« Quels rapports utilisent la table sale_order ? »*
2. Sous la commande, cliquez sur **Lancer dans le terminal**. Elle est écrite dans un nouveau terminal, mais ne part pas.
3. Lisez-la, puis appuyez sur Entrée. Une commande peut changer ou supprimer vos fichiers.
4. Pour comprendre le résultat, sélectionnez-le, puis cliquez sur **Ajouter au chat**. Rien n'est envoyé avant votre message.

- Les mots de passe et les clés aux formes habituelles sont remplacés par `***`. Une forme inhabituelle peut passer : pointez l'étiquette dans le message pour relire le texte avant de l'envoyer.
- Une commande de plusieurs lignes n'a que **Copier**, comme toutes les commandes sous Windows.
- **Exemples**, en haut du terminal, propose quatre commandes qui ne changent rien.
- Si le terminal est éteint, le bouton mène à son réglage.

#### Fichiers et dictée

Le trombone ajoute des images, des PDF et des fichiers de texte à votre question. Vous pouvez aussi les coller ou les glisser. Les mots de passe reconnus dans les textes sont masqués, mais pas ceux d'une image ou d'une page de PDF. Le microphone écrit ce que vous dites : le son est traité sur votre ordinateur et rien n'est envoyé sans vous. Téléchargez d'abord un modèle dans **Réglages > IA > Voix**. Par défaut, **Cohere Nano** (335 Mo) utilise la langue de l’application. Vous pouvez choisir le français ou l’anglais. Pour détecter la langue automatiquement, choisissez **Léger** (68 Mo) ou **Whisper Turbo** (574 Mo). Seul Whisper Turbo demande d’installer whisper.cpp.

### 10. Piloter BIRT Studio depuis un autre outil IA via MCP
Vous pouvez aussi connecter un client MCP externe (Claude Code, Codex, Cursor, Orca) directement à votre session BIRT Studio ouverte via `server/mcp-stdio.mjs` (voir [README.md](../README.md#external-mcp-usage)). Toutes les actions apparaissent en direct dans l'interface grâce à la synchronisation SSE. Ces agents sont en **Lecture seule** au départ : changez-le dans **Réglages**, **IA**, **Outils (MCP)**, sous **Agents hors de ce panneau (MCP)**. Leurs questions s'affichent en bas à droite de BIRT Studio.

### Ouvrir BIRT Studio dans un autre navigateur
`./scripts/start.sh` ouvre votre navigateur, qui reste ensuite relié. Ailleurs, BIRT Studio refuse de répondre : lancez `node server/open-link.mjs --print` et collez le lien dans la barre d'adresse. Il sert une fois, pendant 5 minutes.

---

## 3. Explorateur de Données, Aperçu sécurisé et Atelier Tableaux

La **Phase 2A** apporte une prise en charge complète du cycle de travail autour des données, conçue pour être plus rapide et plus sûre que la vue *Data Explorer* et le *Property Editor* d'Eclipse BIRT.

### Explorateur de Données (`Structure | Données`)
Dans la barre latérale gauche du panneau central, basculez sur l'onglet **Données** (`Outline | Data` en anglais) :
- **Inventaire clair :** consultez toutes les **Sources de données** (avec leur type d'extension) et tous les **Jeux de données** avec leurs colonnes et leurs types BIRT (`string`, `integer`, `decimal`, `date`...).
- **Ajouter un total :** ouvrez **Colonnes, totaux et groupes** sur le tableau, puis **Ajouter une colonne ou un total**. Choisissez **Total**, le calcul, la colonne et l'endroit. Le total se place seul sous sa colonne, avec son texte à gauche.
- **Création rapide :** créez directement des Sources de données (**Base de données**, **Fichier XML**, **Script**) et des Jeux de données (**Requête** ou **Script** avec scripts `open`/`fetch` et définition de colonnes), sans enchaîner les assistants modaux d'Eclipse.
- **Modifier un jeu de données :** cliquez sur le crayon sur sa ligne, ou faites un clic droit puis **Modifier le jeu de données**. La même fenêtre s'ouvre avec son nom, sa source, sa requête ou ses colonnes. Si la requête ou la source change, les colonnes sont relues ; un seul `Cmd+Z` annule toute la modification.
- **Badges de vigilance intégrés :**
  - Badge **`beforeOpen`** : signale immédiatement qu'un jeu de données possède un script `beforeOpen` susceptible de réécrire `this.queryText` à l'exécution (fréquent sur les rapports Axelor). Vous savez ainsi d'un coup d'œil que le SQL statique diffère de la requête finale.
  - **Triangle orange** (« Peut modifier la base ») : signale que la requête SQL contient des instructions potentiellement destructrices ou d'écriture (`DROP`, `CREATE`, `UPDATE`, `DELETE`), que BIRT Studio ne lance pas sans votre accord.

### Parcourir la base et écrire le SQL
- Sur une source de type base de données, **Parcourir la base** montre les tables, leurs colonnes et leurs clés primaires.
- Dans l'éditeur SQL, **Tables & colonnes** affiche la même liste à côté de la requête. Un clic ajoute le nom à l'endroit du curseur, et **Requête** écrit un `SELECT` de la table.
- Si l'adresse de la base est calculée à l'exécution, choisissez une connexion enregistrée.

### Colonnes calculées, filtres et variables
- **Colonnes calculées et filtres**, sur un jeu de données : ajoutez une colonne avec une formule ou un total, ou ne gardez que certaines lignes.
- **Variables** : une variable garde une valeur que les formules et les scripts lisent avec `vars["Nom"]`. Portée **Page** pour une valeur par page (un report), **Rapport** pour une seule valeur (un total général). Un nouveau nom est suivi dans les formules.

### Créer un paramètre et le relier à une requête
Un paramètre est une valeur que le BIRT demande avant de s'afficher, par exemple le numéro de la facture à imprimer.

1. Dans **Données**, cliquez sur **+** à côté de **Paramètres**. Exemple : nom `InvoiceId`, question `Numéro de la facture`, réponse `Nombre entier`, réponse par défaut `14`.
2. Dans la requête, écrivez **?** à la place de la valeur, par exemple `where id = ?`. À la création du jeu de données, BIRT Studio demande d'où vient chaque **?**.
3. Choisissez un paramètre, ou une colonne de la ligne quand un tableau est placé dans un autre tableau.

Le bouton en forme de maillon, sur la ligne du jeu de données, rouvre cette fenêtre. Il est orange tant qu'une valeur manque. Un seul `Cmd+Z` (ou `Ctrl+Z`) annule chaque étape.

### Proposer une liste de réponses
Dans la fenêtre du paramètre, la question **Comment la personne répond-elle ?** offre trois choix :

- **Elle écrit sa réponse** : une simple case à remplir.
- **Elle choisit dans une liste que j'écris** : tapez les réponses possibles. La **valeur** (`FR`) va dans la requête, le **texte affiché** (`France`) est ce que lit la personne.
- **Elle choisit dans une liste lue dans la base de données** : choisissez la requête qui donne la liste, la colonne qui sert de réponse et celle à montrer. Créez d'abord cette requête dans **Jeux de données**.

Le crayon, à droite d'un paramètre, rouvre cette fenêtre. Le nom et la sorte de réponse n'y changent pas.

**Des listes liées, par exemple un pays puis ses villes.** Créez d'abord le paramètre du pays, puis celui de la ville. À la question **Cette liste dépend-elle d'une autre réponse ?**, choisissez **Oui, de la réponse à « Pays »**. Deux façons de préparer les requêtes :

- la plus simple : une seule requête qui donne le pays et la ville, pour les deux listes ;
- ou une requête pour les villes avec un **?**, par exemple `where pays = ?`, reliée au paramètre du pays avec le maillon.

**Plusieurs réponses à la fois.** Cochez **On peut choisir plusieurs réponses à la fois**. Cliquez ensuite sur le maillon de la requête à filtrer et dites quelle colonne doit être une des réponses. N'écrivez pas de **?** ni de `in (?)` pour ce paramètre : BIRT n'accepte qu'une valeur par **?**. La requête lit donc toutes les lignes, puis le BIRT garde les bonnes. Sur une très grande table, préférez une seule réponse.

La requête qui donne une liste ne peut pas être filtrée par les réponses à cette même liste : pour le tableau, créez une deuxième requête.

Dans **Aperçu**, le bouton **Paramètres** montre ces listes. Changer de pays vide la ville. Si BIRT Studio n'a pas encore votre accord pour lire la base, cliquez sur **Lire les listes**.

### Tester une connexion

- **Tester la connexion** se trouve dans la fenêtre d'une nouvelle source JDBC, et dans **Propriétés > Général** d'une source existante.
- Le test ouvre la connexion puis la referme. Il ne lit aucune donnée et ne change pas le BIRT.
- Une adresse calculée à l'exécution ne peut être testée qu'en affichant les données d'un jeu de données.

### Aperçu des données : vraies données ou lignes inventées
Ouvrez l'**Aperçu des données** sur n'importe quel jeu de données pour inspecter les premières lignes sans quitter le studio :
- **Automatique / Vraies données :** exécute la requête sur votre source de données connectée. En mode `Automatique`, si la base n'est pas joignable, BIRT Studio signale l'échec et propose **Voir des lignes inventées** : aucune ligne inventée n'est affichée tant que vous ne le demandez pas.
- **Lignes inventées (hors ligne) :** génère instantanément des lignes de démonstration pour les colonnes et les types déclarés dans le BIRT (`integer`, `decimal`, `string`, `date`...), sans jamais interroger la base. Elles servent à vérifier la structure et à travailler la mise en page **100 % hors ligne**, jamais à valider une requête, un calcul ou des données réelles. Si le BIRT ne connaît pas les colonnes du jeu de données, il n'y a rien à inventer et un message le dit.
- **Protection de la base :** avec les vraies données, si un jeu de données contient une instruction DDL ou d'écriture (`DROP`, `CREATE`, `UPDATE`, `DELETE`), BIRT Studio **bloque l'exécution par défaut** tant que vous ne confirmez pas explicitement l'autorisation. Vos bases de pré-production et de test restent protégées.
- **Rapports qui lisent une base de données :** l'aperçu des données s'ouvre sur **Vraies données** (et non sur les lignes inventées), et l'aperçu du rapport n'est pas généré tout seul tant que vous n'avez pas cliqué une première fois sur **Générer**. Si ses requêtes modifient la base, BIRT Studio les montre et demande à chaque fois.

### Glisser-déposer une colonne directement sur un Tableau
Pour afficher un champ dans un tableau sans jongler entre trois onglets :
1. Ouvrez l'onglet **Données** et déployez les colonnes de votre jeu de données.
2. **Glissez une colonne** et déposez-la directement sur une cellule de détail d'un **Tableau** sur le canevas.
3. En une seule opération atomique, BIRT Studio crée :
   - le `ComputedColumn` (liaison de données) sur le Tableau,
   - l'élément `Data` relié à cette colonne dans la cellule cible,
   - le `Label` d'en-tête correspondant dans la ligne d'en-tête du Tableau.
4. Envie de revenir en arrière ? Un **seul `Cmd+Z`** annule l'ensemble proprement (liaison, `Data` et `Label` d'en-tête).

### Colonnes, totaux et groupes d'un tableau
Dès que vous sélectionnez un élément **Table** (ou une cellule à l'intérieur), la fenêtre **Colonnes, totaux et groupes** regroupe au même endroit les réglages autrefois dispersés dans Eclipse :
- **Colonnes & totaux :** consultez et ajoutez des colonnes ainsi que des totaux (somme, nombre de lignes, nombre sans doublons, moyenne, plus petite et plus grande valeur, première et dernière valeur, textes réunis, somme cumulée, rang), avec expression BIRT, portée d'agrégation (tableau entier ou groupe donné) et filtre conditionnel.
- **Groupes (`TableGroup`) :** ajoutez, modifiez ou supprimez des ruptures de groupe en définissant le nom du groupe, la clé (`row["..."]`), le sens de tri (`asc` / `desc`), l'ajout automatique de lignes d'en-tête et de pied de groupe, ainsi que les sauts de page avant/après.
- **Tri (`Sort`) :** configurez les critères de tri du tableau (`asc` / `desc`).
- **Filtres (`Filter`) :** choisissez une colonne, une comparaison et une valeur. Les guillemets sont ajoutés pour vous. **Une autre expression...** garde la saisie libre avec `fx`.

Pour changer le nom d'une colonne, cliquez sur son crayon, puis changez **Nom interne** : voir « Renommer partout » plus bas.

### Listes et texte dynamique
Une **liste** répète des éléments pour chaque ligne de données, comme un tableau mais sans colonnes. Elle convient aux fiches, aux adresses et aux étiquettes.
1. Dans le panneau visuel, cliquez sur **Insérer**, puis sur **List**.
2. La liste montre ses parties : **Header**, **Detail** (répétée pour chaque ligne) et **Footer**, plus celles de ses groupes. Le bouton **+** d'une partie y insère un élément. Vous pouvez aussi y déposer un élément, ou une colonne prise dans **Données**.
3. **Colonnes, totaux et groupes** marche aussi sur une liste.

Un **texte dynamique** (**Dynamic text**) affiche le résultat d'une formule, balises HTML comprises, par exemple `"<b>" + row["CLIENT"] + "</b>"`. L'éditeur de formule s'ouvre dès l'insertion. Ensuite, un double-clic sur le texte le rouvre.

### Styles et feuilles CSS
Un style garde une mise en forme sous un nom. Quand il change, tous les éléments qui le portent changent.
- **Créer :** **Ressources > Styles**, bouton **+**. Ou, avec un élément sélectionné, le **+** à côté de la propriété **Style** : le nouveau style lui est appliqué aussitôt. La fenêtre règle le texte, le fond, les marges intérieures et les bordures, avec un exemple.
- **Colorer une ligne sur deux :** cochez la case dans la fenêtre du style. Cela se voit sur la ligne répétée d'un tableau. Si vous avez sélectionné le tableau, le nouveau style va directement sur cette ligne.
- **Appliquer :** choisissez le style dans la propriété **Style** d'un élément.
- **Modifier :** crayon à côté de la propriété **Style**, ou clic droit sur le style dans **Ressources**.
- **Styles appliqués tout seuls :** BIRT applique lui-même certains noms, comme `table-header` à tous les en-têtes de tableau. La fenêtre propose ces noms et le signale.
- **Importer une feuille CSS :** **Ressources > Styles**, bouton d'import. Choisissez un fichier ou collez le CSS, puis cochez les styles à copier. La fenêtre montre ceux qui existent déjà et ce que BIRT ignore. Rien ne change avant **Importer**. Les styles copiés ne suivent plus le fichier d'origine.

### D'où vient une valeur ?
Sous une propriété de mise en forme, une ligne dit d'où vient la valeur : « Vient du style « Important » », ou d'une colonne, d'une ligne, d'un tableau. Si l'élément a sa propre valeur, la ligne dit ce qu'elle remplace. Un clic sur la ligne sélectionne la source. La flèche ronde à droite enlève la valeur propre.

### Renommer partout
Quand vous renommez un style, un jeu de données ou une colonne, BIRT Studio annonce d'abord combien d'autres endroits changent. Après votre accord, il change tout en une fois, et un seul `Cmd+Z` annule tout. Si un graphique lit la colonne, le nom n'est pas changé et un message le dit.

### Éditeur de formule (bouton `fx`)
Chaque champ qui contient une expression BIRT a un bouton **`fx`** : dans l'inspecteur ROM (visibilité, mise en forme conditionnelle, filtres, tris, paramètres, table des matières, variables de page...), dans l'atelier **Colonnes, totaux et groupes**, et sous le champ **Content** des textes, avec un bouton par partie dynamique (`<VALUE-OF>`).
- **À gauche :** les colonnes disponibles à cet endroit, les paramètres, les variables et les fonctions. Un clic insère au curseur. Les colonnes portent déjà le bon préfixe (`row`, `row._outer` ou `dataSetRow`). Les groupes marqués **Axelor seulement** (`I18n`, `ImageTool`) peuvent manquer dans l'aperçu.
- **Remplacer une colonne par une autre :** ouvrez `fx`, cliquez sur la nouvelle colonne, puis sur **Appliquer**. Plus rapide : un double-clic sur la colonne remplace toute l'expression et applique.
- **Au centre :** l'éditeur, avec autocomplétion des colonnes et des fonctions.
- **En bas :** l'erreur de syntaxe avec sa ligne. C'est un avertissement : vous pouvez quand même appliquer. Rien n'est exécuté pendant la frappe. Le bouton **Calculer sur la première ligne** lance le jeu de données et montre la valeur obtenue. Sans réponse après 6 secondes, le calcul est abandonné et le message le dit.
- **JavaScript ou Constante :** le type d'origine est gardé. Il ne change que si vous le changez dans la liste en haut à droite.
- **`Cmd+Entrée`** applique, **`Échap`** annule. Une fois les fenêtres fermées, un seul `Cmd+Z` annule une application.
- **Rapport modifié entre-temps :** si le texte d'origine a changé pendant que l'éditeur était ouvert, **Appliquer** refuse et votre texte reste affiché. Copiez-le, puis rouvrez `fx`.

---

### Masquer un élément selon les données

Dans **Propriétés > Visibilité > Ajouter**, choisissez **Quand…**, une colonne ou un paramètre, un test et une valeur. La règle s'affiche en toutes lettres, par exemple « Masqué partout quand Prix est vide ». **Selon un script** garde la main sur les cas particuliers.

### Versions d'un BIRT

Cliquez sur l'icône de branche **Versions et Git**. Git doit être installé sur l'ordinateur. Aucun compte en ligne n'est nécessaire.

- **Versions locales** garde une version après un enregistrement ou un aperçu PDF si le BIRT a changé. Pour revenir sur les modifications intermédiaires, utilisez **Annuler**. **Enregistrer une version** permet de conserver un état précis, même si les versions automatiques sont désactivées. Le champ de recherche retrouve les noms et les modifications. Le signet affiche uniquement les versions nommées.
- **Comparer** montre ce qui changerait dans le BIRT ouvert. **Restaurer** garde d'abord l'état actuel puis remplace le contenu de l'éditeur. Vous pouvez annuler cette opération. Le fichier sur disque ne change que lorsque vous l'enregistrez.
- **Git** affiche la branche, l'état du fichier sur disque et les 50 derniers commits concernant ce fichier à son emplacement actuel. Vous pouvez les comparer au BIRT ouvert, y revenir avec **Restaurer**, et faire un commit : voir [Un BIRT dans Git](#un-birt-dans-git).

#### Un BIRT dans Git

Les versions locales sont pour vous. Git garde l'historique d'un dossier, que vous pouvez partager avec une équipe. Tout se passe dans **Versions et Git**, onglet **Git**.

1. Si le dossier n'a pas de dépôt, cliquez sur **Commencer avec Git**. Un historique vide est créé dans le dossier affiché. Aucun commit n'est fait. Ce bouton n'est pas proposé dans votre dossier personnel ni à la racine d'un disque.
2. Lisez le message proposé d'après vos changements, et modifiez-le si besoin.
3. Cliquez sur **Commit**, ou sur **Enregistrer et commit** si le BIRT n'est pas encore enregistré.

Si d'autres BIRT du dossier ont changé, une liste s'affiche au-dessus du message :

- Cochez ce que doit contenir le commit. Au départ, seuls le BIRT ouvert et les fichiers modifiés qu'il utilise sont cochés.
- Chaque ligne dit si le fichier est modifié, nouveau, supprimé ou renommé. **Comparer** montre les changements d'un BIRT sans l'ouvrir. Un mot de passe n'y est jamais affiché.
- Les images, bibliothèques, feuilles de style, scripts et messages qu'un BIRT utilise sont sous lui et suivent sa case. Vous pouvez décocher chacun d'eux.
- **Ce dossier** montre le dossier du BIRT ouvert et ses sous-dossiers. **Tout le dépôt** montre le reste. Ce choix est gardé.
- Les autres fichiers modifiés (du code Java, par exemple) sont seulement comptés. Un fichier utilisé mais rangé hors du dépôt, écarté par une règle de Git (`.gitignore`) ou rangé dans un autre dépôt est signalé : l'équipe ne le recevra pas.
- Au plus 200 lignes sont affichées. Seul ce qui est affiché peut être coché. Les fichiers dont BIRT Studio ne peut pas savoir s'ils ont changé viennent en dernier.
- Si un fichier coché change après la lecture de la liste, rien n'est fait et son nom est donné.

- Le commit ne contient que ce qui est coché, ou ce BIRT seul s'il n'y a pas de liste. Un BIRT ouvert, non enregistré et non coché, n'est ni enregistré ni mis dans le commit. Vos autres fichiers, même déjà préparés (staged), restent comme ils sont. Seul un contrôle du dépôt pourrait en ajouter.
- Votre nom, votre signature et les contrôles de l'équipe (hooks) s'appliquent, comme dans un terminal. Si le dépôt lance ses propres programmes, BIRT Studio donne leurs noms et demande votre accord une fois, puis de nouveau si l'un d'eux est modifié. Un autre fichier appelé par ces programmes peut changer sans que la question revienne.
- Si un fichier du commit contient un mot de passe qui n'est pas encore dans Git, vous êtes prévenu avant : Git le garderait pour toujours. Seul l'endroit est dit, jamais la valeur.
- Si Git ou un contrôle refuse, sa réponse s'affiche et votre message reste. Après 60 secondes, le contrôle est arrêté. Il a encore jusqu'à 15 secondes pour remettre en place les fichiers qu'il avait mis de côté. S'il faut l'arrêter de force (toujours le cas sous Windows), un message vous demande de vérifier vos autres fichiers avec `git status`.
- Si Git ne connaît pas votre nom, deux commandes sont proposées, avec **Lancer dans le terminal**.
- Votre message reste jusqu'au commit, même si vous fermez la fenêtre, tant que BIRT Studio est ouvert.
- Avec Git LFS, BIRT Studio sait si un fichier a changé. Si Git garde le fichier sous une autre forme encore (par un filtre), il ne peut pas le savoir. Un commit qui ne contient pas le BIRT lui-même ne peut être ni comparé ni restauré.
- Si un dossier a pris le nom d'un fichier que Git connaît, ou l'inverse, ce fichier ne peut pas être coché : renommez l'un des deux.
- Si seules les majuscules du nom ont changé, faites d'abord ce changement dans le terminal avec `git mv`.
- Un commit reste sur votre ordinateur tant que vous ne cliquez pas sur **Envoyer** : voir [Recevoir et envoyer](#recevoir-et-envoyer). Les branches se gèrent dans le terminal. L'IA ne peut ni faire de commit, ni recevoir, ni envoyer.

#### Recevoir et envoyer

Dans l'onglet **Git**, une ligne sous la branche dit ce qu'il y a à recevoir de l'équipe et à lui envoyer.

- **Vérifier** interroge le serveur (`git fetch`). Rien ne change dans vos fichiers. BIRT Studio n'interroge jamais le serveur sans un clic.
- **Recevoir** (`git pull`) montre les commits qui arrivent, puis met leurs fichiers en place.
- **Envoyer** (`git push`) montre l'adresse et les commits qui partent. Si l'équipe a envoyé quelque chose entre-temps, rien n'est forcé : recevez d'abord.

Si vous et l'équipe avez changé le même BIRT, BIRT Studio ne mélange jamais les deux versions. Pour chaque BIRT, cliquez sur **Comparer**, puis choisissez **Garder la mienne** ou **Prendre celle** de l'équipe. L'autre version reste dans l'historique Git.

- Si le BIRT ouvert change, son état actuel est d'abord gardé dans les **Versions locales**, puis le BIRT est relu. **Annuler** ne revient pas avant la réception : utilisez **Restaurer** dans les versions. S'il a des modifications non enregistrées, rien n'est reçu.
- Si un fichier qui arrive remplacerait un travail sans commit, ou un fichier que Git ne connaît pas, rien n'est reçu et ce fichier est nommé.
- Si la réception s'arrête au milieu (disque plein, dossier fermé), BIRT Studio remet les fichiers comme avant. S'il ne peut pas tous les remettre, il les nomme : n'en faites pas de commit, libérez de la place ou ouvrez le dossier, puis cliquez de nouveau sur **Recevoir**.
- Si un autre fichier (texte, `.properties`) a changé des deux côtés au même endroit, rien n'est reçu : la fusion se fait dans le terminal.
- Avant un envoi, BIRT Studio cherche les mots de passe dans les BIRT et les fichiers `.properties` de tous les commits qui partent, même ceux faits dans le terminal. Il demande avant de les envoyer et dit seulement où ils sont.
- L'envoi demande d'abord au serveur ce qu'il a. S'il manque là-bas plus de commits que ceux montrés, rien ne part et la liste est mise à jour.
- Si vos propres réglages Git envoient à une autre adresse (`pushInsteadOf`, `pushurl`), c'est cette adresse qui est montrée. Si c'est le dépôt qui le demande, ou s'il y a plusieurs adresses, vous pouvez vérifier et recevoir, mais l'envoi se fait dans le terminal.
- Au premier envoi d'une branche, l'adresse est montrée et une question est posée.
- BIRT Studio ne demande et ne garde aucun mot de passe du serveur : Git utilise la connexion de votre ordinateur. Si elle est refusée, lancez `git fetch` dans le terminal, puis revenez vérifier.
- **Arrêter** arrête l'échange avec le serveur, qui s'arrête aussi seul après 2 minutes. Pendant la mise en place des fichiers, ce bouton disparaît. Après un envoi arrêté, le serveur travaille parfois encore : vérifiez de nouveau avant de renvoyer.
- Si le dépôt a ses propres programmes (hooks, par exemple), ils sont nommés et rien n'est lancé avant votre accord.
- Pour obtenir un dépôt la première fois (`git clone`) ou créer un dépôt sur un serveur, utilisez le terminal ou le site du serveur.

Dans **Réglages > Versions**, vous pouvez désactiver les versions automatiques et choisir leur durée de conservation (90 jours par défaut). Après 24 heures, seule la dernière version automatique de chaque heure est conservée. Les versions manuelles, les versions nommées et la plus récente échappent au nettoyage. Chaque version locale contient le BIRT entier, y compris les mots de passe des bases de données.

### Modèles et polices

**Nouveau BIRT** propose des modèles qui fonctionnent sans base de données : facture, commande, bon de livraison, liste, lettre, étiquettes. Vous pouvez aussi enregistrer vos propres BIRT comme modèles. **Réglages > Polices** montre des polices gratuites, chacune dessinée avec ses propres lettres : cliquez sur **Télécharger** pour l’utiliser dans le PDF. **Détails** donne l’auteur et la licence. L’onglet **Sur cet ordinateur** montre les polices que vous avez déjà. Le serveur qui produit le BIRT final doit avoir les mêmes polices.

### Notes de l'éditeur de code

L'éditeur explique une erreur au bout de sa ligne, signale les noms inconnus dans les scripts, souligne les fautes d'orthographe des textes, montre les couleurs et écrit le nom de l'élément après sa balise fermante. Chaque aide se règle dans **Réglages > Apparence > Éditeur de code**.

## 4. Organisation de l'espace de travail

- **4 panneaux activables à la demande :** `Code` · `Visuel + ROM` · `Aperçu` · `Chat IA` dans la barre supérieure. L'affichage par défaut ouvre **Code + Visuel + ROM** pour garder un espace lisible.
- **Ouvrir un rapport en 2 étapes :** cliquez sur le nom du rapport en haut à gauche, choisissez ou collez un dossier (**1**), puis filtrez par nom et cliquez sur le rapport (**2**). Coller directement le chemin d'un fichier `.rptdesign` l'ouvre aussitôt.
- **Lire le canevas :** les colonnes de données apparaissent entre crochets (`[COLONNE]`) et les expressions sous leur nom court (`fmt(prix)` = valeur formatée, `a | b` = l'une ou l'autre selon une condition), soulignés d'un pointillé. Survolez-les pour voir l'expression complète. L'icône ambre (oeil barré) et le trait ambre au-dessus d'une colonne signalent une règle de visibilité.
- **Zoom du canevas :** **Ajuster**, **75%**, **100%** ou **125%** en bas à droite. La page respecte le format et les marges de la page maître.
- **Tout est redimensionnable :** glissez les séparateurs entre les panneaux principaux, entre la Structure du corps et le Canevas, ainsi qu'au-dessus de l'inspecteur ROM. Vos largeurs et panneaux actifs sont conservés automatiquement.
- **Français / Anglais et thème Clair / Sombre :** boutons dédiés en haut à droite.
- **Fichier modifié par un autre programme :** si Eclipse, Git ou un agent modifie le BIRT ouvert, un bandeau le dit en quelques secondes. **Recharger** prend sa version, **Garder ma version** continue avec la vôtre.
- **Orthographe :** les mots inconnus sont soulignés dans les labels et les textes de la page, à l'écran seulement. Pour l'arrêter : **Réglages > Apparence > Visuel**.
- **Me prévenir quand c'est fini :** dans **Réglages > Général**, un message de l'ordinateur annonce la fin d'un long aperçu ou d'une réponse de l'IA quand vous êtes ailleurs.
- **Mêmes réglages sur un autre ordinateur :** **Réglages > Général > Réglages dans un fichier**, avec **Exporter** puis **Importer**. Les dossiers et les mots de passe n'y sont pas.
- **Rapports qui contiennent du code Java :** un rapport BIRT peut lancer du code Java dès l'aperçu, avec vos droits : lire ou supprimer vos fichiers, lancer un programme, envoyer des données. Avant la première exécution, BIRT Studio vous montre ce que ce code pourrait faire et vous demande si vous faites confiance au rapport. Sans votre accord, rien ne s'exécute, et vous pouvez toujours lire et modifier le rapport. La réponse est gardée pour ce fichier, jusqu'à ce qu'un autre programme le change. Les rapports ordinaires ne posent pas cette question.
- **Enregistrement sécurisé :** un point orange sur le bouton **Enregistrer** signale des modifications non sauvegardées (avec alerte avant fermeture de l'onglet). Utilisez l'icône **Enregistrer sous** juste à côté pour dupliquer un rapport sans écraser l'original.

### Fichiers et recherche dans tous les BIRT
- La section **Fichiers** de la barre latérale montre vos dossiers de rapports. Un clic droit sur un BIRT permet de l'ouvrir, le dupliquer, le renommer, l'afficher dans le Finder ou l'Explorateur, ou le mettre à la corbeille. Dans un dépôt Git, un point marque les BIRT modifiés ou nouveaux depuis le dernier commit : passez la souris dessus pour lire lequel.
- **Chercher dans tous les BIRT** (`Cmd+Shift+F`, ou `Ctrl+Shift+F` sous Windows et Linux) cherche dans le SQL, les scripts, les textes, les champs ou tout le XML. Cliquez sur un résultat pour ouvrir le BIRT au bon endroit. La recherche lit les fichiers enregistrés.

---

## 5. Raccourcis clavier et gestes souris

Tant qu'une fenêtre est ouverte (`fx`, **Colonnes, totaux et groupes**, aperçu des données...), les raccourcis de la page sont inactifs. `Échap` ferme la fenêtre.

**Changer un raccourci :** ouvrez **Réglages > Raccourcis**, cliquez sur les touches d'une action, puis appuyez sur les nouvelles. `Échap` abandonne.

- Si les touches servent déjà, un avertissement nomme l'autre action. **Utiliser ici** les lui prend : elle n'a alors plus de raccourci.
- Certaines touches sont refusées : une lettre seule, celles de l'ordinateur ou du navigateur (`Cmd+W`...) et, pour le code, celles du texte (`Cmd+C`...).
- La flèche d'une ligne remet ses touches d'origine, **Tout réinitialiser** les remet toutes.
- Vos choix sont gardés après un redémarrage. Les menus et les infobulles les affichent.
- Les touches du chat et celles d'un texte en cours de saisie (copier, coller, annuler) ne changent pas.

Le tableau donne les touches d'origine.

| Raccourci / Geste | Action |
|---|---|
| `Cmd+S` / `Ctrl+S` | Appliquer les modifications Code en attente et enregistrer le `.rptdesign` |
| `Cmd+Z` / `Ctrl+Z` | Annuler (éditions visuelles, actions IA, renommage par lot, liaison par glisser-déposer et Appliquer XML) |
| `Cmd+Shift+Z` / `Ctrl+Y` | Rétablir |
| `Cmd+Shift+F` | Chercher dans tous les BIRT |
| `F2` | Renommer l'élément sélectionné dans la Structure du corps (tout type d'élément) |
| `Double-clic` (Structure) | Renommage rapide |
| `Double-clic` (Canevas Label/Text) | Édition directe du texte (`Entrée` / `Cmd+Entrée` valide, `Échap` annule) |
| `Clic droit` (Structure ou Canevas) | Menu contextuel (dupliquer, déplacer, fusionner/scinder, lignes/colonnes, supprimer) |
| `Glisser-déposer` (Structure ou Canevas) | Réordonner ou déplacer dans une cellule, le corps ou une page maître |
| `Glisser-déposer` (Données → Tableau) | Lier une colonne (`ComputedColumn` + `Data` + `Label` d'en-tête) en une transaction annulable |
| `Cmd+D` / `Ctrl+D` | Dupliquer l'élément sélectionné |
| `Cmd+C` / `Cmd+V` | Copier et coller l'élément dans un conteneur ou après un voisin. `Cmd+V` / `Ctrl+V` colle aussi une image |
| `Cmd+X` | Couper l'élément, pour le coller ailleurs |
| `Retour arrière` / `Suppr` | Supprimer l'élément sélectionné (hors saisie texte) |

---

## 6. Exemples de prompts efficaces pour le Chat IA

Sélectionnez d'abord un élément (son identifiant et ses propriétés locales sont transmis automatiquement en contexte), puis essayez par exemple :

- **Nettoyer un ancien rapport :**
  > *« Renomme clairement tous les éléments du corps selon leur contenu pour que la structure soit lisible. »* *(ou tapez simplement **`/renommer`**)*
- **Harmoniser une charte graphique :**
  > *« Mets tous les libellés d'en-tête du tableau en gras, police 10pt, texte blanc sur fond `#1e3a8a` avec 6pt de marge interne. »*
- **Grouper et agréger un tableau :**
  > *« Ajoute un groupe `ByProduct` sur `row["PRODUCTNAME"]` avec en-tête et pied, puis crée une agrégation `SUM` sur `TOTALREVENUE`. »*
- **Tester un jeu de données hors ligne :**
  > *« Affiche un aperçu Mock de 5 lignes du jeu de données principal et vérifie s'il contient des instructions DDL. »*
- **Ajuster une mise en page :**
  > *« Ajoute une ligne de pied au tableau principal, fusionne les deux premières cellules et ajoute un libellé "Total" aligné à droite. »*
- **Mise en forme conditionnelle :**
  > *« Ajoute une règle de surbrillance sur l'élément Data sélectionné pour afficher les valeurs négatives en rouge gras (`#b91c1c`). »*
- **Contrôle qualité avant livraison :**
  > *« Génère le rapport en PDF, vérifie s'il y a des erreurs moteur et résume les éventuels problèmes de liaison ou de mise en page. »*
- **Traduction rapide :**
  > *« Traduis tous les textes visibles des Labels du corps en anglais sans toucher aux liaisons Data. »*

---

## 7. La suite de la feuille de route et guide de recette

Pour dérouler un scénario de test complet de bout en bout (Phases 0, 1 et 2A, incluant `ClassicModels` et `Invoice.rptdesign` d'Axelor), consultez le **[Guide de test & recette QA](TEST_GUIDE.md)**.

BIRT Studio évolue par phases successives (voir le détail dans [ROADMAP.md](ROADMAP.md)) :
- **Phases 0 et 1 (terminées) :** IDE 4 panneaux, inspecteur `rom.def` complet, aperçu préchauffé, 8 CLI IA + MCP, édition directe sur canevas, glisser-déposer, outils Table/Grille, pages maîtres, aperçu des images et annulation du XML.
- **Phase 2A (terminée) :** **Explorateur de Données** (`Structure | Données`), création JDBC/Flat File/XML/Scripté, badges `beforeOpen`/`DDL`, **Aperçu des données Live + Mock hors ligne + garde DDL**, **glisser-déposer de colonnes sur Tableau**, **Atelier Colonnes, totaux et groupes** (`Bindings`, agrégations `SUM`/`COUNT`/`AVG`/`MIN`/`MAX`/`RUNNINGSUM`, `Groupes`, `Tri`, `Filtres`) et 5 nouveaux outils MCP.
- **Phase 2B (en cours) :** **éditeur d'expression** (bouton `fx`) construit et relu, à tester. Ensuite : formulaire de visibilité et vue d'héritage des styles.
- **Phase 2C :** cœur de compatibilité **Axelor** (épinglage de version de schéma, profils de connexion lecture seule, shims `ImageTool`/`I18n`, polices DejaVu, contrôles CI) et ergonomie avancée inspirée d'Oleafly (palette `⌘K`, aperçu résilient avec dernier PDF valide, presets de mise en page).
- **Phase 3 :** gestion des bibliothèques `.rptlibrary` et modèles `.rpttemplate`, panneau de diagnostics (`checkReport()`) et Preflight, points de contrôle automatiques, exports XLSX/DOCX/PPTX et comparaison visuelle PDF avant/après.
- **Phase 4 :** application autonome sans installation d'Eclipse, espace multi-onglets, diff Git sémantique pour les `.rptdesign` et site web de documentation dédié.
