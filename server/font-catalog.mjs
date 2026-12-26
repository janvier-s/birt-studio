// The fonts BIRT Studio can download, chosen by hand. Each file is pinned: one commit of the Google Fonts repository, a size and a
// SHA-256. All have the SIL Open Font License 1.1, whose text (OFL.txt) is kept next to the files.
export const FONT_COMMIT = 'ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9';
export const FONT_SOURCE = `https://raw.githubusercontent.com/google/fonts/${FONT_COMMIT}/ofl/`;

/** files: [name, weight, style, bytes, SHA-256] */
export const FONT_CATALOG = [
  {
    id: 'carlito', family: 'Carlito', designer: 'Łukasz Dziedzic', kind: 'sans', license: 'OFL-1.1',
    files: [
      ['Carlito-Regular.ttf', 400, 'normal', 628032, 'f6418f708baede9789daef5d458c0f53d2a888af9820e8062934e504fedc6595'],
      ['Carlito-Italic.ttf', 400, 'italic', 615236, '0b019225e58d702bfedcbd35c21696769f8ee115cb6343f84c2f240312450d1c'],
      ['Carlito-Bold.ttf', 700, 'normal', 682468, 'bb5d20f79b82599ec72983597437373a80f2d2085fa91fc144fd74e876a594db'],
      ['Carlito-BoldItalic.ttf', 700, 'italic', 808508, 'b32928186c119599e03ca6a1ffc680fdcb7fac95772f4b95d989cf6cd3861517'],
    ],
    licenseFile: ['OFL.txt', 4424, '58402f82a7c332a700294988fe7554fbb0a63a8d27ccc1ee3bbc640311990a00'],
  },
  {
    id: 'firasans', family: 'Fira Sans', designer: 'Carrois Apostrophe', kind: 'sans', license: 'OFL-1.1',
    files: [
      ['FiraSans-Regular.ttf', 400, 'normal', 456996, 'c29556a2719bf613ef3d5e070e40d903a8965d9c081beca1375dc1e6e0f93c23'],
      ['FiraSans-Italic.ttf', 400, 'italic', 472396, 'a4204f9a8029c1c55daa5385ac95936f74abea3e232770f1fb2862a19d1dfa13'],
      ['FiraSans-Bold.ttf', 700, 'normal', 489720, 'a4d8e149ecdd4874a0726eb0af894488b3b31c423d6b0017c8f415ed1b795b45'],
      ['FiraSans-BoldItalic.ttf', 700, 'italic', 506864, '1b96c16db9819bcaa9d588068bb397bb6e977c4874965d3d50d789a1943757eb'],
    ],
    licenseFile: ['OFL.txt', 4370, '8f24842e9174beda18a556c2ae7d54f5dc444340c19a3a9ef77e23bca366adbd'],
  },
  {
    id: 'lato', family: 'Lato', designer: 'Łukasz Dziedzic', kind: 'sans', license: 'OFL-1.1',
    files: [
      ['Lato-Regular.ttf', 400, 'normal', 656568, 'd636e4683231f931eda222d588e944d082bfd3bdba02f928bee461c0f185b251'],
      ['Lato-Italic.ttf', 400, 'italic', 722900, 'e399c44efe1387100531d26c7e4800c5d12251b890d6654a3098c7c679cb1786'],
      ['Lato-Bold.ttf', 700, 'normal', 656544, '8a0aace75d33794eece4b28187bfc1df0bbd2888b5d8a56e01788c8d65d16be1'],
      ['Lato-BoldItalic.ttf', 700, 'italic', 698364, '62c1b7f0d2e74b45960154c3520efc337b553db0961bfdc950d5618334596cc8'],
    ],
    licenseFile: ['OFL.txt', 4407, '74ba064d03f1f1c4a952da936c3eb71866c34404916734de3cae73b34357e59e'],
  },
  {
    id: 'poppins', family: 'Poppins', designer: 'Indian Type Foundry, Jonny Pinhorn, Ninad Kale', kind: 'sans', license: 'OFL-1.1',
    files: [
      ['Poppins-Regular.ttf', 400, 'normal', 160316, '7e65201e9b79159e2300267cc885e16c8dcef2424cdfa09a29bfb0980a94a7ba'],
      ['Poppins-Italic.ttf', 400, 'italic', 184544, '4fa76ae75b40f926420514044722cb97f32186cafd3b38263cc34dad7174d46d'],
      ['Poppins-Bold.ttf', 700, 'normal', 155996, '983676516167748b74de6f4771fb384c664fd913acb8b471122ecacf5da5ea6c'],
      ['Poppins-BoldItalic.ttf', 700, 'italic', 179108, '3572ac8116a0ac7317d342262b29937bcbaf94d8f03f90df6fe666fa7e2fb43a'],
    ],
    licenseFile: ['OFL.txt', 4385, '6be04893d770899a015649c7aa3b582f871b272f8747a92b78b17c3e5c8b2573'],
  },
  {
    id: 'ptsans', family: 'PT Sans', designer: 'ParaType', kind: 'sans', license: 'OFL-1.1',
    files: [
      ['PT_Sans-Web-Regular.ttf', 400, 'normal', 442960, '9cc831490532009bae2b3ce0d39c62adfc889060beb421593bfd9d2396d0f10a'],
      ['PT_Sans-Web-Italic.ttf', 400, 'italic', 436452, '5a90fe2d0cd798700935240580bdcc12c0ffc9102c0c7163b3418e13bc21debd'],
      ['PT_Sans-Web-Bold.ttf', 700, 'normal', 470240, '3128bd5ecf01816e59a23d54c57a7a6b14615b07db53ff277c77376010265b05'],
      ['PT_Sans-Web-BoldItalic.ttf', 700, 'italic', 375204, '81ac221cdd02bccfa679c74adb122478e9d092e65a722e31ca11469961483785'],
    ],
    licenseFile: ['OFL.txt', 4425, '2758cf7a872827f39661cf8cc24188113c030447aefb5ca7145993650076ca8c'],
  },
  {
    id: 'caladea', family: 'Caladea', designer: 'HT Fonts, Carolina Giovagnoli, Andrés Torresi', kind: 'serif', license: 'OFL-1.1',
    files: [
      ['Caladea-Regular.ttf', 400, 'normal', 81600, 'f1e899278b7b4491aba5b6a8253c4b04c050cc59b21865be5c37559a775153cd'],
      ['Caladea-Italic.ttf', 400, 'italic', 83780, '4359a8e24f748b6447b1ff6d7a174febe70961d29f8bb8634b56dacd740a3deb'],
      ['Caladea-Bold.ttf', 700, 'normal', 84492, 'ae3cb2dcbc925809dd29d2a44e9802211cab66be541bacbfc9c08c74b27c3742'],
      ['Caladea-BoldItalic.ttf', 700, 'italic', 83356, 'ccabaa7b7e2fdf253d2b1a5fa699dd8a3df8d835a9eb285ad82631a677eb76c0'],
    ],
    licenseFile: ['OFL.txt', 4393, 'ccdab61d371d8c8683a128a92cd7d498dbdb1d37689f7cb21f1bf6b16658d213'],
  },
  {
    id: 'crimsontext', family: 'Crimson Text', designer: 'Sebastian Kosch', kind: 'serif', license: 'OFL-1.1',
    files: [
      ['CrimsonText-Regular.ttf', 400, 'normal', 107200, '48e6c5d5ad1d01599d374ecb817e15890d1feb3b8a3a88e527d44c90389e1f06'],
      ['CrimsonText-Italic.ttf', 400, 'italic', 110216, '4ed1699ac7c64e8b3d33f6bb8323c3d7206b0d7bacb9ee2d65c697e6014d29de'],
      ['CrimsonText-Bold.ttf', 700, 'normal', 112796, 'a3a0765fc5e8d0b49b540a23aefe0184887dd79f06a0bdf4db7035cea6befa93'],
      ['CrimsonText-BoldItalic.ttf', 700, 'italic', 115112, '467013e913e46304760461c46661c994b2aa1769e3fbd31371026300315181b4'],
    ],
    licenseFile: ['OFL.txt', 4393, '50fd67cddc097377a5c871e8452b778bc5aedfa3480a705cb27c5e3a078218df'],
  },
  {
    id: 'ptserif', family: 'PT Serif', designer: 'ParaType', kind: 'serif', license: 'OFL-1.1',
    files: [
      ['PT_Serif-Web-Regular.ttf', 400, 'normal', 359048, 'a4951fade06ff8f09b7673aa81ffb65a8cd409e24d3289a6dc670bc4dda2557a'],
      ['PT_Serif-Web-Italic.ttf', 400, 'italic', 375356, 'f57e95ff9dc85691a3b2e193f2028db36f6663939a46c0fc4f286d618b80b7ce'],
      ['PT_Serif-Web-Bold.ttf', 700, 'normal', 339996, '038ba7336bd7ea14f12ad155bed51a4345cac5153275d521dec3ba04021c526e'],
      ['PT_Serif-Web-BoldItalic.ttf', 700, 'italic', 337580, 'f003788ba08981eb0988b3557a6f224a53dab49c20e283e8b74d5af3c466f8be'],
    ],
    licenseFile: ['OFL.txt', 4434, 'ddf311c28ddf5a5ad9747649837346b67bed9d356789c3072bb27dbce49e514d'],
  },
  {
    id: 'spectral', family: 'Spectral', designer: 'Production Type', kind: 'serif', license: 'OFL-1.1',
    files: [
      ['Spectral-Regular.ttf', 400, 'normal', 261088, 'c89021dc20720c8d0dcf40b0b2f6e00c13665fa8041717f581396f51b8c78f5d'],
      ['Spectral-Italic.ttf', 400, 'italic', 270468, '7ec97244259db4008c4b1224c7914e5371c797c0044af9d85c2d761ba0e5f787'],
      ['Spectral-Bold.ttf', 700, 'normal', 273220, '70ddb1ec6ae3b0b8d0c79231f670de786978f19baeba2130757526e407aebf9b'],
      ['Spectral-BoldItalic.ttf', 700, 'italic', 284356, '709fa4f2da9be216fd52125db2d6caa4f90150f48de1a453c9ecf91117ab49b6'],
    ],
    licenseFile: ['OFL.txt', 4392, '501d6ceca8e552630fe3aa9442b9a818565680a1a2f79f3fb8c13d6f309a9e98'],
  },
  {
    id: 'cousine', family: 'Cousine', designer: 'Steve Matteson', kind: 'mono', license: 'OFL-1.1',
    files: [
      ['Cousine-Regular.ttf', 400, 'normal', 296856, '1da22250675fc4c42fcf3a9736c44bc0570516105331443b663fd5cfbd1412fe'],
      ['Cousine-Italic.ttf', 400, 'italic', 306880, 'ea2a76ae3d0ece9cd59f0d30fdc08dd70e8f5f457beee5b0852a7b50c2286c7c'],
      ['Cousine-Bold.ttf', 700, 'normal', 298048, '17c8a7245156d2253531c9e529474937b09d9f641c5ae7695c5e33f22822eef4'],
      ['Cousine-BoldItalic.ttf', 700, 'italic', 308292, '848e858726fee0ae27b754e4cd6a2755209bf1428a8c91f747696d58c33906c3'],
    ],
    licenseFile: ['OFL.txt', 4387, 'b81c4d4dc0a9f72c9155e78187316e016e2012a8102468804173dc61468b906d'],
  },
  {
    id: 'greatvibes', family: 'Great Vibes', designer: 'Robert Leuschke', kind: 'script', license: 'OFL-1.1',
    files: [
      ['GreatVibes-Regular.ttf', 400, 'normal', 457588, '8d509802186f1b51572531ecf313e8098f9a5bfdfaca93f0c9b34467f9982d15'],
    ],
    licenseFile: ['OFL.txt', 4399, '61093a21f5e63dedf54222b3c09997e54c0fe43e3851d21386e02ddcbc246d49'],
  },
  {
    id: 'librebarcode39text', family: 'Libre Barcode 39 Text', designer: 'Lasse Fister', kind: 'barcode', license: 'OFL-1.1',
    files: [
      ['LibreBarcode39Text-Regular.ttf', 400, 'normal', 22984, '06ffe0f72409b2912673e2d00b488e4a874bda5d7845ecb5713bbc9d091483af'],
    ],
    licenseFile: ['OFL.txt', 4402, 'a4b7ccd1bda3269afba7d6d9293a7161e699d2f4f1f280dd8a8535c569388de9'],
  },
];
