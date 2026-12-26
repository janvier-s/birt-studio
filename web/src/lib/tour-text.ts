/** Texts of the guided tours. The steps are the ones of tours.ts; `{x}` parts are filled in by `fill`. */
type TourText = { title: string; about: string; steps: Record<string, readonly [title: string, text: string]> };

const en = {
  help: 'Help', tours: 'Guided tours', shortcuts: 'Keyboard shortcuts', about: 'About BIRT Studio',
  intro: 'Short tours that show one part of the app at a time. They change nothing in your BIRT, and send nothing to an AI. The Escape key leaves a tour at any time.',
  start: 'Start the tour', startOne: 'Start the tour: {name}', again: 'See it again', done: 'Seen',
  offerTitle: 'Welcome to BIRT Studio', offerText: 'Would you like a short tour? It shows where the main things are, in a few steps. You can find it again later in Help.',
  accept: 'Start the tour', later: 'Not now',
  step: 'Step {n} of {total}', back: 'Back', next: 'Next', finish: 'Finish', leave: 'Leave the tour',
  needsBirt: 'Open a BIRT first', needsBirtText: 'This tour shows the tools around an open BIRT. Open one of yours or create one from a template, then start the tour again from Help.', understood: 'Got it',
  list: {
    start: {
      title: 'First steps', about: 'Open a BIRT, change it, see the result.',
      steps: {
        open: ['Everything starts here', 'Open one of your BIRT files, or create a new one from a template: invoice, order, letter, labels...'],
        structure: ['The structure of the BIRT', 'All its elements, one inside the other. Click one to select it everywhere: here, on the page and in the properties.'],
        visual: ['The page you work on', 'Click an element to select it, double-click a text to change it, drag an element to move it.'],
        properties: ['The properties', 'The settings of the selected element: size, colours, borders, data. They change with the selection.'],
        preview: ['The result', 'Your BIRT as it will really be printed, in PDF or in HTML.'],
        render: ['Refresh the result', 'This button makes the PDF again. With the arrow beside it, you can have this done after each change.'],
        panels: ['Show only what you need', 'Each icon opens or closes a panel: structure, code, page, PDF, AI and terminal.'],
        help: ['The tours are here', 'Help holds the other tours: data, properties, AI and PDF. Enjoy BIRT Studio!'],
      },
    },
    data: {
      title: 'Data', about: 'Connections, queries, and columns on the page.',
      steps: {
        section: ['The data of the BIRT', 'This section holds all that brings data: connections, queries and parameters.'],
        sources: ['1. The data source', 'It says where the data is: often a database, with its address and its user. The + button adds one.'],
        sets: ['2. The data set', 'It is a query on a source. Its columns appear below its name, and the preview button shows its first rows.'],
        page: ['3. On the page', 'Drag a column to the page to print it. In a table, it is repeated for each row.'],
        parameters: ['The parameters', 'What the BIRT asks before it runs, such as an invoice number or a date. A query can use them.'],
      },
    },
    properties: {
      title: 'Properties', about: 'Find and change a setting of an element.',
      steps: {
        panel: ['The selected element', 'This panel shows the settings of the element selected on the page or in the structure.'],
        groups: ['By theme', 'General, text, border, spacing... Each tab shows one kind of setting.'],
        search: ['Find a setting', 'Type a word, for example "colour" or "margin". The search looks in every tab.'],
        modified: ['Only what was changed', 'This button keeps the settings that differ from the default. It is useful to understand a BIRT made by somebody else.'],
        formula: ['A value that is computed', 'The fx button opens the formula editor, with the columns and functions you can use.'],
      },
    },
    ai: {
      title: 'AI', about: 'Ask for a change or an explanation, and stay in control.',
      steps: {
        panel: ['Your assistant', 'It knows the open BIRT and can explain it or change it. During this tour, nothing is sent to it.'],
        mode: ['What you expect from it', '"Chat" works on your BIRT. "Help" answers your questions without changing anything.'],
        agent: ['Who answers', 'Choose here the AI, its model and how much it thinks. It uses your own subscription or your own key.'],
        level: ['You decide', 'Choose here if the AI may only read, if it must ask you before each change, or if it may make changes alone.'],
        write: ['Write your request', 'For example: "Put the total in bold". Your message only leaves when you send it.'],
      },
    },
    pdf: {
      title: 'PDF', about: 'Read, search, annotate and print the result.',
      steps: {
        panel: ['The printed BIRT', 'Click an element in the PDF: it is also selected on the page and in the structure.'],
        format: ['PDF or HTML', 'The same BIRT in both formats. The PDF is what you print, the HTML is what a browser shows.'],
        pages: ['From page to page', 'Type a page number, or use the arrows.'],
        search: ['Search in the PDF', 'Finds a word in all the pages.'],
        notes: ['Annotate', 'Draw a frame around a part of the page and write a note. You can then hand your notes to the AI.'],
        print: ['Print', 'You can print the PDF with the printer of your computer. When the panel is narrow, this action is in the “…” menu.'],
      },
    },
  } as Record<string, TourText>,
};

const fr: typeof en = {
  help: 'Aide', tours: 'Visites guidées', shortcuts: 'Raccourcis clavier', about: 'À propos de BIRT Studio',
  intro: 'De courtes visites qui montrent une partie de l’application à la fois. Elles ne changent rien dans votre BIRT et n’envoient rien à une IA. La touche Échap quitte la visite à tout moment.',
  start: 'Commencer la visite', startOne: 'Commencer la visite : {name}', again: 'Revoir la visite', done: 'Déjà vue',
  offerTitle: 'Bienvenue dans BIRT Studio', offerText: 'Voulez-vous une courte visite ? Elle montre où se trouve l’essentiel, en quelques étapes. Vous pourrez la retrouver plus tard dans l’Aide.',
  accept: 'Commencer la visite', later: 'Pas maintenant',
  step: 'Étape {n} sur {total}', back: 'Retour', next: 'Suivant', finish: 'Terminer', leave: 'Quitter la visite',
  needsBirt: 'Ouvrez d’abord un BIRT', needsBirtText: 'Cette visite montre les outils autour d’un BIRT ouvert. Ouvrez un des vôtres ou créez-en un à partir d’un modèle, puis relancez la visite depuis l’Aide.', understood: 'J’ai compris',
  list: {
    start: {
      title: 'Premiers pas', about: 'Ouvrir un BIRT, le modifier, voir le résultat.',
      steps: {
        open: ['Tout commence ici', 'Ouvrez un de vos BIRT, ou créez-en un à partir d’un modèle : facture, commande, lettre, étiquettes...'],
        structure: ['La structure du BIRT', 'Tous ses éléments, les uns dans les autres. Cliquez sur l’un d’eux pour le sélectionner partout : ici, sur la page et dans les propriétés.'],
        visual: ['La page sur laquelle vous travaillez', 'Cliquez sur un élément pour le sélectionner, double-cliquez sur un texte pour le modifier, faites glisser un élément pour le déplacer.'],
        properties: ['Les propriétés', 'Les réglages de l’élément sélectionné : taille, couleurs, bordures, données. Ils changent avec la sélection.'],
        preview: ['Le résultat', 'Votre BIRT tel qu’il sera vraiment imprimé, en PDF ou en HTML.'],
        render: ['Actualiser le résultat', 'Ce bouton refait le PDF à partir du BIRT. Avec la flèche à côté, vous pouvez demander que cela se fasse après chaque changement.'],
        panels: ['N’affichez que l’utile', 'Chaque icône ouvre ou ferme un panneau : structure, code, page, PDF, IA et terminal.'],
        help: ['Les visites sont ici', 'L’Aide contient les autres visites : données, propriétés, IA et PDF. Bonne découverte !'],
      },
    },
    data: {
      title: 'Les données', about: 'Les connexions, les requêtes et les colonnes sur la page.',
      steps: {
        section: ['Les données du BIRT', 'Cette section réunit tout ce qui apporte des données : connexions, requêtes et paramètres.'],
        sources: ['1. La source de données', 'Elle dit où se trouvent les données : souvent une base, avec son adresse et son utilisateur. Le bouton + en ajoute une.'],
        sets: ['2. Le jeu de données', 'C’est une requête sur une source. Ses colonnes apparaissent sous son nom, et le bouton d’aperçu montre ses premières lignes.'],
        page: ['3. Sur la page', 'Faites glisser une colonne sur la page pour l’imprimer. Dans un tableau, elle se répète pour chaque ligne.'],
        parameters: ['Les paramètres', 'Ce que le BIRT demande avant de s’exécuter, par exemple un numéro de facture ou une date. Une requête peut les utiliser.'],
      },
    },
    properties: {
      title: 'Les propriétés', about: 'Trouver et changer un réglage d’un élément.',
      steps: {
        panel: ['L’élément sélectionné', 'Ce panneau montre les réglages de l’élément sélectionné sur la page ou dans la structure.'],
        groups: ['Par thème', 'Général, texte, bordure, espacement... Chaque onglet montre un type de réglage.'],
        search: ['Trouver un réglage', 'Tapez un mot, par exemple « couleur » ou « marge ». La recherche regarde dans tous les onglets.'],
        modified: ['Seulement ce qui a changé', 'Ce bouton garde les réglages qui diffèrent de la valeur de départ. C’est utile pour comprendre un BIRT fait par quelqu’un d’autre.'],
        formula: ['Une valeur calculée', 'Le bouton fx ouvre l’éditeur de formules, avec les colonnes et les fonctions utilisables.'],
      },
    },
    ai: {
      title: 'L’IA', about: 'Demander un changement ou une explication, en gardant la main.',
      steps: {
        panel: ['Votre assistant', 'Il connaît le BIRT ouvert et peut l’expliquer ou le modifier. Pendant cette visite, rien ne lui est envoyé.'],
        mode: ['Ce que vous attendez de lui', '« Chat » travaille sur votre BIRT. « Aide » répond à vos questions sans rien modifier.'],
        agent: ['Qui répond', 'Choisissez ici l’IA, son modèle et son niveau de réflexion. Elle utilise votre propre abonnement ou votre propre clé.'],
        level: ['C’est vous qui décidez', 'Choisissez ici si l’IA peut seulement lire, si elle doit vous demander avant chaque changement, ou si elle peut modifier seule.'],
        write: ['Écrivez votre demande', 'Par exemple : « Mets le total en gras ». Votre message ne part que lorsque vous l’envoyez.'],
      },
    },
    pdf: {
      title: 'Le PDF', about: 'Lire, chercher, annoter et imprimer le résultat.',
      steps: {
        panel: ['Le BIRT imprimé', 'Cliquez sur un élément du PDF : il est aussi sélectionné sur la page et dans la structure.'],
        format: ['PDF ou HTML', 'Le même BIRT dans les deux formats. Le PDF est ce que vous imprimez, le HTML ce que montre un navigateur.'],
        pages: ['De page en page', 'Tapez un numéro de page ou utilisez les flèches.'],
        search: ['Chercher dans le PDF', 'Trouve un mot dans toutes les pages.'],
        notes: ['Annoter', 'Tracez un cadre autour d’une partie de la page et écrivez une note. Vous pourrez ensuite confier vos notes à l’IA.'],
        print: ['Imprimer', 'Vous pouvez imprimer le PDF avec l’imprimante de votre ordinateur. Quand le panneau est étroit, cette action se trouve dans le menu « … ».'],
      },
    },
  },
};

export const TOUR_TEXT = { en, fr };
