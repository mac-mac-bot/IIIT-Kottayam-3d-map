// 7. STANDALONE INDOOR NAVIGATION MODULE
// Featured: Academic Block -2 (Multi-Floor 1st + 2nd + 3rd Floor with TRUE Triple-Height Open Voids!)
// Also preserves: Academic Block - 1 (Ground Floor Cutaway Diorama)
//
// Features:
// - Strict exterior culling (hides ALL non-indoor scene.children on enter; exact restore on exit)
// - Perimeter 2nd & 3rd-floor slab cutouts creating real triple-height North Atrium Void & South Lobby Void
// - Tempered glass balustrades & brushed-metal handrails overlooking the 1st-floor Central Lobby
// - 4 vertical connectors: North Steps (A), Central Steps (B), South Steps (C), Lift (Elevator) across F1 <-> F2 <-> F3
// - Moving glass elevator cabin + 3D multi-floor staircases spanning F1 -> F2 -> F3
// - Three.js InstancedMesh interior props for silky 60 FPS (incl. BC 306 Cyber Lab dual-monitor workstations & server racks)
// - Day/Night lighting sync (warm void skylights, sconces, lab & cyber monitors, cafe & kiosk glow)
// - Hover highlight + Click-to-Navigate + Accessible Route (Lift Only) mode across all 3 floors
// - Floor Switcher: All Floors (3D) | Exploded View | 1st Floor | 2nd Floor | 3rd Floor | Exit
// - Animated glowing cyan/magenta/emerald/amber 3D route tube, directional chevrons, beacons & step-by-step directions

(function () {
  // =========================================================================
  // SHARED STATE
  // =========================================================================
  let currentBuildingKey = 'ab2'; // 'ab2' | 'ab1'
  let indoorRoot = null;
  let ab2Group = null;
  let ab1Group = null;
  let studioGrid = null;
  let studioHemi = null;
  let studioDir = null;
  let studioWarmLights = [];
  let savedOutdoorState = null;
  let savedSceneVisibility = [];
  let hoveredRoom = null;
  let clickedRoom = null;
  let accessibleOnly = false;

  // AB-2 Multi-Floor Refs
  const AB2_W = 92;
  const AB2_D = 156;
  const AB2_WALL_H = 5.4;
  const AB2_STACK_GAP = 16;     // realistic double-height floor-to-floor spacing
  const AB2_EXPLODED_GAP = 48;  // generous exploded view spacing
  const AB2_OUTDOOR_CONNECTORS = ['R19_05', 'J_AB2_WEST', 'J_AB2_PATH_S'];

  let ab2Floor1Group = null;
  let ab2Floor2Group = null;
  let ab2Floor3Group = null;
  let ab2ConnectorsGroup = null;
  let ab2LiftCabin = null;
  let ab2RouteGroup = null;
  let ab2RouteF1 = null;
  let ab2RouteF2 = null;
  let ab2RouteF3 = null;
  let ab2RouteVert = null;
  let ab2FloorView = 'all'; // 'all' | '1' | '2' | '3' | 'exploded'
  let ab2CurrentRoute = null;
  let ab2AnimCurve = null;
  let ab2Chevrons = [];
  let ab2Beacons = [];
  let ab2RoomMeshes = [];
  let ab2LabelSprites = new Map();
  let ab2VoidTags = new Map();
  let ab2FloorBadges = new Map();
  let ab2MonitorMat = null;
  let ab2CyberMonitorMat = null;
  let ab2CyberLedMat = null;
  let ab2CafeGlowMat = null;
  let ab2KioskGlowMat = null;
  let ab2CorridorMat = null;
  let ab2WallMat = null;
  let ab2Origin = new THREE.Vector3(206.8, 35.2, 124.1);

  // AB-1 Refs (preserved)
  const AB1_W = 108;
  const AB1_D = 122;
  const AB1_GAP = 56;
  const AB1_FALLBACK = { x: 455.23, y: 40.43, z: 81.18 };
  let ab1Floor0 = null;
  let ab1Floor1 = null;
  let ab1Guides = null;
  let ab1Stairs = null;
  let ab1RouteGroup = null;
  let ab1RouteF0 = null;
  let ab1RouteF1 = null;
  let ab1RouteStairs = null;
  let ab1LabelSprites = new Map();
  let ab1ActiveFloor = '0';
  let ab1CurrentRoute = null;
  let ab1AnimCurve = null;
  let ab1Chevrons = [];
  let ab1Origin = new THREE.Vector3(AB1_FALLBACK.x, AB1_FALLBACK.y, AB1_FALLBACK.z);

  // Raycaster for AB-2 room hover / click-to-navigate
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  window.isIndoorMode = false;

  // =========================================================================
  // ACADEMIC BLOCK -2: FLOOR 1 & FLOOR 2 ROOM DEFINITIONS
  // =========================================================================
  const AB2_F1_ROOMS = [
    // North Edge
    { id: 'sccoops',    floor: 1, label: 'Sccoops',          icon: '☕', cx: -37, cz: -70,  w: 16, d: 14, color: '#fef3c7', nightColor: '#45351a', accent: '#f59e0b', type: 'cafe' },
    { id: 'medical',    floor: 1, label: 'Medical Centre',   icon: '✚',  cx: -2,  cz: -71,  w: 50, d: 12, color: '#e0f2fe', nightColor: '#172e45', accent: '#ef4444', type: 'medical' },
    { id: 'steps_n',    floor: 1, label: 'North Steps (A)',  icon: '▤',  cx: 30,  cz: -71,  w: 12, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'exit_n',     floor: 1, label: 'North Exit',       icon: '↗',  cx: 40,  cz: -60,  w: 10, d: 12, color: '#a5f3fc', nightColor: '#164e63', accent: '#06b6d4', type: 'exit' },
    // West Wing
    { id: 'bb202',      floor: 1, label: 'BB 202',           icon: '🎓', cx: -37, cz: -38,  w: 16, d: 42, color: '#6ee7b7', nightColor: '#114235', accent: '#10b981', type: 'classroom', open: 'E', doorZs: [-51, -24] },
    { id: 'bb201',      floor: 1, label: 'BB 201',           icon: '🎓', cx: -37, cz: 6,    w: 16, d: 42, color: '#86efac', nightColor: '#163d2c', accent: '#22c55e', type: 'classroom', open: 'E', doorZs: [-7, 19] },
    { id: 'bb201r',     floor: 1, label: 'BB 201(R)',        icon: '🎓', cx: -37, cz: 45,   w: 16, d: 32, color: '#5eead4', nightColor: '#13403c', accent: '#0d9488', type: 'classroom', open: 'E', doorZs: [52] },
    // Center Spine
    { id: 'atrium',     floor: 1, label: 'Open Atrium',      icon: '✿',  cx: 2.5, cz: -39,  w: 29, d: 34, color: '#ffe4e6', nightColor: '#3b1f29', accent: '#f472b6', type: 'atrium' },
    { id: 'steps_c',    floor: 1, label: 'Central Steps (B)',icon: '▤',  cx: -1,  cz: -17,  w: 18, d: 9,  color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'lift',       floor: 1, label: 'Lift (Elevator)',  icon: '⇅',  cx: 13,  cz: -17,  w: 9,  d: 9,  color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
    { id: 'staff1',     floor: 1, label: 'Staff Room 1',     icon: '💼', cx: 0,   cz: 1,    w: 34, d: 12, color: '#cbd5e1', nightColor: '#2b3648', accent: '#64748b', type: 'office' },
    { id: 'staff2',     floor: 1, label: 'Staff Room 2',     icon: '💼', cx: 0,   cz: 20,   w: 34, d: 12, color: '#cbd5e1', nightColor: '#2b3648', accent: '#64748b', type: 'office' },
    { id: 'lobby',      floor: 1, label: 'Central Lobby',    icon: '🛋', cx: 0,   cz: 42,   w: 34, d: 24, color: '#e8e4dc', nightColor: '#252f3f', accent: '#22d3ee', type: 'lobby' },
    // East Wing
    { id: 'bb204',      floor: 1, label: 'BB 204',           icon: '🎓', cx: 37,  cz: -33,  w: 16, d: 42, color: '#6ee7b7', nightColor: '#153b2e', accent: '#10b981', type: 'classroom', open: 'W', doorZs: [-47, -20] },
    { id: 'water',      floor: 1, label: 'Drinking Water',   icon: '💧', cx: 37,  cz: -4,   w: 16, d: 13, color: '#475569', nightColor: '#1e293b', accent: '#38bdf8', type: 'water' },
    { id: 'boys_wc',    floor: 1, label: 'Boys Restroom',    icon: '♂',  cx: 37,  cz: 13,   w: 16, d: 16, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'girls_wc',   floor: 1, label: 'Girls Restroom',   icon: '♀',  cx: 37,  cz: 32,   w: 16, d: 18, color: '#d6b39c', nightColor: '#422c20', accent: '#f472b6', type: 'restroom_f' },
    { id: 'it_support', floor: 1, label: 'IT Support',       icon: '🛠', cx: 37,  cz: 51,   w: 16, d: 16, color: '#94a3b8', nightColor: '#263345', accent: '#22d3ee', type: 'it' },
    // South Edge
    { id: 'exit_s',     floor: 1, label: 'South Exit',       icon: '↙',  cx: -40, cz: 70,   w: 9,  d: 12, color: '#a5f3fc', nightColor: '#164e63', accent: '#06b6d4', type: 'exit' },
    { id: 'steps_s',    floor: 1, label: 'South Steps (C)',  icon: '▤',  cx: -26, cz: 70.5, w: 16, d: 12, color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'cs_lab',     floor: 1, label: 'CS Lab',           icon: '💻', cx: 14,  cz: 70.5, w: 60, d: 13, color: '#fcd34d', nightColor: '#45300b', accent: '#f59e0b', type: 'lab' },
  ];

  const AB2_F2_ROOMS = [
    // North Edge
    { id: 'f2_utility',  floor: 2, label: 'Activity / Utility', icon: '🧰', cx: -37, cz: -70,  w: 16, d: 14, color: '#475569', nightColor: '#1e293b', accent: '#94a3b8', type: 'utility' },
    { id: 'f2_bb303',    floor: 2, label: 'BB 303',             icon: '🎓', cx: -2,  cz: -71,  w: 50, d: 12, color: '#94a3b8', nightColor: '#2b394d', accent: '#64748b', type: 'classroom_h' },
    { id: 'f2_steps_n',  floor: 2, label: 'North Steps (A)',    icon: '▤',  cx: 30,  cz: -71,  w: 12, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    // West Wing (overlooking North Atrium & South Double-Height Lobby Voids!)
    { id: 'f2_bb302',    floor: 2, label: 'BB 302',             icon: '🎓', cx: -37, cz: -38,  w: 16, d: 42, color: '#10b981', nightColor: '#0e4a38', accent: '#34d399', type: 'classroom', open: 'E', doorZs: [-51, -24] },
    { id: 'f2_bb301',    floor: 2, label: 'BB 301',             icon: '🎓', cx: -37, cz: 8,    w: 16, d: 48, color: '#d97706', nightColor: '#4f2c0b', accent: '#f59e0b', type: 'classroom', open: 'E', doorZs: [-6, 22] },
    // Center Spine (North Atrium Void at Z:-55..-22 & South Lobby Void at Z:+28..+55!)
    { id: 'f2_steps_c',  floor: 2, label: 'Central Steps (B)',  icon: '▤',  cx: -1,  cz: -17,  w: 18, d: 9,  color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f2_lift',     floor: 2, label: 'Lift (Elevator)',    icon: '⇅',  cx: 13,  cz: -17,  w: 9,  d: 9,  color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
    { id: 'f2_staff3',   floor: 2, label: 'Staff Room 3',       icon: '💼', cx: 0,   cz: 1,    w: 34, d: 12, color: '#38bdf8', nightColor: '#133e59', accent: '#0ea5e9', type: 'office' },
    { id: 'f2_staff4',   floor: 2, label: 'Staff Room 4',       icon: '💼', cx: 0,   cz: 20,   w: 34, d: 12, color: '#f87171', nightColor: '#521b20', accent: '#ef4444', type: 'office' },
    // East Wing
    { id: 'f2_bb304',    floor: 2, label: 'BB 304',             icon: '🎓', cx: 37,  cz: -33,  w: 16, d: 42, color: '#facc15', nightColor: '#4f3f0c', accent: '#eab308', type: 'classroom', open: 'W', doorZs: [-47, -20] },
    { id: 'f2_boys_wc',  floor: 2, label: 'Boys Restroom',      icon: '♂',  cx: 37,  cz: -2,   w: 16, d: 14, color: '#fb923c', nightColor: '#542a0e', accent: '#f97316', type: 'restroom_m' },
    { id: 'f2_water',    floor: 2, label: 'Drinking Water',     icon: '💧', cx: 37,  cz: 11,   w: 16, d: 10, color: '#475569', nightColor: '#1e293b', accent: '#38bdf8', type: 'water' },
    { id: 'f2_girls_wc', floor: 2, label: 'Girls Restroom',     icon: '♀',  cx: 37,  cz: 24,   w: 16, d: 14, color: '#f97316', nightColor: '#4a210d', accent: '#fb923c', type: 'restroom_f' },
    { id: 'f2_bb305',    floor: 2, label: 'BB 305',             icon: '🎓', cx: 37,  cz: 48,   w: 16, d: 24, color: '#22d3ee', nightColor: '#104452', accent: '#06b6d4', type: 'classroom', open: 'W', doorZs: [44] },
    // South Edge
    { id: 'f2_steps_s',  floor: 2, label: 'South Steps (C)',    icon: '▤',  cx: -26, cz: 70.5, w: 16, d: 12, color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f2_cs_lab',   floor: 2, label: 'CS Lab (F2)',        icon: '💻', cx: 14,  cz: 70.5, w: 60, d: 13, color: '#ec4899', nightColor: '#4f1537', accent: '#db2777', type: 'lab_f2' },
  ];

  const AB2_F3_ROOMS = [
    // North Edge
    { id: 'f3_study_nook', floor: 3, label: 'Study Nook / Utility', icon: '📚', cx: -37, cz: -70,  w: 16, d: 14, color: '#f5d0fe', nightColor: '#3f1d45', accent: '#e879f9', type: 'study_nook' },
    { id: 'f3_bc303',      floor: 3, label: 'BC 303',               icon: '🎓', cx: -2,  cz: -71,  w: 50, d: 12, color: '#b45309', nightColor: '#4a2508', accent: '#f59e0b', type: 'classroom_h', doorXs: [-14, 10] },
    { id: 'f3_steps_n',    floor: 3, label: 'North Steps (A)',      icon: '▤',  cx: 30,  cz: -71,  w: 12, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    // West Wing (overlooking North Atrium & South Triple-Height Lobby Voids!)
    { id: 'f3_bc302',      floor: 3, label: 'BC 302',               icon: '🎓', cx: -37, cz: -38,  w: 16, d: 42, color: '#047857', nightColor: '#064e3b', accent: '#34d399', type: 'classroom', open: 'E', doorZs: [-51, -24] },
    { id: 'f3_bc301',      floor: 3, label: 'BC 301',               icon: '🎓', cx: -37, cz: 6,    w: 16, d: 42, color: '#c2410c', nightColor: '#521e0a', accent: '#fb923c', type: 'classroom', open: 'E', doorZs: [-7, 19] },
    { id: 'f3_bc301r',     floor: 3, label: 'BC 301(R)',            icon: '🎓', cx: -37, cz: 45,   w: 16, d: 32, color: '#64748b', nightColor: '#283548', accent: '#94a3b8', type: 'classroom', open: 'E', doorZs: [52] },
    // Center Spine (North Atrium Void at Z:-55..-22 & South Triple-Height Lobby Void at Z:+28..+55!)
    { id: 'f3_steps_c',    floor: 3, label: 'Central Steps (B)',    icon: '▤',  cx: -1,  cz: -17,  w: 18, d: 9,  color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f3_lift',       floor: 3, label: 'Lift (Elevator)',      icon: '⇅',  cx: 13,  cz: -17,  w: 9,  d: 9,  color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
    { id: 'f3_staff5',     floor: 3, label: 'Staff Room 5',         icon: '💼', cx: 0,   cz: 1,    w: 34, d: 12, color: '#dc2626', nightColor: '#521317', accent: '#f87171', type: 'office' },
    { id: 'f3_staff6',     floor: 3, label: 'Staff Room 6',         icon: '💼', cx: 0,   cz: 20,   w: 34, d: 12, color: '#db2777', nightColor: '#501334', accent: '#f472b6', type: 'office' },
    // East Wing (aligned directly above F2 East Utility Stack & classrooms)
    { id: 'f3_bc304',      floor: 3, label: 'BC 304',               icon: '🎓', cx: 37,  cz: -33,  w: 16, d: 42, color: '#92400e', nightColor: '#421d08', accent: '#d97706', type: 'classroom', open: 'W', doorZs: [-47, -20] },
    { id: 'f3_boys_wc',    floor: 3, label: 'Boys Restroom',        icon: '♂',  cx: 37,  cz: -2,   w: 16, d: 14, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'f3_water',      floor: 3, label: 'Drinking Water',       icon: '💧', cx: 37,  cz: 11,   w: 16, d: 10, color: '#94a3b8', nightColor: '#1e293b', accent: '#38bdf8', type: 'water' },
    { id: 'f3_girls_wc',   floor: 3, label: 'Girls Restroom',       icon: '♀',  cx: 37,  cz: 24,   w: 16, d: 14, color: '#e2b6c2', nightColor: '#4a2632', accent: '#f472b6', type: 'restroom_f' },
    { id: 'f3_bc305',      floor: 3, label: 'BC 305',               icon: '🎓', cx: 37,  cz: 48,   w: 16, d: 24, color: '#64748b', nightColor: '#283548', accent: '#94a3b8', type: 'classroom', open: 'W', doorZs: [41, 55] },
    // South Edge
    { id: 'f3_steps_s',    floor: 3, label: 'South Steps (C)',      icon: '▤',  cx: -26, cz: 70.5, w: 16, d: 12, color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f3_cyber_lab',  floor: 3, label: 'BC 306 Cyber Lab',     icon: '🛡', cx: 14,  cz: 70.5, w: 60, d: 13, color: '#059669', nightColor: '#063b2d', accent: '#10b981', type: 'cyber_lab', doorXs: [-4, 32] },
  ];

  const AB2_ALL_ROOMS = AB2_F1_ROOMS.concat(AB2_F2_ROOMS, AB2_F3_ROOMS);

  // =========================================================================
  // MULTI-FLOOR AB-2 DIJKSTRA GRAPH (F1 + F2 + F3 + 4 Vertical Connectors)
  // =========================================================================
  const AB2_NODES = {
    // --- FLOOR 1 ---
    c_nw: { floor: 1, xz: [-24, -60] }, c_n_med: { floor: 1, xz: [-12, -60] }, c_n_mid: { floor: 1, xz: [6, -60] }, c_n_st: { floor: 1, xz: [23, -60] }, c_ne: { floor: 1, xz: [23, -55] },
    c_w_202n: { floor: 1, xz: [-23.5, -51] }, c_w_202s: { floor: 1, xz: [-23.5, -24] }, c_w_c1: { floor: 1, xz: [-23.5, -11] }, c_w_201n: { floor: 1, xz: [-23.5, -7] },
    c_w_st1: { floor: 1, xz: [-23.5, 1] }, c_w_mid: { floor: 1, xz: [-23.5, 11] }, c_w_201s: { floor: 1, xz: [-23.5, 19] }, c_w_st2: { floor: 1, xz: [-23.5, 20] },
    c_w_lob: { floor: 1, xz: [-23.5, 42] }, c_w_201r: { floor: 1, xz: [-23.5, 52] }, c_sw: { floor: 1, xz: [-23.5, 58] },
    c_e_204n: { floor: 1, xz: [23.5, -47] }, c_e_204s: { floor: 1, xz: [23.5, -20] }, c_e_c1: { floor: 1, xz: [23.5, -11] }, c_e_wat: { floor: 1, xz: [23.5, -4] },
    c_e_st1: { floor: 1, xz: [23.5, 1] }, c_e_mid: { floor: 1, xz: [23.5, 11] }, c_e_boy: { floor: 1, xz: [23.5, 13] }, c_e_st2: { floor: 1, xz: [23.5, 20] },
    c_e_grl: { floor: 1, xz: [23.5, 32] }, c_e_lob: { floor: 1, xz: [23.5, 42] }, c_e_it: { floor: 1, xz: [23.5, 51] }, c_se: { floor: 1, xz: [23.5, 58] },
    c_mid1_w: { floor: 1, xz: [-11, -11] }, c_mid1_c: { floor: 1, xz: [-1, -11] }, c_mid1_l: { floor: 1, xz: [13, -11] }, c_mid2_c: { floor: 1, xz: [0, 11] },
    c_s_exit: { floor: 1, xz: [-38, 58] }, c_s_st: { floor: 1, xz: [-26, 58] }, c_s_labw: { floor: 1, xz: [-4, 58] }, c_s_lob: { floor: 1, xz: [0, 58] }, c_s_labe: { floor: 1, xz: [32, 58] },
    sccoops: { floor: 1, xz: [-37, -69] }, medical: { floor: 1, xz: [-12, -70] }, steps_n: { floor: 1, xz: [30, -70] }, exit_n: { floor: 1, xz: [40, -60] },
    bb202: { floor: 1, xz: [-37, -38] }, bb201: { floor: 1, xz: [-37, 6] }, bb201r: { floor: 1, xz: [-37, 45] },
    atrium: { floor: 1, xz: [2, -38] }, steps_c: { floor: 1, xz: [-1, -17] }, lift: { floor: 1, xz: [13, -17] },
    staff1: { floor: 1, xz: [0, 1] }, staff2: { floor: 1, xz: [0, 20] }, lobby: { floor: 1, xz: [0, 42] },
    bb204: { floor: 1, xz: [37, -33] }, water: { floor: 1, xz: [37, -4] }, boys_wc: { floor: 1, xz: [37, 13] }, girls_wc: { floor: 1, xz: [37, 32] }, it_support: { floor: 1, xz: [37, 51] },
    exit_s: { floor: 1, xz: [-40, 70] }, steps_s: { floor: 1, xz: [-26, 70] }, cs_lab: { floor: 1, xz: [14, 70] },

    // --- FLOOR 2 (Perimeter balcony corridors around open voids!) ---
    f2_c_nw: { floor: 2, xz: [-23.5, -60] }, f2_c_n_w: { floor: 2, xz: [-14, -60] }, f2_c_n_e: { floor: 2, xz: [10, -60] }, f2_c_n_st: { floor: 2, xz: [23.5, -60] },
    f2_c_w_302n: { floor: 2, xz: [-23.5, -51] }, f2_c_w_302s: { floor: 2, xz: [-23.5, -24] }, f2_c_w_c1: { floor: 2, xz: [-23.5, -11] },
    f2_c_w_301n: { floor: 2, xz: [-23.5, -6] }, f2_c_w_st3: { floor: 2, xz: [-23.5, 1] }, f2_c_w_mid: { floor: 2, xz: [-23.5, 11] },
    f2_c_w_st4: { floor: 2, xz: [-23.5, 20] }, f2_c_w_301s: { floor: 2, xz: [-23.5, 22] }, f2_c_sw: { floor: 2, xz: [-23.5, 58] },
    f2_c_e_304n: { floor: 2, xz: [23.5, -47] }, f2_c_e_304s: { floor: 2, xz: [23.5, -20] }, f2_c_e_c1: { floor: 2, xz: [23.5, -11] },
    f2_c_e_boy: { floor: 2, xz: [23.5, -2] }, f2_c_e_st3: { floor: 2, xz: [23.5, 1] }, f2_c_e_wat: { floor: 2, xz: [23.5, 11] },
    f2_c_e_st4: { floor: 2, xz: [23.5, 20] }, f2_c_e_grl: { floor: 2, xz: [23.5, 24] }, f2_c_e_305: { floor: 2, xz: [23.5, 44] }, f2_c_se: { floor: 2, xz: [23.5, 58] },
    f2_c_mid1_c: { floor: 2, xz: [-1, -11] }, f2_c_mid1_l: { floor: 2, xz: [13, -11] }, f2_c_mid2_c: { floor: 2, xz: [0, 11] },
    f2_c_s_st: { floor: 2, xz: [-26, 58] }, f2_c_s_lab: { floor: 2, xz: [-2, 58] },
    f2_utility: { floor: 2, xz: [-37, -69] }, f2_bb303: { floor: 2, xz: [-2, -70] }, f2_steps_n: { floor: 2, xz: [30, -70] },
    f2_bb302: { floor: 2, xz: [-37, -38] }, f2_bb301: { floor: 2, xz: [-37, 8] },
    f2_steps_c: { floor: 2, xz: [-1, -17] }, f2_lift: { floor: 2, xz: [13, -17] },
    f2_staff3: { floor: 2, xz: [0, 1] }, f2_staff4: { floor: 2, xz: [0, 20] },
    f2_bb304: { floor: 2, xz: [37, -33] }, f2_boys_wc: { floor: 2, xz: [37, -2] }, f2_water: { floor: 2, xz: [37, 11] }, f2_girls_wc: { floor: 2, xz: [37, 24] }, f2_bb305: { floor: 2, xz: [37, 48] },
    f2_steps_s: { floor: 2, xz: [-26, 70] }, f2_cs_lab: { floor: 2, xz: [14, 70] },

    // --- FLOOR 3 (Perimeter balcony corridors around triple-height open voids!) ---
    f3_c_nw: { floor: 3, xz: [-23.5, -60] }, f3_c_n_w: { floor: 3, xz: [-14, -60] }, f3_c_n_e: { floor: 3, xz: [10, -60] }, f3_c_n_st: { floor: 3, xz: [23.5, -60] },
    f3_c_w_302n: { floor: 3, xz: [-23.5, -51] }, f3_c_w_302s: { floor: 3, xz: [-23.5, -24] }, f3_c_w_c1: { floor: 3, xz: [-23.5, -11] },
    f3_c_w_301n: { floor: 3, xz: [-23.5, -7] }, f3_c_w_st5: { floor: 3, xz: [-23.5, 1] }, f3_c_w_mid: { floor: 3, xz: [-23.5, 11] },
    f3_c_w_301s: { floor: 3, xz: [-23.5, 19] }, f3_c_w_st6: { floor: 3, xz: [-23.5, 20] }, f3_c_w_301r: { floor: 3, xz: [-23.5, 52] }, f3_c_sw: { floor: 3, xz: [-23.5, 58] },
    f3_c_e_304n: { floor: 3, xz: [23.5, -47] }, f3_c_e_304s: { floor: 3, xz: [23.5, -20] }, f3_c_e_c1: { floor: 3, xz: [23.5, -11] },
    f3_c_e_boy: { floor: 3, xz: [23.5, -2] }, f3_c_e_st5: { floor: 3, xz: [23.5, 1] }, f3_c_e_wat: { floor: 3, xz: [23.5, 11] },
    f3_c_e_st6: { floor: 3, xz: [23.5, 20] }, f3_c_e_grl: { floor: 3, xz: [23.5, 24] },
    f3_c_e_305n: { floor: 3, xz: [23.5, 41] }, f3_c_e_305s: { floor: 3, xz: [23.5, 55] }, f3_c_se: { floor: 3, xz: [23.5, 58] },
    f3_c_mid1_c: { floor: 3, xz: [-1, -11] }, f3_c_mid1_l: { floor: 3, xz: [13, -11] }, f3_c_mid2_c: { floor: 3, xz: [0, 11] },
    f3_c_s_st: { floor: 3, xz: [-26, 58] }, f3_c_s_labw: { floor: 3, xz: [-4, 58] }, f3_c_s_labe: { floor: 3, xz: [32, 58] },
    f3_study_nook: { floor: 3, xz: [-37, -69] }, f3_bc303: { floor: 3, xz: [-2, -70] }, f3_steps_n: { floor: 3, xz: [30, -70] },
    f3_bc302: { floor: 3, xz: [-37, -38] }, f3_bc301: { floor: 3, xz: [-37, 6] }, f3_bc301r: { floor: 3, xz: [-37, 45] },
    f3_steps_c: { floor: 3, xz: [-1, -17] }, f3_lift: { floor: 3, xz: [13, -17] },
    f3_staff5: { floor: 3, xz: [0, 1] }, f3_staff6: { floor: 3, xz: [0, 20] },
    f3_bc304: { floor: 3, xz: [37, -33] }, f3_boys_wc: { floor: 3, xz: [37, -2] }, f3_water: { floor: 3, xz: [37, 11] }, f3_girls_wc: { floor: 3, xz: [37, 24] }, f3_bc305: { floor: 3, xz: [37, 48] },
    f3_steps_s: { floor: 3, xz: [-26, 70] }, f3_cyber_lab: { floor: 3, xz: [14, 70] },
  };

  // [a, b, isStairs?]
  const AB2_EDGES = [
    // Floor 1 corridors
    ['c_nw','c_n_med'],['c_n_med','c_n_mid'],['c_n_mid','c_n_st'],['c_n_st','c_ne'],['c_nw','c_w_202n'],['c_ne','c_e_204n'],
    ['c_w_202n','c_w_202s'],['c_w_202s','c_w_c1'],['c_w_c1','c_w_201n'],['c_w_201n','c_w_st1'],['c_w_st1','c_w_mid'],
    ['c_w_mid','c_w_201s'],['c_w_201s','c_w_st2'],['c_w_st2','c_w_lob'],['c_w_lob','c_w_201r'],['c_w_201r','c_sw'],
    ['c_e_204n','c_e_204s'],['c_e_204s','c_e_c1'],['c_e_c1','c_e_wat'],['c_e_wat','c_e_st1'],['c_e_st1','c_e_mid'],
    ['c_e_mid','c_e_boy'],['c_e_boy','c_e_st2'],['c_e_st2','c_e_grl'],['c_e_grl','c_e_lob'],['c_e_lob','c_e_it'],['c_e_it','c_se'],
    ['c_w_c1','c_mid1_w'],['c_mid1_w','c_mid1_c'],['c_mid1_c','c_mid1_l'],['c_mid1_l','c_e_c1'],
    ['c_w_mid','c_mid2_c'],['c_mid2_c','c_e_mid'],
    ['c_s_exit','c_s_st'],['c_s_st','c_sw'],['c_sw','c_s_labw'],['c_s_labw','c_s_lob'],['c_s_lob','c_s_labe'],['c_s_labe','c_se'],
    // Floor 1 rooms
    ['sccoops','c_nw'],['medical','c_n_med'],['steps_n','c_n_st'],['exit_n','c_n_st'],['exit_n','c_ne'],
    ['bb202','c_w_202n'],['bb202','c_w_202s'],['bb201','c_w_201n'],['bb201','c_w_201s'],['bb201r','c_w_201r'],
    ['atrium','c_mid1_w'],['steps_c','c_mid1_c'],['lift','c_mid1_l'],
    ['staff1','c_w_st1'],['staff1','c_e_st1'],['staff2','c_w_st2'],['staff2','c_e_st2'],
    ['lobby','c_w_lob'],['lobby','c_e_lob'],['lobby','c_s_lob'],
    ['bb204','c_e_204n'],['bb204','c_e_204s'],['water','c_e_wat'],['boys_wc','c_e_boy'],['girls_wc','c_e_grl'],['it_support','c_e_it'],
    ['exit_s','c_s_exit'],['steps_s','c_s_st'],['cs_lab','c_s_labw'],['cs_lab','c_s_labe'],

    // === 4 VERTICAL CONNECTORS (F1 <-> F2) ===
    ['steps_n', 'f2_steps_n', true],   // Staircase A (stairs)
    ['steps_c', 'f2_steps_c', true],   // Staircase B (stairs)
    ['steps_s', 'f2_steps_s', true],   // Staircase C (stairs)
    ['lift',    'f2_lift',    false],  // Lift / Elevator (accessible!)

    // Floor 2 perimeter balcony corridors (around open North & South voids!)
    ['f2_c_nw','f2_c_n_w'],['f2_c_n_w','f2_c_n_e'],['f2_c_n_e','f2_c_n_st'],
    ['f2_c_nw','f2_c_w_302n'],['f2_c_w_302n','f2_c_w_302s'],['f2_c_w_302s','f2_c_w_c1'],['f2_c_w_c1','f2_c_w_301n'],
    ['f2_c_w_301n','f2_c_w_st3'],['f2_c_w_st3','f2_c_w_mid'],['f2_c_w_mid','f2_c_w_st4'],['f2_c_w_st4','f2_c_w_301s'],['f2_c_w_301s','f2_c_sw'],
    ['f2_c_n_st','f2_c_e_304n'],['f2_c_e_304n','f2_c_e_304s'],['f2_c_e_304s','f2_c_e_c1'],['f2_c_e_c1','f2_c_e_boy'],
    ['f2_c_e_boy','f2_c_e_st3'],['f2_c_e_st3','f2_c_e_wat'],['f2_c_e_wat','f2_c_e_st4'],['f2_c_e_st4','f2_c_e_grl'],
    ['f2_c_e_grl','f2_c_e_305'],['f2_c_e_305','f2_c_se'],
    ['f2_c_w_c1','f2_c_mid1_c'],['f2_c_mid1_c','f2_c_mid1_l'],['f2_c_mid1_l','f2_c_e_c1'],
    ['f2_c_w_mid','f2_c_mid2_c'],['f2_c_mid2_c','f2_c_e_wat'],
    ['f2_c_s_st','f2_c_sw'],['f2_c_sw','f2_c_s_lab'],['f2_c_s_lab','f2_c_se'],
    // Floor 2 rooms
    ['f2_utility','f2_c_nw'],['f2_bb303','f2_c_n_w'],['f2_bb303','f2_c_n_e'],['f2_steps_n','f2_c_n_st'],
    ['f2_bb302','f2_c_w_302n'],['f2_bb302','f2_c_w_302s'],['f2_bb301','f2_c_w_301n'],['f2_bb301','f2_c_w_301s'],
    ['f2_steps_c','f2_c_mid1_c'],['f2_lift','f2_c_mid1_l'],
    ['f2_staff3','f2_c_w_st3'],['f2_staff3','f2_c_e_st3'],['f2_staff4','f2_c_w_st4'],['f2_staff4','f2_c_e_st4'],
    ['f2_bb304','f2_c_e_304n'],['f2_bb304','f2_c_e_304s'],['f2_boys_wc','f2_c_e_boy'],['f2_water','f2_c_e_wat'],
    ['f2_girls_wc','f2_c_e_grl'],['f2_bb305','f2_c_e_305'],['f2_steps_s','f2_c_s_st'],['f2_cs_lab','f2_c_s_lab'],

    // === 4 VERTICAL CONNECTORS (F2 <-> F3) ===
    ['f2_steps_n', 'f3_steps_n', true],   // Staircase A (stairs)
    ['f2_steps_c', 'f3_steps_c', true],   // Staircase B (stairs)
    ['f2_steps_s', 'f3_steps_s', true],   // Staircase C (stairs)
    ['f2_lift',    'f3_lift',    false],  // Lift / Elevator (accessible!)

    // Floor 3 perimeter balcony corridors (around triple-height open North & South voids!)
    ['f3_c_nw','f3_c_n_w'],['f3_c_n_w','f3_c_n_e'],['f3_c_n_e','f3_c_n_st'],
    ['f3_c_nw','f3_c_w_302n'],['f3_c_w_302n','f3_c_w_302s'],['f3_c_w_302s','f3_c_w_c1'],['f3_c_w_c1','f3_c_w_301n'],
    ['f3_c_w_301n','f3_c_w_st5'],['f3_c_w_st5','f3_c_w_mid'],['f3_c_w_mid','f3_c_w_301s'],['f3_c_w_301s','f3_c_w_st6'],
    ['f3_c_w_st6','f3_c_w_301r'],['f3_c_w_301r','f3_c_sw'],
    ['f3_c_n_st','f3_c_e_304n'],['f3_c_e_304n','f3_c_e_304s'],['f3_c_e_304s','f3_c_e_c1'],['f3_c_e_c1','f3_c_e_boy'],
    ['f3_c_e_boy','f3_c_e_st5'],['f3_c_e_st5','f3_c_e_wat'],['f3_c_e_wat','f3_c_e_st6'],['f3_c_e_st6','f3_c_e_grl'],
    ['f3_c_e_grl','f3_c_e_305n'],['f3_c_e_305n','f3_c_e_305s'],['f3_c_e_305s','f3_c_se'],
    ['f3_c_w_c1','f3_c_mid1_c'],['f3_c_mid1_c','f3_c_mid1_l'],['f3_c_mid1_l','f3_c_e_c1'],
    ['f3_c_w_mid','f3_c_mid2_c'],['f3_c_mid2_c','f3_c_e_wat'],
    ['f3_c_s_st','f3_c_sw'],['f3_c_sw','f3_c_s_labw'],['f3_c_s_labw','f3_c_se'],['f3_c_se','f3_c_s_labe'],
    // Floor 3 rooms
    ['f3_study_nook','f3_c_nw'],['f3_bc303','f3_c_n_w'],['f3_bc303','f3_c_n_e'],['f3_steps_n','f3_c_n_st'],
    ['f3_bc302','f3_c_w_302n'],['f3_bc302','f3_c_w_302s'],['f3_bc301','f3_c_w_301n'],['f3_bc301','f3_c_w_301s'],['f3_bc301r','f3_c_w_301r'],
    ['f3_steps_c','f3_c_mid1_c'],['f3_lift','f3_c_mid1_l'],
    ['f3_staff5','f3_c_w_st5'],['f3_staff5','f3_c_e_st5'],['f3_staff6','f3_c_w_st6'],['f3_staff6','f3_c_e_st6'],
    ['f3_bc304','f3_c_e_304n'],['f3_bc304','f3_c_e_304s'],['f3_boys_wc','f3_c_e_boy'],['f3_water','f3_c_e_wat'],
    ['f3_girls_wc','f3_c_e_grl'],['f3_bc305','f3_c_e_305n'],['f3_bc305','f3_c_e_305s'],
    ['f3_steps_s','f3_c_s_st'],['f3_cyber_lab','f3_c_s_labw'],['f3_cyber_lab','f3_c_s_labe'],
  ];

  // Build weighted adjacency graph (vertical edge weight = 18m)
  const AB2_ADJ = new Map();
  Object.keys(AB2_NODES).forEach((id) => AB2_ADJ.set(id, []));
  AB2_EDGES.forEach(([a, b, isStairs]) => {
    const na = AB2_NODES[a];
    const nb = AB2_NODES[b];
    const dy = na.floor === nb.floor ? 0 : 18;
    const w = Math.hypot(na.xz[0] - nb.xz[0], dy, na.xz[1] - nb.xz[1]);
    AB2_ADJ.get(a).push({ id: b, w, isStairs: Boolean(isStairs) });
    AB2_ADJ.get(b).push({ id: a, w, isStairs: Boolean(isStairs) });
  });

  const AB2_NAMES = {};
  AB2_ALL_ROOMS.forEach((r) => { AB2_NAMES[r.id] = `F${r.floor} ${r.label}`; });

  function getAB2FloorGap() {
    return ab2FloorView === 'exploded' ? AB2_EXPLODED_GAP : AB2_STACK_GAP;
  }

  function getAB2FloorY(floorNum) {
    return (floorNum - 1) * getAB2FloorGap();
  }

  function getAB2Floor2Y() {
    return getAB2FloorY(2);
  }

  function getAB2NodePos(id) {
    const n = AB2_NODES[id];
    const fy = getAB2FloorY(n.floor);
    return new THREE.Vector3(n.xz[0], fy + 1.5, n.xz[1]);
  }

  function getConnectorName(id) {
    if (id.includes('lift')) return 'Lift (Elevator)';
    if (id.includes('steps_n')) return 'North Steps (A)';
    if (id.includes('steps_c')) return 'Central Steps (B)';
    return 'South Steps (C)';
  }

  function findAB2Path(startId, endId, liftOnly = false) {
    if (!AB2_NODES[startId] || !AB2_NODES[endId]) return null;
    if (startId === endId) return { path: [startId], distance: 0, crossFloor: false, connector: null, transitions: [] };

    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    const pq = [{ id: startId, d: 0 }];
    Object.keys(AB2_NODES).forEach((id) => dist.set(id, Infinity));
    dist.set(startId, 0);

    while (pq.length > 0) {
      pq.sort((a, b) => a.d - b.d);
      const { id: curr } = pq.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (curr === endId) break;
      for (const edge of (AB2_ADJ.get(curr) || [])) {
        if (liftOnly && edge.isStairs) continue;
        if (visited.has(edge.id)) continue;
        const cand = dist.get(curr) + edge.w;
        if (cand < dist.get(edge.id)) {
          dist.set(edge.id, cand);
          prev.set(edge.id, curr);
          pq.push({ id: edge.id, d: cand });
        }
      }
    }

    if (dist.get(endId) === Infinity) return null;
    const path = [];
    let c = endId;
    while (c) { path.unshift(c); c = prev.get(c); }

    const floorSet = new Set(path.map((i) => AB2_NODES[i].floor));
    const crossFloor = floorSet.size > 1;
    const transitions = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const fa = AB2_NODES[a].floor, fb = AB2_NODES[b].floor;
      if (fa !== fb) {
        transitions.push({ fromFloor: fa, toFloor: fb, connector: getConnectorName(a) });
      }
    }
    const connector = transitions.length ? transitions[0].connector : null;
    return { path, distance: dist.get(endId), crossFloor, connector, transitions };
  }

  function buildAB2Directions(res) {
    const p = res.path;
    if (p.length < 2) return ['You are already at your destination.'];
    const out = [`Start at ${AB2_NAMES[p[0]] || p[0]}.`];
    const startF = AB2_NODES[p[0]].floor;
    const endF = AB2_NODES[p[p.length - 1]].floor;
    const trans = res.transitions || [];

    if (res.crossFloor && trans.length) {
      // Group consecutive transitions using the same vertical shaft (e.g. F1 -> F2 -> F3 via Lift)
      const grouped = [];
      trans.forEach((tr) => {
        const last = grouped[grouped.length - 1];
        if (last && last.connector === tr.connector && last.toFloor === tr.fromFloor) {
          last.toFloor = tr.toFloor;
        } else {
          grouped.push({ ...tr });
        }
      });

      out.push(`Walk along the Floor ${startF} ${startF > 1 ? 'balcony ' : ''}corridor to ${grouped[0].connector}.`);
      grouped.forEach((g, idx) => {
        const dir = g.toFloor > g.fromFloor ? 'up' : 'down';
        out.push(`Take ${g.connector} ${dir} from Floor ${g.fromFloor} to Floor ${g.toFloor}.`);
        if (idx < grouped.length - 1) {
          out.push(`Walk across Floor ${g.toFloor} to ${grouped[idx + 1].connector}.`);
        }
      });
      out.push(`Follow the Floor ${endF} ${endF > 1 ? 'balcony ' : ''}corridor.`);
    } else {
      out.push(`Walk along the Floor ${startF} ${startF > 1 ? 'balcony ' : ''}corridor following the glowing path.`);
    }
    out.push(`Arrive at ${AB2_NAMES[p[p.length - 1]] || p[p.length - 1]}.`);
    return out;
  }

  // =========================================================================
  // HELPERS: SPRITES, TERRAZZO, INSTANCED MESHES
  // =========================================================================
  function createIconPillSprite(text, icon, accentHex, w = 18, h = 4.0, bg = 'rgba(15, 23, 42, 0.92)') {
    const canvas = document.createElement('canvas');
    canvas.width = 430; canvas.height = 88;
    const ctx = canvas.getContext('2d');
    const full = icon ? `${icon} ${text}` : text;
    ctx.font = 'bold 27px system-ui, -apple-system, "Segoe UI Emoji", sans-serif';
    const pillW = Math.max(150, Math.min(canvas.width - 20, ctx.measureText(full).width + 46));
    const px = (canvas.width - pillW) / 2;

    ctx.fillStyle = bg; ctx.strokeStyle = accentHex || '#22d3ee'; ctx.lineWidth = 4;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(px + r, 10); ctx.lineTo(px + pillW - r, 10); ctx.quadraticCurveTo(px + pillW, 10, px + pillW, 10 + r);
    ctx.lineTo(px + pillW, 78 - r); ctx.quadraticCurveTo(px + pillW, 78, px + pillW - r, 78);
    ctx.lineTo(px + r, 78); ctx.quadraticCurveTo(px, 78, px, 78 - r);
    ctx.lineTo(px, 10 + r); ctx.quadraticCurveTo(px, 10, px + r, 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(full, canvas.width / 2, 45);

    const tex = new THREE.CanvasTexture(canvas); tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
    sp.scale.set(w, h, 1); sp.renderOrder = 30;
    return sp;
  }

  function createTerrazzoTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece8e0'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(148,163,184,0.22)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    const flecks = ['#cbd5e1', '#d6cfc2', '#94a3b8', '#f8fafc'];
    for (let i = 0; i < 140; i++) { ctx.fillStyle = flecks[i % 4]; ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2.5, 2.5); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 6); tex.anisotropy = 4;
    return tex;
  }

  function addInstanced(parent, geo, mat, list) {
    if (!list.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach((e, i) => {
      m4.compose(
        new THREE.Vector3(e.x, e.y, e.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.ry || 0, 0)),
        new THREE.Vector3(e.sx || 1, e.sy || 1, e.sz || 1)
      );
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // =========================================================================
  // BUILD AB-2 FLOOR (Reusable builder for Floor 1 solid & Floors 2/3 WITH TRIPLE-HEIGHT OPEN VOIDS!)
  // =========================================================================
  function buildAB2Floor(floorNum, rooms, shared) {
    const g = new THREE.Group();
    const accent = floorNum === 1 ? '#22d3ee' : (floorNum === 2 ? '#c084fc' : '#34d399');
    const wallCapMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const darkFeatureMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.4 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65, metalness: 0.2 });

    const addSlabRect = (cx, cz, w, d) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), slabMat);
      s.position.set(cx, -0.7, cz); s.receiveShadow = true; g.add(s);
      const cf = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), shared.corridorMat);
      cf.rotation.x = -Math.PI / 2; cf.position.set(cx, 0.08, cz); cf.receiveShadow = true; g.add(cf);
      const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.1, 1.45, d + 0.1)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: floorNum === 1 ? 0.9 : 0.78 }));
      rim.position.set(cx, -0.7, cz); g.add(rim);
    };

    if (floorNum === 1) {
      // Solid slab for 1st Floor
      addSlabRect(0, 0, AB2_W + 2, AB2_D + 2);
    } else {
      // === TRUE OPEN TRIPLE-HEIGHT VOIDS ON 2ND & 3RD FLOORS ===
      // Build ONLY perimeter strips + central Staff/Lift slab — NO slab over North Atrium OR South Lobby!
      addSlabRect(0, -66.5, AB2_W + 2, 23);     // North slab strip
      addSlabRect(-32, 4, 30, 118);             // West balcony corridor + classrooms
      addSlabRect(32, 4, 30, 118);              // East balcony corridor + classrooms
      addSlabRect(0, 66.5, AB2_W + 2, 23);      // South slab strip
      addSlabRect(0, 3, 34, 50);                // Central spine ONLY under Steps B, Lift & Staff Rooms
      // Note: X=[-17..+17], Z=[-55..-22] (North Atrium Void) is 100% OPEN across F2 & F3!
      // Note: X=[-17..+17], Z=[+28..+55] (South Lobby Void) is 100% OPEN across F2 & F3!
    }

    const addWall = (px, pz, sx, sz, h = AB2_WALL_H, mat = shared.wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat);
      m.position.set(px, h / 2, pz); g.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.28, sz + 0.08), wallCapMat);
      cap.position.set(px, h + 0.12, pz); g.add(cap);
    };

    const addGlassRailing = (px, pz, sx, sz, h = 2.8) => {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), shared.glassMat);
      gp.position.set(px, h / 2, pz); g.add(gp);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.12, 0.22, sz + 0.12), shared.steelMat);
      rail.position.set(px, h + 0.05, pz); g.add(rail);
    };

    // Tempered glass balcony railings around BOTH open triple-height voids on Floors 2 & 3!
    if (floorNum === 2 || floorNum === 3) {
      // North Atrium Void (X:-17..17, Z:-55..-22)
      addGlassRailing(0, -55, 34, 0.35, 3.0);
      addGlassRailing(0, -22, 34, 0.35, 3.0);
      addGlassRailing(-17, -38.5, 0.35, 33, 3.0);
      addGlassRailing(17, -38.5, 0.35, 33, 3.0);

      // South Triple-Height Lobby Void (X:-17..17, Z:28..55)
      addGlassRailing(0, 28, 34, 0.35, 3.0);
      addGlassRailing(0, 55, 34, 0.35, 3.0);
      addGlassRailing(-17, 41.5, 0.35, 27, 3.0);
      addGlassRailing(17, 41.5, 0.35, 27, 3.0);

      const voidTag = createIconPillSprite(
        floorNum === 2 ? 'OPEN TO LOBBY BELOW' : 'TRIPLE-HEIGHT VOID • LOBBY',
        '↓',
        floorNum === 2 ? '#22d3ee' : '#34d399',
        floorNum === 2 ? 24 : 27,
        4.0,
        floorNum === 2 ? 'rgba(8, 51, 68, 0.78)' : 'rgba(6, 78, 59, 0.82)'
      );
      voidTag.position.set(0, 1.8, 41.5);
      g.add(voidTag);
      ab2VoidTags.set(floorNum, voidTag);
    }

    // Perimeter low exterior cutaway walls
    addWall(-1, -AB2_D / 2, AB2_W - 2, 0.8);
    addWall(floorNum === 1 ? 8 : 0, AB2_D / 2, floorNum === 1 ? AB2_W - 16 : AB2_W, 0.8);
    addWall(-AB2_W / 2, floorNum === 1 ? -6 : 0, 0.8, floorNum === 1 ? AB2_D - 12 : AB2_D);
    addWall(AB2_W / 2, floorNum === 1 ? 10 : 0, 0.8, floorNum === 1 ? AB2_D - 20 : AB2_D);

    // Dark architectural feature wall on West of Floor 1 Open Atrium
    if (floorNum === 1) addWall(-14.6, -39, 5.8, 34, AB2_WALL_H + 0.5, darkFeatureMat);

    // Instanced prop collectors for this floor
    const desks = [], chairs = [], monitors = [], cyberMonitors = [], cyberRacks = [], cyberLeds = [], pots = [], leaves = [], sofas = [], coolers = [];

    rooms.forEach((r) => {
      const mat = new THREE.MeshStandardMaterial({
        color: isNightMode ? r.nightColor : r.color,
        roughness: r.type === 'lobby' || r.type === 'atrium' ? 0.5 : (r.type === 'cyber_lab' ? 0.55 : 0.7),
        metalness: r.type === 'cyber_lab' ? 0.18 : 0.08,
      });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(r.cx, r.type === 'lobby' ? 0.14 : 0.16, r.cz);
      tile.userData = { room: r, dayColor: r.color, nightColor: r.nightColor, baseMat: mat };
      g.add(tile);
      ab2RoomMeshes.push(tile);

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w, 0.08, r.d)),
        new THREE.LineBasicMaterial({ color: r.accent, transparent: true, opacity: r.type === 'cyber_lab' ? 0.85 : 0.5 })
      );
      border.position.set(r.cx, 0.2, r.cz);
      g.add(border);

      const hw = r.w / 2, hd = r.d / 2, t = 0.7;

      if (r.type === 'classroom') {
        addWall(r.cx, r.cz - hd, r.w, t);
        addWall(r.cx, r.cz + hd, r.w, t);
        const wallX = r.open === 'E' ? r.cx + hw : r.cx - hw;
        const doors = (r.doorZs || []).slice().sort((a, b) => a - b);
        let cur = r.cz - hd;
        doors.forEach((dz) => {
          if (dz - 2.6 > cur) addGlassRailing(wallX, (cur + dz - 2.6) / 2, 0.4, dz - 2.6 - cur, 4.4);
          cur = dz + 2.6;
        });
        if (r.cz + hd > cur) addGlassRailing(wallX, (cur + r.cz + hd) / 2, 0.4, r.cz + hd - cur, 4.4);
        const board = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.0, 0.25), whiteMat);
        board.position.set(r.cx, 2.9, r.cz - hd + 0.7); g.add(board);
        const rows = r.d > 38 ? 5 : r.d > 26 ? 4 : 3;
        for (let i = 0; i < rows; i++) {
          const rz = r.cz - hd + 8.5 + i * 6.0;
          [-3.2, 3.2].forEach((dx) => {
            desks.push({ x: r.cx + dx, y: 0.9, z: rz, sx: 4.1, sy: 0.35, sz: 1.7 });
            chairs.push({ x: r.cx + dx, y: 0.65, z: rz + 1.45, sx: 2.2, sy: 1.0, sz: 0.85 });
          });
        }
      } else if (r.type === 'classroom_h') {
        addWall(r.cx - hw, r.cz, t, r.d); addWall(r.cx + hw, r.cz, t, r.d);
        if (Array.isArray(r.doorXs) && r.doorXs.length) {
          const doors = r.doorXs.slice().sort((a, b) => a - b);
          let cur = r.cx - hw;
          doors.forEach((dx) => {
            if (dx - 2.6 > cur) addGlassRailing((cur + dx - 2.6) / 2, r.cz + hd, dx - 2.6 - cur, 0.4, 4.3);
            cur = dx + 2.6;
          });
          if (r.cx + hw > cur) addGlassRailing((cur + r.cx + hw) / 2, r.cz + hd, r.cx + hw - cur, 0.4, 4.3);
          const board = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.1, 0.25), whiteMat);
          board.position.set(r.cx, 3.0, r.cz - hd + 0.7); g.add(board);
        }
        [-18, -6, 6, 18].forEach((dx) => {
          desks.push({ x: r.cx + dx, y: 0.9, z: r.cz - 1.5, sx: 6.5, sy: 0.35, sz: 1.8 });
          chairs.push({ x: r.cx + dx, y: 0.65, z: r.cz + 0.6, sx: 3.5, sy: 1.0, sz: 0.85 });
        });
      } else if (r.type === 'lab' || r.type === 'lab_f2') {
        addGlassRailing(r.cx - 12, r.cz - hd, 30, 0.45, 4.2);
        addGlassRailing(r.cx + 18, r.cz - hd, 20, 0.45, 4.2);
        [-19, -5, 9, 22].forEach((dx) => {
          [-2.8, 2.2].forEach((dz) => {
            desks.push({ x: r.cx + dx, y: 0.9, z: r.cz + dz, sx: 9.0, sy: 0.35, sz: 2.0 });
            [-3, 0, 3].forEach((mx) => {
              monitors.push({ x: r.cx + dx + mx, y: 1.65, z: r.cz + dz - 0.35, sx: 1.35, sy: 0.95, sz: 0.16 });
              chairs.push({ x: r.cx + dx + mx, y: 0.6, z: r.cz + dz + 1.5, sx: 0.85, sy: 1.0, sz: 0.85 });
            });
          });
        });
      } else if (r.type === 'cyber_lab') {
        // Flagship BC 306 — Cyber Lab with 2 north doorways, dual-monitor workstations & server racks!
        const doors = (r.doorXs || [-4, 32]).slice().sort((a, b) => a - b);
        let cur = r.cx - hw;
        doors.forEach((dx) => {
          if (dx - 2.6 > cur) addGlassRailing((cur + dx - 2.6) / 2, r.cz - hd, dx - 2.6 - cur, 0.45, 4.3);
          cur = dx + 2.6;
        });
        if (r.cx + hw > cur) addGlassRailing((cur + r.cx + hw) / 2, r.cz - hd, r.cx + hw - cur, 0.45, 4.3);
        // Dark security SOC wall display on south edge
        const socWall = new THREE.Mesh(new THREE.BoxGeometry(16, 2.8, 0.35), darkFeatureMat);
        socWall.position.set(r.cx - 4, 2.7, r.cz + hd - 0.75); g.add(socWall);
        const socScreen = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 2.0), shared.cyberMonitorMat);
        socScreen.rotation.y = Math.PI;
        socScreen.position.set(r.cx - 4, 2.8, r.cz + hd - 0.98); g.add(socScreen);
        // Dual-monitor cybersecurity workstations (4 pods x 2 rows)
        [-21, -9, 3, 15].forEach((dx) => {
          [-2.8, 2.2].forEach((dz) => {
            desks.push({ x: r.cx + dx, y: 0.9, z: r.cz + dz, sx: 9.2, sy: 0.38, sz: 2.0 });
            [-2.8, 2.8].forEach((mx) => {
              // Dual angled screens per station
              cyberMonitors.push({ x: r.cx + dx + mx - 0.65, y: 1.65, z: r.cz + dz - 0.35, ry: 0.18, sx: 1.15, sy: 0.85, sz: 0.14 });
              cyberMonitors.push({ x: r.cx + dx + mx + 0.65, y: 1.65, z: r.cz + dz - 0.35, ry: -0.18, sx: 1.15, sy: 0.85, sz: 0.14 });
              chairs.push({ x: r.cx + dx + mx, y: 0.6, z: r.cz + dz + 1.45, sx: 0.9, sy: 1.05, sz: 0.9 });
            });
          });
        });
        // Server rack bank on east end of Cyber Lab with glowing cyan/emerald LED strips
        [24.5, 27.6].forEach((rx) => {
          [-2.8, 0.2, 3.2].forEach((rz) => {
            cyberRacks.push({ x: r.cx + rx, y: 2.3, z: r.cz + rz, sx: 2.0, sy: 4.4, sz: 2.2 });
            cyberLeds.push({ x: r.cx + rx - 1.02, y: 3.1, z: r.cz + rz, sx: 0.08, sy: 2.4, sz: 0.35 });
          });
        });
      } else if (r.type === 'study_nook') {
        addWall(r.cx + hw, r.cz, t, r.d * 0.55);
        [-2.5, 2.8].forEach((tx) => {
          desks.push({ x: r.cx + tx, y: 0.9, z: r.cz - 2.6, sx: 3.6, sy: 0.32, sz: 2.2 });
          chairs.push({ x: r.cx + tx, y: 0.6, z: r.cz - 0.8, sx: 1.4, sy: 0.95, sz: 0.9 });
        });
        sofas.push({ x: r.cx - 3.6, y: 0.72, z: r.cz + 3.0, sx: 5.0, sy: 1.1, sz: 2.0 });
        coolers.push({ x: r.cx + 4.8, y: 1.85, z: r.cz + 2.8, sx: 2.0, sy: 3.5, sz: 3.2 });
      } else if (r.type === 'atrium') {
        addGlassRailing(r.cx, r.cz - hd, r.w, 0.35, 2.4); addGlassRailing(r.cx, r.cz + hd, r.w, 0.35, 2.4);
        addGlassRailing(r.cx + hw, r.cz, 0.35, r.d, 2.4); addGlassRailing(r.cx - hw, r.cz, 0.35, r.d, 2.4);
        [[-10, -12], [10, -12], [-10, 12], [10, 12]].forEach(([px, pz]) => {
          pots.push({ x: r.cx + px, y: 1.1, z: r.cz + pz, sx: 2.2, sy: 2.0, sz: 2.2 });
          leaves.push({ x: r.cx + px, y: 3.1, z: r.cz + pz, sx: 2.4, sy: 2.8, sz: 2.4 });
        });
      } else if (r.type === 'cafe') {
        const counter = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.2, 2.2), shared.cafeGlowMat);
        counter.position.set(r.cx - 2, 1.1, r.cz - 3.6); g.add(counter);
        coolers.push({ x: r.cx + 4.8, y: 1.6, z: r.cz - 3.8, sx: 2.6, sy: 3.0, sz: 2.0 });
        [-3.5, 2.5].forEach((tx) => { desks.push({ x: r.cx + tx, y: 0.9, z: r.cz + 2.8, sx: 2.3, sy: 0.25, sz: 2.3 }); });
      } else if (r.type === 'medical') {
        addWall(r.cx - 20, r.cz + hd, 10, t); addWall(r.cx + 7, r.cz + hd, 34, t);
        desks.push({ x: r.cx - 10, y: 1.0, z: r.cz - 1.5, sx: 7.0, sy: 1.6, sz: 2.2 });
        const bed = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.1, 3.0), whiteMat);
        bed.position.set(r.cx + 12, 0.7, r.cz - 1.2); g.add(bed);
      } else if (r.type === 'office') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        [-10, 0, 10].forEach((dx) => {
          desks.push({ x: r.cx + dx, y: 0.95, z: r.cz, sx: 5.5, sy: 0.4, sz: 2.5 });
          chairs.push({ x: r.cx + dx, y: 0.7, z: r.cz + 2.0, sx: 1.0, sy: 1.2, sz: 1.0 });
        });
      } else if (r.type === 'lobby') {
        [[-8, -5], [8, -5], [-8, 5], [8, 5]].forEach(([sx, sz]) => {
          sofas.push({ x: r.cx + sx, y: 0.75, z: r.cz + sz, sx: 5.8, sy: 1.2, sz: 2.2 });
        });
        desks.push({ x: r.cx, y: 0.65, z: r.cz - 5, sx: 4.0, sy: 0.4, sz: 2.4 });
        desks.push({ x: r.cx, y: 0.65, z: r.cz + 5, sx: 4.0, sy: 0.4, sz: 2.4 });
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.0, 0.7), darkFeatureMat);
        kiosk.position.set(r.cx, 2.0, r.cz);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.5), shared.kioskGlowMat);
        scr.position.set(r.cx, 2.4, r.cz + 0.4); g.add(kiosk, scr);
        [[-14, -9], [14, -9], [-14, 9], [14, 9]].forEach(([px, pz]) => {
          pots.push({ x: r.cx + px, y: 0.9, z: r.cz + pz, sx: 1.8, sy: 1.6, sz: 1.8 });
          leaves.push({ x: r.cx + px, y: 2.6, z: r.cz + pz, sx: 2.0, sy: 2.3, sz: 2.0 });
        });
      } else if (r.type === 'water') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        [-2.8, 0, 2.8].forEach((dz) => { coolers.push({ x: r.cx + 4.8, y: 1.4, z: r.cz + dz, sx: 1.8, sy: 2.6, sz: 1.8 }); });
      } else if (r.type === 'restroom_m' || r.type === 'restroom_f') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        [-3.5, 0, 3.5].forEach((dz) => addWall(r.cx + 3.0, r.cz + dz, 5.0, 0.3, 3.2));
      } else if (r.type === 'it' || r.type === 'utility') {
        addWall(r.cx, r.cz - hd, r.w, t);
        coolers.push({ x: r.cx + 4.2, y: 2.0, z: r.cz - 3.5, sx: 2.4, sy: 3.8, sz: 2.2 });
        coolers.push({ x: r.cx + 4.2, y: 2.0, z: r.cz + 1.5, sx: 2.4, sy: 3.8, sz: 2.2 });
      } else if (r.type === 'lift') {
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w - 0.5, 5.2, r.d - 0.5)), new THREE.LineBasicMaterial({ color: '#38bdf8' }));
        frame.position.set(r.cx, 2.6, r.cz); g.add(frame);
      }

      const lw = r.type === 'classroom' || r.type === 'lab' || r.type === 'lab_f2' || r.type === 'cyber_lab' || r.type === 'lobby' ? 20 : 15.5;
      const lh = 3.8;
      const sp = createIconPillSprite(r.label, r.icon, r.accent, lw, lh, r.type === 'cyber_lab' ? 'rgba(6, 78, 59, 0.94)' : undefined);
      sp.position.set(r.cx, 6.2, r.cz);
      g.add(sp);
      ab2LabelSprites.set(r.id, { sprite: sp, baseW: lw, baseH: lh });
    });

    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.woodMat, desks);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.chairMat, chairs);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.monitorMat, monitors);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.cyberMonitorMat, cyberMonitors);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), darkFeatureMat, cyberRacks);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.cyberLedMat, cyberLeds);
    addInstanced(g, new THREE.CylinderGeometry(0.55, 0.42, 1, 8), shared.planterMat, pots);
    addInstanced(g, new THREE.DodecahedronGeometry(0.65, 1), shared.foliageMat, leaves);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.sofaMat, sofas);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.steelMat, coolers);

    const badgeTitle = floorNum === 1 ? '1ST FLOOR • AB-2' : (floorNum === 2 ? '2ND FLOOR • AB-2' : '3RD FLOOR • AB-2');
    const badgeBg = floorNum === 1 ? 'rgba(8, 51, 68, 0.95)' : (floorNum === 2 ? 'rgba(59, 7, 100, 0.95)' : 'rgba(6, 78, 59, 0.95)');
    const badgeZ = floorNum === 1 ? 26 : (floorNum === 2 ? -4 : -34);
    const fBadge = createIconPillSprite(badgeTitle, String(floorNum), accent, 34, 6.2, badgeBg);
    fBadge.position.set(AB2_W / 2 + 22, 2.5, badgeZ);
    g.add(fBadge);
    ab2FloorBadges.set(floorNum, fBadge);

    return g;
  }

  // Rebuild all 3 vertical staircases + glass Lift shaft + moving cabin spanning F1 <-> F2 <-> F3
  function rebuildAB2VerticalConnectors(gap) {
    if (!ab2ConnectorsGroup) return;
    while (ab2ConnectorsGroup.children.length) ab2ConnectorsGroup.remove(ab2ConnectorsGroup.children[0]);

    const totalH = gap * 2;
    const stairMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.45, roughness: 0.35 });
    const glassShaftMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide });

    // 3 aligned staircases spanning F1 -> F2 -> F3 (2 continuous flights per shaft)
    [
      { x: 30, z: -71, w: 9, d: 10 },  // North Steps (A)
      { x: -1, z: -17, w: 14, d: 7 },  // Central Steps (B)
      { x: -26, z: 70.5, w: 12, d: 8 } // South Steps (C)
    ].forEach((sc) => {
      const steps = Math.max(8, Math.round(gap / 2.2));
      for (let flight = 0; flight < 2; flight++) {
        const baseY = flight * gap;
        for (let i = 0; i < steps; i++) {
          const t = i / (steps - 1);
          const prog = flight === 0 ? t : 1 - t; // switchback direction for natural stairwell look
          const tread = new THREE.Mesh(new THREE.BoxGeometry(sc.w > sc.d ? 2.2 : sc.w, 0.7, sc.w > sc.d ? sc.d : 2.2), stairMat);
          if (sc.w > sc.d) tread.position.set(sc.x - sc.w / 2 + prog * sc.w, baseY + 0.6 + t * (gap - 0.9), sc.z);
          else tread.position.set(sc.x, baseY + 0.6 + t * (gap - 0.9), sc.z - sc.d / 2 + prog * sc.d);
          ab2ConnectorsGroup.add(tread);
        }
      }
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sc.w + 1, totalH, sc.d + 1)), new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.38 }));
      box.position.set(sc.x, totalH / 2, sc.z); ab2ConnectorsGroup.add(box);
    });

    // Sleek Glass Elevator / Lift Shaft extending F1 -> F2 -> F3 + animated moving cabin
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.2, totalH, 8.2), glassShaftMat);
    shaft.position.set(13, totalH / 2, -17);
    ab2ConnectorsGroup.add(shaft);
    const shaftRim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8.4, totalH, 8.4)), new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 }));
    shaftRim.position.set(13, totalH / 2, -17);
    ab2ConnectorsGroup.add(shaftRim);

    ab2LiftCabin = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 3.8, 6.6),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.8, transparent: true, opacity: 0.75 })
    );
    ab2LiftCabin.position.set(13, totalH * 0.5, -17);
    ab2ConnectorsGroup.add(ab2LiftCabin);
  }

  function buildAB2Scene() {
    ab2Group = new THREE.Group();
    ab2Group.name = 'AB2_MultiFloor_Diorama';
    ab2RoomMeshes = [];
    ab2LabelSprites.clear();
    ab2VoidTags.clear();
    ab2FloorBadges.clear();

    ab2CorridorMat = new THREE.MeshStandardMaterial({ map: createTerrazzoTexture(), color: '#f1ede6', roughness: 0.55 });
    ab2WallMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    ab2MonitorMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.7, roughness: 0.2 });
    ab2CyberMonitorMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#10b981', emissiveIntensity: 0.9, roughness: 0.18 });
    ab2CyberLedMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#059669', emissiveIntensity: 1.0, roughness: 0.2 });
    ab2CafeGlowMat = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.4, roughness: 0.3 });
    ab2KioskGlowMat = new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 0.7, roughness: 0.2 });

    const shared = {
      corridorMat: ab2CorridorMat,
      wallMat: ab2WallMat,
      monitorMat: ab2MonitorMat,
      cyberMonitorMat: ab2CyberMonitorMat,
      cyberLedMat: ab2CyberLedMat,
      cafeGlowMat: ab2CafeGlowMat,
      kioskGlowMat: ab2KioskGlowMat,
      glassMat: new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
      steelMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 }),
      woodMat: new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.65 }),
      chairMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 }),
      sofaMat: new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.82 }),
      planterMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 }),
      foliageMat: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }),
    };

    ab2Floor1Group = buildAB2Floor(1, AB2_F1_ROOMS, shared);
    ab2Floor2Group = buildAB2Floor(2, AB2_F2_ROOMS, shared);
    ab2Floor3Group = buildAB2Floor(3, AB2_F3_ROOMS, shared);
    ab2ConnectorsGroup = new THREE.Group();
    ab2RouteGroup = new THREE.Group();
    ab2RouteF1 = new THREE.Group();
    ab2RouteF2 = new THREE.Group();
    ab2RouteF3 = new THREE.Group();
    ab2RouteVert = new THREE.Group();
    ab2RouteGroup.add(ab2RouteF1, ab2RouteF2, ab2RouteF3, ab2RouteVert);

    ab2Group.add(ab2Floor1Group, ab2Floor2Group, ab2Floor3Group, ab2ConnectorsGroup, ab2RouteGroup);

    // Warm interior point lights across all 3 floors (synced with Day/Night)
    studioWarmLights = [];
    [
      { x: -37, y: AB2_STACK_GAP + 10, z: -70, c: '#fbbf24' },
      { x: 2, y: AB2_STACK_GAP + 10, z: -39, c: '#fde68a' },
      { x: 0, y: AB2_STACK_GAP + 10, z: 42, c: '#bae6fd' },
      { x: 14, y: AB2_STACK_GAP + 10, z: 70, c: '#ec4899' },
      { x: 14, y: AB2_STACK_GAP * 2 + 10, z: 70, c: '#10b981' },
      { x: -2, y: AB2_STACK_GAP * 2 + 10, z: -39, c: '#6ee7b7' },
    ].forEach((l) => {
      const pl = new THREE.PointLight(l.c, 0.45, 62);
      pl.position.set(l.x, l.y, l.z);
      ab2Group.add(pl); studioWarmLights.push(pl);
    });

    indoorRoot.add(ab2Group);
  }

  function clearAB2Route() {
    [ab2RouteF1, ab2RouteF2, ab2RouteF3, ab2RouteVert].forEach((g) => { while (g && g.children.length) g.remove(g.children[0]); });
    ab2AnimCurve = null; ab2Chevrons = []; ab2Beacons = [];
  }

  function updateAB2Labels(res) {
    const s = res && res.path.length ? res.path[0] : null;
    const e = res && res.path.length ? res.path[res.path.length - 1] : null;
    const onPath = new Set(res ? res.path : []);
    ab2LabelSprites.forEach(({ sprite, baseW, baseH }, id) => {
      if (!res || !res.path.length) { sprite.material.opacity = 0.92; sprite.scale.set(baseW, baseH, 1); return; }
      if (id === s || id === e) { sprite.material.opacity = 1.0; sprite.scale.set(baseW * 1.18, baseH * 1.18, 1); sprite.renderOrder = 40; }
      else if (onPath.has(id)) { sprite.material.opacity = 0.92; sprite.scale.set(baseW, baseH, 1); sprite.renderOrder = 34; }
      else { sprite.material.opacity = 0.34; sprite.scale.set(baseW * 0.88, baseH * 0.88, 1); sprite.renderOrder = 22; }
    });
  }

  function renderAB2RouteMeshes() {
    clearAB2Route();
    if (!ab2CurrentRoute || ab2CurrentRoute.path.length < 2) { updateAB2Labels(null); return; }
    const path = ab2CurrentRoute.path;
    const fGroups = { 1: ab2RouteF1, 2: ab2RouteF2, 3: ab2RouteF3 };
    const fColors = {
      1: ['#67e8f9', '#06b6d4'],
      2: ['#e879f9', '#a855f7'],
      3: ['#6ee7b7', '#10b981'],
    };

    const drawTube = (grp, pts, coreHex, haloHex) => {
      if (!grp || pts.length < 2) return;
      const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.04);
      const segs = Math.max(24, pts.length * 14);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 1.55, 8, false), new THREE.MeshBasicMaterial({ color: haloHex, transparent: true, opacity: 0.32, depthTest: false }));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 0.72, 8, false), new THREE.MeshBasicMaterial({ color: coreHex, depthTest: false }));
      h.renderOrder = 14; m.renderOrder = 16; grp.add(h, m);
    };

    const fullPts = [];
    let runFloor = AB2_NODES[path[0]].floor;
    let runPts = [];
    for (let i = 0; i < path.length; i++) {
      const id = path[i], next = path[i + 1];
      const f = AB2_NODES[id].floor;
      const p = getAB2NodePos(id);
      fullPts.push(p.clone());

      if (f !== runFloor) {
        drawTube(fGroups[runFloor], runPts, fColors[runFloor][0], fColors[runFloor][1]);
        runFloor = f;
        runPts = [p.clone()];
      } else {
        runPts.push(p.clone());
      }

      if (next && AB2_NODES[next].floor !== f) {
        const np = getAB2NodePos(next);
        const mid = p.clone().lerp(np, 0.5);
        drawTube(ab2RouteVert, [p.clone(), mid, np.clone()], '#fde047', '#f59e0b');
        fullPts.push(mid);
      }
    }
    drawTube(fGroups[runFloor], runPts, fColors[runFloor][0], fColors[runFloor][1]);

    const addBeacon = (grp, pos, col, rCol) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.8, 8), new THREE.MeshBasicMaterial({ color: rCol, depthTest: false }));
      stem.position.set(pos.x, pos.y + 1.9, pos.z);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 16), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
      orb.position.set(pos.x, pos.y + 4.3, pos.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.3, 24), new THREE.MeshBasicMaterial({ color: rCol, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, pos.y - 0.5, pos.z);
      stem.renderOrder = 18; orb.renderOrder = 22; ring.renderOrder = 17;
      grp.add(stem, orb, ring); ab2Beacons.push({ orb, ring, baseY: pos.y + 4.3 });
    };
    const sId = path[0], eId = path[path.length - 1];
    addBeacon(fGroups[AB2_NODES[sId].floor], getAB2NodePos(sId), '#10b981', '#6ee7b7');
    addBeacon(fGroups[AB2_NODES[eId].floor], getAB2NodePos(eId), '#ef4444', '#fda4af');

    ab2AnimCurve = new THREE.CatmullRomCurve3(fullPts, false, 'catmullrom', 0.04);
    const target = ab2CurrentRoute.crossFloor ? ab2RouteVert : fGroups[AB2_NODES[sId].floor];
    const chevCount = ab2CurrentRoute.crossFloor ? 6 : 4;
    for (let k = 0; k < chevCount; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.0, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
      cone.rotation.x = Math.PI / 2;
      const holder = new THREE.Group(); holder.add(cone); holder.renderOrder = 26; holder.userData.phase = k / chevCount;
      target.add(holder); ab2Chevrons.push(holder);
    }
    updateAB2Labels(ab2CurrentRoute);
  }

  function applyAB2FloorView(view, moveCam = true) {
    ab2FloorView = view;
    if (!ab2Floor1Group || !ab2Floor2Group || !ab2Floor3Group || !ab2ConnectorsGroup) return;
    const gap = getAB2FloorGap();
    const showF1 = true;
    const showF2 = view === 'all' || view === '2' || view === '3' || view === 'exploded';
    const showF3 = view === 'all' || view === '3' || view === 'exploded';

    ab2Floor1Group.visible = showF1;
    ab2Floor2Group.visible = showF2;
    ab2Floor2Group.position.y = getAB2FloorY(2);
    ab2Floor3Group.visible = showF3;
    ab2Floor3Group.position.y = getAB2FloorY(3);
    ab2ConnectorsGroup.visible = view === 'all' || view === 'exploded';

    if (view === 'all' || view === 'exploded') rebuildAB2VerticalConnectors(gap);

    // Hide lower-floor labels in single-floor focus so you look cleanly through open voids into the Lobby below!
    AB2_F1_ROOMS.forEach((r) => {
      const entry = ab2LabelSprites.get(r.id);
      if (entry) entry.sprite.visible = view === 'all' || view === '1' || view === 'exploded';
    });
    AB2_F2_ROOMS.forEach((r) => {
      const entry = ab2LabelSprites.get(r.id);
      if (entry) entry.sprite.visible = view === 'all' || view === '2' || view === 'exploded';
    });
    AB2_F3_ROOMS.forEach((r) => {
      const entry = ab2LabelSprites.get(r.id);
      if (entry) entry.sprite.visible = showF3;
    });

    // Avoid stacking void callout pills on top of each other in All-Floors view
    const vt2 = ab2VoidTags.get(2), vt3 = ab2VoidTags.get(3);
    if (vt2) vt2.visible = view === '2' || view === 'exploded';
    if (vt3) vt3.visible = view === 'all' || view === '3' || view === 'exploded';

    // Show relevant floor badges
    const fb1 = ab2FloorBadges.get(1), fb2 = ab2FloorBadges.get(2), fb3 = ab2FloorBadges.get(3);
    if (fb1) fb1.visible = view === 'all' || view === '1' || view === 'exploded';
    if (fb2) fb2.visible = view === 'all' || view === '2' || view === 'exploded';
    if (fb3) fb3.visible = showF3;

    if (ab2RouteF1) ab2RouteF1.visible = view === 'all' || view === '1' || view === 'exploded';
    if (ab2RouteF2) ab2RouteF2.visible = view === 'all' || view === '2' || view === 'exploded';
    if (ab2RouteF3) ab2RouteF3.visible = showF3;
    if (ab2RouteVert) ab2RouteVert.visible = view === 'all' || view === 'exploded';

    if (ab2CurrentRoute) renderAB2RouteMeshes();

    document.querySelectorAll('.ab2-floor-btn').forEach((btn) => {
      btn.className = btn.dataset.ab2floor === view
        ? 'ab2-floor-btn py-1.5 px-1 rounded-lg text-[10px] font-bold bg-cyan-500 text-slate-950 whitespace-nowrap transition'
        : 'ab2-floor-btn py-1.5 px-1 rounded-lg text-[10px] font-semibold bg-slate-800/95 text-slate-100 border border-white/15 hover:bg-slate-700 whitespace-nowrap transition';
    });

    if (moveCam && window.isIndoorMode && currentBuildingKey === 'ab2') frameCamera('ab2');
  }

  function computeAB2Route() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    const statsEl = document.getElementById('indoor-stats');
    const dirsEl = document.getElementById('indoor-directions');
    if (!startSel || !endSel) return;

    const res = findAB2Path(startSel.value, endSel.value, accessibleOnly);
    if (!res) { showToast('No route available with current setting.'); return; }
    ab2CurrentRoute = res;

    if (res.crossFloor) applyAB2FloorView(ab2FloorView === 'exploded' ? 'exploded' : 'all', true);
    else applyAB2FloorView(String(AB2_NODES[res.path[0]].floor), true);

    if (statsEl) {
      statsEl.classList.remove('hidden');
      const meters = Math.round(res.distance);
      document.getElementById('indoor-stat-dist').textContent = `${meters} m`;
      document.getElementById('indoor-stat-floors').textContent = res.crossFloor ? `F${AB2_NODES[res.path[0]].floor}→F${AB2_NODES[res.path[res.path.length - 1]].floor}` : `${Math.max(1, Math.round(meters / 65))} min`;
      document.getElementById('indoor-stat-steps').textContent = res.connector ? res.connector.split(' ')[0] : (accessibleOnly ? 'Lift OK' : 'Same Flr');
    }
    if (dirsEl) {
      dirsEl.innerHTML = buildAB2Directions(res).map((s, i) => `<div class="flex gap-1.5"><span class="text-cyan-400 font-bold">${i + 1}.</span><span>${s}</span></div>`).join('');
      dirsEl.classList.remove('hidden');
    }
  }

  // =========================================================================
  // ACADEMIC BLOCK - 1 (Ground Floor / Floor 0) — EXACT REFERENCE DIORAMA
  // Portrait slab: W=96 (X: -48..+48), D=158 (Z: -79..+79)
  // Signature features: Green Lawn Courtyard, Glowing Aquarium with animated
  // 3D fish, 2 detailed Table Tennis tables, Frosted Glass Staff Rooms & Lift,
  // AB 101-106, SW Utilities (Water/Boys/Girls), NE Steps/Exit, W Main Entrance.
  // Outdoor connectors: ['J_AB1_WEST', 'R11_01', 'J_AB1_SOUTH']
  // =========================================================================
  const AB1_GF_W = 96;
  const AB1_GF_D = 158;
  const AB1_GF_WALL_H = 5.6;
  const AB1_OUTDOOR_CONNECTORS = ['J_AB1_WEST', 'R11_01', 'J_AB1_SOUTH'];

  let ab1RoomMeshes = [];
  let ab1FishList = [];
  let ab1AquaGlowMat = null;
  let ab1CorridorMat = null;
  let ab1WarmLights = [];
  let ab1Beacons = [];
  let ab1FishTankLight = null;
  let ab1SkylightLight = null;

  const AB1_ROOMS = [
    // North Edge
    { id: 'ab1_106',       floor: 0, label: 'AB 106 (Seminar)', icon: '🎤', cx: -8,   cz: -71,  w: 76, d: 14, color: '#f472b6', nightColor: '#5c183c', accent: '#db2777', type: 'seminar' },
    { id: 'ab1_steps_ne',  floor: 0, label: 'NE Steps (A)',     icon: '▤',  cx: 36.5, cz: -71,  w: 13, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'ab1_exit_ne',   floor: 0, label: 'NE Exit',          icon: '↗',  cx: 43,   cz: -58,  w: 9,  d: 11, color: '#a5f3fc', nightColor: '#164e63', accent: '#06b6d4', type: 'exit' },
    // West Wing (Mid-West Utilities moved below AB 101; AB 102 resized cleanly above SW Main Entrance)
    { id: 'ab1_101',       floor: 0, label: 'AB 101',           icon: '🎓', cx: -39,  cz: -41,   w: 16, d: 34, color: '#15803d', nightColor: '#0e4724', accent: '#22c55e', type: 'classroom', open: 'E', doorZs: [-31] },
    { id: 'ab1_water',     floor: 0, label: 'Drinking Water',   icon: '💧', cx: -39,  cz: -17.5, w: 16, d: 9,  color: '#475569', nightColor: '#1e293b', accent: '#38bdf8', type: 'water' },
    { id: 'ab1_boys_wc',   floor: 0, label: 'Boys Washroom',    icon: '♂',  cx: -39,  cz: -6.5,  w: 16, d: 12, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'ab1_girls_wc',  floor: 0, label: 'Girls Washroom',   icon: '♀',  cx: -39,  cz: 6,     w: 16, d: 12, color: '#e2b6c2', nightColor: '#4a2632', accent: '#f472b6', type: 'restroom_f' },
    { id: 'ab1_102',       floor: 0, label: 'AB 102',           icon: '🎓', cx: -39,  cz: 33.5,  w: 16, d: 38, color: '#10b981', nightColor: '#0c4734', accent: '#34d399', type: 'classroom', open: 'E', doorZs: [24, 44] },
    // South-West Corner: Main Entrance Foyer (replaces old washrooms with open exterior access)
    { id: 'ab1_entry_w',   floor: 0, label: 'Main Entrance',    icon: '→',  cx: -33,  cz: 67,    w: 28, d: 20, color: '#bae6fd', nightColor: '#133a54', accent: '#06b6d4', type: 'entry' },
    // Center Spine
    { id: 'ab1_courtyard', floor: 0, label: 'Central Courtyard',icon: '🌴', cx: 1,    cz: -40,  w: 32, d: 36, color: '#22c55e', nightColor: '#134e2a', accent: '#4ade80', type: 'courtyard' },
    { id: 'ab1_staff1',    floor: 0, label: 'Staff Room 1',     icon: '💼', cx: 1,    cz: -16,  w: 32, d: 10, color: '#bbf7d0', nightColor: '#1b472f', accent: '#22c55e', type: 'office' },
    { id: 'ab1_fishtank',  floor: 0, label: 'Fish Tank',        icon: '🐠', cx: -8,   cz: 4,    w: 14, d: 10, color: '#0ea5e9', nightColor: '#075985', accent: '#38bdf8', type: 'aquarium' },
    { id: 'ab1_staff2',    floor: 0, label: 'Staff Room 2',     icon: '💼', cx: 8.5,  cz: 4,    w: 17, d: 10, color: '#14b8a6', nightColor: '#114b46', accent: '#2dd4bf', type: 'office' },
    { id: 'ab1_lift',      floor: 0, label: 'Lift (Elevator)',  icon: '⇅',  cx: -8,   cz: 22,   w: 14, d: 10, color: '#b45309', nightColor: '#4c2507', accent: '#38bdf8', type: 'lift' },
    { id: 'ab1_steps_c',   floor: 0, label: 'Central Steps (B)',icon: '▤',  cx: 8.5,  cz: 22,   w: 17, d: 10, color: '#cbd5e1', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'ab1_tt_area',   floor: 0, label: 'Table Tennis',     icon: '🏓', cx: 1,    cz: 41,   w: 32, d: 26, color: '#d97706', nightColor: '#4d2b08', accent: '#fbbf24', type: 'tt' },
    // East Wing
    { id: 'ab1_103',       floor: 0, label: 'AB 103',           icon: '🎓', cx: 39,   cz: -39,  w: 16, d: 34, color: '#b45309', nightColor: '#4a2306', accent: '#f59e0b', type: 'classroom', open: 'W', doorZs: [-50] },
    { id: 'ab1_104',       floor: 0, label: 'AB 104',           icon: '🎓', cx: 39,   cz: 19,   w: 16, d: 52, color: '#c2410c', nightColor: '#4f1e09', accent: '#fb923c', type: 'classroom', open: 'W', doorZs: [5] },
    // South Edge
    { id: 'ab1_105',       floor: 0, label: 'AB 105 (Lab)',     icon: '💻', cx: 18,   cz: 71,   w: 58, d: 14, color: '#ea580c', nightColor: '#542108', accent: '#f97316', type: 'lab' },
  ];

  // Connected indoor graph for AB-1 Ground Floor (all doorways, passages, stairs, lift & exits)
  const AB1_NODES = {
    // North corridor
    a1_nw:      { floor: 0, xz: [-24, -60] },
    a1_n_mid:   { floor: 0, xz: [1, -60] },
    a1_n_106e:  { floor: 0, xz: [12, -60] },
    a1_ne:      { floor: 0, xz: [24, -60] },
    // West corridor
    a1_w_101:   { floor: 0, xz: [-24, -31] },
    a1_w_wat:   { floor: 0, xz: [-24, -17.5] },
    a1_w_x1:    { floor: 0, xz: [-24, -6.5] },
    a1_w_grl:   { floor: 0, xz: [-24, 6] },
    a1_w_x2:    { floor: 0, xz: [-24, 13] },
    a1_w_lift:  { floor: 0, xz: [-24, 22] },
    a1_w_102n:  { floor: 0, xz: [-24, 24] },
    a1_w_tt:    { floor: 0, xz: [-24, 41] },
    a1_w_102s:  { floor: 0, xz: [-24, 44] },
    a1_sw:      { floor: 0, xz: [-24, 59] },
    // East corridor
    a1_e_103:   { floor: 0, xz: [24, -50] },
    a1_e_pass:  { floor: 0, xz: [24, -15] },
    a1_e_x1:    { floor: 0, xz: [24, -6.5] },
    a1_e_104:   { floor: 0, xz: [24, 5] },
    a1_e_x2:    { floor: 0, xz: [24, 13] },
    a1_e_st:    { floor: 0, xz: [24, 22] },
    a1_e_tt:    { floor: 0, xz: [24, 41] },
    a1_se:      { floor: 0, xz: [24, 59] },
    // Cross corridors
    a1_x1_c:    { floor: 0, xz: [1, -6.5] },
    a1_x2_c:    { floor: 0, xz: [1, 13] },
    // South corridor
    a1_s_105:   { floor: 0, xz: [-2, 59] },
    // Room nodes
    ab1_106:       { floor: 0, xz: [-8, -71] },
    ab1_steps_ne:  { floor: 0, xz: [36.5, -71] },
    ab1_exit_ne:   { floor: 0, xz: [43, -58] },
    ab1_101:       { floor: 0, xz: [-39, -41] },
    ab1_water:     { floor: 0, xz: [-39, -17.5] },
    ab1_boys_wc:   { floor: 0, xz: [-39, -6.5] },
    ab1_girls_wc:  { floor: 0, xz: [-39, 6] },
    ab1_102:       { floor: 0, xz: [-39, 33.5] },
    ab1_entry_w:   { floor: 0, xz: [-33, 67] },
    ab1_courtyard: { floor: 0, xz: [1, -40] },
    ab1_staff1:    { floor: 0, xz: [1, -16] },
    ab1_fishtank:  { floor: 0, xz: [-8, 4] },
    ab1_staff2:    { floor: 0, xz: [8.5, 4] },
    ab1_lift:      { floor: 0, xz: [-8, 22] },
    ab1_steps_c:   { floor: 0, xz: [8.5, 22] },
    ab1_tt_area:   { floor: 0, xz: [1, 41] },
    ab1_103:       { floor: 0, xz: [39, -39] },
    ab1_104:       { floor: 0, xz: [39, 19] },
    ab1_105:       { floor: 0, xz: [18, 71] },
  };

  // [a, b, isStairsOnly?]
  const AB1_EDGES = [
    // North corridor
    ['a1_nw','a1_n_mid'], ['a1_n_mid','a1_n_106e'], ['a1_n_106e','a1_ne'],
    // West corridor
    ['a1_nw','a1_w_101'], ['a1_w_101','a1_w_wat'], ['a1_w_wat','a1_w_x1'],
    ['a1_w_x1','a1_w_grl'], ['a1_w_grl','a1_w_x2'], ['a1_w_x2','a1_w_lift'],
    ['a1_w_lift','a1_w_102n'], ['a1_w_102n','a1_w_tt'], ['a1_w_tt','a1_w_102s'], ['a1_w_102s','a1_sw'],
    // East corridor
    ['a1_ne','a1_e_103'], ['a1_e_103','a1_e_pass'], ['a1_e_pass','a1_e_x1'],
    ['a1_e_x1','a1_e_104'], ['a1_e_104','a1_e_x2'], ['a1_e_x2','a1_e_st'],
    ['a1_e_st','a1_e_tt'], ['a1_e_tt','a1_se'],
    // Cross corridors
    ['a1_w_x1','a1_x1_c'], ['a1_x1_c','a1_e_x1'],
    ['a1_w_x2','a1_x2_c'], ['a1_x2_c','a1_e_x2'],
    // South corridor
    ['a1_sw','a1_s_105'], ['a1_s_105','a1_se'],
    // Room connections
    ['ab1_106','a1_nw'], ['ab1_106','a1_n_106e'],
    ['ab1_steps_ne','a1_ne'], ['ab1_exit_ne','a1_ne'], ['ab1_exit_ne','a1_e_103'],
    ['ab1_101','a1_w_101'],
    ['ab1_water','a1_w_wat'],
    ['ab1_boys_wc','a1_w_x1'],
    ['ab1_girls_wc','a1_w_grl'],
    ['ab1_102','a1_w_102n'], ['ab1_102','a1_w_102s'],
    ['ab1_entry_w','a1_sw'], ['ab1_entry_w','a1_s_105'],
    ['ab1_courtyard','a1_n_mid'],
    ['ab1_staff1','a1_w_wat'], ['ab1_staff1','a1_e_pass'], ['ab1_staff1','a1_x1_c'],
    ['ab1_fishtank','a1_w_grl'], ['ab1_fishtank','a1_x2_c'],
    ['ab1_staff2','a1_x1_c'], ['ab1_staff2','a1_e_104'],
    ['ab1_lift','a1_w_lift'],
    ['ab1_steps_c','a1_e_st'], ['ab1_steps_c','a1_x2_c'],
    ['ab1_tt_area','a1_w_tt'], ['ab1_tt_area','a1_e_tt'], ['ab1_tt_area','a1_s_105'],
    ['ab1_103','a1_e_103'], ['ab1_104','a1_e_104'],
    ['ab1_105','a1_s_105'],
  ];

  const AB1_ADJ = new Map();
  Object.keys(AB1_NODES).forEach((i) => AB1_ADJ.set(i, []));
  AB1_EDGES.forEach(([a, b, isStairs]) => {
    const na = AB1_NODES[a], nb = AB1_NODES[b];
    const w = Math.hypot(na.xz[0] - nb.xz[0], na.xz[1] - nb.xz[1]);
    AB1_ADJ.get(a).push({ id: b, w, isStairs: Boolean(isStairs) });
    AB1_ADJ.get(b).push({ id: a, w, isStairs: Boolean(isStairs) });
  });

  const AB1_NAMES = {};
  AB1_ROOMS.forEach((r) => { AB1_NAMES[r.id] = r.label; });

  function findAB1Path(s, e, stepFree = false) {
    if (!AB1_NODES[s] || !AB1_NODES[e]) return null;
    if (s === e) return { path: [s], distance: 0, crossFloor: false, usesStairs: false };
    const dist = new Map(), prev = new Map(), vis = new Set(), pq = [{ id: s, d: 0 }];
    Object.keys(AB1_NODES).forEach((i) => dist.set(i, Infinity));
    dist.set(s, 0);
    while (pq.length) {
      pq.sort((a, b) => a.d - b.d);
      const { id: c } = pq.shift();
      if (vis.has(c)) continue;
      vis.add(c);
      if (c === e) break;
      (AB1_ADJ.get(c) || []).forEach((ed) => {
        if (stepFree && ed.isStairs) return;
        if (!vis.has(ed.id) && dist.get(c) + ed.w < dist.get(ed.id)) {
          dist.set(ed.id, dist.get(c) + ed.w);
          prev.set(ed.id, c);
          pq.push({ id: ed.id, d: dist.get(ed.id) });
        }
      });
    }
    if (dist.get(e) === Infinity) return null;
    const path = [];
    let cur = e;
    while (cur) { path.unshift(cur); cur = prev.get(cur); }
    return { path, distance: dist.get(e), crossFloor: false, usesStairs: false };
  }

  function buildAB1Directions(res) {
    if (!res || res.path.length < 2) return ['You are already at your destination.'];
    const sLabel = AB1_NAMES[res.path[0]] || res.path[0];
    const eLabel = AB1_NAMES[res.path[res.path.length - 1]] || res.path[res.path.length - 1];
    const steps = [`Start at ${sLabel}.`];
    const midHighlights = [];
    res.path.slice(1, -1).forEach((id) => {
      if (AB1_NAMES[id] && !midHighlights.includes(AB1_NAMES[id])) midHighlights.push(AB1_NAMES[id]);
    });
    if (midHighlights.length) steps.push(`Pass near ${midHighlights.slice(0, 3).join(', ')}.`);
    else steps.push('Follow the glowing cyan corridor path.');
    steps.push(`Arrive at ${eLabel}.`);
    return steps;
  }

  function buildAB1Scene() {
    ab1Group = new THREE.Group();
    ab1Group.name = 'AB1_GroundFloor_Diorama';
    ab1RoomMeshes = [];
    ab1FishList = [];
    ab1LabelSprites.clear();

    const wallCapMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.48 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.34, side: THREE.DoubleSide });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#78350f', metalness: 0.72, roughness: 0.3 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.65 });
    const chairMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.38 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.68 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#713f12', roughness: 0.88 });
    const monitorMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.75 });
    ab1CorridorMat = new THREE.MeshStandardMaterial({ map: createTerrazzoTexture(), color: '#f1ede6', roughness: 0.52 });
    ab1AquaGlowMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4', emissive: '#0891b2', emissiveIntensity: 0.9,
      transparent: true, opacity: 0.46, roughness: 0.1,
    });

    // Base architectural slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(AB1_GF_W + 4, 2.0, AB1_GF_D + 4),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65 })
    );
    slab.position.set(0, -1.0, 0);
    ab1Group.add(slab);
    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(AB1_GF_W + 4.3, 2.1, AB1_GF_D + 4.3)),
      new THREE.LineBasicMaterial({ color: '#22d3ee' })
    );
    rim.position.set(0, -1.0, 0);
    ab1Group.add(rim);

    // Polished terrazzo corridor floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(AB1_GF_W, AB1_GF_D), ab1CorridorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.08, 0);
    ab1Group.add(floor);

    const addWall = (px, pz, sx, sz, h = AB1_GF_WALL_H, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat);
      m.position.set(px, h / 2, pz); ab1Group.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.3, sz + 0.08), wallCapMat);
      cap.position.set(px, h + 0.13, pz); ab1Group.add(cap);
    };
    const addGlass = (px, pz, sx, sz, h = 4.2) => {
      const g = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), glassMat);
      g.position.set(px, h / 2, pz); ab1Group.add(g);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.1, 0.22, sz + 0.1), steelMat);
      rail.position.set(px, h + 0.04, pz); ab1Group.add(rail);
    };

    // Exterior perimeter cutaway walls (open gaps at South-West Main Entrance & North-East Exit)
    addWall(0, -AB1_GF_D / 2, AB1_GF_W, 0.85);
    addWall(15, AB1_GF_D / 2, 66, 0.85);          // leaves South-West corner open for Main Entrance
    addWall(-AB1_GF_W / 2, -13, 0.85, 132);       // stops cleanly above South-West Main Entrance
    addWall(AB1_GF_W / 2, 13, 0.85, 132);

    const desks = [], chairs = [], monitors = [], coolers = [], pots = [], leaves = [], trunks = [];

    AB1_ROOMS.forEach((r) => {
      const mat = new THREE.MeshStandardMaterial({
        color: isNightMode ? r.nightColor : r.color,
        roughness: r.type === 'courtyard' ? 0.88 : r.type === 'tt' ? 0.58 : 0.68,
        metalness: 0.06,
      });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat);
      tile.rotation.x = -Math.PI / 2; tile.position.set(r.cx, 0.16, r.cz);
      tile.userData = { room: r, dayColor: r.color, nightColor: r.nightColor, baseMat: mat };
      ab1Group.add(tile);
      ab1RoomMeshes.push(tile);

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w, 0.08, r.d)),
        new THREE.LineBasicMaterial({ color: r.accent, transparent: true, opacity: 0.52 })
      );
      border.position.set(r.cx, 0.2, r.cz); ab1Group.add(border);

      const hw = r.w / 2, hd = r.d / 2, t = 0.72;

      if (r.type === 'classroom') {
        addWall(r.cx, r.cz - hd, r.w, t);
        addWall(r.cx, r.cz + hd, r.w, t);
        const wallX = r.open === 'E' ? r.cx + hw : r.cx - hw;
        const doors = (r.doorZs || []).slice().sort((a, b) => a - b);
        let cur = r.cz - hd;
        doors.forEach((dz) => {
          if (dz - 2.6 > cur) addGlass(wallX, (cur + dz - 2.6) / 2, 0.42, dz - 2.6 - cur, 4.4);
          cur = dz + 2.6;
        });
        if (r.cz + hd > cur) addGlass(wallX, (cur + r.cz + hd) / 2, 0.42, r.cz + hd - cur, 4.4);
        const board = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.0, 0.25), whiteMat);
        board.position.set(r.cx, 2.9, r.cz - hd + 0.7); ab1Group.add(board);
        const rows = Math.max(3, Math.floor((r.d - 10) / 6.2));
        for (let i = 0; i < rows; i++) {
          const rz = r.cz - hd + 8 + i * 6.0;
          [-3.2, 3.2].forEach((dx) => {
            desks.push({ x: r.cx + dx, y: 0.9, z: rz, sx: 4.1, sy: 0.35, sz: 1.7 });
            chairs.push({ x: r.cx + dx, y: 0.65, z: rz + 1.45, sx: 2.2, sy: 1.0, sz: 0.85 });
          });
        }
      } else if (r.type === 'seminar') {
        // AB 106 wide seminar hall with 2 south doorways
        addGlass(r.cx - 28, r.cz + hd, 20, 0.45, 4.3);
        addGlass(r.cx + 2, r.cz + hd, 26, 0.45, 4.3);
        addGlass(r.cx + 31, r.cz + hd, 14, 0.45, 4.3);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(16, 3.0, 0.3), whiteMat);
        screen.position.set(r.cx, 3.2, r.cz - hd + 0.8); ab1Group.add(screen);
        [-24, -10, 4, 18].forEach((dx) => {
          [-2.0, 2.2].forEach((dz) => {
            desks.push({ x: r.cx + dx, y: 0.85, z: r.cz + dz, sx: 9.0, sy: 0.35, sz: 1.8 });
            chairs.push({ x: r.cx + dx, y: 0.6, z: r.cz + dz + 1.35, sx: 6.0, sy: 0.9, sz: 0.8 });
          });
        });
      } else if (r.type === 'lab') {
        // AB 105 south lab / classroom
        addGlass(r.cx + 10, r.cz - hd, 38, 0.45, 4.3);
        [-18, -4, 10, 22].forEach((dx) => {
          [-2.6, 2.2].forEach((dz) => {
            desks.push({ x: r.cx + dx, y: 0.9, z: r.cz + dz, sx: 8.6, sy: 0.35, sz: 1.9 });
            [-2.8, 0, 2.8].forEach((mx) => {
              monitors.push({ x: r.cx + dx + mx, y: 1.6, z: r.cz + dz - 0.35, sx: 1.25, sy: 0.9, sz: 0.16 });
              chairs.push({ x: r.cx + dx + mx, y: 0.6, z: r.cz + dz + 1.4, sx: 0.85, sy: 1.0, sz: 0.85 });
            });
          });
        });
      } else if (r.type === 'courtyard') {
        // Lush green courtyard lawn + low stone perimeter seating + 4 ornamental indoor palms
        [[-10, -12], [10, -12], [-10, 12], [10, 12]].forEach(([px, pz]) => {
          pots.push({ x: r.cx + px, y: 0.9, z: r.cz + pz, sx: 2.3, sy: 1.6, sz: 2.3 });
          trunks.push({ x: r.cx + px, y: 3.4, z: r.cz + pz, sx: 0.45, sy: 4.0, sz: 0.45 });
          leaves.push({ x: r.cx + px, y: 5.8, z: r.cz + pz, sx: 3.2, sy: 2.0, sz: 3.2 });
        });
        desks.push({ x: r.cx, y: 0.7, z: r.cz - 7, sx: 9.0, sy: 0.9, sz: 2.0 });
        desks.push({ x: r.cx, y: 0.7, z: r.cz + 7, sx: 9.0, sy: 0.9, sz: 2.0 });
      } else if (r.type === 'aquarium') {
        // SHOWSTOPPER: Glowing illuminated glass Fish Tank with coral & 6 animated 3D fish!
        const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.2, 6.2), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }));
        base.position.set(r.cx, 1.1, r.cz); ab1Group.add(base);
        const waterBox = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.8, 5.4), ab1AquaGlowMat);
        waterBox.position.set(r.cx, 4.1, r.cz); ab1Group.add(waterBox);
        const tankRim = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(10.0, 4.0, 5.6)),
          new THREE.LineBasicMaterial({ color: '#67e8f9' })
        );
        tankRim.position.set(r.cx, 4.1, r.cz); ab1Group.add(tankRim);
        // Coral / kelp stalks inside
        const kelpMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.7 });
        [[-3.0, -1.0], [2.8, 1.1], [0.2, -1.4]].forEach(([kx, kz]) => {
          const k = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6), kelpMat);
          k.position.set(r.cx + kx, 3.2, r.cz + kz); ab1Group.add(k);
        });
        // 6 Animated colorful mini 3D fish swimming gently inside the tank
        const fishColors = ['#f97316', '#facc15', '#fb7185', '#fef08a', '#38bdf8', '#fb923c'];
        for (let fi = 0; fi < 6; fi++) {
          const fish = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.85, 6),
            new THREE.MeshBasicMaterial({ color: fishColors[fi % fishColors.length] })
          );
          fish.rotation.z = Math.PI / 2;
          ab1Group.add(fish);
          ab1FishList.push({
            mesh: fish,
            cx: r.cx, cy: 3.6 + (fi % 3) * 0.65, cz: r.cz,
            rx: 2.2 + (fi % 2) * 1.1, rz: 1.1 + (fi % 3) * 0.35,
            speed: 0.9 + fi * 0.17, phase: fi * 1.15,
          });
        }
      } else if (r.type === 'tt') {
        // 2 DETAILED 3D TABLE TENNIS TABLES with white lines, nets, paddles & benches!
        const ttTopMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42 });
        const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
        const netMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.72, side: THREE.DoubleSide });
        [-7.6, 7.6].forEach((ox) => {
          const tx = r.cx + ox, tz = r.cz;
          // Table frame & legs
          desks.push({ x: tx, y: 1.2, z: tz, sx: 6.8, sy: 2.0, sz: 12.2 });
          // Blue top
          const top = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 13.0), ttTopMat);
          top.position.set(tx, 2.35, tz); ab1Group.add(top);
          // Crisp white center & boundary lines
          const midLine = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 12.8), lineMat);
          midLine.rotation.x = -Math.PI / 2; midLine.position.set(tx, 2.56, tz); ab1Group.add(midLine);
          // Center net
          const net = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 0.85), netMat);
          net.position.set(tx, 2.95, tz); ab1Group.add(net);
          // Tiny paddles
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
          pad.position.set(tx - 1.2, 2.6, tz + 4.0); ab1Group.add(pad);
        });
        // Spectator benches
        desks.push({ x: r.cx, y: 0.75, z: r.cz - 10.6, sx: 14, sy: 0.9, sz: 1.8 });
        desks.push({ x: r.cx, y: 0.75, z: r.cz + 10.6, sx: 14, sy: 0.9, sz: 1.8 });
      } else if (r.type === 'office') {
        addGlass(r.cx, r.cz - hd, r.w, 0.35, 4.0);
        addGlass(r.cx, r.cz + hd, r.w, 0.35, 4.0);
        const slots = r.w > 22 ? [-10, 0, 10] : [-3.5, 3.5];
        slots.forEach((dx) => {
          desks.push({ x: r.cx + dx, y: 0.9, z: r.cz, sx: 4.8, sy: 0.4, sz: 2.3 });
          chairs.push({ x: r.cx + dx, y: 0.65, z: r.cz + 1.8, sx: 0.95, sy: 1.1, sz: 0.95 });
        });
      } else if (r.type === 'lift') {
        // Glass & dark-bronze elevator shaft
        const box = new THREE.Mesh(new THREE.BoxGeometry(r.w - 1.2, 5.2, r.d - 1.2), glassMat);
        box.position.set(r.cx, 2.6, r.cz); ab1Group.add(box);
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w - 0.8, 5.5, r.d - 0.8)), new THREE.LineBasicMaterial({ color: '#38bdf8' }));
        frame.position.set(r.cx, 2.75, r.cz); ab1Group.add(frame);
        [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx, sz]) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.6, 0.55), bronzeMat);
          post.position.set(r.cx + sx * (r.w / 2 - 0.5), 2.8, r.cz + sz * (r.d / 2 - 0.5)); ab1Group.add(post);
        });
      } else if (r.type === 'stairs') {
        const stairMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.35, roughness: 0.4 });
        const nSteps = 8;
        for (let i = 0; i < nSteps; i++) {
          const st = new THREE.Mesh(new THREE.BoxGeometry((r.w - 1.5) / nSteps, 0.45 + i * 0.4, r.d - 2.0), stairMat);
          st.position.set(r.cx - r.w / 2 + 1 + (i + 0.5) * ((r.w - 1.5) / nSteps), (0.45 + i * 0.4) / 2 + 0.15, r.cz);
          ab1Group.add(st);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(r.w - 1, 0.25, 0.25), steelMat);
        rail.position.set(r.cx, 3.8, r.cz + r.d / 2 - 0.8); ab1Group.add(rail);
      } else if (r.type === 'water') {
        addWall(r.cx, r.cz - hd, r.w, t);
        addWall(r.cx, r.cz + hd, r.w, t);
        [-2.2, 2.2].forEach((dz) => coolers.push({ x: r.cx - 4.8, y: 1.4, z: r.cz + dz, sx: 1.8, sy: 2.6, sz: 1.8 }));
      } else if (r.type === 'restroom_m' || r.type === 'restroom_f') {
        addWall(r.cx, r.cz - hd, r.w, t);
        addWall(r.cx, r.cz + hd, r.w, t);
        [-2.6, 0, 2.6].forEach((dz) => addWall(r.cx - 3.6, r.cz + dz, 4.8, 0.28, 3.0));
      } else if (r.type === 'entry') {
        // Spacious South-West Main Entrance foyer with welcome mat, glowing directory & directional entry chevrons
        const matMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 10),
          new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.82 })
        );
        matMesh.rotation.x = -Math.PI / 2; matMesh.position.set(r.cx - 1.5, 0.21, r.cz + 1.5); ab1Group.add(matMesh);
        const arrowMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
        // North entry arrow toward West Corridor
        const arrowN = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.4, 3), arrowMat);
        arrowN.rotation.x = -Math.PI / 2; arrowN.position.set(r.cx + 8.5, 0.35, r.cz - 7.0); ab1Group.add(arrowN);
        // East entry arrow toward South Corridor / Table Tennis / AB 105
        const arrowE = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.4, 3), arrowMat);
        arrowE.rotation.z = -Math.PI / 2; arrowE.position.set(r.cx + 11.5, 0.35, r.cz - 4.0); ab1Group.add(arrowE);
      }

      const lw = r.type === 'seminar' || r.type === 'tt' || r.type === 'courtyard' || r.type === 'lab' ? 20 : 15.5;
      const sp = createIconPillSprite(r.label, r.icon, r.accent, lw, 3.8);
      sp.position.set(r.cx, r.type === 'aquarium' ? 7.4 : 6.2, r.cz);
      ab1Group.add(sp);
      ab1LabelSprites.set(r.id, { sprite: sp, baseW: lw, baseH: 3.8 });
    });

    addInstanced(ab1Group, new THREE.BoxGeometry(1, 1, 1), woodMat, desks);
    addInstanced(ab1Group, new THREE.BoxGeometry(1, 1, 1), chairMat, chairs);
    addInstanced(ab1Group, new THREE.BoxGeometry(1, 1, 1), monitorMat, monitors);
    addInstanced(ab1Group, new THREE.BoxGeometry(1, 1, 1), steelMat, coolers);
    addInstanced(ab1Group, new THREE.CylinderGeometry(0.55, 0.42, 1, 8), planterMat, pots);
    addInstanced(ab1Group, new THREE.CylinderGeometry(0.4, 0.55, 1, 6), trunkMat, trunks);
    addInstanced(ab1Group, new THREE.DodecahedronGeometry(0.7, 1), foliageMat, leaves);

    // Glowing Aquarium & Courtyard Skylight + warm corridor lights (synced with Day/Night!)
    ab1WarmLights = [];
    ab1FishTankLight = new THREE.PointLight('#22d3ee', 1.1, 44);
    ab1FishTankLight.position.set(-8, 8, 4);
    ab1SkylightLight = new THREE.PointLight('#fde68a', 0.6, 62);
    ab1SkylightLight.position.set(1, 14, -40);
    const ttLight = new THREE.PointLight('#fbbf24', 0.45, 50);
    ttLight.position.set(1, 12, 41);
    ab1Group.add(ab1FishTankLight, ab1SkylightLight, ttLight);
    ab1WarmLights.push(ab1FishTankLight, ab1SkylightLight, ttLight);

    const badge = createIconPillSprite('ACADEMIC BLOCK - 1 • GROUND FLOOR', '🏛', '#22d3ee', 40, 6.8, 'rgba(8, 51, 68, 0.96)');
    badge.position.set(AB1_GF_W / 2 + 24, 3.0, -6);
    ab1Group.add(badge);

    ab1RouteGroup = new THREE.Group();
    ab1RouteF0 = new THREE.Group();
    ab1RouteF1 = new THREE.Group();
    ab1RouteStairs = new THREE.Group();
    ab1RouteGroup.add(ab1RouteF0, ab1RouteF1, ab1RouteStairs);
    ab1Group.add(ab1RouteGroup);

    indoorRoot.add(ab1Group);
  }

  function setIndoorFloor() {
    // AB-1 Ground Floor single-level diorama; kept for API compatibility
    if (window.isIndoorMode && currentBuildingKey === 'ab1') frameCamera('ab1');
  }

  function updateAB1Labels(res) {
    const s = res && res.path.length ? res.path[0] : null;
    const e = res && res.path.length ? res.path[res.path.length - 1] : null;
    const onPath = new Set(res ? res.path : []);
    ab1LabelSprites.forEach(({ sprite, baseW, baseH }, id) => {
      if (!res || !res.path.length) { sprite.material.opacity = 0.94; sprite.scale.set(baseW, baseH, 1); return; }
      if (id === s || id === e) { sprite.material.opacity = 1.0; sprite.scale.set(baseW * 1.18, baseH * 1.18, 1); sprite.renderOrder = 40; }
      else if (onPath.has(id)) { sprite.material.opacity = 0.92; sprite.scale.set(baseW, baseH, 1); sprite.renderOrder = 34; }
      else { sprite.material.opacity = 0.36; sprite.scale.set(baseW * 0.9, baseH * 0.9, 1); sprite.renderOrder = 22; }
    });
  }

  function computeAB1Route() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    if (!startSel || !endSel) return;
    const res = findAB1Path(startSel.value, endSel.value, accessibleOnly);
    if (!res) { showToast('No route found in AB-1.'); return; }
    ab1CurrentRoute = res;

    while (ab1RouteF0.children.length) ab1RouteF0.remove(ab1RouteF0.children[0]);
    ab1AnimCurve = null; ab1Chevrons = []; ab1Beacons = [];

    if (res.path.length >= 2) {
      const pts = res.path.map((id) => new THREE.Vector3(AB1_NODES[id].xz[0], 1.75, AB1_NODES[id].xz[1]));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.04);
      const segs = Math.max(40, pts.length * 14);
      const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, 1.55, 8, false), new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true, opacity: 0.32, depthTest: false }));
      const core = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, 0.72, 8, false), new THREE.MeshBasicMaterial({ color: '#67e8f9', depthTest: false }));
      halo.renderOrder = 14; core.renderOrder = 16;
      ab1RouteF0.add(halo, core);

      const addBeacon = (pos, col, rCol) => {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.8, 8), new THREE.MeshBasicMaterial({ color: rCol, depthTest: false }));
        stem.position.set(pos.x, pos.y + 1.9, pos.z);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 16), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
        orb.position.set(pos.x, pos.y + 4.3, pos.z);
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.3, 24), new THREE.MeshBasicMaterial({ color: rCol, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.35, pos.z);
        stem.renderOrder = 18; orb.renderOrder = 22; ring.renderOrder = 17;
        ab1RouteF0.add(stem, orb, ring); ab1Beacons.push({ orb, ring, baseY: pos.y + 4.3 });
      };
      addBeacon(pts[0], '#10b981', '#6ee7b7');
      addBeacon(pts[pts.length - 1], '#ef4444', '#fda4af');

      ab1AnimCurve = curve;
      for (let k = 0; k < 4; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.0, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
        cone.rotation.x = Math.PI / 2;
        const h = new THREE.Group(); h.add(cone); h.renderOrder = 26; h.userData.phase = k / 4;
        ab1RouteF0.add(h); ab1Chevrons.push(h);
      }
    }

    updateAB1Labels(res);

    const statsEl = document.getElementById('indoor-stats');
    if (statsEl) {
      statsEl.classList.remove('hidden');
      const meters = Math.round(res.distance);
      document.getElementById('indoor-stat-dist').textContent = `${meters} m`;
      document.getElementById('indoor-stat-floors').textContent = `${Math.max(1, Math.round(meters / 65))} min`;
      document.getElementById('indoor-stat-steps').textContent = accessibleOnly ? 'Step-Free' : 'Ground Flr';
    }
    const dirsEl = document.getElementById('indoor-directions');
    if (dirsEl) {
      dirsEl.innerHTML = buildAB1Directions(res).map((s, i) => `<div class="flex gap-1.5"><span class="text-cyan-400 font-bold">${i + 1}.</span><span>${s}</span></div>`).join('');
      dirsEl.classList.remove('hidden');
    }
  }

  // =========================================================================
  // SCENE, CAMERA, LIGHTING SYNC, ENTER / EXIT & INTERACTION
  // =========================================================================
  function ensureIndoorScene() {
    if (indoorRoot) return;
    indoorRoot = new THREE.Group(); indoorRoot.name = 'Indoor_Studio_Root'; indoorRoot.visible = false;
    studioGrid = new THREE.GridHelper(360, 36, '#1e3a5f', '#152238'); studioGrid.position.set(0, -4.5, 0); indoorRoot.add(studioGrid);
    studioHemi = new THREE.HemisphereLight('#f8fafc', '#0f172a', 1.2);
    studioDir = new THREE.DirectionalLight('#fffbeb', 0.95); studioDir.position.set(60, 150, 90);
    indoorRoot.add(studioHemi, studioDir);
    buildAB2Scene();
    buildAB1Scene();
    scene.add(indoorRoot);
  }

  function populateDropdownsFor(key) {
    const startSel = document.getElementById('indoor-start'), endSel = document.getElementById('indoor-end');
    if (!startSel || !endSel) return;
    startSel.innerHTML = ''; endSel.innerHTML = '';
    if (key === 'ab2') {
      AB2_ALL_ROOMS.forEach((r) => {
        const opt = `<option value="${r.id}">F${r.floor} • ${r.icon} ${r.label}</option>`;
        startSel.insertAdjacentHTML('beforeend', opt); endSel.insertAdjacentHTML('beforeend', opt);
      });
      startSel.value = 'sccoops';
      endSel.value = 'f3_cyber_lab';
    } else {
      AB1_ROOMS.forEach((r) => {
        const opt = `<option value="${r.id}">${r.icon} ${r.label}</option>`;
        startSel.insertAdjacentHTML('beforeend', opt); endSel.insertAdjacentHTML('beforeend', opt);
      });
      startSel.value = 'ab1_entry_w';
      endSel.value = 'ab1_tt_area';
    }
  }

  function frameCamera(key) {
    const origin = key === 'ab2' ? ab2Origin : ab1Origin;
    const isDesktop = window.innerWidth >= 900;
    const shiftX = isDesktop ? -22 : 0;
    if (key === 'ab2') {
      const isExp = ab2FloorView === 'exploded';
      const fy = isExp
        ? AB2_EXPLODED_GAP
        : (ab2FloorView === 'all'
          ? AB2_STACK_GAP
          : (ab2FloorView === '3' ? AB2_STACK_GAP * 2 : (ab2FloorView === '2' ? AB2_STACK_GAP : 2)));
      const target = new THREE.Vector3(origin.x + shiftX, origin.y + fy, origin.z + 2);
      const off = isExp
        ? new THREE.Vector3(95, 172, 238)
        : (ab2FloorView === 'all' ? new THREE.Vector3(72, 146, 178) : new THREE.Vector3(30, 146, 114));
      camAnimTarget = target; camAnimPos = target.clone().add(off);
    } else {
      const target = new THREE.Vector3(origin.x + shiftX, origin.y + 2, origin.z + 2);
      camAnimTarget = target; camAnimPos = target.clone().add(new THREE.Vector3(26, 148, 112));
    }
  }

  function syncIndoorLighting() {
    if (!window.isIndoorMode) return;
    if (isNightMode) {
      scene.background = new THREE.Color('#060b16');
      if (studioHemi) studioHemi.intensity = 0.52; if (studioDir) studioDir.intensity = 0.35;
      studioWarmLights.forEach((l) => { l.intensity = 1.9; });
      if (ab1FishTankLight) ab1FishTankLight.intensity = 2.4;
      if (ab1SkylightLight) ab1SkylightLight.intensity = 1.1;
      if (ab1AquaGlowMat) ab1AquaGlowMat.emissiveIntensity = 1.8;
      if (ab1CorridorMat) ab1CorridorMat.color.set('#334155');
      ab1RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.nightColor));
      if (ab2MonitorMat) ab2MonitorMat.emissiveIntensity = 2.0;
      if (ab2CyberMonitorMat) ab2CyberMonitorMat.emissiveIntensity = 2.5;
      if (ab2CyberLedMat) ab2CyberLedMat.emissiveIntensity = 2.8;
      if (ab2CafeGlowMat) ab2CafeGlowMat.emissiveIntensity = 1.8;
      if (ab2KioskGlowMat) ab2KioskGlowMat.emissiveIntensity = 2.0;
      if (ab2CorridorMat) ab2CorridorMat.color.set('#334155');
      ab2RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.nightColor));
    } else {
      scene.background = new THREE.Color('#131c2e');
      if (studioHemi) studioHemi.intensity = 1.25; if (studioDir) studioDir.intensity = 0.95;
      studioWarmLights.forEach((l) => { l.intensity = 0.45; });
      if (ab1FishTankLight) ab1FishTankLight.intensity = 1.0;
      if (ab1SkylightLight) ab1SkylightLight.intensity = 0.55;
      if (ab1AquaGlowMat) ab1AquaGlowMat.emissiveIntensity = 0.85;
      if (ab1CorridorMat) ab1CorridorMat.color.set('#f1ede6');
      ab1RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.dayColor));
      if (ab2MonitorMat) ab2MonitorMat.emissiveIntensity = 0.7;
      if (ab2CyberMonitorMat) ab2CyberMonitorMat.emissiveIntensity = 0.85;
      if (ab2CyberLedMat) ab2CyberLedMat.emissiveIntensity = 0.95;
      if (ab2CafeGlowMat) ab2CafeGlowMat.emissiveIntensity = 0.35;
      if (ab2KioskGlowMat) ab2KioskGlowMat.emissiveIntensity = 0.7;
      if (ab2CorridorMat) ab2CorridorMat.color.set('#f1ede6');
      ab2RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.dayColor));
    }
  }

  function computeIndoorRoute() {
    if (currentBuildingKey === 'ab2') computeAB2Route();
    else computeAB1Route();
  }

  function enterIndoorMode(buildingKey = 'ab2') {
    ensureIndoorScene();
    currentBuildingKey = buildingKey === 'ab1' ? 'ab1' : 'ab2';
    if (typeof stopRouteWalk === 'function') stopRouteWalk();

    if (!window.isIndoorMode) {
      savedOutdoorState = {
        camPos: camera.position.clone(), camTarget: controls.target.clone(), showPins,
        bg: scene.background ? scene.background.clone() : new THREE.Color('#bae6fd'),
        fog: scene.fog, ambientIntensity: ambientLight.intensity, sunIntensity: sunLight.intensity,
      };
      savedSceneVisibility = [];
      scene.children.forEach((obj) => {
        if (obj === indoorRoot || obj.isLight) return;
        savedSceneVisibility.push({ obj, visible: obj.visible }); obj.visible = false;
      });
    }

    window.isIndoorMode = true;
    document.body.classList.add('indoor-active');
    showPins = false; pinContainer.style.display = 'none';
    if (typeof closeBuildingInfo === 'function') closeBuildingInfo();

    indoorRoot.position.copy(currentBuildingKey === 'ab2' ? ab2Origin : ab1Origin);
    indoorRoot.visible = true;
    ab2Group.visible = currentBuildingKey === 'ab2';
    ab1Group.visible = currentBuildingKey === 'ab1';
    scene.fog = null; ambientLight.intensity = 0.3; sunLight.intensity = 0.25;
    syncIndoorLighting();

    const titleEl = document.getElementById('indoor-title'), subEl = document.getElementById('indoor-subtitle');
    if (titleEl) titleEl.textContent = currentBuildingKey === 'ab2' ? 'Academic Block - 2' : 'Academic Block - 1';
    if (subEl) subEl.textContent = currentBuildingKey === 'ab2' ? '1ST, 2ND & 3RD FLOOR • TRIPLE-HEIGHT VOIDS' : 'Ground Floor • Courtyard, Aquarium & TT';
    document.getElementById('ab2-floor-switcher')?.classList.toggle('hidden', currentBuildingKey !== 'ab2');
    document.getElementById('indoor-floor-switcher')?.classList.add('hidden');
    document.getElementById('indoor-accessible-row')?.classList.remove('hidden');
    document.getElementById('indoor-directions')?.classList.remove('hidden');
    document.getElementById('indoor-click-bar')?.classList.add('hidden');
    document.getElementById('nav-drawer')?.classList.add('hidden');
    document.getElementById('bottom-dock')?.classList.add('hidden');
    document.getElementById('indoor-panel')?.classList.remove('hidden');

    // Update quick building switcher highlight
    document.querySelectorAll('.indoor-bldg-btn').forEach((b) => {
      b.className = b.dataset.bldg === currentBuildingKey
        ? 'indoor-bldg-btn flex-1 py-1 rounded-lg text-[10px] font-bold bg-cyan-500 text-slate-950 transition'
        : 'indoor-bldg-btn flex-1 py-1 rounded-lg text-[10px] font-semibold bg-slate-800/95 text-slate-100 border border-white/15 hover:bg-slate-700 transition';
    });

    populateDropdownsFor(currentBuildingKey);
    computeIndoorRoute();
    frameCamera(currentBuildingKey);
    setIndoorMinimized(isIndoorMobile());
    updateIndoorSheetSummary();
    showToast(currentBuildingKey === 'ab2' ? 'Academic Block - 2 • Multi-Floor View' : 'Academic Block - 1 • Ground Floor Diorama');
  }

  function exitIndoorMode() {
    if (!window.isIndoorMode) return;
    window.isIndoorMode = false;
    document.body.classList.remove('indoor-active');
    if (indoorRoot) indoorRoot.visible = false;
    savedSceneVisibility.forEach(({ obj, visible }) => { obj.visible = visible; });
    savedSceneVisibility = [];
    if (savedOutdoorState) {
      showPins = savedOutdoorState.showPins; scene.background = savedOutdoorState.bg; scene.fog = savedOutdoorState.fog;
      ambientLight.intensity = savedOutdoorState.ambientIntensity; sunLight.intensity = savedOutdoorState.sunIntensity;
      if (typeof setLightingMode === 'function') setLightingMode(isNightMode);
      camAnimPos = savedOutdoorState.camPos.clone(); camAnimTarget = savedOutdoorState.camTarget.clone();
      savedOutdoorState = null;
    }
    document.getElementById('nav-drawer')?.classList.remove('hidden');
    document.getElementById('bottom-dock')?.classList.remove('hidden');
    document.getElementById('indoor-panel')?.classList.add('hidden');
    showToast('Returned to Outdoor Campus Map');
  }

  function updateIndoorNav(elapsedSec) {
    if (!window.isIndoorMode) return;
    const curve = currentBuildingKey === 'ab2' ? ab2AnimCurve : ab1AnimCurve;
    const chevrons = currentBuildingKey === 'ab2' ? ab2Chevrons : ab1Chevrons;
    if (curve && chevrons.length) {
      chevrons.forEach((h) => {
        const t = (elapsedSec * 0.13 + h.userData.phase) % 1;
        const p = curve.getPointAt(t), look = curve.getPointAt(Math.min(1, t + 0.015));
        h.position.copy(p); if (p.distanceToSquared(look) > 1e-6) h.lookAt(look);
      });
    }
    const beacons = currentBuildingKey === 'ab2' ? ab2Beacons : ab1Beacons;
    if (beacons.length) {
      const pulse = 1 + Math.sin(elapsedSec * 3.8) * 0.2, bounce = Math.sin(elapsedSec * 4.2) * 0.4;
      beacons.forEach((b) => { b.ring.scale.set(pulse, pulse, 1); b.orb.position.y = b.baseY + bounce; });
    }
    // Animated Lift cabin traveling smoothly F1 <-> F2 <-> F3 in AB-2
    if (currentBuildingKey === 'ab2' && ab2LiftCabin && ab2ConnectorsGroup.visible) {
      const totalH = getAB2FloorGap() * 2;
      ab2LiftCabin.position.y = 2.2 + ((Math.sin(elapsedSec * 0.55) * 0.5 + 0.5) * Math.max(2, totalH - 4.4));
    }
    // Gently swimming 3D fish inside AB-1 Aquarium!
    if (currentBuildingKey === 'ab1' && ab1FishList.length) {
      ab1FishList.forEach((f) => {
        const a = elapsedSec * f.speed + f.phase;
        const nx = f.cx + Math.cos(a) * f.rx;
        const nz = f.cz + Math.sin(a) * f.rz;
        const ny = f.cy + Math.sin(a * 2.1) * 0.22;
        f.mesh.position.set(nx, ny, nz);
        f.mesh.rotation.y = -a + Math.PI / 2;
      });
    }
  }

  function getActiveRoomMeshes() {
    if (currentBuildingKey === 'ab2') {
      return ab2RoomMeshes.filter((m) => {
        const f = m.userData.room.floor;
        if (f === 1) return ab2Floor1Group.visible;
        if (f === 2) return ab2Floor2Group.visible;
        return ab2Floor3Group.visible;
      });
    }
    return ab1RoomMeshes;
  }

  function onPointerMove(e) {
    if (!window.isIndoorMode) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getActiveRoomMeshes(), false);
    const next = hits.length ? hits[0].object : null;
    if (hoveredRoom && hoveredRoom !== next) { hoveredRoom.userData.baseMat.emissive.set('#000000'); hoveredRoom.userData.baseMat.emissiveIntensity = 0; }
    if (next) { next.userData.baseMat.emissive.set(next.userData.room.accent || '#22d3ee'); next.userData.baseMat.emissiveIntensity = 0.28; renderer.domElement.style.cursor = 'pointer'; }
    else renderer.domElement.style.cursor = 'grab';
    hoveredRoom = next;
  }

  function onPointerUp(e) {
    if (!window.isIndoorMode || Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5 || e.target !== renderer.domElement) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getActiveRoomMeshes(), false);
    if (!hits.length) return;
    clickedRoom = hits[0].object.userData.room;
    const bar = document.getElementById('indoor-click-bar'), nm = document.getElementById('indoor-click-name');
    if (bar && nm) {
      nm.textContent = currentBuildingKey === 'ab2'
        ? `F${clickedRoom.floor} • ${clickedRoom.icon} ${clickedRoom.label}`
        : `${clickedRoom.icon} ${clickedRoom.label}`;
      bar.classList.remove('hidden');
    }
  }

  function isIndoorMobile() {
    return window.innerWidth <= 768;
  }

  function getActiveFloorTag() {
    if (currentBuildingKey === 'ab1') return 'GF';
    if (ab2FloorView === '1') return 'F1';
    if (ab2FloorView === '2') return 'F2';
    if (ab2FloorView === '3') return 'F3';
    if (ab2FloorView === 'exploded') return 'Exploded';
    return 'All Floors';
  }

  function updateIndoorSheetSummary() {
    const minTextEl = document.getElementById('indoor-min-text');
    if (!minTextEl) return;
    const bLabel = currentBuildingKey === 'ab2' ? 'AB-2' : 'AB-1';
    const floorTag = getActiveFloorTag();
    const dist = document.getElementById('indoor-stat-dist')?.textContent || '';
    const statsVisible = !document.getElementById('indoor-stats')?.classList.contains('hidden');
    minTextEl.textContent = (statsVisible && dist && dist !== '0 m')
      ? `${bLabel} • ${floorTag} • ${dist}`
      : `${bLabel} • ${floorTag}`;
  }

  function setIndoorMinimized(minimized) {
    const panel = document.getElementById('indoor-panel');
    const pill = document.getElementById('indoor-min-pill');
    const header = document.getElementById('indoor-desktop-header');
    const body = document.getElementById('indoor-sheet-body');
    if (!panel) return;
    const isMin = Boolean(minimized);
    panel.classList.toggle('indoor-minimized', isMin);
    panel.classList.remove('sheet-collapsed');
    // Direct inline style safety guarantees zero CSS override conflicts on mobile or desktop
    if (pill) pill.style.display = isMin ? 'flex' : 'none';
    if (header) header.style.display = isMin ? 'none' : 'flex';
    if (body) body.style.display = isMin ? 'none' : 'block';
    updateIndoorSheetSummary();
  }

  function bindIndoorUI() {
    const startSel = document.getElementById('indoor-start'), endSel = document.getElementById('indoor-end');
    if (startSel) startSel.onchange = () => { computeIndoorRoute(); updateIndoorSheetSummary(); };
    if (endSel) endSel.onchange = () => { computeIndoorRoute(); updateIndoorSheetSummary(); };
    document.getElementById('indoor-route-btn')?.addEventListener('click', () => {
      computeIndoorRoute();
      updateIndoorSheetSummary();
      if (isIndoorMobile()) setIndoorMinimized(true);
    });
    document.getElementById('btn-indoor-minimize')?.addEventListener('click', () => setIndoorMinimized(true));
    document.getElementById('btn-indoor-expand')?.addEventListener('click', () => setIndoorMinimized(false));
    document.getElementById('btn-indoor-min-exit')?.addEventListener('click', exitIndoorMode);
    document.getElementById('mobile-indoor-exit')?.addEventListener('click', exitIndoorMode);
    document.getElementById('indoor-swap')?.addEventListener('click', () => {
      if (!startSel || !endSel) return; const t = startSel.value; startSel.value = endSel.value; endSel.value = t; computeIndoorRoute(); updateIndoorSheetSummary();
    });
    document.getElementById('indoor-accessible-toggle')?.addEventListener('change', (e) => {
      accessibleOnly = Boolean(e.target.checked); computeIndoorRoute(); updateIndoorSheetSummary();
      showToast(accessibleOnly ? 'Accessible Route (Lift / Step-Free) ON' : 'Standard shortest route ON');
    });
    document.getElementById('indoor-set-start')?.addEventListener('click', () => { if (clickedRoom && startSel) { startSel.value = clickedRoom.id; computeIndoorRoute(); updateIndoorSheetSummary(); } });
    document.getElementById('indoor-set-end')?.addEventListener('click', () => { if (clickedRoom && endSel) { endSel.value = clickedRoom.id; computeIndoorRoute(); updateIndoorSheetSummary(); } });
    document.querySelectorAll('.indoor-bldg-btn').forEach((b) => b.addEventListener('click', () => enterIndoorMode(b.dataset.bldg)));
    document.querySelectorAll('.ab2-floor-btn').forEach((b) => b.addEventListener('click', () => { applyAB2FloorView(b.dataset.ab2floor, true); updateIndoorSheetSummary(); }));
    document.querySelectorAll('.indoor-floor-btn').forEach((b) => b.addEventListener('click', () => setIndoorFloor(b.dataset.floor, true)));
    document.getElementById('btn-indoor-exit-bottom')?.addEventListener('click', exitIndoorMode);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', (e) => { pointerDownPos = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointerup', onPointerUp);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindIndoorUI);
  else bindIndoorUI();

  window.enterIndoorMode = enterIndoorMode;
  window.exitIndoorMode = exitIndoorMode;
  window.setIndoorFloor = setIndoorFloor;
  window.applyAB2FloorView = applyAB2FloorView;
  window.computeIndoorRoute = computeIndoorRoute;
  window.updateIndoorNav = updateIndoorNav;
  window.syncIndoorLighting = syncIndoorLighting;
  window.findAB2Path = findAB2Path;
  window.findIndoorPath = findAB1Path;
  window.AB1_ROOMS = AB1_ROOMS;
  window.AB1_NODES = AB1_NODES;
  window.AB1_EDGES = AB1_EDGES;
  window.AB1_OUTDOOR_CONNECTORS = AB1_OUTDOOR_CONNECTORS;
  window.AB2_F1_ROOMS = AB2_F1_ROOMS;
  window.AB2_F2_ROOMS = AB2_F2_ROOMS;
  window.AB2_F3_ROOMS = AB2_F3_ROOMS;
  window.AB2_NODES = AB2_NODES;
  window.AB2_EDGES = AB2_EDGES;
  window.AB2_OUTDOOR_CONNECTORS = AB2_OUTDOOR_CONNECTORS;
})();
