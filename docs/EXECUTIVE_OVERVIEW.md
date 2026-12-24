# BIRT Studio : Présentation Direction & Valeur Ajoutée

> **Objet :** Synthèse à destination de la direction et des responsables métier/IT présentant **BIRT Studio**, l'atelier moderne de conception et de maintenance des éditions Eclipse BIRT (factures, commandes, états comptables, documents logistiques) pour **Axelor ERP**, ainsi que les gains opérationnels et le travail d'ingénierie réalisé.

---

## 1. En résumé : qu'est-ce que BIRT Studio ?

**BIRT Studio** est un atelier local nouvelle génération conçu pour créer, modifier, tester et sécuriser les rapports **Eclipse BIRT** (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) utilisés par **Axelor**, **sans avoir besoin d'installer ni d'ouvrir l'IDE lourd Eclipse**.

Il ne remplace pas le moteur BIRT de production : il s'appuie directement sur le **véritable moteur officiel Eclipse BIRT** (`IDesignEngine` + `IReportEngine`) en arrière-plan, tout en offrant une interface moderne, rapide, visuelle et compatible avec les assistants IA locaux.

> **Garantie clé (zéro dépendance propriétaire / zero lock-in) :** tous les fichiers produits restent des `.rptdesign` 100 % standards, directement exploitables dans Axelor et dans Eclipse BIRT sans aucune modification côté serveur.

---

## 2. Le problème résolu au quotidien

Dans un contexte ERP Axelor, les éditions BIRT (factures clients, devis, bons de commande, états comptables, étiquettes/stocks) sont **critiques** pour l'entreprise, mais leur maintenance dans **Eclipse BIRT Report Designer** présente des freins majeurs :

| Point de friction actuel (Eclipse BIRT) | Impact métier & IT |
|---|---|
| **Lourdeur et lenteur de l'outil** | Démarrage d'Eclipse long, cycles d'aperçu PDF de 5 à 15+ secondes à chaque ajustement de marge ou de colonne, forte perte de temps sur les retouches visuelles. |
| **Structure interne opaque** | Des fichiers XML de plus de 10 000 lignes remplis de `Row` et `Cell` anonymes : retrouver le bon bloc dans une facture complexe prend souvent plus de temps que la modification elle-même. |
| **Risque d'erreur sur les documents légaux** | Édition XML manuelle fragile, annulation (`Ctrl+Z`) peu fiable entre vues, oubli de liaisons de données ou de paramètres Axelor détecté trop tard (après déploiement). |
| **Courbe d'apprentissage élevée** | Seuls quelques spécialistes maîtrisent l'ergonomie datée d'Eclipse BIRT, créant un goulot d'étranglement sur les demandes métier (nouveaux modèles, évolutions légales, traductions). |
| **Incompatibilité avec les outils IA modernes** | Copier-coller du XML BIRT dans un chat IA casse fréquemment les identifiants internes (`id`), la structure ROM ou les liaisons Axelor. |

---

## 3. Ce que BIRT Studio apporte concrètement à l'entreprise

### Gains de productivité mesurables
* **Aperçu quasi instantané :** moteur BIRT maintenu chaud en mémoire (**~336 ms en PDF, ~136 ms en HTML** contre plusieurs secondes par essai sous Eclipse), accélérant drastiquement les itérations de mise en page.
* **Édition visuelle directe :** modification de texte au double-clic sur la page, glisser-déposer des blocs, redimensionnement visuel des colonnes/lignes, fusion/scission de cellules, édition directe des en-têtes/pieds de page.
* **Lisibilité immédiate des rapports complexes :** recherche instantanée dans l'arbre du rapport et dans les ~100 propriétés officielles `rom.def`, renommage universel (manuel ou automatique en un clic) des `Row`/`Cell`/`Column` sans casser la compatibilité Eclipse/Axelor.
* **Automatisation assistée par IA fiable :** l'assistant IA pilote directement l'API officielle `IDesignEngine` (via MCP) au lieu de réécrire du XML à l'aveugle : chaque action est atomique, visible en temps réel dans l'interface et annulable en un seul `Cmd+Z`.
* **Cycle complet autour des données sans bloquer sur la base :** explorateur intégré des sources et jeux de données, **aperçu Live + Mock hors ligne** (lignes synthétiques typées), **garde de sécurité DDL** bloquant par défaut `DROP`/`CREATE`/`UPDATE`/`DELETE`, glisser-déposer de colonnes sur les tableaux et atelier visuel de groupes/agrégations (`SUM`, `COUNT`, `AVG`, `MIN`, `MAX`, `RUNNINGSUM`).

### Réduction des risques & qualité des livrables
* **Contrôle total et réversibilité :** annulation unifiée (`Cmd+Z` / `Cmd+Shift+Z`) couvrant les éditions visuelles, les modifications XML brutes et les actions IA ; protection contre la perte de modifications non enregistrées.
* **Compatibilité Axelor intégrée *(en cours de déploiement Phase 2–3)* :** préservation de la version de schéma BIRT de production, contrôle automatique des paramètres Axelor (`DBName`, `AttachmentPath`, `Simple MasterPage`, `ImageTool`), prévisualisation multi-format (`PDF`, `XLSX`, `DOCX`) et mode **données fictives hors ligne** pour concevoir sans exposer de données réelles.
* **Autonomie et montée en compétence de l'équipe :** interface bilingue **Français / Anglais**, prise en main rapide par un développeur ou un consultant fonctionnel habitué à Axelor, avec [guide utilisateur dédié](USER_GUIDE.md).

### Sécurité, confidentialité & souveraineté
* **100 % local :** aucune donnée ni aucun fichier `.rptdesign` ne transite par un service cloud tiers pour fonctionner.
* **IA strictement optionnelle et maîtrisée :** BIRT Studio fonctionne intégralement hors ligne sans IA ; lorsque l'IA est utilisée, elle peut s'appuyer sur les outils approuvés par l'entreprise (ou un modèle local) et sur des jeux de données anonymisés/fictifs.
* **Coût de licence nul :** basé uniquement sur des composants open source standards (Eclipse BIRT, React, Monaco, Node.js). BIRT Studio est lui-même sous licence AGPL-3.0, comme Axelor Open Suite : son code source doit rester accessible à ses utilisateurs.

---

## 4. Suivi des travaux réalisés & feuille de route (Journal de valeur)

Ce projet a été conçu et développé de manière structurée et incrémentale afin de livrer de la valeur utilisable dès les premières étapes :

| Phase | Statut | Livrables techniques réalisés / planifiés | Valeur métier apportée |
|---|---|---|---|
| **Phase 0 : Architecture & socle IDE 4 panneaux** | **Terminée** | • Daemon Java encapsulant le vrai moteur BIRT (`IDesignEngine` + `CommandStack` + `IReportEngine` préchauffé)<br>• Introspection complète de `rom.def` (toutes propriétés, types, unités, règles)<br>• Interface 4 panneaux redimensionnables (Code Monaco, Visuel + ROM, Aperçu PDF/HTML, Chat IA) FR/EN, Clair/Sombre<br>• Pont MCP temps réel connecté à 8 agents IA CLI | Remplace Eclipse dès le premier jour pour l'inspection, l'édition de propriétés, le renommage de masse et l'aperçu sub-seconde. |
| **Phase 1 : Édition visuelle riche & manipulation directe** | **Terminée** | • Édition directe sur canevas (double-clic), glisser-déposer (arborescence + canevas)<br>• Outils Table/Grille complets (insertion/suppression lignes & colonnes, fusion/scission atomique, redimensionnement visuel)<br>• En-tête/pied de page maître sur le canevas, rendu réel des images, menus contextuels, annulation unifiée du XML<br>• [Guide utilisateur FR](USER_GUIDE.md) | Permet d'effectuer la majorité des modifications de mise en page sans toucher au XML ni ouvrir Eclipse. |
| **Phase 2A : Explorateur de Données, Aperçu Live/Mock & Atelier Tableaux** | **Terminée** | • Explorateur de Données (`Structure \| Données`) : création JDBC, Flat File, XML et Scripté, badges `beforeOpen` et `DDL`<br>• Aperçu des données **Live + Mock hors ligne** avec **garde DDL** intégrée<br>• Glisser-déposer de colonnes sur un Tableau (liaison + `Data` + `Label` d'en-tête en un seul `Cmd+Z`) et Atelier Données & Groupes (`SUM`/`COUNT`/`AVG`/`MIN`/`MAX`/`RUNNINGSUM`, groupes, tris, filtres)<br>• 5 nouveaux outils MCP et suite de tests automatisés TDD (`node --test`) | Permet de concevoir, prévisualiser et structurer les tableaux de données de bout en bout, même hors ligne, tout en protégeant les bases contre les requêtes DDL. |
| **Phase 2B & 2C : Expressions, styles & intégration Axelor** | **Prochaine étape** | • Éditeur d'expressions BIRT (Monaco avec autocomplétion) et inspecteur d'héritage des styles<br>• Profils de connexion Axelor (staging lecture seule, `PASS_IN_CONNECTION`), épinglage de version de schéma, shims `ImageTool`/`I18n` et polices DejaVu<br>• Ergonomie avancée (palette `⌘K`, aperçu résilient, presets de disposition, synchronisation bidirectionnelle) | Rend possible la conception et le débogage de bout en bout des factures et états complexes Axelor avec fidélité serveur. |
| **Phase 3 : Qualité, bibliothèques & contrôle avant livraison** | **Planifiée** | • Contrôles qualité automatisés (**Preflight Axelor/BIRT** : liaisons cassées, débordements A4, polices, traductions, hygiène des identifiants)<br>• Points de contrôle automatiques à chaque rendu réussi (restauration en un clic)<br>• Exports multi-formats (`XLSX`, `DOCX`), comparaison visuelle PDF avant/après, bibliothèques `.rptlibrary` | Réduit drastiquement les régressions sur les documents comptables et clients avant mise en production. |
| **Phase 4 : Packaging autonome & travail d'équipe** | **Planifiée** | • Application autonome sans installation préalable d'Eclipse<br>• Espace multi-onglets et diff Git sémantique (lisible par élément plutôt qu'en XML brut) | Facilite le déploiement sur les postes de l'équipe et les revues de code sur les évolutions de rapports. |

---

## 5. Adaptation à l'environnement réel de l'entreprise

Le développement initial a été validé sur un environnement de démonstration Axelor (base locale et 87 rapports standards analysés). Une procédure dédiée ([ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md)) encadre l'adaptation à l'environnement de production de l'entreprise :

1. **Alignement exact de version** avec le moteur BIRT et la version Axelor déployés sur site.
2. **Calibration sur les rapports réels les plus complexes** (volumétrie, classes Java spécifiques, procédures SQL, polices serveur Linux).
3. **Connexion sécurisée** (base de pré-production en lecture seule ou données anonymisées/fictives) respectant la politique de confidentialité de l'entreprise.

---

## 6. Indicateurs recommandés pour mesurer le ROI sur site

Pour quantifier concrètement le gain apporté par BIRT Studio dès son utilisation sur les premiers tickets Axelor, 4 indicateurs simples peuvent être suivis :
* **Temps moyen de modification d'un modèle existant** (ex. ajout d'une mention légale, ajustement d'une colonne de facture) : Eclipse BIRT vs BIRT Studio.
* **Temps de cycle de prévisualisation** par itération visuelle (secondes vs millisecondes).
* **Nombre d'allers-retours / anomalies détectées avant livraison** grâce à l'aperçu rapide et aux contrôles Preflight.
* **Temps de prise en main d'un nouveau rapport complexe** (grâce au renommage automatique de la structure et à l'inspecteur de propriétés filtrable).
