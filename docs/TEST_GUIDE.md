# Guide de test & recette QA : BIRT Studio (Phases 0, 1 et 2A)

Ce guide permet de tester méthodiquement l'ensemble des fonctionnalités livrées dans **BIRT Studio** depuis le début du projet (Phases 0, 1 et 2A), afin de valider la qualité fonctionnelle, la réversibilité (`Cmd+Z`) et la compatibilité avec des rapports réels comme `ClassicModelsTopSellingProducts.rptdesign` et `Invoice.rptdesign` (Axelor).

**Suivi :** remplacez `[ ]` par `[x]` pour chaque test réussi. En cas de problème, mettez `[!]` et notez ce que vous avez vu à la fin de la ligne.

**Libellés :** en français, l'option **Termes Eclipse BIRT en anglais** est activée par défaut. Les panneaux et propriétés gardent donc leurs noms BIRT (**Outline**, **Data**, **Resources**, **Properties**, **Font & Text**, **Font family**, **Font size**, **Spacing**, **Visibility**, **Highlight rules**, **Map rules**...). Si vous désactivez l'option, ils deviennent **Structure**, **Données**, **Ressources**, **Propriétés**, **Texte**, **Police**, **Taille**, **Espacement**, **Visibilité**, **Couleurs selon la valeur**, **Textes selon la valeur**... Les étapes ci-dessous suivent le réglage par défaut.

---

## Prérequis et lancement

### 1. Lancer la suite de tests automatisés (TDD / API / Rendu)
Avant ou après vos tests manuels, lancez la suite de tests automatisés de bout en bout (elle démarre des instances isolées du daemon Java et du pont Node sur des ports dédiés) :

```bash
./scripts/test.sh
```

Le script lance au maximum deux fichiers de tests en parallèle. Pour les exécuter un par un, utilisez `BIRT_TEST_CONCURRENCY=1 ./scripts/test.sh`.

Résultat attendu : tous les tests passent, sauf 8 échecs connus, dus à un rapport d'exemple modifié hors du projet. Ils couvrent l'ouverture, la création de Data Sources/Data Sets, la Garde DDL, l'aperçu Mock/Auto, le binding avec `Cmd+Z` atomique, les groupes de tableau et le rendu PDF préchauffé.

**Tests de l'interface dans un vrai navigateur** (dix parcours : ouvrir, modifier, enregistrer, aperçu, export, XML, vérification, deux onglets, chat avec une fausse IA, versions) :

```bash
./scripts/test-e2e.sh
./scripts/test-e2e.sh --test-name-pattern='^4'   # un seul parcours
```

Le script installe Playwright dans `scripts/tests-e2e` la première fois et compile l'application à part, dans `scripts/tests-e2e/.cache`, seulement quand le code a changé. S'il manque Chromium, les tests sont ignorés et la commande à lancer s'affiche. Lancez-le avant et après tout changement important de l'interface.

### 2. Lancer BIRT Studio en local
- **Mode développement (recommandé pour le rechargement à chaud de l'interface et le mode IA *Développeur*) :**
  ```bash
  ./scripts/dev.sh
  # Le navigateur s'ouvre sur http://localhost:4172
  ```
- **Mode production (bundle compilé sur un seul port) :**
  ```bash
  ./scripts/start.sh
  # Le navigateur s'ouvre sur http://127.0.0.1:4171
  ```

---

## Partie 1 : Socle IDE & Inspection (Phase 0)

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [x] | **1.1** | **Ouverture, Récents et Enregistrer sous** | Ouvrez `ClassicModelsTopSellingProducts.rptdesign`. Modifiez une propriété, vérifiez l'apparition du point orange sur **Enregistrer**, puis cliquez sur **Enregistrer sous** (`Save As`) pour enregistrer une copie de test. Fermez/rouvrez le menu **Ouvrir** et vérifiez la liste **Récents**. | Le rapport s'ouvre instantanément, la copie est créée sans écraser l'original et l'historique **Récents** se met à jour. |
| [x] | **1.2** | **Disposition des 4 panneaux** | Sans réglage mémorisé, **Code** et **Visuel** sont ouverts, avec les **Properties** sous le canevas et le volet **Outline / Data / Resources** tout à gauche de la fenêtre. Activez **Aperçu** et **IA** dans la barre supérieure, puis glissez les séparations entre panneaux. Rechargez la page. | Les 4 panneaux se redimensionnent fluidement et vos largeurs / panneaux actifs sont mémorisés. |
| [x] | **1.3** | **Éditeur Monaco (XML, Scripts JS, SQL) & `Cmd+S`** | Cliquez sur un élément sur le canevas (Monaco défile sur son `id="..."`). Ouvrez l'onglet **Scripts** sur un élément scripté, puis l'onglet **SQL** après avoir sélectionné un jeu de données. Faites une petite édition et appuyez sur `Cmd+S`. | La synchronisation sur `id="..."` est immédiate ; `Cmd+S` applique automatiquement les modifications Code en attente avant d'enregistrer sur disque. |
| [x] | **1.4** | **Outline du corps & renommage universel (`F2`)** | Dans **Outline** (volet à l'extrême gauche), filtrez par mot-clé. Sélectionnez un `Row`, un `Cell` ou un `Column`, appuyez sur `F2` (ou double-cliquez) et donnez un nom explicite (ex. `Ligne en-tête tableau`). Ouvrez et repliez la section **Resources** du volet. | Même les éléments structurels anonymes dans Eclipse BIRT acceptent un nom clair, conservé proprement dans les métadonnées BIRT standard. |
| [x] | **1.5** | **Inspecteur ROM complet (`rom.def`)** | Sélectionnez un élément, tapez `bordure` ou `padding` dans **Chercher un réglage...**, cliquez sur **Modifiés seulement** (icône de filtre si le panneau est étroit), modifiez une valeur puis cliquez sur `↺` pour la réinitialiser. Ajoutez puis supprimez une règle structurée (**Visibility**, **Highlight rules** ou **Map rules**). | Toutes les propriétés `rom.def` sont accessibles instantanément ; le point bleu signale une surcharge locale et `↺` revient à la valeur héritée/par défaut. |
| [x] | **1.6** | **Aperçu PDF / HTML préchauffé** | Ouvrez **Aperçu**, basculez entre **PDF** et **HTML**, vérifiez le temps affiché (~336 ms PDF / ~136 ms HTML). Testez **Paramètres**, décochez **Aperçu automatique** dans le menu **...** (vérifiez que l'aperçu se met en pause puis relancez avec **Générer**) et cliquez sur **Télécharger**. | Le PDF et le HTML se génèrent depuis le modèle en mémoire sans enregistrer ; le téléchargement renvoie un fichier valide. |
| [x] | **1.7** | **Langue FR/EN & Thème Clair/Sombre** | En haut à droite, cliquez sur le bouton **FR** / **EN**, puis sur l'icône lune / soleil (**Mode sombre / Mode clair**). | Toute l'interface (dont les onglets et menus) bascule proprement sans perte de contexte. |
| [x] | **1.8** | **Lien vers un élément pour l'IA** | Faites un clic droit sur un élément (canevas, **Outline**, ou **Aperçu**), puis **Demander à l'IA**. Écrivez une demande et envoyez-la. | Une étiquette au nom de l'élément apparaît dans le chat. L'IA modifie le bon élément. |
| [x] | **1.9** | **Modifications non enregistrées** | Modifiez une propriété, regardez l'**Aperçu**, puis ouvrez un autre rapport. | Le point orange reste visible après l'aperçu. Une fenêtre propose **Enregistrer et ouvrir**, **Ne pas enregistrer** ou **Annuler**. |
| [x] | **1.10** | **Éléments masqués** | Dans **Visibility**, mettez **Display** sur **No Display** pour un `Label`, puis pour la `Row #25` de `ClassicModelsTopSellingProducts`. | L'élément est estompé avec un oeil barré sur le canevas et disparaît du PDF. Pour la `Row #25`, la barre bleue disparaît. |
| [x] | **1.11** | **Clic dans l'aperçu** | Ouvrez **Code**, **Visuel** et **Aperçu**. Dans le PDF, cliquez sur un titre, puis sur une ligne du tableau. Recommencez en **HTML**, y compris sur le graphique. Enfin, sélectionnez un élément dans l'**Outline**. | L'élément cliqué est encadré en bleu dans l'aperçu et sélectionné partout ; sa ligne est colorée dans le XML. L'élément choisi dans l'**Outline** apparaît dans l'aperçu, qui défile si besoin. |
| [x] | **1.12** | **Lecture du PDF** | Glissez la souris sur un texte du PDF, zoomez, défilez jusqu'à la dernière page, puis modifiez un élément. | Le texte se sélectionne et peut être copié. Après la modification, le PDF se met à jour sans page blanche et reste au même endroit. |
| [x] | **1.13** | **Réglages sans effet en PDF** | Sélectionnez une `Cell` et ouvrez **Spacing** dans l'inspecteur. | Les quatre marges portent l'étiquette **pas en PDF**, pas les espacements intérieurs. |
| [x] | **1.14** | **Valeurs libres dans l'inspecteur** | Sur un `Label`, onglet **Font & Text** des **Properties** : tapez `13pt` dans **Font size**, `Courier New` dans **Font family** (la flèche propose aussi les polices du rapport, de l'ordinateur et les familles génériques), cliquez sur la pastille de **Font color** pour ouvrir le sélecteur de couleurs (carré saturation/luminosité, curseur de teinte, modes **Hex** / **RGB** / **HSL** — **Hex** par défaut —, champ de couleur et palette), choisissez un mode, puis une valeur proposée avec la flèche à droite du champ. Enregistrez. (Option désactivée : onglet **Texte** des **Propriétés**, champs **Taille**, **Police** et **Couleur du texte**.) | Les valeurs libres sont acceptées et enregistrées dans le rapport, et la couleur s'affiche et s'enregistre en hexadécimal (`#RRGGBB`) quel que soit le mode de saisie choisi. La flèche propose toutes les valeurs usuelles. Seuls les réglages à choix fermé (ex. **Style**) restent des listes. |
| [ ] | **1.15** | **Groupe de propriétés conservé** | Sur un `Label`, ouvrez l'onglet **Font & Text** des **Properties**, puis rechargez la page et sélectionnez de nouveau le `Label`. Rechargez encore avec un autre groupe, par exemple **Border**. | Après chaque rechargement, les **Properties** reviennent sur le groupe qui était ouvert. |
| [ ] | **1.16** | **Infobulles des champs** | Survolez **Font family**, **Font size** et **Font color**, puis atteignez-les avec `Tab`. Ouvrez ensuite le sélecteur de **Font color** : l'infobulle doit disparaître. Recommencez en anglais. | Chaque champ montre une infobulle propre qui explique ce qu'il fait et comment le modifier, avec son nom technique et son type en pied. L'infobulle ne bloque ni la saisie ni la sélection, et s'efface quand un sélecteur s'ouvre. |

---

## Partie 2 : Édition visuelle directe (Phase 1)

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [x] | **2.1** | **Édition directe de texte au double-clic** | Double-cliquez sur un `Label` sur le canevas, modifiez le texte, appuyez sur `Entrée`. Double-cliquez sur un bloc `Text`, modifiez, testez `Échap` (annulation) puis `Cmd+Entrée` (validation). | Le texte est mis à jour sur le canevas, dans l'**Outline**, dans le XML et dans l'Aperçu. |
| [x] | **2.2** | **Glisser-déposer (Outline et Canevas)** | Saisissez un élément (`Label`, `Data`, `Text`) et glissez-le avant/après un voisin (repère bleu horizontal) ou dans une autre `Cell` (encadré bleu), d'abord depuis l'**Outline** puis directement sur le **Canevas**. | L'élément est déplacé proprement via `SlotHandle.shift` / `SlotHandle.move`, annulable avec `Cmd+Z`. |
| [x] | **2.3** | **Redimensionnement visuel colonnes / lignes** | Survolez le bord droit d'une cellule de Table/Grid et glissez pour élargir la colonne ; glissez le bord inférieur d'une ligne pour changer sa hauteur. | `ColumnHandle.width` et `RowHandle.height` se mettent à jour en direct et restent annulables. |
| [x] | **2.4** | **Outils Table & Grid** | Utilisez la barre contextuelle ou le clic droit sur une cellule/table : insérer une ligne (`header`, `detail`, `footer`), insérer une colonne, **Fusionner à droite**, **Fusionner vers le bas**, **Scinder la cellule**, puis supprimer ligne/colonne. | Les fusions transfèrent le contenu des cellules absorbées sans perte ; chaque opération est atomique. |
| [x] | **2.5** | **Master Page, Page Header / Page Footer & `AutoText`** | Dans la zone pointillée en haut ou en bas de la feuille, cliquez sur **`+Label`** puis **`+N° Page`** (`AutoText`). | Si la zone maître contient déjà un élément, BIRT Studio encapsule automatiquement l'existant et le nouvel élément dans une grille 1×2 en une seule transaction annulable. |
| [x] | **2.6** | **Rendu réel des images** | Sur `ClassicModelsTopSellingProducts.rptdesign`, vérifiez l'affichage de l'image directement sur le canevas visuel. | L'image réelle s'affiche via `/api/image/{id}` (au lieu d'un simple cadre vide). |
| [x] | **2.7** | **Menus contextuels & raccourcis clavier** | Testez le clic droit dans l'**Outline** et sur le Canevas, ainsi que `Cmd+D` (dupliquer), `Cmd+C` / `Cmd+V` (copier/coller) et `Suppr` / `Retour arrière` (supprimer). | Toutes les actions répondent immédiatement et s'affichent dans le panneau visuel et le XML. |
| [x] | **2.8** | **Annulation unifiée (`Cmd+Z` / `Cmd+Shift+Z`) y compris après XML** | Modifiez un texte directement dans le panneau **Code (XML)**, cliquez sur **Appliquer**, puis appuyez sur `Cmd+Z` puis `Cmd+Shift+Z`. Refaites-le avec les boutons **Annuler / Rétablir** de la barre du panneau Code ou Visuel. | Même **Appliquer** est annulable et rétablissable sans casser la synchronisation entre les panneaux. |

---

## Partie 3 : Données, Aperçu Live/Mock & Atelier Tableaux (Phase 2A)

### 3.1 Explorateur de données (`Outline | Data`) et création

1. [x] Dans le volet tout à gauche de la fenêtre, ouvrez la section **Data**.
2. [x] Vérifiez l'affichage des **Data Sources** (avec leur type d'extension) et des **Data Sets** (déployables pour voir chaque colonne avec son type BIRT).
3. [x] Cliquez sur le **`+`** des **Data Sources** (**Nouvelle source de données**) :
   - Vérifiez que les champs ont des libellés ordinaires : **Nom de la source**, **Type de base**, **Adresse de la base**, **Utilisateur de la base**, **Mot de passe**.
   - Choisissez **Base de données**, puis un **Type de base** (PostgreSQL, MySQL, SQLite ou H2) : le bouton choisi reste visiblement sélectionné.
   - Sélectionnez du texte dans **Adresse de la base** en glissant la souris hors du champ : la fenêtre reste ouverte.
   - Créez une source **Script** (ex. `TestScriptDS`) puis une source **Base de données** (ex. `TestJdbcDS` avec `org.postgresql.Driver` et adresse `jdbc:postgresql://exemple.invalid:5432/demo`), ou testez **Fichier XML** (les fichiers CSV ne sont pas encore lus).
   - Appuyez sur **`Cmd+Z`** : la dernière source créée disparaît immédiatement, la précédente reste intacte.
4. [x] Cliquez sur le **`+`** des **Data Sets** (**Nouveau jeu de données**) :
   - Créez un jeu **Script** (ex. `MockOrdersDS` rattaché à `TestScriptDS`) avec 3 colonnes (`order_id: integer`, `customer_name: string`, `total_amount: decimal`) et/ou un jeu **Requête**.
   - Vérifiez que les colonnes apparaissent bien sous le jeu de données et que `Cmd+Z` annule proprement.
5. [x] **Avertissement sur le mot de passe** : dans **Nouvelle source de données**, choisissez **Base de données**. Sous **Mot de passe**, un texte prévient qu'il est enregistré dans le fichier du rapport, seulement encodé (base64).

### 3.2 Aperçu des données (`Automatique | Vraies données | Lignes inventées`)

1. [x] Sur `ClassicModelsTopSellingProducts.rptdesign`, cliquez sur l'icône **Aperçu** à droite du jeu de données principal :
   - En mode **Vraies données** : les vraies lignes ClassicModels s'affichent dans la table d'aperçu avec leurs colonnes typées. En mode **Automatique**, si la base ne répond pas, un message d'échec s'affiche avec le bouton **Voir des lignes inventées** ; aucune ligne inventée n'est montrée sans ce clic.
   - Basculez sur le mode **Lignes inventées** : des lignes synthétiques typées sont générées instantanément sans interroger la source de données, avec la mention **Lignes inventées · hors ligne** et le rappel que ce ne sont pas les vraies données.
2. [x] Sur votre jeu `MockOrdersDS` (Scripted sans base), cliquez sur **Aperçu** en mode **Lignes inventées** : vérifiez que `order_id` est numérique, `customer_name` est une chaîne et `total_amount` est décimal.

### 3.3 Glisser-déposer une colonne sur une cellule de Table

**BIRT à utiliser :** ouvrez `ClassicModelsTopSellingProducts.rptdesign` (ou une copie faite avec **Enregistrer sous** si vous voulez conserver le résultat). La **Table** déjà présente dans ce rapport ne convient pas à ce test : ses deux cellules de détail et ses deux cellules d'en-tête sont déjà remplies. Créez une table vide dédiée sur ce même rapport :

1. [x] Dans le canevas, cliquez sur une zone vide sous la table existante (ou sélectionnez le corps du rapport), puis cliquez sur **Insérer > Table** dans la barre d'outils au-dessus du canevas. Une nouvelle **Table** vide à 3 colonnes apparaît, avec les lignes **En-tête**, **Détail** et **Pied**.
2. [x] Dans le volet tout à gauche, ouvrez l'onglet **Data** et déployez le jeu de données **Total Sales By Product** : les colonnes `PRODUCTNAME` et `TOTALREVENUE` sont listées.
3. [x] Saisissez `PRODUCTNAME` (ou `TOTALREVENUE`) dans **Data**, puis **glissez-la sans relâcher** sur une cellule de la ligne **Détail** de la nouvelle table. Pendant le survol, la cellule cible se cadre en vert et affiche **Déposer pour lier la colonne**. Relâchez à cet endroit.
4. [x] Vérifiez les effets suivants, créés en une seule opération :
   - la nouvelle **Table** est reliée au jeu de données **Total Sales By Product** (propriété **Data Set** de la table) ;
   - la liaison `PRODUCTNAME` est ajoutée dans `boundDataColumns` de la **Table** (visible dans **Colonnes, totaux et groupes**, onglet **Colonnes & totaux**, et dans le XML) ;
   - un élément `Data` relié à `PRODUCTNAME` apparaît dans la cellule de **Détail** ciblée ;
   - un `Label` d'en-tête portant `PRODUCTNAME` est inséré dans la cellule d'**En-tête** de la même colonne.
5. [x] Appuyez sur **un seul `Cmd+Z`** : la liaison, le `Data`, le `Label` d'en-tête et le lien au jeu de données sont tous annulés d'un coup.

**À savoir :** le `Label` d'en-tête n'est créé automatiquement que lorsque la colonne est déposée sur une cellule de la ligne **Détail**, que la table possède une ligne d'**En-tête** et que la cellule d'en-tête au-dessus est vide. Un dépôt sur une cellule d'**En-tête** ou de **Pied** ajoute seulement un élément `Data` dans cette cellule, sans créer de `Label`. Un dépôt sur la table déjà remplie de `ClassicModelsTopSellingProducts.rptdesign` n'ajoute pas de nouvel en-tête : c'est pourquoi ce test utilise une nouvelle table vide.

### 3.4 Pas à pas détaillé : l'Atelier `Colonnes, totaux et groupes` (Table Data Workbench)

**Comment ouvrir l'Atelier `Colonnes, totaux et groupes` (3 accès au choix) :**
1. **Depuis le canevas :** cliquez directement sur le badge **`Colonnes, totaux et groupes`** affiché sur l'en-tête de la **Table** sur la feuille visuelle.
2. **Depuis la barre d'outils du canevas :** sélectionnez la **Table** (ou une cellule à l'intérieur) puis cliquez sur **`Colonnes, totaux et groupes`** dans la barre d'outils contextuelle au-dessus du canevas.
3. **Depuis le menu contextuel :** faites un **clic droit** sur la **Table** (dans l'**Outline** ou sur le canevas) puis choisissez **`Colonnes, totaux et groupes`**.

**Quoi tester dans chacun des 4 onglets de l'Atelier :**

1. [x] **Onglet 1 : `Colonnes & totaux`**
   - Consultez la liste des colonnes liées (`boundDataColumns`) de la **Table**.
   - Cliquez sur **Ajouter une colonne ou un total**, puis choisissez **Total** dans le sélecteur **Colonne | Total** :
     - **Total à calculer** : **`Somme`** (vous pouvez aussi tester `Nombre de lignes`, `Nombre sans doublons`, `Moyenne`, `Plus petite valeur`, `Plus grande valeur`, `Somme cumulée`, `Rang`)
     - **Colonne** : **`TOTALREVENUE`**
     - **Emplacement du total** (optionnel) : à la fin du tableau ou à la fin de chaque groupe.
     - **Texte affiché devant** : par exemple `Total revenus`.
   - Ouvrez **Options avancées** pour régler le **Nom interne** (`sum_totalrevenue`), la **Formule** (`dataSetRow["TOTALREVENUE"]`) et **Ne prendre que certaines lignes** (filtre d'agrégation, facultatif).
   - Cliquez sur **Ajouter** : la liaison `sum_totalrevenue` avec le badge **`Somme`** apparaît immédiatement dans la liste et peut être utilisée dans un élément `Data` (ex. dans le pied de tableau).
   - Vérifiez que `Cmd+Z` retire proprement l'agrégation.

2. [x] **Onglet 2 : `Groupes`**
   - Cliquez sur **Ajouter un groupe** :
     - **Colonne de regroupement** : `PRODUCTNAME`
     - **Ordre** : **Croissant (A à Z, 1 à 9)**
     - Cochez **Ajouter une ligne de titre au début de chaque groupe** et **Ajouter une ligne de total à la fin de chaque groupe**.
     - Ouvrez **Options avancées** pour régler le **Nom du groupe** (`ByProduct`), cocher **Répéter la ligne du début sur chaque page** (`repeatHeader`) et, si besoin, régler **Saut de page avant** / **Saut de page après** (`pageBreakBefore` / `pageBreakAfter`).
   - Cliquez sur **Ajouter** : le groupe apparaît dans la liste et ses nouvelles lignes d'en-tête/pied s'affichent immédiatement dans la **Table** sur le canevas.
   - Cliquez sur le crayon du groupe pour changer **Ordre** en **Décroissant (Z à A, 9 à 1)**, vérifiez la prise en compte, puis supprimez le groupe (ou annulez avec `Cmd+Z`).

3. [x] **Onglet 3 : `Tri`**
   - Cliquez sur **Ajouter un tri**, choisissez **Colonne de tri** = `TOTALREVENUE` et **Ordre** = **Décroissant (Z à A, 9 à 1)**, puis **Ajouter**.
   - Vérifiez dans le panneau **Aperçu** que l'ordre des lignes de la **Table** reflète le nouveau tri.

4. [x] **Onglet 4 : `Filtres`**
   - Cliquez sur **Ajouter un filtre**, choisissez **Colonne** = `TOTALREVENUE`, **Comparaison** = **est supérieur à (>)**, **Valeur** = `15000`, puis **Ajouter**.
   - Vérifiez son effet dans l'**Aperçu**, puis supprimez le filtre pour retrouver toutes les lignes.

### 3.5 Test grandeur nature sur `Invoice.rptdesign` d'Axelor (~1 Mo)
1. [ ] **Ouvrir le dossier Axelor :** cliquez sur le nom du rapport en haut à gauche. À l'**étape 1**, cliquez sur **Factures Axelor** (ou collez le chemin d'un dossier, puis `Entrée`). À l'**étape 2**, tapez `invoice` dans le filtre : le texte sous le filtre indique `3 rapport(s) sur 35`. Cliquez sur **`Invoice.rptdesign`** pour l'ouvrir.
2. [ ] **Vérifier la fluidité :** parcourez l'**Outline** du **Body** et le XML (plus de 14 000 lignes) et vérifiez que la sélection et la recherche restent réactives.
3. [ ] **Repérer les badges de sécurité dans l'onglet `Data` :**
   - Repérez les jeux de données portant le triangle orange « Peut modifier la base » (ceux qui contiennent des instructions `DROP FUNCTION` / `CREATE OR REPLACE FUNCTION`).
   - Repérez les jeux de données portant le badge **`beforeOpen`** (ceux dont le SQL est réécrit dynamiquement au runtime).
4. [ ] **Tester la protection de la base, puis les lignes inventées :**
   - Ouvrez l'**Aperçu** d'un jeu de données marqué de ce triangle.
   - Choisissez **Vraies données** : vérifiez que BIRT Studio ne lance pas la requête et l'explique avec un message d'alerte clair (aucune écriture ni exécution en base).
   - Basculez ensuite sur **Lignes inventées** : les lignes synthétiques typées s'affichent immédiatement hors ligne.

### 3.6 Lisibilité du canevas sur `InvoiceLineTable1`
Avec `Invoice.rptdesign` ouvert, faites défiler le canevas jusqu'à **`Table · InvoiceLineTable1`** (14 colonnes).

| Fait | # | Action | Résultat attendu |
|:---:|---|---|---|
| [ ] | **3.6.1** | Regardez le tableau. | Aucun texte ne déborde sur la colonne voisine. La colonne `description` est nettement plus large que les autres, comme dans Eclipse. |
| [ ] | **3.6.2** | Lisez les en-têtes. | Ils affichent la clé de traduction (`description`, `tax`, `qtyUnit`, `unitPrice`...) et non `row["translation"]`. |
| [ ] | **3.6.3** | Survolez un texte surligné d'un pointillé, qui affiche le nom court d'une expression (par exemple `fmt(...)`, `a | b` ou `a + b`). | L'infobulle affiche l'expression complète. Une colonne de données apparaît entre crochets (`[COLONNE]`) avec le même pointillé. |
| [ ] | **3.6.4** | Survolez un élément qui porte l'icône ambre (oeil barré), puis une cellule sous un trait ambre. | L'infobulle indique **Masqué si** ou **Colonne masquée si**, suivi de la condition. |
| [ ] | **3.6.5** | Cliquez sur une cellule. | Son identifiant apparaît dans une étiquette bleue en haut à droite, sans déplacer le contenu. |
| [ ] | **3.6.6** | En bas à droite du canevas, utilisez **−** et **+** (50 à 200 %), puis ouvrez le pourcentage et choisissez **Ajuster à la largeur**. | La page garde son format réel (A4 ici) et reste entière en largeur avec **Ajuster à la largeur**. Le choix est conservé après rechargement. |
| [ ] | **3.6.7** | Glissez le bord droit de la colonne `description`, puis `Cmd+Z`. | La largeur change et reste exprimée en pouces (`in`), puis revient à `2in`. |

### 3.7 Éditeur de formule (bouton `fx`)
Travaillez sur une **copie** de `Invoice.rptdesign`.

| Fait | # | Action | Résultat attendu |
|:---:|---|---|---|
| [x] | **3.7.1** | Sélectionnez dans `InvoiceLineTable1` un élément `Text` dont le texte contient une expression affichée en pointillé (par exemple `fmt(...)` ou une clé de traduction). Dans les **Properties**, sous le champ **Content**, cliquez sur le bouton `fx` de **Partie calculée 1**. | L'éditeur s'ouvre. À gauche : les colonnes du texte (`row`), puis celles du tableau (`row._outer`). |
| [x] | **3.7.2** | Appuyez sur `Échap`. | L'éditeur se ferme. Aucun point n'apparaît sur **Enregistrer** : rien n'a changé. |
| [x] | **3.7.3** | Ouvrez **Colonnes, totaux et groupes** sur le tableau, onglet **Tri**, puis `fx` sur la première ligne. Cliquez sur une autre colonne, puis sur **Appliquer**. | La colonne est remplacée en deux clics. L'atelier reste ouvert. |
| [x] | **3.7.4** | Fermez l'atelier, puis appuyez une fois sur `Cmd+Z`. | L'ancienne colonne revient. |
| [x] | **3.7.5** | Rouvrez l'atelier et `fx`, puis double-cliquez sur une colonne. | L'expression est remplacée et appliquée d'un coup. |
| [ ] | **3.7.6** | Collez une expression sur plusieurs lignes où il manque une parenthèse. | Un avertissement donne le numéro de la ligne. **Appliquer** reste possible. |
| [ ] | **3.7.7** | Tapez `row.pro`, puis `BirtMath.ro`. | L'autocomplétion propose les colonnes, puis `round`, `roundUp`, `roundDown`. |
| [ ] | **3.7.8** | Dans la recherche de gauche, tapez `I18n`. | Les fonctions s'affichent avec l'étiquette **Axelor seulement**. |
| [ ] | **3.7.9** | Onglet **Data** : sélectionnez le paramètre `InvoiceId`, puis `fx` sur **Default value**. Écrivez `42`, appliquez, enregistrez et regardez le XML. | Le type affiché est **Texte fixe** et le XML garde `<value type="constant">42</value>`. |
| [ ] | **3.7.10** | Avec un rapport `ClassicModels` et sa base, ouvrez `fx` sur un tri du tableau, choisissez une colonne, puis **Calculer sur la première ligne**. | La valeur de la première ligne s'affiche en bas. |
| [ ] | **3.7.11** | Panneau **Code**, onglet **Scripts** : tapez du texte dans `onCreate`, passez à `onRender`, sélectionnez un autre élément, puis revenez. | Le texte est toujours là, signalé par un astérisque orange. `Cmd+S` l'applique et l'enregistre. |
| [ ] | **3.7.12** | Sélectionnez un élément, ouvrez `fx`, cliquez dans le vide de la fenêtre, puis appuyez sur `Retour arrière` et plusieurs fois sur `Tab`. | L'élément n'est pas supprimé et le curseur reste dans la fenêtre. `Échap` la ferme. |
| [ ] | **3.7.13** | Avec le rapport de 3.7.10, écrivez `var i = 0; while (true) i++; i`, puis **Calculer sur la première ligne**. Ensuite, calculez `1 + 1`. | Après 6 secondes, un message dit que le script a été arrêté. Le calcul suivant donne `2`. |
| [ ] | **3.7.14** | Tapez du texte dans le script `onCreate` d'un élément sans l'appliquer. Demandez à l'IA de changer ce même script, puis faites `Cmd+S`. | Le texte de l'IA n'est pas écrasé. Une barre montre les deux versions et vous laisse choisir. |
| [ ] | **3.7.15** | Sélectionnez un groupe de tableau et changez **TOC** avec `fx`. | La nouvelle expression est dans le XML. |

### 3.8 Listes, texte dynamique et styles
Travaillez sur une **copie** d'un rapport qui a un jeu de données et un tableau.

| Fait | # | Action | Résultat attendu |
|:---:|---|---|---|
| [ ] | **3.8.1** | Dans le panneau visuel, cliquez dans le vide de la page, puis sur **Insérer > List**. | Une liste apparaît avec trois parties vides : **Header**, **Detail**, **Footer**. |
| [ ] | **3.8.2** | Glissez une colonne de **Data** sur **Detail**. | La colonne s'affiche dans cette partie. Un seul `Cmd+Z` l'enlève. Refaites le geste. |
| [ ] | **3.8.3** | Cliquez sur le **+** de **Detail**, puis sur **Dynamic text**. Écrivez `"<b>" + row["VOTRE_COLONNE"] + "</b>"` et appliquez. Générez l'aperçu. | Chaque ligne de données apparaît, avec le texte en gras. Les balises ne se voient pas. |
| [ ] | **3.8.4** | Double-cliquez sur le texte dynamique. | L'éditeur de formule s'ouvre avec votre formule. |
| [ ] | **3.8.5** | Sélectionnez la liste, ouvrez **Colonnes, totaux et groupes**, onglet **Groupes**, et ajoutez un groupe. | La liste montre l'en-tête et le pied du groupe. |
| [ ] | **3.8.6** | Sélectionnez un texte. Cliquez sur le **+** à côté de **Style**, nommez le style `Important`, mettez du gras et une couleur, puis **Créer**. | Le texte change aussitôt. La propriété **Style** affiche `Important`. |
| [ ] | **3.8.7** | Onglet **Font & Text** des **Properties**. | Sous la couleur : « Vient du style « Important » ». Un clic sélectionne le style. |
| [ ] | **3.8.8** | Revenez au texte et changez sa couleur. | La ligne devient « Remplace ... du style « Important » ». La flèche ronde remet la couleur du style. |
| [ ] | **3.8.9** | Sélectionnez un tableau, créez un style avec **Colorer une ligne sur deux**, puis générez l'aperçu. | Une ligne de données sur deux est colorée. Si la ligne avait déjà un style, son apparence reste. |
| [ ] | **3.8.10** | **Resources > Styles**, bouton **Importer une feuille CSS**. Collez `.titre { font-size: 14pt }` et `.Important { color: gray }`, puis **Voir les styles**. | `titre` est coché. `Important` est grisé, « déjà dans le BIRT ». **Importer (1)** n'ajoute que `titre`. |
| [ ] | **3.8.11** | Dans **Resources**, renommez le style `Important` en `Urgent` (double-clic). | Une question donne le nombre d'autres endroits. Après **Renommer**, le texte garde sa mise en forme et son style s'appelle `Urgent`. |
| [ ] | **3.8.12** | **Colonnes, totaux et groupes** : crayon d'une colonne, changez **Nom interne**, puis **Enregistrer**. Acceptez et générez l'aperçu. | L'aperçu affiche les mêmes valeurs. Un seul `Cmd+Z` remet l'ancien nom partout. |

### 3.9 Word, Excel et petits ajouts
Travaillez sur une **copie** d'un rapport qui a un tableau et un pied de page.

| Fait | # | Action | Résultat attendu |
|:---:|---|---|---|
| [ ] | **3.9.1** | Générez l'aperçu PDF, puis menu **Télécharger** > **Télécharger Word (.docx)**. Ouvrez le fichier dans Word. | Les données, couleurs et images sont là. Le PDF reste affiché dans BIRT Studio. |
| [ ] | **3.9.2** | Même menu, **Télécharger Excel (.xlsx)**. Ouvrez-le dans Excel. | Les montants sont de vrais nombres. Il y a une feuille par saut de page. |
| [ ] | **3.9.3** | **Réglages > Apparence > Aperçu > Feuilles du fichier Excel > Une seule**, puis refaites le fichier Excel. | Tout est sur une seule feuille. |
| [ ] | **3.9.4** | Dans le pied de page, cliquez sur **+N° Page**, puis sur **+Total**. Générez l'aperçu. | Le pied montre le numéro de la page et le nombre total de pages, sur la même ligne. |
| [ ] | **3.9.5** | Clic droit sur le dernier bloc du corps, **Changer de Master Page à partir d'ici...**, gardez **Paysage**, puis **Créer**. Générez l'aperçu. | Ce bloc commence une page en paysage. Un seul `Cmd+Z` annule tout. |
| [ ] | **3.9.6** | Sélectionnez un label, `Cmd+X`, puis sélectionnez une autre cellule et `Cmd+V`. | Le label a changé de place. |
| [ ] | **3.9.7** | **Colonnes, totaux et groupes**, ajoutez un total **Textes réunis**, puis un **Rang**. Générez l'aperçu. | Les textes apparaissent séparés par une virgule. Le rang change à chaque ligne. |
| [ ] | **3.9.8** | Ouvrez le même fichier dans un éditeur de texte, changez un titre et enregistrez. | En quelques secondes, un bandeau propose **Recharger** ou **Garder ma version**. |
| [ ] | **3.9.9** | Écrivez un label avec une faute, par exemple `Livraizon`. | Le mot est souligné en rouge sur la page, pas dans le PDF. |
| [ ] | **3.9.10** | Dans le chat, envoyez une question, puis cliquez sur le crayon sous votre message, corrigez-la et **Renvoyer**. | L'ancienne réponse est remplacée par une nouvelle. |
| [ ] | **3.9.11** | **Réglages > Général**, activez **Me prévenir quand c'est fini**, lancez un long aperçu et passez à une autre application. | Un message de l'ordinateur annonce la fin. |
| [ ] | **3.9.12** | **Réglages > Général > Réglages dans un fichier > Exporter**. Changez le zoom, puis **Importer** ce fichier. | Le zoom d'avant revient. |
| [ ] | **3.9.13** | Ouvrez l'aperçu des données, choisissez 50 lignes, fermez, puis rouvrez-le. | Le choix de 50 lignes est resté. |

---

## Partie 4 : Assistant IA (Chat, Q&R, Renommage auto, Mode Développeur)

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.1** | **Sélecteurs Agent / Modèle / Effort** | Ouvrez le panneau **IA** et cliquez sur le bouton du modèle, sous le message. | Les agents sont à gauche, les modèles de l'agent choisi à droite, l'effort en bas. Le menu reste ouvert pendant vos choix. Sélectionnez **OpenCode** : **Go**, **Gratuit** et **API** apparaissent au-dessus des modèles. Dans **Go**, **DeepSeek V4.1 Flash 1214** est sélectionné par défaut, **Kimi K3.2 Flash** juste en dessous, puis les autres par score décroissant. **Effort** ne propose que les niveaux acceptés par ce modèle, et **Auto**. |
| [ ] | **4.2** | **Commande `/renommer`** | Ouvrez un rapport contenant des `Row`/`Cell` anonymes et envoyez `/renommer` (mode **Agir**). | L'IA appelle `birt_batch_rename`, met à jour tout l'**Outline** en direct, et un seul `Cmd+Z` rétablit tous les anciens noms. |
| [ ] | **4.3** | **Mode `Agir` (édition MCP + question directe)** | 1) Demandez : *« Ajoute un groupe `ByProduct` sur `row["PRODUCTNAME"]` avec en-tête et pied, puis crée une agrégation `SUM` sur `TOTALREVENUE`. »*<br>2) Posez ensuite une simple question d'usage : *« Comment activer le mode Mock sur un jeu de données ? »* | 1) L'IA utilise les outils MCP (`birt_manage_table_group`, `birt_bind_column`) et le canevas se met à jour en direct via SSE (`Cmd+Z` annule).<br>2) Sur la question d'usage, l'IA répond clairement en français sans modifier le rapport. |
| [ ] | **4.4** | **Mode `Comprendre` (Q&R lecture seule)** | En haut du panneau, au centre, choisissez **Comprendre** et demandez : *« Comment ajouter une agrégation SUM sur un tableau ? »* puis *« Comment éviter qu'une requête DROP s'exécute sur ma base ? »*. | L'assistant répond par étapes précises (accès à `Colonnes, totaux et groupes`, Garde DDL, mode Mock) sans jamais modifier le rapport ni aucun fichier source. |
| [ ] | **4.5** | **Mode `Développeur` (auto-édition de BIRT Studio)** | En mode `./scripts/dev.sh`, activez **Mode Développeur** dans **Réglages**, **IA**, **Assistant**, choisissez le mode **Développeur** avec Claude Code et demandez une petite retouche (ex. *« Change l'infobulle du bouton Tester »*). Vérifiez la carte de fin, puis cliquez sur **Annuler ces modifications**. | La carte liste les fichiers modifiés avec `+` / `-` et indique s'il faut redémarrer. L'annulation remet les fichiers dans l'état exact d'avant la demande, travail non commité compris. Un fichier que vous avez retouché entre-temps est laissé tel quel et signalé. N'utilisez pas `git checkout` pour annuler : il effacerait aussi votre travail non commité. |
| [ ] | **4.6** | **Bouton `Tester`** | Sélectionnez **OpenCode**, puis **Tester** dans le menu **...** du panneau IA. | Bandeau vert : `Connecté : DeepSeek V4.1 Flash 1214 a répondu en ... s`. En cas d'échec, un bandeau ambre explique quoi faire. |
| [ ] | **4.7** | **Modèle indisponible** | Avec **OpenCode**, tapez `opencode-go/inexistant` dans la recherche de modèles, choisissez-le et envoyez un message. | Une erreur claire s'affiche et vous invite à actualiser la liste. L'application ne reste pas bloquée. |
| [ ] | **4.8** | **Bouton `Arrêter`** | Demandez une tâche longue, puis cliquez sur **Arrêter**. | La réponse s'interrompt aussitôt et l'agent cesse réellement de travailler. |
| [ ] | **4.9** | **Nom sur les réponses** | Posez une question, changez de modèle, puis posez-en une autre. | Chaque réponse garde le nom du modèle qui l'a écrite. |
| [ ] | **4.10** | **OpenCode API** | Choisissez **OpenCode**, puis **API**, et tapez `mistral large` dans la recherche. | La liste se réduit. **Tester** et l'envoi restent désactivés tant qu'aucun modèle n'est choisi. |
| [ ] | **4.11** | **Agents indisponibles** | Ouvrez le bouton du modèle. | **Freebuff**, et tout agent pas encore prouvé, est grisé avec sa raison. |
| [ ] | **4.12** | **Demander avant chaque changement** | En mode **Agir**, demandez : *« Renomme ce label en Total et enregistre. »* Autorisez le premier changement, refusez l'enregistrement. | Une carte montre l'ancien et le nouveau nom. La deuxième montre le chemin du fichier, sans **Tout autoriser pour cette réponse**. Le fichier ne change pas. La réponse finit par la liste **Fait** / **Refusé**. |
| [ ] | **4.13** | **Lecture seule** | Cliquez sur **Permissions**, choisissez **Lecture seule**, puis refaites la même demande. | Rien ne change et aucune question n'apparaît. |
| [ ] | **4.14** | **Question sans réponse** | Refaites la demande 4.12, puis cliquez sur **Arrêter** pendant que la carte est affichée. | La carte disparaît et le rapport ne change pas. |
| [ ] | **4.15** | **Autre navigateur** | Ouvrez `http://127.0.0.1:4171` dans un navigateur jamais relié. | Une page explique la commande à lancer. Le rapport n'est pas visible. |
| [ ] | **4.16** | **Commandes** | Tapez `/`, puis `ver`, puis `Entrée`. Ajoutez `surtout les dates` et envoyez. | La liste se réduit pendant la frappe. L'IA vérifie le rapport en insistant sur les dates, sans rien modifier. |
| [ ] | **4.17** | **Historique** | Envoyez un message, cliquez sur **+**, envoyez-en un autre, puis cliquez sur l'horloge. Rechargez la page et recommencez. | Les deux conversations sont listées. Un clic en rouvre une. L'épingle la garde en haut. La suppression demande un deuxième clic. |
| [ ] | **4.18** | **Ajouter la sélection** | Sélectionnez un label, puis cliquez sur **Ajouter : <nom du label>** sous le message. | Une étiquette avec le nom du label apparaît dans le message. La croix la retire. |
| [ ] | **4.19** | **Réglages** | Cliquez sur l'engrenage en haut à droite. Changez la langue, puis le thème dans **Apparence**. Rechargez la page. | Tout change aussitôt et reste après le rechargement. **Système** suit le réglage du Mac. |
| [ ] | **4.20** | **Dossiers de BIRT** | Dans **Général**, ajoutez un dossier qui contient des rapports, puis un chemin faux. Ouvrez ensuite la fenêtre d'ouverture. | Le bon dossier est ajouté, le faux est refusé. Le premier dossier de la liste s'ouvre d'abord. |
| [ ] | **4.21** | **Instructions** | Dans **IA**, **Assistant**, écrivez une instruction (ex. *« Termine chaque réponse par Fin. »*), enregistrez, puis envoyez un message. | L'agent suit l'instruction. |
| [ ] | **4.22** | **Utilisation** | Envoyez deux messages, puis ouvrez **IA**, **Utilisation**. | Les messages et les modifications sont comptés pour l'agent utilisé, sous **Dans BIRT Studio**. |
| [ ] | **4.23** | **Réglages du code** | Dans le menu **...** du panneau **Code**, choisissez **Réglages de l'éditeur...**. Changez la taille, la hauteur de ligne et **Balises ouvertes en haut**. | L'exemple et le vrai code changent aussitôt. La flèche à côté d'un réglage remet sa valeur de départ. |
| [ ] | **4.24** | **Couleur d'accent** | Dans **Application**, choisissez une couleur, puis passez en sombre. | Boutons, sélection et liens suivent, et restent lisibles. |
| [ ] | **4.25** | **Recherche** | Tapez `police` dans **Chercher un réglage**, puis cliquez sur un résultat. | La bonne page s'ouvre sur ce réglage. |
| [ ] | **4.26** | **Démarrage** | Dans **Panneaux**, choisissez une disposition, puis rechargez la page. | Les panneaux choisis s'ouvrent. |
| [ ] | **4.27** | **Abonnements** | Cliquez sur le petit anneau sous le message. | Une petite fenêtre montre tous vos abonnements, l'agent choisi en premier. Les pourcentages sont ceux de l'agent lui-même (ex. `/usage` dans Claude Code). |
| [ ] | **4.28** | **Thèmes** | Dans **Apparence**, **Application**, choisissez un thème clair et un thème sombre, puis passez de clair à sombre. | L'application et le code prennent les couleurs du thème. La page du rapport reste blanche. |
| [ ] | **4.29** | **Thème du code** | Dans **Éditeur de code**, choisissez un autre thème pour le code. | Seul le code change. |
| [ ] | **4.30** | **Versions des modèles** | Cliquez sur l'agent sous le message, puis choisissez **Claude Code**. | Chaque agent a son logo. Les modèles ont leur vrai numéro (ex. *Claude Opus 5.6*). |
| [ ] | **4.31** | **Langue** | Cliquez sur **FR** en haut à droite, puis sur **EN**. | L'application passe en anglais, puis revient en français. |
| [ ] | **4.32** | **Terminal** | Cliquez sur le bouton **Terminal** en haut, allumez-le dans les réglages, puis cliquez de nouveau sur le bouton. Tapez `ls`. | Le terminal s'ouvre dans le dossier du rapport et liste ses fichiers. Après un rechargement de la page, il est toujours là. |
| [ ] | **4.33** | **Commande à coller** | Demandez à l'IA : *« Quelle commande liste les rapports de ce dossier ? »* | Elle dit qu'elle ne peut pas la lancer et la donne dans une boîte avec **Copier**. Collée dans le terminal, elle marche. |
| [ ] | **4.34** | **Plusieurs terminaux** | Dans le terminal, cliquez sur **Diviser côte à côte**, **Diviser l'un sous l'autre**, puis **Nouveau terminal**. Glissez la ligne entre deux terminaux. Dans la liste à droite, passez sur l'icône d'un terminal et cliquez sur la croix. | Chaque terminal est indépendant, la liste dit **Côte à côte** ou **Empilés**, la ligne change les tailles, et seul le terminal choisi se ferme. |
| [ ] | **4.35** | **Noms des panneaux** | Clic droit sur les icônes des panneaux, en haut, puis **Afficher les noms**. | Chaque icône a son nom. Une fenêtre étroite ne garde que les icônes. |
| [ ] | **4.36** | **Réponse en direct** | Demandez une longue explication à Claude Code, puis à OpenCode. | Le texte arrive peu à peu, sans attendre la fin. |
| [ ] | **4.37** | **Contexte de l'IA** | Ouvrez **Réglages**, **IA**, **Contexte**, puis dépliez **BIRT ouvert**. | On y lit le rapport et l'élément sélectionné, comme l'IA les reçoit. |
| [ ] | **4.38** | **Ce que l'IA peut faire** | Dans une conversation vide, cliquez sur **Ce que je peux faire**, puis sur une question proposée. | Un message explique ses capacités et s'écrit peu à peu. Dans **Comprendre**, il finit par le bouton **Ouvrir un onglet Agir**. La question part et reçoit une réponse. |
| [ ] | **4.39** | **Onglets de l'IA** | Cliquez sur **+**, passez le nouvel onglet en **Comprendre** et posez une question. Cliquez sur **Continuer dans Agir**. | L'autre conversation est intacte. La réponse est ajoutée comme étiquette dans l'onglet **Agir** ; l'icône en haut à gauche indique le nombre d'autres onglets et son infobulle donne leurs noms. |
| [ ] | **4.40** | **Effacer** | Cliquez sur la gomme, puis ouvrez l'historique. | Seul cet onglet se vide, et la conversation est dans l'historique. |
| [ ] | **4.41** | **Confiance** | Dans une copie de rapport, ajoutez un texte dynamique avec `Packages.java.io.File("/tmp").exists()`, puis cliquez sur **Générer**. | Une fenêtre explique le danger. **Ne pas exécuter** laisse l'aperçu en attente ; **Faire confiance et afficher** l'affiche, sans redemander ensuite. |
| [ ] | **4.42** | **Annoter le PDF** | Dans l'aperçu PDF, cliquez sur **Annoter une zone**. Tracez un cadre autour du logo, écrivez « Plus grand », puis Entrée. Cliquez ensuite sur un titre et écrivez une deuxième note. | Deux pastilles numérotées sur la page. La liste **Annotations** montre les deux notes, et son bouton affiche leur nombre. |
| [ ] | **4.43** | **Annotations conservées** | Fermez puis rouvrez BIRT Studio, et regardez le fichier `.rptdesign`. | Les notes sont toujours là. Le fichier du BIRT n'a pas changé. |
| [ ] | **4.44** | **Annotations qui suivent** | Supprimez un élément placé plus haut dans la page, puis **Générer**. Supprimez ensuite un élément annoté, puis **Générer**. Annulez. | La pastille suit son élément. L'élément supprimé donne **Cible introuvable**, sans perdre la note. Après l'annulation et un nouveau rendu, la pastille revient. |
| [ ] | **4.45** | **Envoyer les annotations** | Dans la liste, cliquez sur **Envoyer à l'IA (2)** (le nombre de notes), puis envoyez le message, même vide. | Les notes deviennent des étiquettes au-dessus du message. L'IA reçoit le texte, les éléments et une petite image de la zone. Les notes passent à **Envoyée**, et restent jusqu'à **Marquer comme fait**. |
| [ ] | **4.46** | **Documentation** | Dans **Comprendre**, demandez : « Comment faire un saut de page après chaque groupe ? » | La réponse s'appuie sur la documentation de BIRT et donne un lien vers sa source. |
| [ ] | **4.47** | **Deux onglets** | Ouvrez un BIRT dans un onglet, puis un autre BIRT dans un deuxième onglet. Revenez au premier. | Le premier annonce **Un autre BIRT est ouvert** et propose de revenir au sien ou d'afficher l'autre. Aucun fichier n'est modifié par erreur. |
| [ ] | **4.48** | **Paramètres groupés** | Ouvrez un BIRT dont les paramètres sont dans un groupe (exemple BIRT `cascade`), puis **Générer**. Choisissez le client `Atelier graphique`, puis la commande `10298`. | Un champ par paramètre, sous le nom du groupe. L'aperçu s'affiche. |
| [ ] | **4.49** | **Aperçu pas à jour** | Désactivez **Aperçu automatique** dans le menu **…** de l'aperçu, puis modifiez un texte. | Un message dit que l'aperçu n'est plus à jour, avec un bouton **Générer**. |
| [ ] | **4.50** | **Génération longue** | Générez un BIRT qui prend plus de 20 secondes, puis cliquez sur **Arrêter**. | Le travail en cours et la durée s'affichent. **Arrêter** interrompt la génération. |
| [ ] | **4.51** | **Éditeur de texte** | Double-cliquez sur un bloc **Text**. Mettez un mot en gras, puis **Enregistrer**. Faites de même sur un texte qui contient `VALUE-OF`. | Une fenêtre simple, sans balises, avec gras, italique, souligné et listes. La valeur calculée s'affiche comme une étiquette, par exemple `[CUSTOMERNAME]`, qui se déplace et se supprime d'un bloc. |
| [ ] | **4.52** | **Globe** | Ouvrez un BIRT, puis l'IA avec Claude Code. Cliquez sur le globe sous la zone de texte. Ouvrez « Qu'est-ce qu'une donnée sensible ou personnelle ? ». | BIRT Studio demande si le BIRT donne accès à de vraies données. La fenêtre explique, avec deux liens vers la CNIL. Avec un agent sans recherche web, le globe disparaît. |
| [ ] | **4.53** | **Recherche sur le web (vrai message)** | Choisissez « Oui », puis demandez : « Cherche sur le web comment éviter un saut de page avant le premier groupe, puis fais-le ici. » | Avant l'envoi, une ligne dit que l'IA ne voit que votre question. Les mots cherchés et les pages ouvertes s'affichent sous la réponse. Le globe s'éteint et l'IA continue seule avec le BIRT. Elle demande avant chaque changement, même au niveau qui ne demande rien. Si vous refusez, rien ne change. |
| [ ] | **4.54** | **Changer la réponse** | Cliquez de nouveau sur le globe, puis sur « Changer ». Ouvrez ensuite un autre BIRT et cliquez sur le globe. | La question ne revient pas pour le même BIRT, sauf avec « Changer ». Elle revient pour un autre BIRT. |
| [ ] | **4.55** | **L'IA demande le web (vrai message)** | Dans une nouvelle conversation, globe éteint, demandez une information récente, absente de la documentation. | L'IA dit qu'elle a besoin du web et le globe s'éclaire. Un clic repose la même question. |
| [ ] | **4.56** | **Choisir une image** | Insérez une image, puis cliquez sur **Choisir une image...**, sur le canevas ou dans **General**. | L'image choisie est enregistrée dans le BIRT et s'affiche. Une seule annulation la retire. |
| [ ] | **4.57** | **Filtre simple** | Ouvrez **Colonnes, totaux et groupes** sur un tableau, onglet **Filtres**. Ajoutez : colonne `COUNTRY`, « est égal à (=) », valeur `France`, sans guillemets. | Le filtre se lit comme une phrase. L'aperçu ne montre que les lignes voulues. |
| [ ] | **4.58** | **Tester la connexion** | Dans **Data**, créez une source JDBC et cliquez sur **Tester la connexion**, avec une bonne adresse puis une mauvaise. Faites de même sur une source existante, dans **Properties**. | Le nom de la base s'affiche, ou une phrase qui dit ce qui ne va pas. Le BIRT ne change pas. |
| [ ] | **4.59** | **Enregistrer sous** | Cliquez sur **Enregistrer sous...**, changez le nom, puis le dossier. | Deux champs séparés. Le dossier propose ceux déjà utilisés. |
| [ ] | **4.60** | **Zoom de l'aperçu HTML** | Affichez l'aperçu en HTML dans un panneau étroit, puis changez le zoom. | La page tient dans la largeur. Un texte sélectionné ou un clic droit ouvre son menu au bon endroit. |
| [ ] | **4.61** | **Terminal gardé** | Ouvrez le terminal, puis rechargez la page. | Le terminal est encore ouvert, avec une nouvelle session. |
| [ ] | **4.62** | **Raccourcis, Stockage et Journal** | Ouvrez **Réglages**, puis ces trois pages. Dans **Raccourcis**, cherchez une action, puis une touche. Dans **Journal**, cliquez sur **Exporter**. | Tous les raccourcis sont listés. Le stockage donne le total, puis la taille de ce qui est gardé, le plus gros en premier. L'export montre un texte sans chemin, adresse ni requête. |
| [ ] | **4.63** | **Guides arc-en-ciel** | **Réglages > Apparence > Éditeur de code**, puis **Guides d'indentation** : **Arc-en-ciel**. | Les lignes verticales du code prennent quatre couleurs, en clair comme en sombre. |
| [ ] | **4.64** | **Erreur au bout de la ligne** | Dans le code XML d'une copie, tapez un `&` seul dans un texte, puis attendez une seconde. Annulez. | La ligne devient rouge pâle et l'erreur est expliquée à la fin de la ligne, en français. Elle disparaît après l'annulation. |
| [ ] | **4.65** | **Couleurs dans le code** | Cherchez `color` dans le XML. Cliquez sur le petit carré devant un code couleur. | Le carré a la bonne couleur. Le clic ouvre un choix de couleurs. |
| [ ] | **4.66** | **Nom après les balises fermantes** | Faites défiler le XML jusqu'à la fin d'un tableau ou d'une grille. | Après la balise fermante, le nom de l'élément ou son numéro est écrit en gris. Ce texte n'est pas dans le fichier. |
| [ ] | **4.67** | **Orthographe des textes** | Écrivez un mot mal orthographié dans un texte du BIRT, puis faites un clic droit dessus dans le XML. Vérifiez aussi qu'un mot français correct comme `Bonjour` n'est pas souligné quand l'interface est en français. | Le mot est souligné. Le menu propose des corrections et **Ajouter « … » au dictionnaire**. La langue se choisit dans **Réglages > Apparence > Éditeur de code**, et suit par défaut celle de l'interface. |
| [ ] | **4.68** | **Masquer quand…** | Sélectionnez une donnée d'un tableau, puis **Properties > Visibility > Ajouter**. Choisissez **Quand…**, une colonne, un test et une valeur. Cliquez sur **Ajouter la règle**, puis générez le PDF. | La règle est écrite en toutes lettres. L'élément est masqué dans les lignes voulues seulement. |
| [ ] | **4.69** | **Nom inconnu dans un script** | Dans un script d'une copie, tapez `totl = prixx + 1;`, puis attendez une seconde. | `prixx` est souligné et une note dit qu'il n'est défini nulle part. Aucune note pour `totl`, que le script définit lui-même. |
| [ ] | **4.70** | **Fichiers dans le chat** | Cliquez sur le trombone et choisissez une image, un CSV et un PDF. Collez aussi une capture d'écran, puis glissez un fichier sur la conversation. Cliquez sur un fichier, puis envoyez une question. | Chaque fichier a sa vignette, que la croix retire. Un clic montre ce que l'IA reçoit. L'IA tient compte des fichiers. |
| [ ] | **4.71** | **Fichiers refusés et gardés** | Ajoutez un fichier Excel. Puis rechargez la page et supprimez la conversation depuis l'historique. | Un message explique le refus. Après le rechargement, les fichiers sont toujours avec la question. Ils sont supprimés avec la conversation. |
| [ ] | **4.72** | **Dictée** | **Réglages > IA > Voix** : téléchargez le modèle **Léger**. Dans le chat, cliquez sur le microphone, parlez, puis cliquez sur **Écrire le texte**. Recommencez avec **Annuler**. | Le texte arrive dans la zone sans être envoyé. **Annuler** n'ajoute rien. |
| [ ] | **4.73** | **Versions d'un BIRT** | Sur une copie, changez un titre, enregistrez puis générez le PDF. Cliquez sur l'icône de branche **Versions et Git**, puis sur **Enregistrer une version**, donnez un nom et cliquez sur **Enregistrer cette version**. | Une version suit l'enregistrement. Le PDF identique ne crée aucun doublon. Le signet et la recherche permettent de retrouver la version nommée. |
| [ ] | **4.73a** | **Git** | Ouvrez un BIRT déjà suivi dans un dépôt Git. Dans **Versions et Git > Git**, recherchez un commit et cliquez sur **Comparer**. | La branche et l'état du fichier sur disque sont visibles. La comparaison porte sur le fichier ouvert. **Restaurer** est proposé à côté de chaque commit. |
| [ ] | **4.74** | **Comparer et restaurer** | Changez encore le titre, puis **Comparer** et **Restaurer**, puis confirmez avec **Revenir à cette version**. Cliquez ensuite sur **Annuler** dans la barre du haut. | Le rouge disparaîtrait, le vert reviendrait. L'ancien titre revient, puis **Annuler** ramène le nouveau. Le fichier ne change que si vous enregistrez. |
| [ ] | **4.75** | **Réglages des versions** | **Réglages > Versions** : changez la durée, regardez l'espace utilisé et supprimez les versions d'un BIRT d'essai. | Une confirmation est demandée avant de supprimer. |
| [ ] | **4.76** | **Polices à télécharger** | **Réglages > Polices** : filtrez par **Manuscrite**, téléchargez « Great Vibes », donnez-la à un texte, puis générez le PDF. Supprimez ensuite la police avec la corbeille. Ouvrez **Pensez au serveur**, puis l'onglet **Sur cet ordinateur**. | Chaque police montre son nom dans ses propres lettres. Le conseil donne le dossier à copier et explique comment vérifier les polices sur le serveur (`fc-list`, `pdffonts` ou `BIRT_FONTS_DIR`). La police est dans le menu sans redémarrer, et le texte change sur la page, dans le PDF et en HTML. |
| [ ] | **4.77** | **Modèles** | **Nouveau BIRT** : choisissez « Facture », puis **Créer et ouvrir**. Dans **Réglages > Modèles**, enregistrez ensuite le BIRT ouvert comme modèle. | La facture s'ouvre et donne un PDF sans base de données. Votre modèle est dans la liste, sans mot de passe. |
| [ ] | **4.78** | **Visites guidées** | À la première ouverture, une carte propose une visite. Lancez aussi les autres depuis l'icône **Aide**, avancez, reculez, puis quittez avec Échap. | Chaque étape montre le bon endroit. Votre BIRT ne change pas. |
| [ ] | **4.79** | **Enregistrer sous, Parcourir** | **Enregistrer sous...**, puis **Parcourir** : entrez dans un dossier, remontez avec **Dossier parent**, puis enregistrez. | Le champ **Dossier** suit chaque clic. Le fichier est dans le dossier choisi. |
| [ ] | **4.80** | **Zoom de la page** | Dans une petite fenêtre, faites défiler la page visuelle jusqu'en bas. | Le bouton de zoom ne cache plus « +N° Page ». |
| [ ] | **4.81** | **Connexions enregistrées** | Dans **Aperçu**, ouvrez le menu **…**, puis **Base de données** et **Nouvelle connexion**. Remplissez, **Tester**, **Enregistrer**, puis générez le BIRT. | Le BIRT utilise cette base. Ni l'adresse ni le mot de passe ne sont ajoutés au fichier. |
| [ ] | **4.82** | **SQL qui modifie la base** | Sur un BIRT dont le SQL modifie la base, essayez **Interdire**, **Demander** puis **Autoriser** dans la connexion. | Interdire : refus expliqué. Demander : les requêtes sont montrées. Autoriser : le BIRT est généré sans question. |
| [ ] | **4.83** | **Taille et zoom** | Dans **Apparence**, **Application**, changez la **Taille du texte de l'application**, puis mettez le **Zoom** à 150 %. Cliquez dans le code, ouvrez un menu, sélectionnez du texte dans le PDF. | La taille ne change que les menus et les panneaux. Le zoom agrandit tout. Le curseur et les menus restent sous la souris, et le PDF reste net. |
| [ ] | **4.84** | **Couleurs du thème** | Dans **Personnaliser le thème**, changez le **Fond** du mode clair, passez en sombre, puis revenez et cliquez sur **Rétablir les couleurs claires**. | La couleur change aussitôt, en mode clair seulement, puis celle du thème revient. |
| [ ] | **4.85** | **Couleurs de Birtie** | Dans **Couleurs de Birtie**, changez la **Peau**, rechargez la page, puis cliquez sur **Rétablir Birtie**. | La grenouille change aussitôt dans les réglages, le chat et le menu, et dès l'image de démarrage après le rechargement. Elle redevient bleue ensuite. |
| [ ] | **4.86** | **Liste écrite à la main** | Dans **Data**, **+** à côté de **Report Parameters**. Nom `Etat`, puis **Elle choisit dans une liste que j'écris** : `v` / `Validée`, `b` / `Brouillon`. **Créer**, puis ouvrez **Paramètres** dans l'aperçu. | L'aperçu propose **Validée** et **Brouillon**. Le crayon du paramètre rouvre la fenêtre avec la même liste. |
| [ ] | **4.87** | **Liste lue dans la base** | Créez une requête qui donne un code et un nom. Créez un paramètre avec **une liste lue dans la base de données** : le code sert de réponse, le nom est montré. | Dans **Paramètres** de l'aperçu, les noms s'affichent, chacun une seule fois. |
| [ ] | **4.88** | **Listes liées** | Avec une requête qui donne le pays et la ville, créez le paramètre `Pays`, puis `Ville` avec **Oui, de la réponse à « Pays »**. Dans l'aperçu, choisissez un pays, puis un autre. | `Ville` attend la réponse à `Pays`, puis ne propose que les villes de ce pays. Changer de pays vide `Ville`. |
| [ ] | **4.89** | **Plusieurs réponses** | Cochez **On peut choisir plusieurs réponses à la fois** pour `Ville`. Créez une deuxième requête pour le tableau, cliquez sur son maillon et choisissez la colonne de la ville. Cochez deux villes, puis **Appliquer et générer**. | Le PDF ne montre que les lignes des deux villes. Après **Enregistrer**, le BIRT s'ouvre dans Eclipse avec les mêmes listes. |
| [ ] | **4.90** | **Progression des tutos** | Dans **Aide**, terminez le tuto **À suivre**, puis cliquez sur son thème dans **Aide** et rejouez-le. Rechargez et rouvrez la liste. | Birtie fête la réussite et **Aide** propose le tuto suivant. **Réglages > Tutos interactifs** le montre en grand, puis tous les tutos par thème. Un clic sur une carte lance le tuto, la coche reste visible et le compteur augmente une seule fois aux deux endroits. |
| [ ] | **4.91** | **Facture d’exercice** | Modifiez un titre sans enregistrer. Lancez **Tuto Données et calculs > S’entraîner sur une facture**. Sélectionnez la source, dépliez le jeu de données et déposez la colonne demandée sur le tableau. | Chaque geste valide son étape. Le titre reste modifié et le rapport reste à enregistrer. Relancer l’exercice réinitialise la facture. |
| [ ] | **4.92** | **Aide pendant l’exercice** | Sans rapport ouvert, lancez le même exercice. Essayez **Montre-moi**, puis **Passer**. | La démonstration effectue le geste. On peut passer à la suite sans ouvrir de fichier. |
| [ ] | **4.93** | **Dernier tuto** | Activez la réduction des animations et terminez le dernier tuto restant. | La réussite reste lisible sans mouvement, le compteur affiche **15/15** (ou **16/16** si le tuto Axelor est visible) et **Aide** ne propose plus de tuto suivant. |
| [ ] | **4.94** | **Termes Eclipse BIRT en anglais** | Ouvrez un BIRT avec une grille. Dans **Réglages > Général**, choisissez **Français** et vérifiez que **Termes Eclipse BIRT en anglais** est activé par défaut dans un nouveau profil. Rechargez, passez en anglais puis revenez au français. Désactivez l’option. | En français avec l’option active, **Outline**, **Data**, **Properties**, **Grid**, les types de colonnes (**String**, **Integer**, **Decimal**, **Date**...), les onglets (**General**, **Border**, **Highlights & Map**...) et les propriétés (**Height**, **Width**, **Vertical align**, **Bookmark**...) sont en anglais, tandis que **Générer** reste en français. Le choix est conservé. Après désactivation, **Structure**, **Données**, **Propriétés**, **Grille** et les libellés français reviennent. Le XML reste identique. |
| [ ] | **4.95** | **Erreur expliquée** | Dans le script `onRender` d'un libellé, écrivez `var b = null; b.split(".");`, appliquez, puis générez l'aperçu. | Une phrase dit qu'une valeur est vide. **Voir ...** sélectionne le libellé, **Ouvrir le script onRender, ligne 1** ouvre ce script. |
| [ ] | **4.96** | **Corriger avec l'IA** | Sur cette erreur, cliquez sur **Corriger avec l'IA** (un message est envoyé à votre assistant). | Le chat s'ouvre et la demande part aussitôt, avec l'erreur en étiquette. Le texte déjà écrit dans le chat ne change pas. |
| [ ] | **4.97** | **Langue et fuseau de l'aperçu** | Dans **Réglages > Apparence > Aperçu**, choisissez **Anglais (États-Unis)**, puis revenez à **Automatique**. | L'aperçu est généré à nouveau et les nombres changent (1,234.50), puis reviennent comme avant. |
| [ ] | **4.98** | **Accès dans un BIRT d'Axelor** | Dans une copie d'un BIRT d'Axelor, donnez une valeur par défaut au paramètre `UserName`. | Un bandeau dit qu'Axelor refuse ces accès. **Retirer du BIRT** les enlève, et **Annuler** les remet. |
| [ ] | **4.99** | **Version gardée** | Ouvrez une copie d'un BIRT d'Axelor, changez un texte, enregistrez, puis regardez le début du fichier. | `version="3.2.27"` (ou `3.2.23`) n'a pas changé. |
| [ ] | **4.100** | **Changer un raccourci** | **Réglages > Raccourcis** : cliquez sur les touches de **Dupliquer**, puis appuyez sur `Cmd+S` (`Ctrl+S` sous Windows et Linux). Annulez, recommencez avec `Cmd+E`, puis rechargez la page. Essayez les nouvelles touches et regardez le menu du clic droit. Terminez par la flèche de la ligne, puis par **Tout réinitialiser**. | `Cmd+S` affiche un avertissement qui nomme **Enregistrer**. `Cmd+E` est gardé après le rechargement, duplique l'élément et s'affiche dans le menu ; `Cmd+D` ne fait plus rien. La flèche, puis le bouton, remettent les touches d'origine. |
| [ ] | **4.101** | **Relire avec l'IA** | Dans l'aperçu PDF, cliquez sur **Relire avec l'IA** (étoiles). Choisissez Claude Code, puis **Relire**. | La fenêtre dit si l'assistant voit les pages. Des notes marquées **IA** arrivent sur le PDF, au bon endroit. Le BIRT n'est pas modifié (rien à enregistrer). |
| [ ] | **4.102** | **Assistant sans images** | Rouvrez la fenêtre et choisissez un assistant sous **Lit seulement le texte**. | La fenêtre dit ce qu'il ne peut pas vérifier. La relecture marche quand même. |
| [ ] | **4.103** | **Trier et corriger** | Supprimez une note de l'IA, puis cliquez sur **Envoyer à l'IA (n)** pour les autres, et envoyez le message. | Les notes arrivent dans le Chat. L'IA corrige et les notes passent à **Envoyée**. |
| [ ] | **4.104** | **Arrêter la relecture** | Relancez une relecture, puis cliquez sur **Arrêter**. | Elle s'arrête aussitôt, sans nouvelle note. Les anciennes restent. |
| [ ] | **4.105** | **Annotations dans l'éditeur visuel** | Annotez un élément dans l'aperçu PDF, puis regardez l'éditeur visuel et cliquez sur la pastille. | La pastille porte le même numéro. L'élément est sélectionné et la note s'affiche. **Marquer comme fait** retire la pastille des deux côtés. |

### Suite de la partie 4 : Vérification avant livraison et mode Axelor

Travaillez sur une copie d'un BIRT, par exemple `ClassicModelsTopSellingProducts.rptdesign`.

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.106** | **Ouvrir la vérification** | Cliquez sur **Vérifier** dans la barre du haut. | Le volet **Vérification avant livraison** s'ouvre. Il liste les problèmes, ou affiche **Aucun problème détecté**. |
| [ ] | **4.107** | **Liaison cassée** | Dans l'éditeur XML, remplacez la valeur d'un `resultSetColumn` d'une donnée par `INEXISTANT` et appliquez. Gardez le volet ouvert ou cliquez sur **Re-vérifier**. | Une erreur **Liaison** nomme la colonne `INEXISTANT`. Un clic dessus sélectionne l'élément. |
| [ ] | **4.108** | **Filtrer les résultats** | Cliquez sur **Erreurs**, **Avertissements**, **Infos**, puis **Tous**. | La liste ne montre que le niveau choisi. |
| [ ] | **4.109** | **Corriger avec l'IA** | Sur l'erreur de liaison, cliquez sur **Corriger avec l'IA**. | Le Chat s'ouvre avec la demande et le problème joint. |
| [ ] | **4.110** | **Tableau trop large** | Donnez à une colonne d'un tableau une largeur de 900 mm. | Le canevas marque le tableau **Plus large que la page**, et la vérification ajoute un avertissement **Largeur**. `Cmd+Z` (`Ctrl+Z`) retire la marque. |
| [ ] | **4.111** | **Axelor : Non** | **Réglages > Général > Outils pour Axelor** : choisissez **Non**. Regardez les tutos, tapez `/` dans le Chat, puis cliquez sur **Ce que je peux faire** dans un onglet Agir. | Le tuto Axelor passe sous **Facultatif : pour Axelor** et ne compte plus. `/axelor` n'est plus proposé. Ni **Ce que je peux faire**, ni le tuto **IA : Tâches complexes** ne parlent d'Axelor. |
| [ ] | **4.112** | **Audit général** | Toujours sur **Non**, ouvrez un onglet **Comprendre** vide. | La carte s'appelle **Auditer avant livraison**. |
| [ ] | **4.113** | **Axelor : Oui** | Choisissez **Oui** avec un BIRT qui n'est pas d'Axelor. | Le tuto, `/axelor` et **Auditer avant Axelor** sont de retour. |
| [ ] | **4.114** | **Axelor : Auto** | Choisissez **Auto** dans un profil de navigateur neuf. Ouvrez un BIRT ordinaire, puis un BIRT d'Axelor. | Avec le BIRT ordinaire, rien ne concerne Axelor. Avec celui d'Axelor, ses outils apparaissent. Ensuite, le tuto Axelor reste dans la galerie. |
| [ ] | **4.115** | **Question du premier lancement** | Dans un profil neuf, regardez la carte de bienvenue des tutos. Répondez **Oui** ou **Non** à **Vous utilisez Axelor ?**. | Le réglage suit la réponse. On peut aussi commencer un tuto sans répondre. |

### Suite de la partie 4 : Fichiers BIRT et recherche dans tous les BIRT

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.116** | **Ouvrir un fichier** | Dans la barre latérale, ouvrez la section **Fichiers**. Filtrez par nom, puis ouvrez un BIRT. | Seuls les dossiers et les fichiers BIRT sont listés. Le BIRT s'ouvre. |
| [ ] | **4.117** | **Dupliquer** | Clic droit sur le fichier, puis **Dupliquer**. | Une copie apparaît dans le même dossier. L'original ne change pas. |
| [ ] | **4.118** | **Renommer** | Clic droit sur la copie, puis **Renommer...**. Essayez d'abord un nom déjà pris. | Le nom déjà pris est refusé avec une explication. Le nouveau nom est accepté. |
| [ ] | **4.119** | **Afficher dans le Finder** | Clic droit, puis **Afficher dans le Finder** (**Afficher dans l'Explorateur** sous Windows). | Le dossier s'ouvre sur ce fichier. |
| [ ] | **4.120** | **Mettre à la corbeille** | Clic droit sur la copie, puis **Mettre à la corbeille...** et confirmez. | Le fichier quitte la liste et se trouve dans la corbeille de l'ordinateur. |
| [ ] | **4.121** | **Chercher dans tous les BIRT** | Appuyez sur `Cmd+Shift+F` (`Ctrl+Shift+F` sous Windows et Linux). Tapez un mot présent dans un BIRT, par exemple `PRODUCTNAME`. | Les résultats sont rangés par fichier, avec le numéro de ligne. |
| [ ] | **4.122** | **Filtrer la recherche** | Passez de **Tout** à **SQL**, **Scripts**, **Textes**, **Champs** et **XML**, puis de **Ce dossier** à **Tous les dossiers de rapports**. | Les résultats suivent chaque choix. |
| [ ] | **4.123** | **Aller au résultat** | Cliquez sur un résultat d'un autre BIRT. | Ce BIRT s'ouvre à l'endroit trouvé. |

### Suite de la partie 4 : Base de données, règles et variables

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.124** | **Parcourir la base** | Dans **Data**, sur une source de type base de données, cliquez sur **Parcourir la base**. Cherchez une table et dépliez-la. | Les tables et leurs colonnes s'affichent, avec les types et les clés primaires. |
| [ ] | **4.125** | **Insérer dans le SQL** | Ouvrez la requête d'un jeu de données dans l'éditeur SQL, puis **Tables & colonnes**. Cliquez sur une table, puis sur une colonne. | Les noms s'ajoutent à l'endroit du curseur. `Cmd+Z` les retire. |
| [ ] | **4.126** | **Écrire une requête** | Dans une requête vide, cliquez sur **SELECT** à côté d'une table. | Un `SELECT ... FROM` de cette table est écrit. |
| [ ] | **4.127** | **Colonne calculée** | Sur un jeu de données, cliquez sur **Colonnes calculées et filtres**, puis **Ajouter une colonne**. Donnez un nom, un type et une formule comme `row["PRIX"] * 2`, avec une colonne de votre jeu. | La colonne apparaît dans le jeu de données et dans l'aperçu des données. |
| [ ] | **4.128** | **Filtre du jeu de données** | Dans la même fenêtre, ajoutez un filtre, puis regardez l'aperçu des données. Supprimez ensuite le filtre. | Seules les lignes qui respectent le filtre arrivent. Toutes reviennent après la suppression. |
| [ ] | **4.129** | **Créer une variable** | Dans **Data > Variables**, cliquez sur **Nouvelle variable**. Nommez-la `Test`, portée **Rapport**, formule de départ `5`. Copiez-la et collez `vars["Test"]` dans une formule. | La copie donne `vars["Test"]`, et l'aperçu PDF affiche 5. |
| [ ] | **4.130** | **Renommer et supprimer une variable** | Renommez `Test` en `Total`, puis supprimez-la. | La formule suit le nouveau nom. La suppression prévient que la variable est utilisée. |
| [ ] | **4.130a** | **Modifier un jeu de données** | Sur un jeu de données, cliquez sur le crayon dans **Data**. Changez son nom et ses colonnes (ou sa requête), puis **Enregistrer**. Faites ensuite `Cmd+Z`. | La fenêtre s'ouvre avec les valeurs du jeu de données. Les colonnes et le nom changent partout, puis reviennent en une annulation. Une requête modifiée relit ses colonnes, sauf si elle attend un `?`. |

### Suite de la partie 4 : Annotations partout, sélection multiple et utilisations

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.131** | **Annoter un élément** | Dans l'éditeur visuel, activez **Annoter**, cliquez sur un élément et écrivez une note. Faites de même dans l'**Outline** par clic droit, **Annoter...**. | Les deux notes portent un numéro et le repère **Canevas**. |
| [ ] | **4.132** | **Annoter une propriété** | Survolez une propriété et cliquez sur **Annoter cette propriété**. | La note nomme la propriété, avec le repère **Propriété**. |
| [ ] | **4.133** | **Annoter l'aperçu HTML** | Passez l'aperçu en **HTML**, activez **Annoter**, puis cliquez sur un texte. | La note a le repère **HTML**. |
| [ ] | **4.134** | **Annoter du code** | Dans l'éditeur, sélectionnez deux lignes, puis **Annoter la sélection**. Ajoutez une ligne au-dessus. | Un repère marque les deux lignes, et il les suit. |
| [ ] | **4.135** | **Aller à la cible** | Ouvrez la liste **Annotations** et cliquez sur chaque note. | Chaque clic montre la bonne cible, dans le bon volet. |
| [ ] | **4.136** | **Tout envoyer à l'IA** | Cochez les notes de plusieurs endroits, puis **Envoyer à l'IA (n)**. | Elles arrivent ensemble dans le Chat. Rien ne part avant votre envoi. |
| [ ] | **4.137** | **Sélection multiple** | Faites `Cmd+clic` (`Ctrl+clic`) sur trois éléments du canevas, puis `Maj+clic` dans l'**Outline**. `Échap` pour finir. | Le nombre d'éléments sélectionnés s'affiche. `Maj+clic` prend toutes les lignes entre les deux. `Échap` n'en garde qu'un. |
| [ ] | **4.138** | **Mise en forme groupée** | Mettez trois éléments en gras, puis annulez une fois. | Les trois changent, et une seule annulation les remet tous. |
| [ ] | **4.139** | **Suppression groupée** | Supprimez trois éléments avec `Suppr`, puis annulez une fois. | Les trois disparaissent, puis reviennent ensemble. |
| [ ] | **4.140** | **Repérer au survol** | Passez la souris sur une ligne de l'**Outline**, puis sur un élément du canevas. | L'élément correspondant est mis en évidence de l'autre côté, sans changer la sélection. |
| [ ] | **4.141** | **Où est-ce utilisé ?** | Dans **Data**, survolez une colonne et cliquez sur **Où est-ce utilisé ?**. Utilisez les flèches. Essayez aussi un paramètre, une variable, et un style par clic droit. | Les éléments sont entourés, avec leur nombre et la raison. Les flèches passent de l'un à l'autre. |

### Suite de la partie 4 : Sommaire, comparaison, fenêtre séparée, exports et messages en attente

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.142** | **Sommaire du PDF** | Affichez le PDF d'un BIRT avec table des matières, puis cliquez sur **Sommaire**. Cliquez sur une entrée. | Le PDF va à la bonne page. Sans table des matières, le bouton n'apparaît pas. |
| [ ] | **4.143** | **Comparer avant et après** | Affichez le PDF, changez une couleur, attendez le nouvel aperçu, puis cliquez sur **Comparer (avant / après)**. Déplacez la ligne et essayez **Surligner les différences**. | Les deux versions se superposent. La différence est surlignée. Une page identique affiche **Aucune différence sur cette page**. |
| [ ] | **4.144** | **Fenêtre séparée** | Cliquez sur **Fenêtre séparée**, puis modifiez un texte dans la fenêtre principale. | La seconde fenêtre se met à jour toute seule, avec l'heure. |
| [ ] | **4.145** | **PowerPoint** | Menu **Télécharger**, puis **Télécharger PowerPoint (.pptx)**. Ouvrez le fichier. | Le fichier s'ouvre avec les pages du BIRT. |
| [ ] | **4.146** | **PDF accessible, une fois** | Menu **Télécharger**, puis **Télécharger PDF accessible (PDF/UA)**. Ouvrez ses propriétés dans un lecteur de PDF. | Le PDF est balisé, avec un titre et une langue. |
| [ ] | **4.147** | **PDF accessible, toujours** | Activez **Réglages > Apparence > Aperçu > PDF accessible (PDF/UA)**, puis téléchargez le PDF ordinaire. | Il est balisé lui aussi. |
| [ ] | **4.148** | **Messages en attente** | Pendant que l'IA répond, envoyez deux autres messages avec `Entrée`. Changez leur ordre, puis modifiez-en un. | Ils attendent sous **En attente** et partent un par un, après chaque réponse. |
| [ ] | **4.149** | **Arrêter la réponse** | Avec un message en attente, arrêtez la réponse de l'IA. | La liste passe **En pause** et rien ne part. **Envoyer** la relance. |
| [ ] | **4.150** | **Idées de demandes** | Dans une conversation vide, cliquez sur **Idées de demandes**, puis sur deux idées l'une après l'autre. Recommencez dans **Comprendre**. Puis, dans une conversation commencée, tapez `/idées`. | L'idée se place dans la zone de message sans partir, et la seconde remplace la première. Dans **Comprendre**, les idées sont des questions. `/idées` ouvre la liste sous les messages, qui restent en place. |
| [ ] | **4.151** | **Idées pour ce BIRT** | Ouvrez un BIRT avec un tableau de montants sans total, puis tapez `/idées`. | **Pour ce BIRT** propose d'ajouter le total, avec le nom du tableau et de la colonne. |
| [ ] | **4.152** | **Tout corriger** | Ouvrez un BIRT avec au moins deux problèmes, puis cliquez sur **Vérifier** et **Tout corriger avec l'IA**. | L'IA reçoit tous les problèmes affichés en un seul message. |
| [ ] | **4.153** | **Et ensuite ?** | Demandez une modification à l'IA, puis cliquez sur un bouton proposé sous sa réponse. Désactivez ensuite **Réglages > IA > Proposer la suite** et recommencez. | Un ou deux boutons peuvent suivre la réponse. Le clic écrit la demande dans la zone de message sans l'envoyer. Une fois l'option désactivée, aucun bouton ne paraît. |
| [ ] | **4.154** | **Lancer dans le terminal** | Terminal allumé, demandez à l'IA : *« Quelle commande liste les rapports de ce dossier ? »* Cliquez sur **Lancer dans le terminal**. | Un nouveau terminal s'ouvre avec la commande écrite. Elle ne part que quand vous appuyez sur Entrée. |
| [ ] | **4.155** | **Terminal éteint** | Éteignez le terminal, puis cliquez de nouveau sur **Lancer dans le terminal**. | Le réglage du terminal s'ouvre. Rien n'est lancé. |
| [ ] | **4.156** | **Ajouter au chat** | Dans le terminal, tapez `echo password=secret123`, sélectionnez le résultat, puis cliquez sur **Ajouter au chat**. | Une étiquette arrive dans le message, sans rien envoyer. En la pointant, on lit `password=***`. |
| [ ] | **4.157** | **Exemples du terminal** | Cliquez sur **Exemples** en haut du terminal, puis sur **Lister les rapports**. | La commande est écrite dans un nouveau terminal, sans partir. |
| [ ] | **4.158** | **Tuto Terminal** | Menu **Aide**, thème **Expert**, puis **Tuto Terminal**. | Quatre étapes, chacune montre le bon bouton. |
| [ ] | **4.159** | **Commencer avec Git** | Copiez un BIRT dans un nouveau dossier et ouvrez-le. **Versions et Git > Git**, puis **Commencer avec Git**. | Le dossier est nommé avant le clic. Ensuite, la branche s'affiche et aucun commit n'existe. |
| [ ] | **4.160** | **Commit** | Vérifiez le message proposé, puis cliquez sur **Commit**. Changez un titre sans enregistrer et recommencez avec **Enregistrer et commit**. | `git show --stat` montre ce BIRT seul, avec votre nom. Un autre fichier préparé avec `git add` le reste. |
| [ ] | **4.161** | **Un contrôle qui refuse** | Dans `.git/hooks/commit-msg`, écrivez `#!/bin/sh`, `echo "no ticket number"`, `exit 1`, et rendez-le exécutable (`chmod +x`). Faites un commit. | Une question nomme `commit-msg` avant de le lancer. Après votre accord, « no ticket number » s'affiche, rien n'est ajouté à Git et le message reste. Avec un fichier nouveau, `git status` le montre toujours comme non suivi. |
| [ ] | **4.162** | **Mot de passe** | Donnez un mot de passe à une connexion du BIRT, puis faites un commit. | Une question nomme la connexion, sans la valeur. **Annuler** a le focus. Après un commit accepté, la question ne revient pas pour le même mot de passe. |
| [ ] | **4.163** | **Commit impossible** | Essayez sans nom dans Git, avec un fichier ignoré, pendant une fusion, puis sans branche (`git checkout --detach`). | Le bouton est désactivé et une phrase dit pourquoi. Sans nom, deux commandes sont proposées. |
| [ ] | **4.164** | **Revenir à un commit** | À côté d'un ancien commit, cliquez sur **Restaurer**, confirmez, puis cliquez sur **Annuler** dans la barre. | L'ancien contenu s'affiche sans être enregistré. L'état d'avant est dans **Versions locales**. **Annuler** le remet. |
| [ ] | **4.165** | **Tuto Git** | Menu **Aide**, thème **Expert**, puis **Tuto Git**. | Cinq étapes, chacune montre le bouton **Versions et Git**. |
| [ ] | **4.166** | **Contrôle trop long** | Dans `.git/hooks/pre-commit`, écrivez `#!/bin/sh` puis `sleep 200`, et rendez-le exécutable. Faites un commit et attendez. | Après 4 secondes, une phrase dit que Git attend. Après 60 secondes, tout est arrêté, aucun commit n'est fait et le message reste. |
| [ ] | **4.167** | **Texte tapé, non appliqué** | Tapez un script dans le panneau Code sans l'appliquer, puis ouvrez **Versions et Git > Git**. | Le bouton dit **Enregistrer et commit**. Un seul clic applique, enregistre et fait le commit. |
| [ ] | **4.168** | **Message gardé** | Écrivez un message, fermez la fenêtre, puis rouvrez l'onglet **Git**. | Le message est toujours là. Il disparaît après le commit. |
| [ ] | **4.169** | **Git LFS** | Dans un dépôt où Git LFS garde les `.rptdesign`, ouvrez un BIRT, puis cliquez sur **Comparer**. | L'état dit si le fichier est identique au dernier commit ou s'il en diffère. La comparaison est refusée avec une explication. |
| [ ] | **4.170** | **Majuscules** | Sur Mac, renommez `a.rptdesign`, déjà dans Git, en `A.rptdesign`, puis ouvrez-le. | Le commit est désactivé, et la phrase parle des majuscules et de `git mv`. |
| [ ] | **4.171** | **Plusieurs BIRT ensemble** | Dans un dépôt, modifiez deux BIRT, créez-en un, supprimez-en un et renommez-en un. Ouvrez l'un d'eux, **Versions et Git > Git**, cochez-les sauf un, puis faites le commit. | Chaque ligne dit ce qui a changé. Le commit contient ce qui est coché. Le reste, et ce que vous aviez préparé (staged), n'a pas bougé. |
| [ ] | **4.172** | **Une image utilisée** | Ajoutez au BIRT ouvert une nouvelle image du même dossier et enregistrez. Décochez le BIRT, puis cochez-le. | L'image est sous le BIRT et suit sa case. Vous pouvez la décocher seule. Une image hors du dépôt, écartée par `.gitignore` ou rangée dans un autre dépôt est signalée avec sa raison. |
| [ ] | **4.173** | **Fichier changé après la liste** | Affichez la liste, modifiez un BIRT coché dans un autre programme, puis faites le commit. | Aucun commit. Le fichier est nommé et la liste est de nouveau à jour. |
| [ ] | **4.174** | **Mots de passe dans deux fichiers** | Donnez un mot de passe à une connexion dans deux BIRT, cochez-les, puis faites le commit. | Une seule question nomme les deux fichiers et les connexions, sans aucune valeur. **Annuler** vient en premier. |
| [ ] | **4.175** | **Un contrôle refuse trois nouveaux BIRT** | Avec le contrôle du test 4.161, cochez trois nouveaux BIRT et faites le commit. | La raison s'affiche. Dans le terminal, `git status` montre les trois fichiers comme avant. |
| [ ] | **4.176** | **Seul le BIRT ouvert a changé** | Modifiez seulement le BIRT ouvert, puis ouvrez l'onglet **Git**. | Pas de liste : l'onglet est comme avant, avec en plus le choix **Ce dossier** ou **Tout le dépôt** si le BIRT est dans un sous-dossier. |
| [ ] | **4.177** | **Non enregistré et non coché** | Modifiez le BIRT ouvert sans l'enregistrer, décochez-le, cochez un autre BIRT et faites le commit. | L'autre est dans le commit. Le BIRT ouvert garde ses changements, toujours non enregistrés. |
| [ ] | **4.178** | **Marques dans Fichiers** | Regardez la section **Fichiers** de la barre latérale après avoir modifié un BIRT, puis après son commit. | Un point marque le BIRT modifié ou nouveau, avec un mot au survol. Il disparaît après le commit. |
| [ ] | **4.179** | **Grand dossier et clavier** | Ouvrez la liste dans un dépôt avec beaucoup de BIRT. Faites un commit sans la souris (Tab, Espace, Entrée). | La liste arrive en moins de 2 secondes pour 2 000 BIRT. Tout est possible au clavier. |
| [ ] | **4.180** | **Rien ne s'exécute à la lecture** | Dans `.git/config`, donnez un programme à `core.fsmonitor`, puis affichez la liste. | Le programme n'est pas lancé. Il est nommé dans une question au moment du commit. |
| [ ] | **4.181** | **Un mot de passe dans des messages** | Mettez `db.password=Essai 99` dans un fichier `.properties` utilisé par un BIRT, laissez le BIRT ouvert non enregistré et décoché, puis faites le commit de ces deux fichiers. | La question nomme le fichier `.properties`. **Commit quand même** ne prend que les deux fichiers cochés. Le BIRT ouvert reste non enregistré. |
| [ ] | **4.182** | **Recevoir** | Avec une deuxième copie du dépôt, changez le BIRT ouvert, faites le commit et envoyez-le. Dans BIRT Studio : **Versions et Git > Git > Vérifier**, puis **Recevoir**. | Le commit et ses BIRT sont montrés avant. Le BIRT ouvert affiche le nouveau contenu. L'ancien est dans **Versions locales**. |
| [ ] | **4.183** | **Envoyer à un vrai serveur** | Dans un dépôt dont le serveur demande une connexion (SSH ou HTTPS), faites un commit, puis **Envoyer**. | L'adresse et les commits sont montrés avant. Le commit arrive sur le serveur. BIRT Studio ne demande aucun mot de passe. |
| [ ] | **4.184** | **Même BIRT changé des deux côtés** | Changez le même BIRT dans les deux copies, envoyez depuis l'autre, puis recevez. Essayez **Comparer**, puis chaque choix. | Aucun choix n'est fait d'avance. Le fichier est exactement la version choisie, l'autre reste dans l'historique. |
| [ ] | **4.185** | **Arrêter ou perdre le réseau** | Cliquez sur **Arrêter** pendant **Vérifier** ou **Envoyer**, puis recommencez sans réseau. | La raison s'affiche. Les fichiers, ce qui est préparé et la branche sont comme avant. |
| [ ] | **4.186** | **Travail qui serait remplacé** | Changez un fichier sans commit et faites arriver un commit qui le change aussi. Recommencez avec le BIRT ouvert non enregistré. | Rien n'est reçu. Le fichier est nommé, ou il est demandé d'enregistrer le BIRT. |
| [ ] | **4.187** | **L'équipe envoie juste avant vous** | Ouvrez **Envoyer**, envoyez un commit depuis l'autre copie, puis confirmez. | Rien n'est envoyé ni remplacé. Il est demandé de recevoir d'abord. |
| [ ] | **4.188** | **Mot de passe dans un ancien commit** | Dans le terminal, faites un commit d'un BIRT avec un mot de passe, puis un autre qui le retire. Cliquez sur **Envoyer**. | Une question nomme le fichier et la connexion, sans la valeur. **Annuler** vient en premier. |
| [ ] | **4.189** | **Programme du dépôt** | Ajoutez un hook `pre-push` exécutable, ouvrez l'onglet, puis cliquez sur **Vérifier**. | À l'ouverture, rien n'est lancé et le serveur n'est pas interrogé. Au clic, le hook est nommé avant tout. |
| [ ] | **4.190** | **Dossier fermé** | Retirez le droit d'écriture d'un dossier où un BIRT doit arriver, puis cliquez sur **Recevoir**. Rendez ce droit et recommencez. | Le dossier est nommé, et rien n'a changé. Ensuite, tout est reçu. |
| [ ] | **4.191** | **Branche supprimée sur le serveur** | Envoyez une branche avec un mot de passe, supprimez-la sur le serveur, créez une autre branche à partir d'elle, puis **Vérifier** et **Envoyer**. | Tous les commits sont dans la liste, et le mot de passe est demandé. |
| [ ] | **4.192** | **Annuler après avoir reçu** | Recevez un commit qui change le BIRT ouvert, puis appuyez sur Cmd+Z ou Ctrl+Z. | Rien ne change. L'ancien contenu est dans **Versions locales**. |

### Suite de la partie 4 : Page sombre et couleurs

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **4.193** | **Page sombre et couleurs choisies** | Activez **Mode sombre** dans l'éditeur visuel (ou **Page sombre** dans **Réglages > Apparence > Visuel**), donnez à un texte la couleur `#FFD700`, puis mettez un fond jaune clair derrière un autre texte. | La page est sombre, le texte choisi reste exactement `#FFD700` (Jaune clair). Le texte neutre devient clair sur un fond sombre et reste sombre sur un fond clair ou jaune. Le fichier du BIRT ne change pas. |
| [ ] | **4.194** | **Libellés des barres d'outils** | Dans **Réglages > Apparence > Panneaux**, activez **Libellés des boutons de barre d'outils**, puis regardez les barres du Visuel et du Code. | Chaque bouton a son nom sous l'icône, et la barre est un peu plus haute. Les groupes qui ne tiennent pas se replient dans un menu qui garde les noms. Désactivez le réglage : les barres reprennent leur hauteur et leurs icônes seules. |

---

## Partie 5 : Essai sur un PC Windows

À faire une fois devant le PC (environ 15 minutes).

**Avant de commencer** : demandez à l'agent un installateur récent (celui du 26 décembre 2026 n'est plus téléchargeable après le 9 janvier 2027). Si possible, reliez le PC au partage de connexion du téléphone, pour l'essai 5.6.

| Fait | # | Scénario à tester | Étapes précises | Résultat attendu |
|:---:|---|---|---|---|
| [ ] | **5.1** | **Installer** | Connectez-vous à GitHub, téléchargez l'installateur, ouvrez le fichier zip puis lancez **BIRT Studio_..._x64-setup.exe**. Si un avertissement bleu s'affiche : **Informations complémentaires**, puis **Exécuter quand même**. | Aucun mot de passe d'administrateur n'est demandé. |
| [ ] | **5.2** | **Ouvrir** | Ouvrez BIRT Studio et regardez combien de temps il met. | La grenouille bleue est dans la barre des tâches et dans la fenêtre. |
| [ ] | **5.3** | **Générer un PDF** | **Nouveau BIRT** : choisissez « Facture », puis **Créer et ouvrir**, puis **Générer**. | Le PDF s'affiche. |
| [ ] | **5.4** | **Enregistrer** | Changez un texte, enregistrez, fermez l'application, puis rouvrez-la. | Votre changement est toujours là. |
| [ ] | **5.5** | **IA gratuite** | Ouvrez le Chat, puis **Commencer gratuitement** et **Installer**. Si le PC a déjà un agent (Claude, Codex...), le Chat s'ouvre directement. | L'installation se termine sans compte ni mot de passe. |
| [ ] | **5.6** | **Première réponse** | Envoyez « Bonjour » avec OpenCode, sans compte. | Une vraie réponse arrive. Si le Chat dit que les messages gratuits sont épuisés, notez-le : il faudra proposer un compte dès le départ. |

Notez aussi tout ce qui vous paraît étrange, avec une capture d'écran.

---

## Références associées

- **Guide utilisateur complet (FR) :** [USER_GUIDE.md](USER_GUIDE.md)
- **Feuille de route & jalons :** [ROADMAP.md](ROADMAP.md)
- **Synthèse direction & valeur ajoutée :** [EXECUTIVE_OVERVIEW.md](EXECUTIVE_OVERVIEW.md)
- **Spécification Axelor & Oleafly UX :** [OLEAFLY_AXELOR_SPEC.md](OLEAFLY_AXELOR_SPEC.md)
- **Adaptation sur site / production :** [ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md)
