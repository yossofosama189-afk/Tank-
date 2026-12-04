import { GameModeSpec, Language, TankSpec } from './types';

export const TANK_SPECS: TankSpec[] = [
  {
    id: 'vanguard',
    nameEn: 'M1A2 Vanguard',
    nameAr: 'فانجارد M1A2',
    roleEn: 'Balanced Main Battle Tank · 120mm Smoothbore',
    roleAr: 'دبابة قتال رئيسية متوازنة · مدفع أملس 120 ملم',
    unlockCost: 0,
    maxSpeed: 18,
    acceleration: 22,
    turnSpeed: 1.75,
    turretTurnSpeed: 3.0,
    reloadTime: 1.15,
    shellSpeed: 95,
    shellDamage: 55,
    maxHealth: 100,
    primaryColor: 0x6b634b, // Desert olive drab
    secondaryColor: 0x474234,
    accentColor: 0xd97706,
    barrelCount: 1,
  },
  {
    id: 'desert_storm',
    nameEn: 'T-90S Desert Falcon',
    nameAr: 'صقر الصحراء T-90S',
    roleEn: 'Agile Strike Armor · Rapid Autoloader',
    roleAr: 'مدرعة هجومية سريعة · ملقم آلي فائق السرعة',
    unlockCost: 250,
    maxSpeed: 22,
    acceleration: 28,
    turnSpeed: 2.15,
    turretTurnSpeed: 3.6,
    reloadTime: 0.85,
    shellSpeed: 105,
    shellDamage: 45,
    maxHealth: 90,
    primaryColor: 0xc29b61, // Saharan sand tan
    secondaryColor: 0x7c5e35,
    accentColor: 0xea580c,
    barrelCount: 1,
  },
  {
    id: 'phantom',
    nameEn: 'Leopard 2A7 Phantom',
    nameAr: 'الشبح ليوبارد 2A7',
    roleEn: 'Precision Sniper Tank · High-Velocity L/55 Cannon',
    roleAr: 'دبابة قنص عالية الدقة · مدفع طويل المدى L/55',
    unlockCost: 500,
    maxSpeed: 20,
    acceleration: 24,
    turnSpeed: 1.9,
    turretTurnSpeed: 3.3,
    reloadTime: 1.05,
    shellSpeed: 125,
    shellDamage: 75,
    maxHealth: 115,
    primaryColor: 0x4b5548, // NATO woodland slate green
    secondaryColor: 0x293028,
    accentColor: 0x10b981,
    barrelCount: 1,
  },
  {
    id: 'mammoth',
    nameEn: 'Mammoth X-1 Titan',
    nameAr: 'الماموث العملاق X-1',
    roleEn: 'Twin-Barrel Heavy Juggernaut · Reinforced Reactive Armor',
    roleAr: 'مدرعة ثقيلة مزدوجة المدفع · دروع تفاعلية معززة',
    unlockCost: 850,
    maxSpeed: 15,
    acceleration: 18,
    turnSpeed: 1.45,
    turretTurnSpeed: 2.5,
    reloadTime: 1.35,
    shellSpeed: 100,
    shellDamage: 100,
    maxHealth: 160,
    primaryColor: 0x3f3f46, // Gunmetal obsidian
    secondaryColor: 0x27272a,
    accentColor: 0xf59e0b,
    barrelCount: 2,
  },
];

export const GAME_MODES: GameModeSpec[] = [
  {
    id: 'training',
    titleEn: 'Training Ground',
    titleAr: 'ميدان التدريب العسكري',
    descEn: 'Master driving waypoints, turret gunnery, and supply collection across the military training base.',
    descAr: 'أتقن قيادة الدبابة، والتصويب بالمدفع، وجمع الإمدادات عبر قاعدة التدريب العسكرية.',
    objectiveEn: 'Reach 4 Waypoints & Destroy 6 Practice Targets',
    objectiveAr: 'صل إلى 4 نقاط تفتيش ودمر 6 أهداف تدريبية',
    timeLimitSec: null,
    targetGoal: 6,
    checkpointGoal: 4,
    rewardGoal: 3,
    spawnPos: { x: 0, z: 45, heading: 0 },
  },
  {
    id: 'target_shooting',
    titleEn: 'Target Shooting',
    titleAr: 'تحدي الرماية والأهداف',
    descEn: 'Destroy stationary range boards, moving armored drones, and defensive turrets before time runs out.',
    descAr: 'دمر لوحات الرماية الثابتة والمدرعات المتحركة والأبراج الدفاعية قبل نفاد الوقت.',
    objectiveEn: 'Eliminate 12 Tactical Targets in the Firing Valley',
    objectiveAr: 'اقضِ على 12 هدفاً تكتيكياً في وادي الرماية',
    timeLimitSec: 150,
    targetGoal: 12,
    checkpointGoal: 0,
    rewardGoal: 4,
    spawnPos: { x: -18, z: 32, heading: -0.2 },
  },
  {
    id: 'obstacle_challenge',
    titleEn: 'Obstacle Course',
    titleAr: 'تحدي العقبات',
    descEn: 'Navigate through concrete dragon teeth, anti-tank mines, narrow canyon ridges, and ruined structures.',
    descAr: 'اجتز الحواجز الخرسانية وحقول الألغام والممرات الجبلية الضيقة والمباني المهجورة.',
    objectiveEn: 'Navigate 7 Hazard Checkpoints Without Losing Your Tank',
    objectiveAr: 'اجتز 7 بوابات خطرة دون تدمير دبابتك',
    timeLimitSec: 160,
    targetGoal: 4,
    checkpointGoal: 7,
    rewardGoal: 4,
    spawnPos: { x: 28, z: 50, heading: 0.35 },
  },
  {
    id: 'time_trial',
    titleEn: 'Time Trial',
    titleAr: 'سباق الزمن',
    descEn: 'High-speed armored dash along desert highways and mountain switchbacks against the clock.',
    descAr: 'انطلاق سريع بالدبابة عبر الطرق الصحراوية والمنعطفات الجبلية في سباق حاسم ضد الساعة.',
    objectiveEn: 'Clear All 8 High-Speed Checkpoints Before Timer Expires',
    objectiveAr: 'اجتز جميع نقاط التفتيش الـ 8 قبل انتهاء الوقت',
    timeLimitSec: 95,
    targetGoal: 0,
    checkpointGoal: 8,
    rewardGoal: 5,
    spawnPos: { x: 0, z: 62, heading: 0 },
  },
  {
    id: 'free_roam',
    titleEn: 'Free Roam',
    titleAr: 'تجول حر',
    descEn: 'Explore the entire open world at your own pace—mountains, ruins, military zones, targets, and supply drops.',
    descAr: 'استكشف العالم المفتوح بحرية تامة — الجبال، المباني المهجورة، القواعد العسكرية، وصناديق المكافآت.',
    objectiveEn: 'Open Sandbox · Destroy Targets & Collect Supply Crates Freely',
    objectiveAr: 'عالم مفتوح · دمر الأهداف واجمع صناديق الإمدادات بحرية',
    timeLimitSec: null,
    targetGoal: 15,
    checkpointGoal: 6,
    rewardGoal: 10,
    spawnPos: { x: 0, z: 40, heading: 0 },
  },
];

export const UI_TEXT: Record<
  Language,
  {
    gameTitle: string;
    gameSubtitle: string;
    startMission: string;
    selectMode: string;
    selectTank: string;
    selectDifficulty: string;
    difficultyEasy: string;
    difficultyMedium: string;
    difficultyHard: string;
    unlocked: string;
    locked: string;
    unlockFor: string;
    credits: string;
    armor: string;
    speed: string;
    firepower: string;
    reload: string;
    ready: string;
    reloading: string;
    score: string;
    targets: string;
    checkpoints: string;
    supplies: string;
    timer: string;
    unlimited: string;
    objective: string;
    cameraView: string;
    camChase: string;
    camCommander: string;
    camTactical: string;
    atmosphere: string;
    atmDay: string;
    atmSunset: string;
    atmNight: string;
    pauseTitle: string;
    resume: string;
    restart: string;
    settings: string;
    mainMenu: string;
    victoryTitle: string;
    defeatTitle: string;
    playAgain: string;
    nextMission: string;
    controlsHint: string;
    soundOn: string;
    soundMuted: string;
    sensitivity: string;
    touchControls: string;
    fireBtn: string;
    camBtn: string;
    freeRoamCompleteBtn: string;
    targetHitBanner: string;
    checkpointBanner: string;
    crateBanner: string;
    mineHitBanner: string;
  }
> = {
  en: {
    gameTitle: 'TANK WARRIORS 3D',
    gameSubtitle: 'Armored Open-World Tactical Simulation',
    startMission: 'Deploy to Battlefield',
    selectMode: 'Mission Mode',
    selectTank: 'Armored Garage',
    selectDifficulty: 'Combat Difficulty',
    difficultyEasy: 'Recruit',
    difficultyMedium: 'Veteran',
    difficultyHard: 'Commander',
    unlocked: 'Equipped',
    locked: 'Locked',
    unlockFor: 'Unlock',
    credits: 'Credits',
    armor: 'Armor HP',
    speed: 'Speed',
    firepower: 'Firepower',
    reload: 'Cannon',
    ready: 'READY',
    reloading: 'RELOAD',
    score: 'Score',
    targets: 'Targets',
    checkpoints: 'Waypoints',
    supplies: 'Crates',
    timer: 'Time',
    unlimited: 'OPEN',
    objective: 'Tactical Directive',
    cameraView: 'Camera',
    camChase: 'Chase 3P',
    camCommander: 'Gunner Sight',
    camTactical: 'High Recon',
    atmosphere: 'Lighting',
    atmDay: 'Desert Sun',
    atmSunset: 'Golden Dusk',
    atmNight: 'Night Ops',
    pauseTitle: 'TACTICAL PAUSE',
    resume: 'Resume Mission',
    restart: 'Restart Mission',
    settings: 'Field Settings',
    mainMenu: 'Return to Base',
    victoryTitle: 'MISSION ACCOMPLISHED',
    defeatTitle: 'MISSION FAILED',
    playAgain: 'Deploy Again',
    nextMission: 'Next Operation',
    controlsHint: 'WASD Drive & Turn · Mouse Aim Turret · Left Click / Space Fire · C Camera · Esc / P Pause',
    soundOn: 'Audio Active',
    soundMuted: 'Audio Muted',
    sensitivity: 'Turret Aim Speed',
    touchControls: 'On-Screen Touch Pad',
    fireBtn: 'FIRE',
    camBtn: 'CAM',
    freeRoamCompleteBtn: 'Extract & Claim Credits',
    targetHitBanner: 'Target Destroyed +150',
    checkpointBanner: 'Waypoint Secured +100',
    crateBanner: 'Supply Crate Collected',
    mineHitBanner: 'Anti-Tank Mine Impact!',
  },
  ar: {
    gameTitle: 'محاربو الدبابات 3D',
    gameSubtitle: 'محاكاة حربية تكتيكية في عالم مفتوح ثلاثي الأبعاد',
    startMission: 'انطلق إلى المعركة',
    selectMode: 'طور المهمة',
    selectTank: 'مرآب الدبابات',
    selectDifficulty: 'مستوى الصعوبة',
    difficultyEasy: 'مبتدئ',
    difficultyMedium: 'محترف',
    difficultyHard: 'قائد',
    unlocked: 'جاهزة',
    locked: 'مغلقة',
    unlockFor: 'فتح مقابل',
    credits: 'رصيد',
    armor: 'الدرع',
    speed: 'السرعة',
    firepower: 'القوة النارية',
    reload: 'المدفع',
    ready: 'جاهز',
    reloading: 'تلقيم',
    score: 'النقاط',
    targets: 'الأهداف',
    checkpoints: 'نقاط العبور',
    supplies: 'الإمدادات',
    timer: 'الوقت',
    unlimited: 'مفتوح',
    objective: 'التوجيه التكتيكي',
    cameraView: 'الكاميرا',
    camChase: 'منظور خلفي',
    camCommander: 'منظار المدفع',
    camTactical: 'استطلاع علوي',
    atmosphere: 'البيئة',
    atmDay: 'شمس الظهيرة',
    atmSunset: 'غروب الصحراء',
    atmNight: 'عمليات ليلية',
    pauseTitle: 'إيقاف مؤقت',
    resume: 'استئناف المهمة',
    restart: 'إعادة المهمة',
    settings: 'الإعدادات الميدانية',
    mainMenu: 'العودة إلى القاعدة',
    victoryTitle: 'تم إنجاز المهمة بنجاح',
    defeatTitle: 'فشلت المهمة',
    playAgain: 'إعادة الانطلاق',
    nextMission: 'المهمة التالية',
    controlsHint: 'WASD للقيادة والالتفاف · الماوس لتوجيه البرج · نقر يسار / مسافة للإطلاق · C للكاميرا · Esc للإيقاف',
    soundOn: 'الصوت مفعل',
    soundMuted: 'الصوت مكتوم',
    sensitivity: 'سرعة دوران البرج',
    touchControls: 'أزرار اللمس على الشاشة',
    fireBtn: 'إطلاق',
    camBtn: 'كاميرا',
    freeRoamCompleteBtn: 'إنهاء الجولة وحفظ الرصيد',
    targetHitBanner: 'تم تدمير الهدف +150',
    checkpointBanner: 'تم تأمين نقطة العبور +100',
    crateBanner: 'تم جمع صندوق إمداد',
    mineHitBanner: 'انفجار لغم مضاد للدبابات!',
  },
};
