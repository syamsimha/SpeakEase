import type { Language } from '../types';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  skipToMain: string;
  nav: {
    home: string;
    builder: string;
    favorites: string;
    phrases: string;
    caregiver: string;
    settings: string;
    setup: string;
  };
  status: {
    online: string;
    offline: string;
    offlineNotice: string;
    speaking: string;
    stopSpeaking: string;
    languageLabel: string;
    english: string;
    telugu: string;
  };
  welcome: {
    title: string;
    subtitle: string;
    modeQuestion: string;
    modeUser: string;
    modeUserDesc: string;
    modeCaregiver: string;
    modeCaregiverDesc: string;
    languageQuestion: string;
    accessibilityTitle: string;
    fontSizeLabel: string;
    highContrastLabel: string;
    continueBtn: string;
    skipToHome: string;
    privacyNote: string;
  };
  home: {
    title: string;
    subtitle: string;
    emergencyBtn: string;
    emergencyDesc: string;
    quickPhrasesTitle: string;
    customizeQuick: string;
    viewAllPhrases: string;
    viewFavorites: string;
    openBuilder: string;
    categoriesTitle: string;
    noQuickPhrases: string;
    recentTitle: string;
    clearHistory: string;
    noRecent: string;
    historyCleared: string;
  };
  favorites: {
    title: string;
    subtitle: string;
    emptyList: string;
    addFavorite: string;
    removeFavorite: string;
    addedSuccess: string;
    removedSuccess: string;
  };
  categories: {
    water: string;
    food: string;
    bathroom: string;
    help: string;
    feelings: string;
    health: string;
    people: string;
    daily: string;
    social: string;
    emergency: string;
  };
  board: {
    backHome: string;
    speakNow: string;
    addToSentence: string;
    addedToSentence: string;
    viewSentence: string;
    displayModeSymbols: string;
    displayModeText: string;
    emptyCategory: string;
    itemCount: string;
    tapHint: string;
    activeMessageLabel: string;
    speakAgain: string;
  };
  builder: {
    title: string;
    subtitle: string;
    selectedTokens: string;
    noTokens: string;
    quickWordsTitle: string;
    generatedSentence: string;
    editSentenceLabel: string;
    editSentencePlaceholder: string;
    speakBtn: string;
    saveBtn: string;
    clearBtn: string;
    removeToken: string;
    moveEarlier: string;
    moveLater: string;
    savedSuccess: string;
    emptySpeakError: string;
    templateNotice: string;
  };
  phrases: {
    title: string;
    subtitle: string;
    addNewTitle: string;
    phraseTextLabel: string;
    phraseTextPlaceholder: string;
    categoryLabel: string;
    addBtn: string;
    saveEditBtn: string;
    cancelBtn: string;
    editBtn: string;
    deleteBtn: string;
    speakBtn: string;
    allCategories: string;
    emptyList: string;
    addedSuccess: string;
    updatedSuccess: string;
    deletedSuccess: string;
    validationEmpty: string;
  };
  caregiver: {
    title: string;
    subtitle: string;
    addItemTitle: string;
    editItemTitle: string;
    itemLabel: string;
    itemLabelEn: string;
    itemLabelTe: string;
    itemLabelPlaceholder: string;
    itemPhrase: string;
    itemPhraseEn: string;
    itemPhraseTe: string;
    itemPhrasePlaceholder: string;
    itemCategory: string;
    itemSymbol: string;
    saveItemBtn: string;
    updateItemBtn: string;
    cancelEditBtn: string;
    customItemsTitle: string;
    noCustomItems: string;
    deleteItemBtn: string;
    frequentPhrasesTitle: string;
    toggleFrequent: string;
    languageSectionTitle: string;
    itemSavedSuccess: string;
    itemUpdatedSuccess: string;
    itemDeletedSuccess: string;
    validationRequired: string;
    customCategoriesTitle: string;
    addCategoryTitle: string;
    editCategoryTitle: string;
    categoryNameEn: string;
    categoryNameTe: string;
    saveCategoryBtn: string;
    updateCategoryBtn: string;
    noCustomCategories: string;
    categorySavedSuccess: string;
    categoryUpdatedSuccess: string;
    categoryDeletedSuccess: string;
    categoryValidationRequired: string;
    manageDefaultsTitle: string;
    manageDefaultsDesc: string;
    hideItemBtn: string;
    restoreItemBtn: string;
    hiddenBadge: string;
    moveUpBtn: string;
    moveDownBtn: string;
    deleteCategoryPrompt: string;
    reassignToLabel: string;
    reassignAndDeleteBtn: string;
    deleteCategoryAndItemsBtn: string;
  };
  settings: {
    title: string;
    subtitle: string;
    appearanceTitle: string;
    fontSizeLabel: string;
    fontNormal: string;
    fontLarge: string;
    fontXLarge: string;
    buttonSizeLabel: string;
    buttonNormal: string;
    buttonLarge: string;
    buttonXLarge: string;
    highContrastLabel: string;
    highContrastDesc: string;
    reducedMotionLabel: string;
    reducedMotionDesc: string;
    languageSpeechTitle: string;
    languageLabel: string;
    voiceLabel: string;
    voiceAuto: string;
    noVoicesWarning: string;
    speechRateLabel: string;
    testSpeechBtn: string;
    testSpeechPhrase: string;
    resetDefaultsBtn: string;
    savedNotice: string;
    revisitSetupBtn: string;
  };
  emergency: {
    modalTitle: string;
    modalSubtitle: string;
    closeBtn: string;
    noAutoCallNotice: string;
    speakEmergency: string;
  };
  speech: {
    unavailableTitle: string;
    unavailableDesc: string;
    noTeluguVoice: string;
    errorSpeaking: string;
    showingTextFallback: string;
    dismiss: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    appName: 'SpeakEase',
    tagline: 'Your Voice, Your Way.',
    skipToMain: 'Skip to main content',
    nav: {
      home: 'Home',
      builder: 'Sentence Builder',
      favorites: 'Favorites',
      phrases: 'My Phrases',
      caregiver: 'Caregiver',
      settings: 'Settings',
      setup: 'Profile Setup',
    },
    status: {
      online: 'Online',
      offline: 'Offline Mode',
      offlineNotice: 'You are offline. Saved boards, phrases, and settings work normally.',
      speaking: 'Speaking…',
      stopSpeaking: 'Stop Speaking',
      languageLabel: 'Language',
      english: 'English',
      telugu: 'తెలుగు (Telugu)',
    },
    welcome: {
      title: 'Welcome to SpeakEase',
      subtitle: 'An easy, private communication tool designed for everyday needs.',
      modeQuestion: 'Who is setting up SpeakEase?',
      modeUser: 'I am a user',
      modeUserDesc: 'Go straight to simple communication boards and phrases.',
      modeCaregiver: 'I am a caregiver',
      modeCaregiverDesc: 'Customize boards, phrases, and accessibility preferences.',
      languageQuestion: 'Choose communication language',
      accessibilityTitle: 'Basic accessibility preferences',
      fontSizeLabel: 'Text size',
      highContrastLabel: 'High-contrast mode',
      continueBtn: 'Continue',
      skipToHome: 'Go to Communication Home',
      privacyNote: 'All phrases and preferences are stored locally on this device. No account required.',
    },
    home: {
      title: 'Communication Home',
      subtitle: 'Tap any category or quick message to express what you need.',
      emergencyBtn: 'Emergency Help',
      emergencyDesc: 'Immediate urgent communication (works offline)',
      quickPhrasesTitle: 'Quick Communication',
      customizeQuick: 'Customize',
      viewAllPhrases: 'All Phrases',
      viewFavorites: 'Favorites',
      openBuilder: 'Build a Sentence',
      categoriesTitle: 'Communication Categories',
      noQuickPhrases: 'No quick phrases saved yet.',
      recentTitle: 'Recent Communication',
      clearHistory: 'Clear History',
      noRecent: 'Your recently spoken messages will appear here.',
      historyCleared: 'Recent history cleared.',
    },
    favorites: {
      title: 'Favorites',
      subtitle: 'Your starred symbols and phrases for fast access.',
      emptyList: 'No favorites yet. Tap the star icon on any symbol or phrase to save it here.',
      addFavorite: 'Add to favorites',
      removeFavorite: 'Remove from favorites',
      addedSuccess: 'Added to Favorites.',
      removedSuccess: 'Removed from Favorites.',
    },
    categories: {
      water: 'Water',
      food: 'Food',
      bathroom: 'Bathroom',
      help: 'Help',
      feelings: 'Feelings',
      health: 'Health',
      people: 'People',
      daily: 'Daily Activities',
      social: 'Social Communication',
      emergency: 'Emergency',
    },
    board: {
      backHome: 'Back to Home',
      speakNow: 'Speak',
      addToSentence: 'Add to Sentence',
      addedToSentence: 'Added to sentence builder',
      viewSentence: 'Open Sentence Builder',
      displayModeSymbols: 'Symbols + Text',
      displayModeText: 'Text Only',
      emptyCategory: 'No items in this category yet.',
      itemCount: 'items',
      tapHint: 'Tap Speak to say it aloud, or Add to build a custom sentence.',
      activeMessageLabel: 'Selected message',
      speakAgain: 'Speak Again',
    },
    builder: {
      title: 'Sentence Builder',
      subtitle: 'Select words or symbols to form a clear sentence.',
      selectedTokens: 'Selected words',
      noTokens: 'Tap words below or add items from any communication board.',
      quickWordsTitle: 'Quick Words',
      generatedSentence: 'Your Sentence',
      editSentenceLabel: 'Edit sentence text',
      editSentencePlaceholder: 'Type or edit your sentence here...',
      speakBtn: 'SPEAK',
      saveBtn: 'Save to My Phrases',
      clearBtn: 'Clear',
      removeToken: 'Remove',
      moveEarlier: 'Move earlier',
      moveLater: 'Move later',
      savedSuccess: 'Sentence saved to My Phrases.',
      emptySpeakError: 'Please add words or type a sentence first.',
      templateNotice: 'Sentences are built using clear, predictable templates—no internet required.',
    },
    phrases: {
      title: 'My Phrases',
      subtitle: 'Your saved everyday sentences, stored locally on this device.',
      addNewTitle: 'Add a New Phrase',
      phraseTextLabel: 'Phrase text',
      phraseTextPlaceholder: 'Example: Please open the window.',
      categoryLabel: 'Category',
      addBtn: 'Save Phrase',
      saveEditBtn: 'Update Phrase',
      cancelBtn: 'Cancel',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      speakBtn: 'Speak',
      allCategories: 'All Categories',
      emptyList: 'No phrases match this category.',
      addedSuccess: 'Phrase saved.',
      updatedSuccess: 'Phrase updated.',
      deletedSuccess: 'Phrase deleted.',
      validationEmpty: 'Please enter phrase text before saving.',
    },
    caregiver: {
      title: 'Caregiver Customization',
      subtitle: 'Personalize communication boards, labels, symbols, and frequent phrases.',
      addItemTitle: 'Add Custom Communication Item',
      editItemTitle: 'Edit Custom Communication Item',
      itemLabel: 'Button Label',
      itemLabelEn: 'Button Label (English)',
      itemLabelTe: 'Button Label (Telugu — optional)',
      itemLabelPlaceholder: 'Example: Warm Tea',
      itemPhrase: 'Spoken Phrase',
      itemPhraseEn: 'Spoken Phrase (English)',
      itemPhraseTe: 'Spoken Phrase (Telugu — optional)',
      itemPhrasePlaceholder: 'Example: I would like warm tea, please.',
      itemCategory: 'Category',
      itemSymbol: 'Symbol',
      saveItemBtn: 'Add Item to Board',
      updateItemBtn: 'Save Changes',
      cancelEditBtn: 'Cancel',
      customItemsTitle: 'Custom Board Items',
      noCustomItems: 'No custom items added yet.',
      deleteItemBtn: 'Remove',
      frequentPhrasesTitle: 'Manage Quick Phrases',
      toggleFrequent: 'Show on Home',
      languageSectionTitle: 'Preferred Communication Language',
      itemSavedSuccess: 'Custom item added to board.',
      itemUpdatedSuccess: 'Custom item updated.',
      itemDeletedSuccess: 'Custom item removed.',
      validationRequired: 'Please enter both a label and a spoken phrase.',
      customCategoriesTitle: 'Custom Communication Categories',
      addCategoryTitle: 'Add Custom Category',
      editCategoryTitle: 'Edit Custom Category',
      categoryNameEn: 'Category Name (English)',
      categoryNameTe: 'Category Name (Telugu — optional)',
      saveCategoryBtn: 'Add Category',
      updateCategoryBtn: 'Save Category',
      noCustomCategories: 'No custom categories created yet.',
      categorySavedSuccess: 'Custom category added.',
      categoryUpdatedSuccess: 'Custom category updated.',
      categoryDeletedSuccess: 'Custom category removed.',
      categoryValidationRequired: 'Please enter a category name.',
      manageDefaultsTitle: 'Manage Default Board Items',
      manageDefaultsDesc: 'Hide, restore, or reorder built-in communication items without losing defaults.',
      hideItemBtn: 'Hide',
      restoreItemBtn: 'Restore',
      hiddenBadge: 'Hidden',
      moveUpBtn: 'Move up',
      moveDownBtn: 'Move down',
      deleteCategoryPrompt: 'This category contains saved items. Choose how to handle them before deleting:',
      reassignToLabel: 'Move items to category',
      reassignAndDeleteBtn: 'Move Items & Delete Category',
      deleteCategoryAndItemsBtn: 'Delete Category & Its Items',
    },
    settings: {
      title: 'Accessibility & Settings',
      subtitle: 'Adjust text size, contrast, motion, buttons, language, and speech.',
      appearanceTitle: 'Display & Accessibility',
      fontSizeLabel: 'Font size',
      fontNormal: 'Normal',
      fontLarge: 'Large',
      fontXLarge: 'Extra Large',
      buttonSizeLabel: 'Button size',
      buttonNormal: 'Standard',
      buttonLarge: 'Large',
      buttonXLarge: 'Extra Large',
      highContrastLabel: 'High-contrast mode',
      highContrastDesc: 'Increases text and border contrast for easier reading.',
      reducedMotionLabel: 'Reduced animation',
      reducedMotionDesc: 'Minimizes movement and transitions across screens.',
      languageSpeechTitle: 'Language & Speech',
      languageLabel: 'Interface & communication language',
      voiceLabel: 'Speech voice',
      voiceAuto: 'Automatic (best available)',
      noVoicesWarning: 'No system voices detected yet. Visible text will always be shown.',
      speechRateLabel: 'Speech speed',
      testSpeechBtn: 'Test Speech',
      testSpeechPhrase: 'Hello. SpeakEase is ready to help you communicate.',
      resetDefaultsBtn: 'Reset Accessibility Defaults',
      savedNotice: 'Settings saved.',
      revisitSetupBtn: 'Open Welcome Setup',
    },
    emergency: {
      modalTitle: 'Emergency Communication',
      modalSubtitle: 'Tap a message to speak it aloud and display it clearly.',
      closeBtn: 'Close',
      noAutoCallNotice: 'Note: SpeakEase does not automatically dial emergency services. Use your phone to call local emergency numbers if needed.',
      speakEmergency: 'Speak Message',
    },
    speech: {
      unavailableTitle: 'Speech synthesis unavailable',
      unavailableDesc: 'Your browser or device could not play audio speech. The message is displayed below so you can show it directly.',
      noTeluguVoice: 'No Telugu voice is installed on this device. Showing visible text and attempting default speech.',
      errorSpeaking: 'Could not play speech audio. Showing visible text instead.',
      showingTextFallback: 'Visible message:',
      dismiss: 'Dismiss',
    },
  },
  te: {
    appName: 'SpeakEase',
    tagline: 'మీ గొంతు, మీ మార్గం.',
    skipToMain: 'ప్రధాన కంటెంట్‌కు వెళ్ళండి',
    nav: {
      home: 'హోమ్',
      builder: 'వాక్య నిర్మాణం',
      favorites: 'ఇష్టమైనవి',
      phrases: 'నా వాక్యాలు',
      caregiver: 'సంరక్షకులు',
      settings: 'సెట్టింగ్స్',
      setup: 'ప్రొఫైల్ సెటప్',
    },
    status: {
      online: 'ఆన్‌లైన్',
      offline: 'ఆఫ్‌లైన్ మోడ్',
      offlineNotice: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు. సేవ్ చేసిన బోర్డులు మరియు వాక్యాలు పనిచేస్తాయి.',
      speaking: 'మాట్లాడుతోంది…',
      stopSpeaking: 'ఆపండి',
      languageLabel: 'భాష',
      english: 'English',
      telugu: 'తెలుగు',
    },
    welcome: {
      title: 'SpeakEase కు స్వాగతం',
      subtitle: 'రోజువారీ అవసరాలను సులభంగా తెలియజేయడానికి రూపొందించిన కమ్యూనికేషన్ సాధనం.',
      modeQuestion: 'SpeakEase ను ఎవరు సెటప్ చేస్తున్నారు?',
      modeUser: 'నేను వినియోగదారుని',
      modeUserDesc: 'సరళమైన కమ్యూనికేషన్ బోర్డులు మరియు వాక్యాలకు నేరుగా వెళ్ళండి.',
      modeCaregiver: 'నేను సంరక్షకుడిని',
      modeCaregiverDesc: 'బోర్డులు, వాక్యాలు మరియు యాక్సెసిబిలిటీ సెట్టింగ్స్ మార్చండి.',
      languageQuestion: 'భాషను ఎంచుకోండి',
      accessibilityTitle: 'ప్రాథమిక యాక్సెసిబిలిటీ సెట్టింగ్స్',
      fontSizeLabel: 'అక్షరాల పరిమాణం',
      highContrastLabel: 'హై-కాంట్రాస్ట్ మోడ్',
      continueBtn: 'కొనసాగండి',
      skipToHome: 'హోమ్‌కు వెళ్ళండి',
      privacyNote: 'మీ వాక్యాలు మరియు సెట్టింగ్స్ ఈ పరికరంలోనే సురక్షితంగా ఉంటాయి.',
    },
    home: {
      title: 'కమ్యూనికేషన్ హోమ్',
      subtitle: 'మీ అవసరాన్ని తెలియజేయడానికి ఒక వర్గాన్ని లేదా త్వరిత సందేశాన్ని నొక్కండి.',
      emergencyBtn: 'అత్యవసర సహాయం',
      emergencyDesc: 'తక్షణ అత్యవసర సందేశం (ఆఫ్‌లైన్‌లో పనిచేస్తుంది)',
      quickPhrasesTitle: 'త్వరిత కమ్యూనికేషన్',
      customizeQuick: 'మార్చండి',
      viewAllPhrases: 'అన్ని వాక్యాలు',
      viewFavorites: 'ఇష్టమైనవి',
      openBuilder: 'వాక్యం తయారు చేయండి',
      categoriesTitle: 'కమ్యూనికేషన్ వర్గాలు',
      noQuickPhrases: 'త్వరిత వాక్యాలు ఇంకా లేవు.',
      recentTitle: 'ఇటీవలి కమ్యూనికేషన్',
      clearHistory: 'చరిత్రను క్లియర్ చేయి',
      noRecent: 'మీరు ఇటీవల ఎంచుకున్న సందేశాలు ఇక్కడ కనిపిస్తాయి.',
      historyCleared: 'ఇటీవలి చరిత్ర క్లియర్ చేయబడింది.',
    },
    favorites: {
      title: 'ఇష్టమైనవి',
      subtitle: 'త్వరగా ఉపయోగించడానికి మీరు గుర్తించిన చిహ్నాలు మరియు వాక్యాలు.',
      emptyList: 'ఇష్టమైనవి ఇంకా లేవు. ఏదైనా చిహ్నం లేదా వాక్యంపై స్టార్ నొక్కి సేవ్ చేయండి.',
      addFavorite: 'ఇష్టమైనవాటికి చేర్చు',
      removeFavorite: 'ఇష్టమైనవాటి నుండి తొలగించు',
      addedSuccess: 'ఇష్టమైనవాటికి చేర్చబడింది.',
      removedSuccess: 'ఇష్టమైనవాటి నుండి తొలగించబడింది.',
    },
    categories: {
      water: 'నీళ్ళు',
      food: 'ఆహారం',
      bathroom: 'బాత్రూమ్',
      help: 'సహాయం',
      feelings: 'భావాలు',
      health: 'ఆరోగ్యం',
      people: 'వ్యక్తులు',
      daily: 'రోజువారీ పనులు',
      social: 'సామాజిక సంభాషణ',
      emergency: 'అత్యవసరం',
    },
    board: {
      backHome: 'హోమ్‌కు తిరిగి వెళ్ళండి',
      speakNow: 'మాట్లాడు',
      addToSentence: 'వాక్యానికి చేర్చు',
      addedToSentence: 'వాక్య నిర్మాణంలో చేర్చబడింది',
      viewSentence: 'వాక్య నిర్మాణం తెరవండి',
      displayModeSymbols: 'చిహ్నాలు + టెక్స్ట్',
      displayModeText: 'టెక్స్ట్ మాత్రమే',
      emptyCategory: 'ఈ వర్గంలో అంశాలు ఇంకా లేవు.',
      itemCount: 'అంశాలు',
      tapHint: 'మాట్లాడటానికి "మాట్లాడు" నొక్కండి, లేదా వాక్యం కట్టడానికి "చేర్చు" నొక్కండి.',
      activeMessageLabel: 'ఎంచుకున్న సందేశం',
      speakAgain: 'మళ్ళీ వినిపించు',
    },
    builder: {
      title: 'వాక్య నిర్మాణం',
      subtitle: 'పదాలు లేదా చిహ్నాలను ఎంచుకుని వాక్యం తయారు చేయండి.',
      selectedTokens: 'ఎంచుకున్న పదాలు',
      noTokens: 'కింది పదాలను నొక్కండి లేదా బోర్డు నుండి అంశాలను చేర్చండి.',
      quickWordsTitle: 'త్వరిత పదాలు',
      generatedSentence: 'మీ వాక్యం',
      editSentenceLabel: 'వాక్యాన్ని సవరించండి',
      editSentencePlaceholder: 'ఇక్కడ మీ వాక్యాన్ని టైప్ చేయండి...',
      speakBtn: 'మాట్లాడు (SPEAK)',
      saveBtn: 'నా వాక్యాలలో సేవ్ చేయి',
      clearBtn: 'క్లియర్',
      removeToken: 'తొలగించు',
      moveEarlier: 'ముందుకు జరుపు',
      moveLater: 'వెనుకకు జరుపు',
      savedSuccess: 'వాక్యం "నా వాక్యాలు" లో సేవ్ చేయబడింది.',
      emptySpeakError: 'దయచేసి ముందుగా పదాలు చేర్చండి లేదా వాక్యం టైప్ చేయండి.',
      templateNotice: 'వాక్యాలు ఇంటర్నెట్ లేకుండానే సరళమైన నమూనాలతో తయారవుతాయి.',
    },
    phrases: {
      title: 'నా వాక్యాలు',
      subtitle: 'ఈ పరికరంలో సేవ్ చేసిన మీ రోజువారీ వాక్యాలు.',
      addNewTitle: 'కొత్త వాక్యాన్ని చేర్చండి',
      phraseTextLabel: 'వాక్యం',
      phraseTextPlaceholder: 'ఉదాహరణ: దయచేసి కిటికీ తెరవండి.',
      categoryLabel: 'వర్గం',
      addBtn: 'సేవ్ చేయి',
      saveEditBtn: 'అప్‌డేట్ చేయి',
      cancelBtn: 'రద్దు',
      editBtn: 'సవరించు',
      deleteBtn: 'తొలగించు',
      speakBtn: 'మాట్లాడు',
      allCategories: 'అన్ని వర్గాలు',
      emptyList: 'ఈ వర్గంలో వాక్యాలు లేవు.',
      addedSuccess: 'వాక్యం సేవ్ చేయబడింది.',
      updatedSuccess: 'వాక్యం అప్‌డేట్ చేయబడింది.',
      deletedSuccess: 'వాక్యం తొలగించబడింది.',
      validationEmpty: 'దయచేసి సేవ్ చేసే ముందు వాక్యాన్ని నమోదు చేయండి.',
    },
    caregiver: {
      title: 'సంరక్షకుల అనుకూలీకరణ',
      subtitle: 'కమ్యూనికేషన్ బోర్డులు, లేబుల్స్, చిహ్నాలు మరియు త్వరిత వాక్యాలను మార్చండి.',
      addItemTitle: 'కొత్త బోర్డు అంశాన్ని చేర్చండి',
      editItemTitle: 'అంశాన్ని సవరించండి',
      itemLabel: 'బటన్ పేరు',
      itemLabelEn: 'బటన్ పేరు (ఇంగ్లీష్)',
      itemLabelTe: 'బటన్ పేరు (తెలుగు — ఐచ్ఛికం)',
      itemLabelPlaceholder: 'ఉదాహరణ: వేడి టీ',
      itemPhrase: 'మాట్లాడే వాక్యం',
      itemPhraseEn: 'మాట్లాడే వాక్యం (ఇంగ్లీష్)',
      itemPhraseTe: 'మాట్లాడే వాక్యం (తెలుగు — ఐచ్ఛికం)',
      itemPhrasePlaceholder: 'ఉదాహరణ: దయచేసి నాకు వేడి టీ ఇవ్వండి.',
      itemCategory: 'వర్గం',
      itemSymbol: 'చిహ్నం',
      saveItemBtn: 'బోర్డుకు చేర్చు',
      updateItemBtn: 'మార్పులు సేవ్ చేయి',
      cancelEditBtn: 'రద్దు',
      customItemsTitle: 'అనుకూల బోర్డు అంశాలు',
      noCustomItems: 'అనుకూల అంశాలు ఇంకా చేర్చలేదు.',
      deleteItemBtn: 'తొలగించు',
      frequentPhrasesTitle: 'త్వరిత వాక్యాలను నిర్వహించండి',
      toggleFrequent: 'హోమ్‌లో చూపించు',
      languageSectionTitle: 'ప్రాధాన్య భాష',
      itemSavedSuccess: 'కొత్త అంశం బోర్డుకు చేర్చబడింది.',
      itemUpdatedSuccess: 'అంశం అప్‌డేట్ చేయబడింది.',
      itemDeletedSuccess: 'అంశం తొలగించబడింది.',
      validationRequired: 'దయచేసి పేరు మరియు వాక్యం రెండూ నమోదు చేయండి.',
      customCategoriesTitle: 'అనుకూల కమ్యూనికేషన్ వర్గాలు',
      addCategoryTitle: 'కొత్త వర్గాన్ని చేర్చండి',
      editCategoryTitle: 'వర్గాన్ని సవరించండి',
      categoryNameEn: 'వర్గం పేరు (ఇంగ్లీష్)',
      categoryNameTe: 'వర్గం పేరు (తెలుగు — ఐచ్ఛికం)',
      saveCategoryBtn: 'వర్గాన్ని చేర్చు',
      updateCategoryBtn: 'వర్గాన్ని సేవ్ చేయి',
      noCustomCategories: 'అనుకూల వర్గాలు ఇంకా లేవు.',
      categorySavedSuccess: 'కొత్త వర్గం చేర్చబడింది.',
      categoryUpdatedSuccess: 'వర్గం అప్‌డేట్ చేయబడింది.',
      categoryDeletedSuccess: 'వర్గం తొలగించబడింది.',
      categoryValidationRequired: 'దయచేసి వర్గం పేరును నమోదు చేయండి.',
      manageDefaultsTitle: 'డిఫాల్ట్ బోర్డు అంశాలను నిర్వహించండి',
      manageDefaultsDesc: 'డిఫాల్ట్ అంశాలను దాచండి, పునరుద్ధరించండి లేదా క్రమం మార్చండి.',
      hideItemBtn: 'దాచు',
      restoreItemBtn: 'పునరుద్ధరించు',
      hiddenBadge: 'దాచబడింది',
      moveUpBtn: 'పైకి జరుపు',
      moveDownBtn: 'కిందకు జరుపు',
      deleteCategoryPrompt: 'ఈ వర్గంలో సేవ్ చేసిన అంశాలు ఉన్నాయి. తొలగించే ముందు వాటిని ఏమి చేయాలో ఎంచుకోండి:',
      reassignToLabel: 'అంశాలను ఈ వర్గానికి మార్చండి',
      reassignAndDeleteBtn: 'అంశాలను మార్చి వర్గాన్ని తొలగించు',
      deleteCategoryAndItemsBtn: 'వర్గం మరియు దాని అంశాలను తొలగించు',
    },
    settings: {
      title: 'యాక్సెసిబిలిటీ & సెట్టింగ్స్',
      subtitle: 'అక్షరాల పరిమాణం, కాంట్రాస్ట్, యానిమేషన్, బటన్లు, భాష మరియు వాయిస్ మార్చండి.',
      appearanceTitle: 'డిస్ప్లే & యాక్సెసిబిలిటీ',
      fontSizeLabel: 'అక్షరాల పరిమాణం',
      fontNormal: 'సాధారణం',
      fontLarge: 'పెద్దది',
      fontXLarge: 'చాలా పెద్దది',
      buttonSizeLabel: 'బటన్ పరిమాణం',
      buttonNormal: 'సాధారణం',
      buttonLarge: 'పెద్దది',
      buttonXLarge: 'చాలా పెద్దది',
      highContrastLabel: 'హై-కాంట్రాస్ట్ మోడ్',
      highContrastDesc: 'సులభంగా చదవడానికి అక్షరాలు మరియు అంచుల స్పష్టతను పెంచుతుంది.',
      reducedMotionLabel: 'తక్కువ యానిమేషన్',
      reducedMotionDesc: 'స్క్రీన్‌లపై కదలికలను తగ్గిస్తుంది.',
      languageSpeechTitle: 'భాష & వాయిస్',
      languageLabel: 'కమ్యూనికేషన్ భాష',
      voiceLabel: 'వాయిస్ ఎంపిక',
      voiceAuto: 'ఆటోమేటిక్ (ఉత్తమమైనది)',
      noVoicesWarning: 'పరికరంలో వాయిస్‌లు కనిపించలేదు. టెక్స్ట్ ఎప్పుడూ చూపబడుతుంది.',
      speechRateLabel: 'మాట్లాడే వేగం',
      testSpeechBtn: 'వాయిస్ పరీక్షించు',
      testSpeechPhrase: 'నమస్కారం. SpeakEase మీకు సహాయం చేయడానికి సిద్ధంగా ఉంది.',
      resetDefaultsBtn: 'డిఫాల్ట్ సెట్టింగ్స్ పునరుద్ధరించు',
      savedNotice: 'సెట్టింగ్స్ సేవ్ అయ్యాయి.',
      revisitSetupBtn: 'వెల్కమ్ సెటప్ తెరవండి',
    },
    emergency: {
      modalTitle: 'అత్యవసర కమ్యూనికేషన్',
      modalSubtitle: 'బిగ్గరగా చెప్పడానికి మరియు స్క్రీన్‌పై చూపడానికి సందేశాన్ని నొక్కండి.',
      closeBtn: 'మూసివేయి',
      noAutoCallNotice: 'గమనిక: SpeakEase స్వయంచాలకంగా ఎమర్జెన్సీ నంబర్లకు కాల్ చేయదు. అవసరమైతే మీ ఫోన్ ద్వారా కాల్ చేయండి.',
      speakEmergency: 'సందేశం వినిపించు',
    },
    speech: {
      unavailableTitle: 'వాయిస్ అందుబాటులో లేదు',
      unavailableDesc: 'ఈ బ్రౌజర్‌లో ఆడియో ప్లే కాలేదు. ఇతరులకు చూపించడానికి సందేశం కింద కనిపిస్తోంది.',
      noTeluguVoice: 'ఈ పరికరంలో తెలుగు వాయిస్ లేదు. టెక్స్ట్ చూపబడుతోంది.',
      errorSpeaking: 'ఆడియో ప్లే చేయడంలో లోపం. టెక్స్ట్ చూపబడుతోంది.',
      showingTextFallback: 'సందేశం:',
      dismiss: 'మూసివేయి',
    },
  },
};
