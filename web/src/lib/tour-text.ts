/** Copy for the guided tours. Step keys match tours.ts; `{x}` placeholders are filled by `fill`. */
type TourText = { title: string; about: string; steps: Record<string, readonly [title: string, text: string]> };

const en = {
  help: 'Help', tours: 'Guided tours', shortcuts: 'Keyboard shortcuts', about: 'About BIRT Studio',
  intro: 'Short tours to learn the app step by step. They won’t change your report. Press Esc at any time to exit.',
  start: 'Start tour', startOne: 'Start tour: {name}', again: 'Replay', done: 'Completed',
  offerTitle: 'Welcome to BIRT Studio', offerText: 'Want a quick overview? Learn the main tools in a few steps. You can restart this tour anytime from Help.',
  accept: 'Start tour', later: 'Not now',
  resumeTitle: 'Continue your tour?', resumeText: 'You were partway through “{name}”.', resume: 'Continue', restart: 'Start over', dismiss: 'Dismiss', showMe: 'Show me', notOnScreen: 'This control is not on screen right now.',
  step: 'Step {n} of {total}', back: 'Back', next: 'Next', finish: 'Finish', leave: 'Exit',
  needsBirt: 'Open a report to start', needsBirtText: 'This tour needs an open report. Start with our demo report right away, or open one of your own files.', openDemo: 'Use demo report', openOwn: 'Open my report', understood: 'Got it',
  list: {
    start: {
      title: 'Getting started', about: 'Open a report, edit it, and preview the result.',
      steps: {
        open: ['Open or create a report', 'Open an existing BIRT report or start from a template: invoice, purchase order, letter, labels, and more.'],
        structure: ['Outline', 'Lists every element in your report. Click an item to select it in the outline, on the canvas, and in Properties.'],
        visual: ['Visual editor', 'Click an element to select it, double-click text to edit it, or drag elements to move them.'],
        properties: ['Properties', 'Shows the settings for the selected element: size, color, borders, spacing, and data.'],
        preview: ['Preview', 'Shows your report as it will look when exported to PDF or HTML.'],
        render: ['Render', 'Click Render to update the preview. Use the arrow next to it to turn on automatic rendering after each edit.'],
        panels: ['Show or hide panels', 'Click any icon to show or hide a panel: Outline, Code, Visual, Preview, AI, and Terminal.'],
        help: ['More tours in Help', 'Open Help anytime for tours on Data, Properties, AI, and PDF.'],
      },
    },
    data: {
      title: 'Data', about: 'Connect data sources, write queries, and add columns to your report.',
      steps: {
        section: ['Report data', 'Everything that supplies data to your report: data sources, data sets, and parameters.'],
        sources: ['1. Data sources', 'Where your data comes from, usually a database with its address and login. Click + to add one.'],
        sets: ['2. Data sets', 'Queries that pull data from a source. Expand a data set to see its columns, or preview its first rows.'],
        page: ['3. Add columns to the page', 'Drag a column onto the canvas to display it. Inside a table row, it repeats for each record.'],
        parameters: ['Parameters', 'Values the report asks for before rendering, like an invoice number or date. Queries can use them as inputs.'],
      },
    },
    properties: {
      title: 'Properties', about: 'Find and edit settings for any element.',
      steps: {
        panel: ['Selected element', 'Shows all settings for the element selected on the canvas or in the outline.'],
        groups: ['Property tabs', 'General, Font & Text, Border, Spacing, and more. Pick a tab to view one group of settings.'],
        search: ['Search settings', 'Type a word like "color" or "margin" to search across all tabs at once.'],
        modified: ['Modified only', 'Shows only settings that differ from their default value. Useful for inspecting someone else\'s report.'],
        formula: ['Expressions', 'Click fx to open the expression builder, where you can insert columns, parameters, and functions.'],
      },
    },
    ai: {
      title: 'AI', about: 'Ask for edits or explanations, and control what the AI can change.',
      steps: {
        panel: ['AI assistant', 'The AI can read your open report to explain it or help edit it. Nothing is sent during this tour.'],
        mode: ['Chat and Help modes', 'Use "Chat" to work on your report. Use "Help" to ask questions without changing anything.'],
        agent: ['Agent and model', 'Pick your AI provider, model, and reasoning level. It uses your own subscription or API key.'],
        level: ['Permissions', 'Choose whether the AI can only read, asks before each edit, or applies changes right away.'],
        write: ['Write a prompt', 'For example: "Make the total bold." Nothing is sent until you click Send.'],
      },
    },
    pdf: {
      title: 'PDF', about: 'Browse, search, annotate, and print the rendered report.',
      steps: {
        panel: ['Click to select', 'Click any element in the PDF to select it on the canvas and in the outline.'],
        format: ['PDF or HTML', 'Switch between formats. PDF shows the print layout; HTML shows how the report looks in a browser.'],
        pages: ['Switch pages', 'Type a page number to jump straight to it, or use the arrows.'],
        search: ['Search the PDF', 'Find a word or phrase across all pages.'],
        notes: ['Annotate', 'Draw a box on the page to leave a note, then send your notes to the AI.'],
        print: ['Print', 'Print the PDF directly from here. When the panel is narrow, Print moves to the "…" menu.'],
      },
    },
  } as Record<string, TourText>,
};

const fr: typeof en = {
  help: 'Aide', tours: 'Guides interactifs', shortcuts: 'Raccourcis clavier', about: 'À propos de BIRT Studio',
  intro: 'De courts guides interactifs pour découvrir l’application pas à pas. Ils ne modifieront pas votre BIRT. Appuyez sur Échap à tout moment pour quitter.',
  start: 'Démarrer', startOne: 'Démarrer le guide : {name}', again: 'Revoir', done: 'Terminé',
  offerTitle: 'Bienvenue dans BIRT Studio', offerText: 'Envie d’un rapide tour d’horizon ? Découvrez les principaux outils en quelques étapes. Vous pourrez relancer ce guide à tout moment depuis l’Aide.',
  accept: 'Démarrer le guide', later: 'Plus tard',
  resumeTitle: 'Reprendre le guide ?', resumeText: 'Vous n’aviez pas terminé « {name} ».', resume: 'Reprendre', restart: 'Recommencer', dismiss: 'Ignorer', showMe: 'Montrer', notOnScreen: 'Ce bouton n’est pas à l’écran pour le moment.',
  step: 'Étape {n} sur {total}', back: 'Précédent', next: 'Suivant', finish: 'Terminer', leave: 'Quitter',
  needsBirt: 'Ouvrir un BIRT pour démarrer', needsBirtText: 'Ce guide nécessite un BIRT ouvert. Démarrez tout de suite avec notre BIRT de démo, ou ouvrez l’un de vos fichiers.', openDemo: 'Utiliser le BIRT de démo', openOwn: 'Ouvrir mon BIRT', understood: 'Compris',
  list: {
    start: {
      title: 'Premiers pas', about: 'Ouvrir un BIRT, le modifier et voir l’aperçu.',
      steps: {
        open: ['Ouvrir ou créer un BIRT', 'Ouvrez un BIRT existant ou partez d’un modèle : facture, bon de commande, lettre, étiquettes, et plus encore.'],
        structure: ['Structure', 'Liste tous les éléments de votre BIRT. Cliquez sur un élément pour le sélectionner dans la structure, sur la page et dans les Propriétés.'],
        visual: ['Éditeur visuel', 'Cliquez sur un élément pour le sélectionner, double-cliquez sur un texte pour le modifier, ou faites glisser un élément pour le déplacer.'],
        properties: ['Propriétés', 'Affiche les réglages de l’élément sélectionné : taille, couleur, bordures, espacement et données.'],
        preview: ['Aperçu', 'Montre votre BIRT tel qu’il sera exporté en PDF ou en HTML.'],
        render: ['Générer', 'Cliquez sur Générer pour actualiser l’aperçu. La flèche à côté permet d’activer l’aperçu automatique après chaque modification.'],
        panels: ['Afficher ou masquer les panneaux', 'Cliquez sur une icône pour afficher ou masquer un panneau : Structure, Code, Visuel, Aperçu, IA et Terminal.'],
        help: ['Autres guides dans l’Aide', 'Ouvrez l’Aide à tout moment pour voir les guides sur les Données, les Propriétés, l’IA et le PDF.'],
      },
    },
    data: {
      title: 'Données', about: 'Connecter des sources de données, écrire des requêtes et placer des colonnes sur la page.',
      steps: {
        section: ['Données du BIRT', 'Tout ce qui fournit des données à votre BIRT : sources de données, jeux de données et paramètres.'],
        sources: ['1. Sources de données', 'Indiquent d’où viennent vos données, en général une base avec son adresse et ses identifiants. Cliquez sur + pour en ajouter une.'],
        sets: ['2. Jeux de données', 'Requêtes qui récupèrent les données d’une source. Dépliez un jeu de données pour voir ses colonnes, ou affichez un aperçu des premières lignes.'],
        page: ['3. Ajouter des colonnes sur la page', 'Glissez une colonne sur la page pour l’afficher. Dans une ligne de tableau, elle se répète pour chaque enregistrement.'],
        parameters: ['Paramètres', 'Valeurs demandées avant de générer le BIRT, comme un numéro de facture ou une date. Les requêtes peuvent les utiliser en entrée.'],
      },
    },
    properties: {
      title: 'Propriétés', about: 'Trouver et modifier les réglages d’un élément.',
      steps: {
        panel: ['Élément sélectionné', 'Affiche tous les réglages de l’élément sélectionné sur la page ou dans la structure.'],
        groups: ['Onglets de propriétés', 'Général, Texte, Bordure, Espacement, et plus encore. Choisissez un onglet pour voir un groupe de réglages.'],
        search: ['Rechercher un réglage', 'Tapez un mot comme « couleur » ou « marge » pour chercher dans tous les onglets à la fois.'],
        modified: ['Modifiés seulement', 'N’affiche que les réglages différents de leur valeur par défaut. Utile pour examiner un BIRT créé par quelqu’un d’autre.'],
        formula: ['Expressions', 'Cliquez sur fx pour ouvrir l’éditeur d’expression et insérer des colonnes, des paramètres ou des fonctions.'],
      },
    },
    ai: {
      title: 'IA', about: 'Demander des modifications ou des explications, et contrôler ce que l’IA peut faire.',
      steps: {
        panel: ['Assistant IA', 'L’IA peut lire votre BIRT ouvert pour l’expliquer ou aider à le modifier. Rien n’est envoyé pendant ce guide.'],
        mode: ['Modes Chat et Aide', 'Utilisez « Chat » pour travailler sur votre BIRT. Utilisez « Aide » pour poser des questions sans rien modifier.'],
        agent: ['Agent et modèle', 'Choisissez votre fournisseur d’IA, son modèle et son niveau de réflexion. L’IA utilise votre propre abonnement ou votre clé API.'],
        level: ['Permissions', 'Choisissez si l’IA peut seulement lire, demande avant chaque modification ou applique les changements tout de suite.'],
        write: ['Écrire une demande', 'Par exemple : « Mets le total en gras ». Rien n’est envoyé tant que vous ne cliquez pas sur Envoyer.'],
      },
    },
    pdf: {
      title: 'PDF', about: 'Parcourir, rechercher, annoter et imprimer le rendu.',
      steps: {
        panel: ['Cliquer pour sélectionner', 'Cliquez sur un élément du PDF pour le sélectionner aussi sur la page et dans la structure.'],
        format: ['PDF ou HTML', 'Changez de format. Le PDF montre la mise en page imprimée ; le HTML montre le rendu dans un navigateur.'],
        pages: ['Changer de page', 'Tapez un numéro de page pour y aller directement, ou utilisez les flèches.'],
        search: ['Rechercher dans le PDF', 'Trouvez un mot ou une expression dans toutes les pages.'],
        notes: ['Annoter', 'Tracez un rectangle sur la page pour laisser une note, puis envoyez vos notes à l’IA.'],
        print: ['Imprimer', 'Imprimez le PDF directement depuis ici. Quand le panneau est étroit, Imprimer passe dans le menu « … ».'],
      },
    },
  },
};

export const TOUR_TEXT = { en, fr };
