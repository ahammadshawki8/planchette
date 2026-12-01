export const en = {
  // Brand
  appName: 'Planchette',
  taglineLine1: 'Where Every Blink',
  taglineLine2: 'Becomes a Conversation.',

  // Board controls
  controlSpeak: 'GOODBYE',
  controlSpace: 'SPACE',
  controlBackspace: 'BACK',
  boardYes: 'Yes',
  boardNo: 'No',

  // Compose
  confirmSpeak: 'Select again to speak',
  nothingToSay: 'Nothing to say yet',

  // History
  historyEmpty: 'Spoken lines will appear here.',

  // Setup
  setupHeading: 'Set up Planchette',
  setupSkip: 'Skip setup',
  setupChooseInput: 'How will you pick letters?',
  setupKeyboard: 'Keyboard or switch',
  setupBlink: 'Camera blink',
  setupSwitchTest: 'Press and hold Space (or your switch) for half a second',
  setupSwitchTestSuccess: 'Switch detected!',
  setupCameraBaseline: 'Look at the screen and keep your eyes open',
  setupCameraBlink: 'Now blink deliberately three times',
  setupCameraConfidence: 'Calibration confidence',
  setupCameraFallback: 'Camera not available. Using the keyboard switch.',
  setupBlinkFailed: 'Blink detection could not start. Using the keyboard switch.',
  setupCalibrationLow: 'Calibration confidence is low. Try again or use the keyboard switch.',
  setupCalmMode: 'Calm display',
  setupDone: 'Start',
  setupTryAgain: 'Try again',
  setupUseKeyboard: 'Use the keyboard switch',
  setupNext: 'Next',
  setupWaiting: 'Waiting for your switch...',

  // Settings
  settingsHeading: 'Settings',
  settingsDwellTime: 'Dwell time',
  settingsInputType: 'Input type',
  settingsSwitchKey: 'Switch key',
  settingsVoice: 'Voice',
  settingsSpeechRate: 'Speech rate',
  settingsCalmMode: 'Calm mode',
  settingsPrivacyMode: 'Privacy mode',
  settingsQuickPhrases: 'Quick phrases',
  settingsRestoreDefaults: 'Restore defaults',
  settingsStorageUnavailable: 'Local storage is unavailable. Settings will not persist.',
  settingsNoVoice: 'No English voice found. Spoken text will be shown on screen.',

  // Board switcher
  boardSwitcher: 'Switch board',
  boardSpirit: 'Spirit Board',
  boardVoodoo: 'Pain Map',

  // Quick phrases
  quickPhrasesAdd: 'Add phrase',
  quickPhrasesEdit: 'Edit',
  quickPhrasesDelete: 'Delete',
  quickPhrasesLimit: 'Up to 8 phrases of 60 characters. They fill the left column of the board.',

  // Tour
  tourStart: 'Tour',
  tourEnd: 'End tour',
  tourBrandIntro: 'Where Every Blink Becomes a Conversation.',
  tourCaption1: 'One switch. One blink at a time.',
  tourCaption2: 'The AI moves the planchette toward what you probably mean.',
  tourCaption3: 'Whole words and phrases are one selection away.',
  tourCaption4: 'Nothing is spoken until you confirm.',
  tourCaption5: 'Spoken.',

  // Errors
  errorPredictorFailed: 'Prediction unavailable',

  // Accessibility
  ariaLiveRegion: 'Selection announcements',
  ariaSelectedLetter: 'Selected letter',
  ariaSelectedWord: 'Selected word',
  ariaSelectedPhrase: 'Selected phrase',
  ariaSelectedControl: 'Selected control',
  ariaSpoken: 'Spoken',
  ariaUndo: 'Undo',
} as const;
