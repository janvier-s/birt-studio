/** Copy for the guided tours. Step keys match tours.ts; `{x}` placeholders are filled by `fill`. */
type TourText = { title: string; about: string; steps: Record<string, readonly [title: string, text: string]> };

const en = {
  practice: {
    intro: 'Try a hands-on exercise without opening a file, or follow the tour with a demo report or one of your own.',
    start: 'Practice on an invoice', title: 'Learning BIRT · Invoice', show: 'Show me', skip: 'Skip',
    safe: 'This example resets each time. Your own report stays untouched.',
    source: 'Select the `Exemple` data source.',
    expand: 'Expand the `Lignes` data set to see its columns.',
    quantite: 'Drag the `quantite` column onto `Drop here` in the table. You can also click `quantite`.',
    sourceDone: 'The `Exemple` source supplies the data for this invoice.',
    expandDone: 'The `Lignes` data set contains two columns, `reference` and `quantite`.',
    quantiteDone: 'The table now shows the quantity of each item.',
    retry: 'The table already shows `reference`. Try `quantite`.',
    drop: 'Drop here',
  },
  completed: '{n}/{total} completed', congratulations: 'Well done!', graduated: 'All tours complete!', upNext: 'Next tour: {name}',
  takeaway: 'Key takeaway',
  tips: {
    start: 'The `{keys}` shortcut saves your report.',
    data: 'A column in a detail row displays the corresponding value for each record.',
    properties: 'The search in `Properties` covers all tabs.',
    ai: 'In `Help` mode, the AI answers questions without editing your report.',
    pdf: 'The `{keys}` shortcut refreshes the preview.',
  },
  help: 'Help', tours: 'Guided tours', shortcuts: 'Keyboard shortcuts', about: 'About BIRT Studio',
  intro: 'Short tours to learn the app step by step. They won’t change your report. Press Esc at any time to exit.',
  start: 'Start tour', startOne: 'Start tour: {name}', again: 'Replay', done: 'Completed',
  offerTitle: 'Welcome to BIRT Studio', offerText: 'Want a quick overview? Learn the main tools in a few steps. You can restart this tour anytime from Help.',
  accept: 'Start tour', later: 'Not now',
  resumeTitle: 'Continue your tour?', resumeText: 'You were partway through “{name}”.', resume: 'Continue', restart: 'Start over', dismiss: 'Dismiss', showMe: 'Show me', notOnScreen: 'This control is not on screen right now.',
  step: 'Step {n} of {total}', back: 'Back', next: 'Next', finish: 'Finish', leave: 'Exit',
  needsBirt: 'Open a report to start', needsBirtText: 'This tour needs an open report. Start with our demo report right away, or open one of your own files.', openDemo: 'Use demo report', openOwn: 'Open my report', understood: 'Got it',
  needsPdf: 'No PDF rendered yet', needsPdfText: 'To explore all PDF tools (pages, search, annotations, print), render your report first or try our demo report (no database required).', needsPdfFailed: 'The PDF could not be rendered. Try the demo report, or continue without a PDF.', renderPdf: 'Render PDF', renderingPdf: 'Rendering PDF...', continueWithoutPdf: 'Continue without PDF',
  list: {
    start: {
      title: 'Getting started', about: 'Open a report, edit it, and preview the result.',
      steps: {
        open: ['Open or create a report', 'This button opens an existing report. `New BIRT` lets you start from a template such as an invoice or a purchase order.'],
        structure: ['Outline', 'The `Outline` panel lists the elements in your report. Selecting one highlights it on the canvas too.'],
        visual: ['Visual editor', 'A click selects an element on the canvas. A double-click lets you edit text.'],
        properties: ['Properties', 'This panel shows settings for the selected element, including size, color, and borders.'],
        preview: ['Preview', 'The `Preview` panel shows the rendered `PDF` of your report.'],
        render: ['Render', 'The `Render` button refreshes the preview. The arrow beside it gives you access to `Auto`, which refreshes it after each edit.'],
        panels: ['Show or hide panels', 'Each icon shows or hides a panel. For example, `Code` reveals the XML of your report.'],
        help: ['More tours in Help', 'The `Help` menu lets you revisit a tour or discover another one. A check mark identifies completed tours.'],
      },
    },
    data: {
      title: 'Data', about: 'Connect data sources, write queries, and add columns to your report.',
      steps: {
        section: ['Report data', 'The `Data` tab brings together your data sources, data sets, and parameters.'],
        sources: ['1. Data sources', 'A source tells the report where to find data, such as the address of a database. The `+` button adds a source.'],
        sets: ['2. Data sets', 'A data set holds the results of a query. The arrow beside its name reveals its columns.'],
        page: ['3. Add columns to the page', 'You can drag a column onto the canvas. In a table detail row, the column displays a value for each record.'],
        parameters: ['Parameters', 'A parameter lets you supply a value before rendering the report. For example, a query can use the invoice number you enter.'],
      },
    },
    properties: {
      title: 'Properties', about: 'Find and edit settings for any element.',
      steps: {
        panel: ['Selected element', 'This panel shows settings for the element you select on the canvas or in the `Outline`.'],
        groups: ['Property tabs', 'Each tab groups related settings. For example, clicking `Border` shows the options for the outline of an element.'],
        search: ['Search settings', 'This field searches all tabs at once. For example, searching for `margin` finds the margin settings.'],
        modified: ['Modified only', 'This option shows only settings whose values differ from their defaults.'],
        formula: ['Expressions', 'The `fx` button opens the expression builder, where you can combine columns, parameters, and functions.'],
      },
    },
    ai: {
      title: 'AI', about: 'Ask for edits or explanations, and control what the AI can change.',
      steps: {
        panel: ['AI assistant', 'The AI can explain your report or help you edit it. This tour sends no requests to the AI.'],
        mode: ['Chat and Help modes', 'In `Chat` mode, you can request edits. In `Help` mode, the AI answers questions without editing the report.'],
        agent: ['Agent and model', 'This menu lets you choose the agent and model that answer your requests. Some models also offer a choice of reasoning level.'],
        level: ['Permissions', 'This menu controls whether the AI can only read the report, must ask before each edit, or can apply changes immediately.'],
        write: ['Write a prompt', 'This field is for requests such as “Make the total bold.” Clicking `Send` or pressing `Enter` sends the message.'],
      },
    },
    pdf: {
      title: 'PDF', about: 'Browse, search, annotate, and print the rendered report.',
      steps: {
        panel: ['Click to select', 'Clicking an element in the `PDF` selects it on the canvas and in the `Outline`.'],
        pages: ['Switch pages', 'The arrows move between pages. You can also enter a page number to jump directly to it.'],
        search: ['Search the PDF', 'The search finds a word or phrase across all pages of the `PDF`.'],
        notes: ['Annotate', 'This tool lets you draw a box around part of a page and leave a note. You can then include your notes in a request to the AI.'],
        print: ['Print', 'The `Print` button prints the `PDF`. In a narrow panel, it moves to the `…` menu.'],
      },
    },
  } as Record<string, TourText>,
};

const fr: typeof en = {
  practice: {
    intro: 'Faites un exercice sans ouvrir de fichier ou suivez le tuto avec le BIRT de démo ou votre propre BIRT.',
    start: 'S’entraîner sur une facture', title: 'BIRT d’entraînement · Facture', show: 'Montre-moi', skip: 'Passer',
    safe: 'Cet exemple repart de zéro à chaque essai. Votre BIRT reste intact.',
    source: 'Sélectionnez la source de données `Exemple`.',
    expand: 'Dépliez le jeu de données `Lignes` pour voir ses colonnes.',
    quantite: 'Glissez la colonne `quantite` sur la case `Déposer ici` du tableau. Vous pouvez aussi cliquer sur `quantite`.',
    sourceDone: 'La source `Exemple` fournit les données de cette facture.',
    expandDone: 'Le jeu de données `Lignes` contient deux colonnes, `reference` et `quantite`.',
    quantiteDone: 'Le tableau affiche maintenant la quantité de chaque article.',
    retry: 'Le tableau contient déjà `reference`. Essayez la colonne `quantite`.',
    drop: 'Déposer ici',
  },
  completed: '{n}/{total} terminés', congratulations: 'Bravo !', graduated: 'Tous les tutos terminés !', upNext: 'Continuer avec « {name} »',
  takeaway: 'À retenir',
  tips: {
    start: 'Le raccourci `{keys}` enregistre votre BIRT.',
    data: 'Une colonne placée dans la ligne de détail du tableau se répète pour chaque enregistrement.',
    properties: 'La recherche dans `Propriétés` couvre tous les onglets.',
    ai: 'En mode `Aide`, l’IA répond à vos questions sans modifier votre BIRT.',
    pdf: 'Le raccourci `{keys}` actualise l’aperçu.',
  },
  help: 'Aide', tours: 'Tutos interactifs', shortcuts: 'Raccourcis clavier', about: 'À propos de BIRT Studio',
  intro: 'De courts tutos interactifs pour découvrir l’application pas à pas. Ils ne modifieront pas votre BIRT. Appuyez sur Échap à tout moment pour quitter.',
  start: 'Démarrer', startOne: 'Démarrer le tuto : {name}', again: 'Revoir', done: 'Terminé',
  offerTitle: 'Bienvenue dans BIRT Studio', offerText: 'Envie d’un rapide tour d’horizon ? Découvrez les principaux outils en quelques étapes. Vous pourrez relancer ce tuto à tout moment depuis l’Aide.',
  accept: 'Démarrer le tuto', later: 'Plus tard',
  resumeTitle: 'Reprendre le tuto ?', resumeText: 'Vous n’aviez pas terminé « {name} ».', resume: 'Reprendre', restart: 'Recommencer', dismiss: 'Ignorer', showMe: 'Montrer', notOnScreen: 'Ce bouton n’est pas à l’écran pour le moment.',
  step: 'Étape {n} sur {total}', back: 'Précédent', next: 'Suivant', finish: 'Terminer', leave: 'Quitter',
  needsBirt: 'Ouvrir un BIRT pour démarrer', needsBirtText: 'Ce tuto nécessite un BIRT ouvert. Démarrez tout de suite avec notre BIRT de démo, ou ouvrez l’un de vos fichiers.', openDemo: 'Utiliser le BIRT de démo', openOwn: 'Ouvrir mon BIRT', understood: 'Compris',
  needsPdf: 'Aucun PDF affiché', needsPdfText: 'Pour découvrir tous les outils du PDF (pages, recherche, annotations, impression), générez d’abord votre BIRT ou utilisez le BIRT de démo (sans base de données).', needsPdfFailed: 'L’aperçu PDF n’a pas pu être généré. Essayez le BIRT de démo ou continuez sans PDF.', renderPdf: 'Générer le PDF', renderingPdf: 'Génération du PDF...', continueWithoutPdf: 'Continuer sans PDF',
  list: {
    start: {
      title: 'Premiers pas', about: 'Ouvrir un BIRT, le modifier et voir l’aperçu.',
      steps: {
        open: ['Ouvrir ou créer un BIRT', 'Ce bouton ouvre un BIRT existant. Pour partir d’un modèle de facture ou de bon de commande, choisissez `Nouveau BIRT`.'],
        structure: ['Structure', 'Le panneau `Structure` liste les éléments du BIRT. Quand vous en sélectionnez un, il est aussi mis en évidence sur la page.'],
        visual: ['Éditeur visuel', 'Cliquer sur un élément de la page le sélectionne. Double-cliquer sur un texte permet de le modifier.'],
        properties: ['Propriétés', 'Ce panneau regroupe les réglages de l’élément sélectionné, comme sa taille, sa couleur ou ses bordures.'],
        preview: ['Aperçu', 'Le panneau `Aperçu` montre le `PDF` généré de votre BIRT.'],
        render: ['Générer', 'Le bouton `Générer` actualise l’aperçu. La flèche à côté donne accès au mode `Auto`, qui le met à jour après chaque modification.'],
        panels: ['Afficher ou masquer les panneaux', 'Chaque icône affiche ou masque un panneau. Par exemple, cliquer sur `Code` affiche le XML du BIRT.'],
        help: ['Autres tutos dans l’Aide', 'Le menu `Aide` permet de reprendre un tuto ou d’en découvrir un autre. Une coche indique les tutos terminés.'],
      },
    },
    data: {
      title: 'Tuto Données', about: 'Connecter des sources de données, écrire des requêtes et placer des colonnes sur la page.',
      steps: {
        section: ['Données du BIRT', 'L’onglet `Données` regroupe les sources, les jeux de données et les paramètres de votre BIRT.'],
        sources: ['1. Sources de données', 'Une source indique où trouver les données. Pour une base de données, elle précise notamment son adresse. Le bouton `+` ajoute une source.'],
        sets: ['2. Jeux de données', 'Un jeu de données rassemble les résultats d’une requête. La flèche à côté de son nom révèle les colonnes disponibles.'],
        page: ['3. Ajouter des colonnes sur la page', 'Vous pouvez faire glisser une colonne sur la page. Dans la ligne de détail d’un tableau, sa valeur change à chaque enregistrement.'],
        parameters: ['Paramètres', 'Un paramètre permet de choisir une valeur avant la génération du BIRT. Par exemple, une requête peut utiliser le numéro de facture saisi.'],
      },
    },
    properties: {
      title: 'Tuto Propriétés', about: 'Trouver et modifier les réglages d’un élément.',
      steps: {
        panel: ['Élément sélectionné', 'Ce panneau affiche les réglages de l’élément que vous sélectionnez sur la page ou dans `Structure`.'],
        groups: ['Onglets de propriétés', 'Chaque onglet regroupe des réglages. Par exemple, cliquer sur `Bordure` affiche les options de contour de l’élément.'],
        search: ['Rechercher un réglage', 'Ce champ cherche dans tous les onglets à la fois. Par exemple, le mot `marge` permet de retrouver les réglages de marge.'],
        modified: ['Modifiés seulement', 'Cette option n’affiche que les réglages dont la valeur diffère de celle par défaut.'],
        formula: ['Expressions', 'Le bouton `fx` ouvre l’éditeur d’expressions. Vous pouvez y combiner des colonnes, des paramètres et des fonctions.'],
      },
    },
    ai: {
      title: 'Tuto IA', about: 'Demander des modifications ou des explications, et contrôler ce que l’IA peut faire.',
      steps: {
        panel: ['Assistant IA', 'L’IA peut expliquer votre BIRT ou le modifier pour vous. Ce tuto n’envoie aucune requête à l’IA.'],
        mode: ['Modes Chat et Aide', 'Utilisez `Chat` pour faire modifier votre BIRT par l’IA. Utilisez `Aide` pour poser des questions en lecture seule, sans aucun risque de modifier le fichier.'],
        agent: ['Agent et modèle', 'Ce menu permet de choisir l’agent et le modèle qui répondent à vos requêtes. Certains modèles proposent aussi un niveau de réflexion.'],
        level: ['Permissions', 'Choisissez ici ce que l’IA a le droit de faire : lire le BIRT seulement, demander votre accord avant chaque changement, ou modifier le BIRT directement.'],
        write: ['Écrire un message', 'Écrivez ici ce que vous voulez faire, par exemple « Mets le total en gras », puis cliquez sur `Envoyer` ou appuyez sur `Entrée`.'],
      },
    },
    pdf: {
      title: 'Tuto PDF', about: 'Parcourir, rechercher, annoter et imprimer le rendu.',
      steps: {
        panel: ['Cliquer pour sélectionner', 'Cliquer sur un élément du `PDF` le sélectionne aussi sur la page et dans `Structure`.'],
        pages: ['Changer de page', 'Les flèches permettent de passer d’une page à l’autre. Vous pouvez aussi saisir un numéro de page pour y accéder directement.'],
        search: ['Rechercher dans le PDF', 'La recherche retrouve un mot ou une expression dans toutes les pages du `PDF`.'],
        notes: ['Annoter', 'Cet outil permet d’encadrer une zone de la page pour y laisser une note. Vous pouvez ensuite joindre vos notes à une demande à l’IA.'],
        print: ['Imprimer', 'Le bouton `Imprimer` lance l’impression du `PDF`. Quand le panneau est étroit, ce bouton se trouve dans le menu `…`.'],
      },
    },
  },
};

// The surrounding explanations stay French. Only the names users look for change.
export function eclipseTour(
  tour: typeof fr,
  labels: { sidebarOutline: string; sidebarData: string; romProperties: string; dataSources: string; dataSets: string; parameters: string },
): typeof fr {
  const { start, data, properties, pdf } = tour.list;
  const { sidebarOutline, sidebarData, romProperties, dataSources, dataSets, parameters } = labels;
  return {
    ...tour,
    practice: {
      ...tour.practice,
      source: 'Dans `' + dataSources + '`, sélectionnez `Exemple`.',
      expand: 'Dans `' + dataSets + '`, dépliez `Lignes` pour voir ses colonnes.',
    },
    tips: {
      ...tour.tips,
      data: 'La ligne `Detail` d’un tableau se répète pour chaque enregistrement.',
      properties: 'La recherche dans `' + romProperties + '` couvre tous les onglets.',
    },
    list: {
      ...tour.list,
      start: { ...start, steps: {
        ...start.steps,
        structure: [sidebarOutline, 'Le panneau `' + sidebarOutline + '` liste les éléments du BIRT dans la section `Body`. Quand vous en sélectionnez un, il est aussi mis en évidence sur la page.'],
        properties: [romProperties, start.steps.properties[1]],
      } },
      data: { ...data, steps: {
        ...data.steps,
        section: ['Données du BIRT', 'L’onglet `' + sidebarData + '` regroupe les sources (`' + dataSources + '`), les jeux de données (`' + dataSets + '`) et les paramètres (`' + parameters + '`).'],
        sources: ['1. ' + dataSources, data.steps.sources[1]],
        sets: ['2. ' + dataSets, data.steps.sets[1]],
        page: [data.steps.page[0], 'Vous pouvez faire glisser une colonne sur la page. Dans la ligne `Detail` d’un tableau, sa valeur change à chaque enregistrement.'],
        parameters: [parameters, data.steps.parameters[1]],
      } },
      properties: { ...properties, steps: {
        ...properties.steps,
        panel: [properties.steps.panel[0], 'Ce panneau affiche les réglages de l’élément que vous sélectionnez sur la page ou dans `' + sidebarOutline + '`.'],
        groups: [properties.steps.groups[0], 'Chaque onglet regroupe des réglages. Par exemple, cliquer sur `Border` affiche les options de contour de l’élément.'],
        search: [properties.steps.search[0], 'Ce champ cherche dans tous les onglets à la fois. Par exemple, le mot `margin` permet de retrouver les réglages de marge.'],
      } },
      pdf: { ...pdf, steps: {
        ...pdf.steps,
        panel: [pdf.steps.panel[0], 'Cliquer sur un élément du `PDF` le sélectionne aussi sur la page et dans `' + sidebarOutline + '`.'],
      } },
    },
  };
}

export const TOUR_TEXT = { en, fr };
