# Guide utilisateur BIRT Studio : passer d'Eclipse BIRT à BIRT Studio

Si vous travaillez depuis des années sur des fichiers `.rptdesign` dans **Eclipse BIRT Report Designer**, vous allez vite retrouver vos repères dans BIRT Studio. L'outil repose sur le **véritable moteur Eclipse BIRT 4.26** (`IDesignEngine`, `rom.def` et `IReportEngine`), mais dans une interface web locale beaucoup plus rapide et moderne.

Plus besoin d'attendre le démarrage d'Eclipse, de parcourir quinze onglets de propriétés, de deviner quel `Cell` ou `Row` anonyme vous venez de sélectionner, ou de modifier du XML à l'aveugle en espérant que le rapport continue de s'ouvrir.

---

## 1. Eclipse BIRT vs BIRT Studio en un coup d'œil

| Ce que vous voulez faire | Dans Eclipse BIRT | Dans BIRT Studio |
|---|---|---|
| **Ouvrir et inspecter un rapport** | Lancer Eclipse, charger le workspace, changer de perspective | Interface locale instantanée, ouverture directe de tout `.rptdesign`, `.rpttemplate` ou `.rptlibrary`, avec historique des fichiers **Récents** |
| **Identifier les lignes, cellules et colonnes** | Tous les `Row`, `Cell` et `Column` sont anonymes (`Row`, `Cell`, `Cell`...) | **Renommez n'importe quel élément** (`F2` ou double-clic), y compris les lignes, cellules, colonnes et groupes, ou cliquez sur **Renommer le corps** dans le Chat IA pour tout nommer en un clic |
| **Modifier un libellé ou un texte** | Sélectionner l'élément → Property Editor → General → Text | **Double-cliquez directement sur le canevas visuel** et tapez (`Entrée` pour valider, `Échap` pour annuler) |
| **Déplacer ou réorganiser des éléments** | Manipulation peu pratique dans l'Outline ou couper-coller dans le XML | **Glisser-déposer** dans la **Structure du corps** ou directement sur le **Canevas visuel**, entre cellules, corps du rapport et pages maîtres |
| **Modifier une table ou une grille** | Sous-menus clic droit enfouis dans la vue Layout | Clic droit sur n'importe quelle cellule ou table, ou barre d'outils contextuelle (`+Ligne en-tête/détail/pied`, `+Col`, `Fusionner →`, `Fusionner ↓`, `Scinder`), plus poignées de redimensionnement pour la largeur des colonnes et la hauteur des lignes |
| **En-tête et pied de page maître** | Basculer sur l'onglet Master Page, créer manuellement un Grid dès qu'il y a plus d'un élément | Édition directe de l'en-tête et du pied de page **sur le canevas principal** (`+Label`, `+N° Page`). Si l'emplacement unique de BIRT est déjà occupé, BIRT Studio encapsule automatiquement les éléments dans une grille 1×2 |
| **Trouver une propriété BIRT** | Cliquer un par un sur une vingtaine d'onglets verticaux | **Inspecteur ROM complet** (`rom.def`) avec recherche instantanée sur toutes les propriétés (~100 champs), filtre **Modifiés uniquement**, réinitialisation en un clic et édition sur place des règles (Visibilité, Mise en forme, Map, Filtres, Tris) |
| **Éditer le XML, les scripts JS et le SQL** | Basculer d'un onglet à l'autre (`Layout` / `Script` / `XML Source`) en perdant le contexte | **Code + Visuel côte à côte par défaut** : un clic dans le visuel fait défiler Monaco directement sur `id="..."`. Onglets dédiés **Scripts** et **SQL**. `Cmd+S` applique automatiquement vos modifications en cours, et **même Appliquer XML est annulable avec `Cmd+Z`** |
| **Prévisualiser en PDF / HTML** | Run → View Report → As PDF (nouvelle JVM à chaque fois, 5 à 15 s) | Moteur `IReportEngine` préchauffé (**~336 ms en PDF / ~136 ms en HTML**), gestion des paramètres, case **Auto** pour mettre en pause le rendu automatique et bouton **Télécharger** |
| **Refactorisations et mises en page répétitives** | Clics répétitifs sur des dizaines de cellules | **Agents IA intégrés** reliés en direct à `IDesignEngine` via MCP : chaque modification apparaît immédiatement dans les 4 panneaux et s'annule avec `Cmd+Z` |

---

## 2. Dix fonctions puissantes auxquelles les habitués d'Eclipse ne pensent pas

### 1. Renommer automatiquement toute la structure d'un rapport en un clic
Les anciens fichiers `.rptdesign` sont remplis de `Grid`, `Row`, `Cell` et `Label` sans nom.
- **En manuel :** sélectionnez n'importe quel nœud dans la **Structure du corps** (même un `Row`, un `Cell` ou un `Column`) et appuyez sur `F2` (ou double-cliquez dessus) pour lui donner un nom clair, par exemple `Ligne en-tête facture` ou `Cellule total TTC`.
- **En automatique :** ouvrez le panneau **Chat IA** et cliquez sur **Renommer le corps** dans la barre de contexte. L'IA analyse le rapport et appelle `birt_batch_rename`, qui renomme tous les éléments en **une seule transaction atomique**, annulable d'un seul `Cmd+Z`.

> **100 % compatible avec Eclipse BIRT :** pour les éléments qui possèdent un nom natif dans la spécification ROM (`Label`, `Table`, `Grid`, `Data`), BIRT Studio utilise la propriété standard `name`. Pour les éléments structurels qui n'en ont pas (`Row`, `Cell`, `Column`), le nom est stocké proprement dans les métadonnées BIRT standard (`bookmarkDisplayName` / `<config-vars>`). Votre fichier `.rptdesign` reste totalement compatible avec Eclipse et les serveurs BIRT de production.

### 2. Modifier le texte directement sur la feuille visuelle
Double-cliquez sur n'importe quel **Label** ou bloc **Text** directement sur le canevas :
- **Label :** appuyez sur `Entrée` (ou cliquez à l'extérieur) pour enregistrer, `Échap` pour annuler.
- **Text (HTML ou texte brut) :** appuyez sur `Cmd+Entrée` (ou cliquez à l'extérieur) pour enregistrer, `Échap` pour annuler.
La modification se répercute immédiatement dans la Structure du corps, le XML et l'Aperçu.

### 3. Glisser-déposer partout (dans la Structure comme sur le Canevas)
Saisissez n'importe quel élément (`Label`, `Text`, `Data`, `Image`, `AutoText`, `Grid`, `Table`, `ExtendedItem`) et déposez-le :
- **Avant ou après un voisin** (repérez la ligne bleue horizontale).
- **Dans une cellule (`Cell`), dans le corps du rapport ou dans l'en-tête / pied de page maître** (repérez l'encadré bleu).
Chaque déplacement utilise les commandes natives `SlotHandle.shift` et `SlotHandle.move` de BIRT : aucun XML cassé, et annulation complète avec `Cmd+Z`.

### 4. Clic droit partout pour la mise en page instantanée
Faites un clic droit sur n'importe quel élément, dans la **Structure du corps** ou sur le **Canevas visuel** :
- **Actions universelles :** Renommer (`F2`), Dupliquer (`Cmd+D`), Copier (`Cmd+C`), Coller (`Cmd+V`), Monter / Descendre, Supprimer (`⌫`).
- **Sur une cellule (`Cell`) :** Fusionner à droite, Fusionner vers le bas *(les éléments contenus dans les cellules fusionnées sont transférés automatiquement dans la cellule principale, sans perte)*, Scinder la cellule, Insérer une ligne au-dessus / en-dessous, Insérer une colonne à gauche / à droite, Supprimer la ligne, Supprimer la colonne.
- **Sur une table (`Table`) :** Ajouter une ligne d'en-tête, de détail ou de pied, ajouter une colonne.
- **Redimensionnement à la souris :** survolez le bord droit d'une cellule pour ajuster la largeur de sa colonne (`ColumnHandle.width`), ou le bord inférieur d'une ligne pour ajuster sa hauteur (`RowHandle.height`).

### 5. Éditer l'en-tête et le pied de page maître sans se battre avec la limite BIRT
Les zones pointillées en haut et en bas de la feuille représentent l'**En-tête de page** et le **Pied de page** de votre `SimpleMasterPage` :
- Cliquez directement sur **`+Label`** ou **`+N° Page`** (`AutoText` numéro de page), ou glissez un élément existant dans la zone.
- Dans BIRT, un en-tête ou un pied de page maître n'accepte qu'**un seul** élément racine. Si la zone est déjà occupée, BIRT Studio encapsule automatiquement l'élément existant et le nouvel élément dans une **grille 1×2** en une seule transaction annulable.

### 6. Rechercher n'importe quelle propriété Eclipse en une seconde
L'inspecteur en bas du panneau central lit l'intégralité des propriétés depuis `rom.def` (BIRT 4.26) :
- Tapez un mot-clé dans **Filtrer les champs** (par exemple `border`, `pageBreak`, `padding`, `suppress`, `format`) pour afficher immédiatement la propriété cherchée sans changer d'onglet.
- Cochez **Modifiés uniquement** pour ne voir que les surcharges locales de l'élément (point bleu = valeur locale ; cliquez sur la flèche `↺` pour revenir à la valeur héritée ou par défaut).
- Modifiez les **listes de structures** (`Visibilité`, `Mise en forme conditionnelle`, `Map`, `Liaisons de données`, `Filtres`, `Tris`, `Paramètres`) sur place grâce au crayon d'édition ou au bouton `+ Ajouter`.

### 7. Aperçu PDF et HTML quasi instantané avec gestion des paramètres
Cliquez sur **Aperçu** dans la barre supérieure dès que vous souhaitez vérifier le rendu :
- Basculez entre **PDF** (~336 ms) et **HTML** (~136 ms), générés directement depuis votre modèle en mémoire (inutile d'enregistrer avant de tester).
- Si le rapport comporte des paramètres, cliquez sur **Paramètres** pour tester différentes valeurs en direct.
- Vous travaillez sur un rapport relié à une requête SQL lente ? Décochez **Auto** pour mettre en pause le rendu automatique le temps d'enchaîner vos modifications, puis cliquez sur **Rendre**.
- Cliquez sur l'icône **Télécharger** pour récupérer le fichier `.pdf` ou `.html` généré.

### 8. Synchronisation Code + Visuel avec annulation du XML brut
BIRT Studio s'ouvre par défaut sur **Code + Visuel + ROM** :
- Un clic sur un élément dans la Structure ou sur le Canevas fait défiler Monaco directement sur son `id="..."`.
- Sélectionnez un élément ayant des scripts (`onCreate`, `onRender`, `beforeFactory`, `onFetch`) puis ouvrez l'onglet **Scripts** pour éditer en JavaScript avec coloration syntaxique.
- Sélectionnez un jeu de données (dans **Ressources du rapport**) puis ouvrez l'onglet **SQL** pour modifier sa requête `queryText`.
- Appuyez sur **`Cmd+S`** à tout moment : les modifications XML, Script ou SQL en attente sont appliquées automatiquement avant l'enregistrement sur disque.
- Erreur après avoir cliqué sur **Appliquer XML** ? Un simple **`Cmd+Z`** revient à l'état précédent grâce à l'historique XML intégré (20 niveaux) unifié avec le `CommandStack`.

### 9. Des agents IA qui manipulent le vrai modèle BIRT (pas du texte fragile)
Cliquez sur **Chat IA** dans la barre supérieure pour travailler avec votre CLI d'abonnement local (**Claude Code**, **OpenAI Codex**, **Antigravity**, **Mistral Vibe**, **GitHub Copilot**, **OpenCode**, **Kilo Code** ou **Freebuff**) :
- Choisissez votre **Agent**, votre **Modèle** et votre niveau d'**Effort** directement dans la barre du panneau (vos préférences sont mémorisées par agent).
- Contrairement à un copier-coller XML dans un chat classique, l'agent appelle des **outils MCP** en direct sur `IDesignEngine` : il peut inspecter les propriétés, renommer toute la structure, styler des éléments, déplacer ou dupliquer des blocs, modifier les colonnes/cellules d'une table et lancer un rendu PDF pour vérifier qu'il n'y a aucune erreur.
- Un résultat ne vous convient pas ? Cliquez sur **Arrêter** pendant la génération ou appuyez sur **`Cmd+Z`** pour tout annuler proprement.

### 10. Piloter BIRT Studio depuis un autre outil IA via MCP
Vous pouvez aussi connecter un client MCP externe (Claude Code, Codex, Cursor, Orca) directement à votre session BIRT Studio ouverte via `server/mcp-stdio.mjs` (voir [README.md](../README.md#external-mcp-usage)). Toutes les actions apparaissent en direct dans l'interface grâce à la synchronisation SSE.

---

## 3. Organisation de l'espace de travail

- **4 panneaux activables à la demande :** `Code` · `Visuel + ROM` · `Aperçu` · `Chat IA` dans la barre supérieure. L'affichage par défaut ouvre **Code + Visuel + ROM** pour garder un espace lisible.
- **Tout est redimensionnable :** glissez les séparateurs entre les panneaux principaux, entre la Structure du corps et le Canevas, ainsi qu'au-dessus de l'inspecteur ROM. Vos largeurs et panneaux actifs sont conservés automatiquement.
- **Français / Anglais et thème Clair / Sombre :** boutons dédiés en haut à droite.
- **Enregistrement sécurisé :** un point orange sur le bouton **Enregistrer** signale des modifications non sauvegardées (avec alerte avant fermeture de l'onglet). Utilisez l'icône **Enregistrer sous** juste à côté pour dupliquer un rapport sans écraser l'original.

---

## 4. Raccourcis clavier et gestes souris

| Raccourci / Geste | Action |
|---|---|
| `Cmd+S` / `Ctrl+S` | Appliquer les modifications Code en attente et enregistrer le `.rptdesign` |
| `Cmd+Z` / `Ctrl+Z` | Annuler (éditions visuelles, actions IA, renommage par lot et Appliquer XML) |
| `Cmd+Shift+Z` / `Ctrl+Y` | Rétablir |
| `F2` | Renommer l'élément sélectionné dans la Structure du corps (tout type d'élément) |
| `Double-clic` (Structure) | Renommage rapide |
| `Double-clic` (Canevas Label/Text) | Édition directe du texte (`Entrée` / `Cmd+Entrée` valide, `Échap` annule) |
| `Clic droit` (Structure ou Canevas) | Menu contextuel (dupliquer, déplacer, fusionner/scinder, lignes/colonnes, supprimer) |
| `Glisser-déposer` (Structure ou Canevas) | Réordonner ou déplacer dans une cellule, le corps ou une page maître |
| `Cmd+D` / `Ctrl+D` | Dupliquer l'élément sélectionné |
| `Cmd+C` / `Cmd+V` | Copier et coller l'élément dans un conteneur ou après un voisin |
| `Retour arrière` / `Suppr` | Supprimer l'élément sélectionné (hors saisie texte) |

---

## 5. Exemples de prompts efficaces pour le Chat IA

Sélectionnez d'abord un élément (son identifiant et ses propriétés locales sont transmis automatiquement en contexte), puis essayez par exemple :

- **Nettoyer un ancien rapport :**
  > *« Renomme clairement tous les éléments du corps selon leur contenu pour que la structure soit lisible. »* *(ou cliquez simplement sur **Renommer le corps**)*
- **Harmoniser une charte graphique :**
  > *« Mets tous les libellés d'en-tête du tableau en gras, police 10pt, texte blanc sur fond `#1e3a8a` avec 6pt de marge interne. »*
- **Ajuster une mise en page :**
  > *« Ajoute une ligne de pied au tableau principal, fusionne les deux premières cellules et ajoute un libellé "Total" aligné à droite. »*
- **Mise en forme conditionnelle :**
  > *« Ajoute une règle de surbrillance sur l'élément Data sélectionné pour afficher les valeurs négatives en rouge gras (`#b91c1c`). »*
- **Contrôle qualité avant livraison :**
  > *« Génère le rapport en PDF, vérifie s'il y a des erreurs moteur et résume les éventuels problèmes de liaison ou de mise en page. »*
- **Traduction rapide :**
  > *« Traduis tous les textes visibles des Labels du corps en anglais sans toucher aux liaisons Data. »*

---

## 6. La suite de la feuille de route

BIRT Studio évolue par phases successives (voir le détail dans [ROADMAP.md](ROADMAP.md)) :
- **Phases 0 et 1 (terminées) :** IDE 4 panneaux, inspecteur `rom.def` complet, aperçu préchauffé, 8 CLI IA + MCP, édition directe sur canevas, glisser-déposer, outils Table/Grille, pages maîtres, aperçu des images et annulation du XML.
- **Phase 2 (prochaine étape) :** explorateur de Sources et Jeux de données avec **aperçu en direct des résultats**, glisser-déposer de colonnes liées, constructeurs visuels de groupes/tris/filtres/agrégations, **éditeur d'expressions BIRT** dans Monaco et vue d'héritage des styles.
- **Phase 3 :** gestion des bibliothèques `.rptlibrary` et modèles `.rpttemplate`, panneau de diagnostics (`checkReport()`), exports XLSX/DOCX/PPTX, comparaison visuelle PDF avant/après et scénarios IA en un clic.
- **Phase 4 :** application autonome sans installation d'Eclipse, espace multi-onglets et diff Git sémantique pour les `.rptdesign`.
