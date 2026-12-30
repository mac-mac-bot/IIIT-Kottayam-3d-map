// 7. STANDALONE INDOOR NAVIGATION MODULE
// Featured:
// - Academic Block - 2 (4-Floor Ground + 1st + 2nd + 3rd Floor with Open F1->F2->F3 Atrium/Lobby Voids!)
// - Dining Hall (3-Floor Ground Student Mess + 1st Staff/Faculty Mess + 2nd Upper Student Mess!)
// - Academic Block - 1 (Ground Floor Cutaway Diorama — preserved)
//
// Features:
// - Strict exterior culling (hides ALL non-indoor scene.children on enter; exact restore on exit)
// - Perimeter 2nd & 3rd-floor slab cutouts creating real triple-height North Atrium Void & South Lobby Void in AB-2
// - Tempered glass balustrades & brushed-metal handrails overlooking the 1st-floor Central Lobby
// - 4 vertical connectors in AB-2: North Steps (A), Central Steps (B), South Steps (C), Lift (F0 <-> F1 <-> F2 <-> F3)
// - 3 vertical connectors in Dining Hall: West Steps, East Steps, Glass Lift (F0 <-> F1 <-> F2)
// - Three.js InstancedMesh interior props for silky 60 FPS (incl. Mess tables/benches, Buffet lines, Cyber Lab, VIP Dining)
// - Day/Night lighting sync (warm void skylights, buffet heat-lamps, pendant lights, cyber monitors, cafe & kiosk glow)
// - Hover highlight + Click-to-Navigate + Accessible Route (Lift Only) mode across ALL floors
// - Animated glowing 3D route tubes, directional chevrons, beacons & step-by-step directions

(function () {
  // =========================================================================
  // SHARED STATE
  // =========================================================================
  let currentBuildingKey = 'ab2'; // 'ab2' | 'ab1' | 'dining'
  let indoorRoot = null;
  let ab2Group = null;
  let ab1Group = null;
  let dhGroup = null;
  let studioGrid = null;
  let studioHemi = null;
  let studioDir = null;
  let studioWarmLights = [];
  let savedOutdoorState = null;
  let savedSceneVisibility = [];
  let hoveredRoom = null;
  let clickedRoom = null;
  let accessibleOnly = false;

  // AB-2 Multi-Floor Refs (4 Floors: Ground F0 + F1 + F2 + F3)
  const AB2_W = 92;
  const AB2_D = 156;
  const AB2_WALL_H = 5.4;
  const AB2_STACK_GAP = 16;     // realistic floor-to-floor spacing
  const AB2_EXPLODED_GAP = 42;  // generous exploded view spacing for 4 floors
  const AB2_OUTDOOR_CONNECTORS = ['R19_05', 'J_AB2_WEST', 'J_AB2_PATH_S'];

  let ab2Floor0Group = null;
  let ab2Floor1Group = null;
  let ab2Floor2Group = null;
  let ab2Floor3Group = null;
  let ab2ConnectorsGroup = null;
  let ab2LiftCabin = null;
  let ab2RouteGroup = null;
  let ab2RouteF0 = null;
  let ab2RouteF1 = null;
  let ab2RouteF2 = null;
  let ab2RouteF3 = null;
  let ab2RouteVert = null;
  let ab2FloorView = 'all'; // 'all' | '0' | '1' | '2' | '3' | 'exploded'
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
  let ab2HeatLampMat = null;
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
  // ACADEMIC BLOCK -2: FLOOR 0 (GROUND), 1, 2 & 3 ROOM DEFINITIONS
  // =========================================================================
  const AB2_F0_ROOMS = [
    // North Edge (Stores, Admin Offices, North Steps A, North Entry)
    { id: 'f0_store_nw', floor: 0, label: 'Store Room 1',       icon: '📦', cx: -37,   cz: -70,  w: 16, d: 14, color: '#cbd5e1', nightColor: '#273449', accent: '#94a3b8', type: 'store' },
    { id: 'f0_admin1',   floor: 0, label: 'Admin Office 1',     icon: '🏢', cx: -14.5, cz: -71,  w: 25, d: 12, color: '#dbeafe', nightColor: '#1e3a5f', accent: '#3b82f6', type: 'admin' },
    { id: 'f0_admin2',   floor: 0, label: 'Admin Office 2',     icon: '🗂', cx: 11,    cz: -71,  w: 24, d: 12, color: '#e0e7ff', nightColor: '#262f59', accent: '#6366f1', type: 'admin' },
    { id: 'f0_steps_n',  floor: 0, label: 'North Steps (A)',    icon: '▤',  cx: 30,    cz: -71,  w: 12, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'f0_exit_n',   floor: 0, label: 'North Entry',        icon: '↗',  cx: 40.5,  cz: -60,  w: 9,  d: 12, color: '#a5f3fc', nightColor: '#164e63', accent: '#06b6d4', type: 'exit' },
    // West Wing (Main AB-2 Mess Dining Hall + Handwash/Water + Dish-Drop)
    { id: 'f0_mess_w',   floor: 0, label: 'AB-2 Mess (West)',   icon: '🍽', cx: -37,   cz: -14,  w: 16, d: 78, color: '#fde68a', nightColor: '#45300b', accent: '#f59e0b', type: 'mess_hall', open: 'E', doorZs: [-36, -6, 18] },
    { id: 'f0_handwash', floor: 0, label: 'Handwash & Water',   icon: '🚰', cx: -37,   cz: 35,   w: 16, d: 18, color: '#bae6fd', nightColor: '#133a54', accent: '#38bdf8', type: 'handwash' },
    { id: 'f0_dishdrop', floor: 0, label: 'Dish-Drop & Wash',   icon: '🧽', cx: -37,   cz: 53,   w: 16, d: 16, color: '#cbd5e1', nightColor: '#293548', accent: '#0ea5e9', type: 'dishdrop' },
    // Center Spine (2 Glass-Front Staff Rooms, Central Steps B, Lift, Main Entrance Lobby, Serving Counter)
    { id: 'f0_staff_g1', floor: 0, label: 'Staff Room G1',      icon: '💼', cx: 0,     cz: -46,  w: 34, d: 14, color: '#bbf7d0', nightColor: '#143d29', accent: '#22c55e', type: 'office_glass' },
    { id: 'f0_staff_g2', floor: 0, label: 'Staff Room G2',      icon: '💼', cx: 0,     cz: -29,  w: 34, d: 12, color: '#a7f3d0', nightColor: '#123b32', accent: '#10b981', type: 'office_glass' },
    { id: 'f0_steps_c',  floor: 0, label: 'Central Steps (B)',  icon: '▤',  cx: -1,    cz: -17,  w: 18, d: 9,  color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f0_lift',     floor: 0, label: 'Lift (Elevator)',    icon: '⇅',  cx: 13,    cz: -17,  w: 9,  d: 9,  color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
    { id: 'f0_lobby',    floor: 0, label: 'Ground Main Entry',  icon: '🚪', cx: 0,     cz: 10,   w: 34, d: 34, color: '#e8e4dc', nightColor: '#252f3f', accent: '#22d3ee', type: 'lobby' },
    { id: 'f0_serving',  floor: 0, label: 'Mess Serving Bay',   icon: '🍲', cx: 0,     cz: 42,   w: 34, d: 22, color: '#fed7aa', nightColor: '#4c260a', accent: '#f97316', type: 'serving' },
    // East Wing (Maintenance/Store 2, Utility Washrooms & Water, Dining Annex)
    { id: 'f0_maint',    floor: 0, label: 'Maintenance / Store 2', icon: '🧰', cx: 37, cz: -36,  w: 16, d: 26, color: '#94a3b8', nightColor: '#263345', accent: '#64748b', type: 'store' },
    { id: 'f0_boys_wc',  floor: 0, label: 'Boys Washroom (G)',  icon: '♂',  cx: 37,    cz: -11,  w: 16, d: 14, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'f0_water',    floor: 0, label: 'Drinking Water (G)', icon: '💧', cx: 37,    cz: 2,    w: 16, d: 10, color: '#7dd3fc', nightColor: '#123850', accent: '#38bdf8', type: 'water' },
    { id: 'f0_girls_wc', floor: 0, label: 'Girls Washroom (G)', icon: '♀',  cx: 37,    cz: 15,   w: 16, d: 14, color: '#e2b6c2', nightColor: '#4a2632', accent: '#f472b6', type: 'restroom_f' },
    { id: 'f0_mess_e',   floor: 0, label: 'Dining Annex (E)',   icon: '🍽', cx: 37,    cz: 41,   w: 16, d: 34, color: '#fef08a', nightColor: '#42360c', accent: '#eab308', type: 'mess_hall', open: 'W', doorZs: [34, 49] },
    // South Edge (South Exit, South Steps C, South Dining Hall)
    { id: 'f0_exit_s',   floor: 0, label: 'South Exit',         icon: '↙',  cx: -40,   cz: 70,   w: 9,  d: 12, color: '#a5f3fc', nightColor: '#164e63', accent: '#06b6d4', type: 'exit' },
    { id: 'f0_steps_s',  floor: 0, label: 'South Steps (C)',    icon: '▤',  cx: -26,   cz: 70.5, w: 16, d: 12, color: '#64748b', nightColor: '#273449', accent: '#f59e0b', type: 'stairs' },
    { id: 'f0_mess_s',   floor: 0, label: 'AB-2 Mess Hall (S)', icon: '🍽', cx: 14,    cz: 70.5, w: 60, d: 13, color: '#fcd34d', nightColor: '#4a2e08', accent: '#f59e0b', type: 'mess_hall_h', doorXs: [-4, 30] },
  ];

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

  const AB2_ALL_ROOMS = AB2_F0_ROOMS.concat(AB2_F1_ROOMS, AB2_F2_ROOMS, AB2_F3_ROOMS);

  // =========================================================================
  // MULTI-FLOOR AB-2 DIJKSTRA GRAPH (F0 + F1 + F2 + F3 + 4 Vertical Connectors)
  // =========================================================================
  const AB2_NODES = {
    // --- FLOOR 0 (GROUND FLOOR: Mess, Staff Rooms, Admin Offices, Stores, Main Entry) ---
    // Floor 0 corridor nodes sit strictly in open walkways (south corridor moved to Z=62.5 to clear Dish-Drop!)
    f0_c_nw: { floor: 0, xz: [-23.5, -60], isTransit: true }, f0_c_n_adm1: { floor: 0, xz: [-14.5, -60], isTransit: true }, f0_c_n_adm2: { floor: 0, xz: [11, -60], isTransit: true }, f0_c_n_st: { floor: 0, xz: [23.5, -60], isTransit: true }, f0_c_ne: { floor: 0, xz: [23.5, -55], isTransit: true },
    f0_c_w_st1: { floor: 0, xz: [-23.5, -46], isTransit: true }, f0_c_w_mw1: { floor: 0, xz: [-23.5, -36], isTransit: true }, f0_c_w_st2: { floor: 0, xz: [-23.5, -29], isTransit: true }, f0_c_w_c1: { floor: 0, xz: [-23.5, -11], isTransit: true },
    f0_c_w_mw2: { floor: 0, xz: [-23.5, -6], isTransit: true }, f0_c_w_lob: { floor: 0, xz: [-23.5, 10], isTransit: true }, f0_c_w_mw3: { floor: 0, xz: [-23.5, 18], isTransit: true }, f0_c_w_c2: { floor: 0, xz: [-23.5, 29], isTransit: true },
    f0_c_w_hw: { floor: 0, xz: [-23.5, 35], isTransit: true }, f0_c_w_srv: { floor: 0, xz: [-23.5, 42], isTransit: true }, f0_c_w_dd: { floor: 0, xz: [-23.5, 53], isTransit: true }, f0_c_sw: { floor: 0, xz: [-23.5, 62.5], isTransit: true },
    f0_c_e_st1: { floor: 0, xz: [23.5, -46], isTransit: true }, f0_c_e_mnt: { floor: 0, xz: [23.5, -36], isTransit: true }, f0_c_e_st2: { floor: 0, xz: [23.5, -29], isTransit: true }, f0_c_e_c1: { floor: 0, xz: [23.5, -11], isTransit: true },
    f0_c_e_wat: { floor: 0, xz: [23.5, 2], isTransit: true }, f0_c_e_lob: { floor: 0, xz: [23.5, 10], isTransit: true }, f0_c_e_grl: { floor: 0, xz: [23.5, 15], isTransit: true },
    f0_c_e_c2: { floor: 0, xz: [23.5, 29], isTransit: true }, f0_c_e_anx1: { floor: 0, xz: [23.5, 34], isTransit: true }, f0_c_e_srv: { floor: 0, xz: [23.5, 42], isTransit: true }, f0_c_e_anx2: { floor: 0, xz: [23.5, 49], isTransit: true }, f0_c_se: { floor: 0, xz: [23.5, 62.5], isTransit: true },
    f0_c_mid1_c: { floor: 0, xz: [-1, -11], isTransit: true }, f0_c_mid1_l: { floor: 0, xz: [13, -11], isTransit: true }, f0_c_mid2_c: { floor: 0, xz: [0, 29], isTransit: true },
    f0_c_s_exit: { floor: 0, xz: [-40, 62.5], isTransit: true }, f0_c_s_st: { floor: 0, xz: [-26, 62.5], isTransit: true }, f0_c_s_mw: { floor: 0, xz: [-4, 62.5], isTransit: true }, f0_c_s_srv: { floor: 0, xz: [0, 62.5], isTransit: true }, f0_c_s_me: { floor: 0, xz: [30, 62.5], isTransit: true },
    // Ground Floor room nodes (isTransit=false except stairs/lift/exits/lobby)
    f0_store_nw: { floor: 0, xz: [-37, -69], isTransit: false }, f0_admin1: { floor: 0, xz: [-14.5, -70], isTransit: false }, f0_admin2: { floor: 0, xz: [11, -70], isTransit: false },
    f0_steps_n: { floor: 0, xz: [30, -70], isTransit: true }, f0_exit_n: { floor: 0, xz: [40.5, -60], isTransit: true },
    f0_mess_w: { floor: 0, xz: [-37, -14], isTransit: false }, f0_handwash: { floor: 0, xz: [-37, 35], isTransit: false }, f0_dishdrop: { floor: 0, xz: [-37, 53], isTransit: false },
    f0_staff_g1: { floor: 0, xz: [0, -46], isTransit: false }, f0_staff_g2: { floor: 0, xz: [0, -29], isTransit: false },
    f0_steps_c: { floor: 0, xz: [-1, -17], isTransit: true }, f0_lift: { floor: 0, xz: [13, -17], isTransit: true },
    f0_lobby: { floor: 0, xz: [0, 10], isTransit: true }, f0_serving: { floor: 0, xz: [0, 42], isTransit: false },
    f0_maint: { floor: 0, xz: [37, -36], isTransit: false }, f0_boys_wc: { floor: 0, xz: [37, -11], isTransit: false }, f0_water: { floor: 0, xz: [37, 2], isTransit: false }, f0_girls_wc: { floor: 0, xz: [37, 15], isTransit: false }, f0_mess_e: { floor: 0, xz: [37, 41], isTransit: false },
    f0_exit_s: { floor: 0, xz: [-40, 70], isTransit: true }, f0_steps_s: { floor: 0, xz: [-26, 70], isTransit: true }, f0_mess_s: { floor: 0, xz: [14, 70], isTransit: false },

    // --- FLOOR 1 (south corridor moved to Z=62.5 to clear BB 201(R) & IT Support!) ---
    c_nw: { floor: 1, xz: [-24, -60], isTransit: true }, c_n_med: { floor: 1, xz: [-12, -60], isTransit: true }, c_n_mid: { floor: 1, xz: [6, -60], isTransit: true }, c_n_st: { floor: 1, xz: [23, -60], isTransit: true }, c_ne: { floor: 1, xz: [23, -55], isTransit: true },
    c_w_202n: { floor: 1, xz: [-23.5, -51], isTransit: true }, c_w_202s: { floor: 1, xz: [-23.5, -24], isTransit: true }, c_w_c1: { floor: 1, xz: [-23.5, -11], isTransit: true }, c_w_201n: { floor: 1, xz: [-23.5, -7], isTransit: true },
    c_w_st1: { floor: 1, xz: [-23.5, 1], isTransit: true }, c_w_mid: { floor: 1, xz: [-23.5, 11], isTransit: true }, c_w_201s: { floor: 1, xz: [-23.5, 19], isTransit: true }, c_w_st2: { floor: 1, xz: [-23.5, 20], isTransit: true },
    c_w_lob: { floor: 1, xz: [-23.5, 42], isTransit: true }, c_w_201r: { floor: 1, xz: [-23.5, 52], isTransit: true }, c_sw: { floor: 1, xz: [-23.5, 62.5], isTransit: true },
    c_e_204n: { floor: 1, xz: [23.5, -47], isTransit: true }, c_e_204s: { floor: 1, xz: [23.5, -20], isTransit: true }, c_e_c1: { floor: 1, xz: [23.5, -11], isTransit: true }, c_e_wat: { floor: 1, xz: [23.5, -4], isTransit: true },
    c_e_st1: { floor: 1, xz: [23.5, 1], isTransit: true }, c_e_mid: { floor: 1, xz: [23.5, 11], isTransit: true }, c_e_boy: { floor: 1, xz: [23.5, 13], isTransit: true }, c_e_st2: { floor: 1, xz: [23.5, 20], isTransit: true },
    c_e_grl: { floor: 1, xz: [23.5, 32], isTransit: true }, c_e_lob: { floor: 1, xz: [23.5, 42], isTransit: true }, c_e_it: { floor: 1, xz: [23.5, 51], isTransit: true }, c_se: { floor: 1, xz: [23.5, 62.5], isTransit: true },
    c_mid1_w: { floor: 1, xz: [-11, -11], isTransit: true }, c_mid1_c: { floor: 1, xz: [-1, -11], isTransit: true }, c_mid1_l: { floor: 1, xz: [13, -11], isTransit: true }, c_mid2_c: { floor: 1, xz: [0, 11], isTransit: true },
    c_s_exit: { floor: 1, xz: [-40, 62.5], isTransit: true }, c_s_st: { floor: 1, xz: [-26, 62.5], isTransit: true }, c_s_labw: { floor: 1, xz: [-4, 62.5], isTransit: true }, c_s_lob: { floor: 1, xz: [0, 62.5], isTransit: true }, c_s_labe: { floor: 1, xz: [32, 62.5], isTransit: true },
    sccoops: { floor: 1, xz: [-37, -69], isTransit: false }, medical: { floor: 1, xz: [-12, -70], isTransit: false }, steps_n: { floor: 1, xz: [30, -70], isTransit: true }, exit_n: { floor: 1, xz: [40, -60], isTransit: true },
    bb202: { floor: 1, xz: [-37, -38], isTransit: false }, bb201: { floor: 1, xz: [-37, 6], isTransit: false }, bb201r: { floor: 1, xz: [-37, 45], isTransit: false },
    atrium: { floor: 1, xz: [2, -38], isTransit: false }, steps_c: { floor: 1, xz: [-1, -17], isTransit: true }, lift: { floor: 1, xz: [13, -17], isTransit: true },
    staff1: { floor: 1, xz: [0, 1], isTransit: false }, staff2: { floor: 1, xz: [0, 20], isTransit: false }, lobby: { floor: 1, xz: [0, 42], isTransit: true },
    bb204: { floor: 1, xz: [37, -33], isTransit: false }, water: { floor: 1, xz: [37, -4], isTransit: false }, boys_wc: { floor: 1, xz: [37, 13], isTransit: false }, girls_wc: { floor: 1, xz: [37, 32], isTransit: false }, it_support: { floor: 1, xz: [37, 51], isTransit: false },
    exit_s: { floor: 1, xz: [-40, 70], isTransit: true }, steps_s: { floor: 1, xz: [-26, 70], isTransit: true }, cs_lab: { floor: 1, xz: [14, 70], isTransit: false },

    // --- FLOOR 2 (Perimeter balcony corridors around open voids; south corridor at Z=62.5) ---
    f2_c_nw: { floor: 2, xz: [-23.5, -60], isTransit: true }, f2_c_n_w: { floor: 2, xz: [-14, -60], isTransit: true }, f2_c_n_e: { floor: 2, xz: [10, -60], isTransit: true }, f2_c_n_st: { floor: 2, xz: [23.5, -60], isTransit: true },
    f2_c_w_302n: { floor: 2, xz: [-23.5, -51], isTransit: true }, f2_c_w_302s: { floor: 2, xz: [-23.5, -24], isTransit: true }, f2_c_w_c1: { floor: 2, xz: [-23.5, -11], isTransit: true },
    f2_c_w_301n: { floor: 2, xz: [-23.5, -6], isTransit: true }, f2_c_w_st3: { floor: 2, xz: [-23.5, 1], isTransit: true }, f2_c_w_mid: { floor: 2, xz: [-23.5, 11], isTransit: true },
    f2_c_w_st4: { floor: 2, xz: [-23.5, 20], isTransit: true }, f2_c_w_301s: { floor: 2, xz: [-23.5, 22], isTransit: true }, f2_c_sw: { floor: 2, xz: [-23.5, 62.5], isTransit: true },
    f2_c_e_304n: { floor: 2, xz: [23.5, -47], isTransit: true }, f2_c_e_304s: { floor: 2, xz: [23.5, -20], isTransit: true }, f2_c_e_c1: { floor: 2, xz: [23.5, -11], isTransit: true },
    f2_c_e_boy: { floor: 2, xz: [23.5, -2], isTransit: true }, f2_c_e_st3: { floor: 2, xz: [23.5, 1], isTransit: true }, f2_c_e_wat: { floor: 2, xz: [23.5, 11], isTransit: true },
    f2_c_e_st4: { floor: 2, xz: [23.5, 20], isTransit: true }, f2_c_e_grl: { floor: 2, xz: [23.5, 24], isTransit: true }, f2_c_e_305: { floor: 2, xz: [23.5, 44], isTransit: true }, f2_c_se: { floor: 2, xz: [23.5, 62.5], isTransit: true },
    f2_c_mid1_c: { floor: 2, xz: [-1, -11], isTransit: true }, f2_c_mid1_l: { floor: 2, xz: [13, -11], isTransit: true }, f2_c_mid2_c: { floor: 2, xz: [0, 11], isTransit: true },
    f2_c_s_st: { floor: 2, xz: [-26, 62.5], isTransit: true }, f2_c_s_lab: { floor: 2, xz: [-2, 62.5], isTransit: true },
    f2_utility: { floor: 2, xz: [-37, -69], isTransit: false }, f2_bb303: { floor: 2, xz: [-2, -70], isTransit: false }, f2_steps_n: { floor: 2, xz: [30, -70], isTransit: true },
    f2_bb302: { floor: 2, xz: [-37, -38], isTransit: false }, f2_bb301: { floor: 2, xz: [-37, 8], isTransit: false },
    f2_steps_c: { floor: 2, xz: [-1, -17], isTransit: true }, f2_lift: { floor: 2, xz: [13, -17], isTransit: true },
    f2_staff3: { floor: 2, xz: [0, 1], isTransit: false }, f2_staff4: { floor: 2, xz: [0, 20], isTransit: false },
    f2_bb304: { floor: 2, xz: [37, -33], isTransit: false }, f2_boys_wc: { floor: 2, xz: [37, -2], isTransit: false }, f2_water: { floor: 2, xz: [37, 11], isTransit: false }, f2_girls_wc: { floor: 2, xz: [37, 24], isTransit: false }, f2_bb305: { floor: 2, xz: [37, 48], isTransit: false },
    f2_steps_s: { floor: 2, xz: [-26, 70], isTransit: true }, f2_cs_lab: { floor: 2, xz: [14, 70], isTransit: false },

    // --- FLOOR 3 (Perimeter balcony corridors around triple-height open voids; south corridor at Z=62.5!) ---
    f3_c_nw: { floor: 3, xz: [-23.5, -60], isTransit: true }, f3_c_n_w: { floor: 3, xz: [-14, -60], isTransit: true }, f3_c_n_e: { floor: 3, xz: [10, -60], isTransit: true }, f3_c_n_st: { floor: 3, xz: [23.5, -60], isTransit: true },
    f3_c_w_302n: { floor: 3, xz: [-23.5, -51], isTransit: true }, f3_c_w_302s: { floor: 3, xz: [-23.5, -24], isTransit: true }, f3_c_w_c1: { floor: 3, xz: [-23.5, -11], isTransit: true },
    f3_c_w_301n: { floor: 3, xz: [-23.5, -7], isTransit: true }, f3_c_w_st5: { floor: 3, xz: [-23.5, 1], isTransit: true }, f3_c_w_mid: { floor: 3, xz: [-23.5, 11], isTransit: true },
    f3_c_w_301s: { floor: 3, xz: [-23.5, 19], isTransit: true }, f3_c_w_st6: { floor: 3, xz: [-23.5, 20], isTransit: true }, f3_c_w_301r: { floor: 3, xz: [-23.5, 52], isTransit: true }, f3_c_sw: { floor: 3, xz: [-23.5, 62.5], isTransit: true },
    f3_c_e_304n: { floor: 3, xz: [23.5, -47], isTransit: true }, f3_c_e_304s: { floor: 3, xz: [23.5, -20], isTransit: true }, f3_c_e_c1: { floor: 3, xz: [23.5, -11], isTransit: true },
    f3_c_e_boy: { floor: 3, xz: [23.5, -2], isTransit: true }, f3_c_e_st5: { floor: 3, xz: [23.5, 1], isTransit: true }, f3_c_e_wat: { floor: 3, xz: [23.5, 11], isTransit: true },
    f3_c_e_st6: { floor: 3, xz: [23.5, 20], isTransit: true }, f3_c_e_grl: { floor: 3, xz: [23.5, 24], isTransit: true },
    f3_c_e_305n: { floor: 3, xz: [23.5, 41], isTransit: true }, f3_c_e_305s: { floor: 3, xz: [23.5, 55], isTransit: true }, f3_c_se: { floor: 3, xz: [23.5, 62.5], isTransit: true },
    f3_c_mid1_c: { floor: 3, xz: [-1, -11], isTransit: true }, f3_c_mid1_l: { floor: 3, xz: [13, -11], isTransit: true }, f3_c_mid2_c: { floor: 3, xz: [0, 11], isTransit: true },
    f3_c_s_st: { floor: 3, xz: [-26, 62.5], isTransit: true }, f3_c_s_labw: { floor: 3, xz: [-4, 62.5], isTransit: true }, f3_c_s_labe: { floor: 3, xz: [32, 62.5], isTransit: true },
    f3_study_nook: { floor: 3, xz: [-37, -69], isTransit: false }, f3_bc303: { floor: 3, xz: [-2, -70], isTransit: false }, f3_steps_n: { floor: 3, xz: [30, -70], isTransit: true },
    f3_bc302: { floor: 3, xz: [-37, -38], isTransit: false }, f3_bc301: { floor: 3, xz: [-37, 6], isTransit: false }, f3_bc301r: { floor: 3, xz: [-37, 45], isTransit: false },
    f3_steps_c: { floor: 3, xz: [-1, -17], isTransit: true }, f3_lift: { floor: 3, xz: [13, -17], isTransit: true },
    f3_staff5: { floor: 3, xz: [0, 1], isTransit: false }, f3_staff6: { floor: 3, xz: [0, 20], isTransit: false },
    f3_bc304: { floor: 3, xz: [37, -33], isTransit: false }, f3_boys_wc: { floor: 3, xz: [37, -2], isTransit: false }, f3_water: { floor: 3, xz: [37, 11], isTransit: false }, f3_girls_wc: { floor: 3, xz: [37, 24], isTransit: false }, f3_bc305: { floor: 3, xz: [37, 48], isTransit: false },
    f3_steps_s: { floor: 3, xz: [-26, 70], isTransit: true }, f3_cyber_lab: { floor: 3, xz: [14, 70], isTransit: false },
  };

  // [a, b, isStairs?]
  const AB2_EDGES = [
    // Floor 0 (Ground Floor) corridors
    ['f0_c_nw','f0_c_n_adm1'],['f0_c_n_adm1','f0_c_n_adm2'],['f0_c_n_adm2','f0_c_n_st'],['f0_c_n_st','f0_c_ne'],
    ['f0_c_nw','f0_c_w_st1'],['f0_c_w_st1','f0_c_w_mw1'],['f0_c_w_mw1','f0_c_w_st2'],['f0_c_w_st2','f0_c_w_c1'],
    ['f0_c_w_c1','f0_c_w_mw2'],['f0_c_w_mw2','f0_c_w_lob'],['f0_c_w_lob','f0_c_w_mw3'],['f0_c_w_mw3','f0_c_w_c2'],
    ['f0_c_w_c2','f0_c_w_hw'],['f0_c_w_hw','f0_c_w_srv'],['f0_c_w_srv','f0_c_w_dd'],['f0_c_w_dd','f0_c_sw'],
    ['f0_c_ne','f0_c_e_st1'],['f0_c_e_st1','f0_c_e_mnt'],['f0_c_e_mnt','f0_c_e_st2'],['f0_c_e_st2','f0_c_e_c1'],
    ['f0_c_e_c1','f0_c_e_wat'],['f0_c_e_wat','f0_c_e_lob'],['f0_c_e_lob','f0_c_e_grl'],['f0_c_e_grl','f0_c_e_c2'],
    ['f0_c_e_c2','f0_c_e_anx1'],['f0_c_e_anx1','f0_c_e_srv'],['f0_c_e_srv','f0_c_e_anx2'],['f0_c_e_anx2','f0_c_se'],
    ['f0_c_w_c1','f0_c_mid1_c'],['f0_c_mid1_c','f0_c_mid1_l'],['f0_c_mid1_l','f0_c_e_c1'],
    ['f0_c_w_c2','f0_c_mid2_c'],['f0_c_mid2_c','f0_c_e_c2'],
    ['f0_c_s_exit','f0_c_s_st'],['f0_c_s_st','f0_c_sw'],['f0_c_sw','f0_c_s_mw'],['f0_c_s_mw','f0_c_s_srv'],['f0_c_s_srv','f0_c_se'],['f0_c_se','f0_c_s_me'],
    // Floor 0 rooms
    ['f0_store_nw','f0_c_nw'],['f0_admin1','f0_c_n_adm1'],['f0_admin2','f0_c_n_adm2'],
    ['f0_steps_n','f0_c_n_st'],['f0_exit_n','f0_c_n_st'],['f0_exit_n','f0_c_ne'],
    ['f0_mess_w','f0_c_w_mw1'],['f0_mess_w','f0_c_w_mw2'],['f0_mess_w','f0_c_w_mw3'],
    ['f0_handwash','f0_c_w_hw'],['f0_dishdrop','f0_c_w_dd'],
    ['f0_staff_g1','f0_c_w_st1'],['f0_staff_g1','f0_c_e_st1'],['f0_staff_g2','f0_c_w_st2'],['f0_staff_g2','f0_c_e_st2'],
    ['f0_steps_c','f0_c_mid1_c'],['f0_lift','f0_c_mid1_l'],
    ['f0_lobby','f0_c_w_lob'],['f0_lobby','f0_c_e_lob'],['f0_lobby','f0_c_mid2_c'],
    ['f0_serving','f0_c_mid2_c'],['f0_serving','f0_c_w_srv'],['f0_serving','f0_c_e_srv'],['f0_serving','f0_c_s_srv'],
    ['f0_maint','f0_c_e_mnt'],['f0_boys_wc','f0_c_e_c1'],['f0_water','f0_c_e_wat'],['f0_girls_wc','f0_c_e_grl'],
    ['f0_mess_e','f0_c_e_anx1'],['f0_mess_e','f0_c_e_anx2'],
    ['f0_exit_s','f0_c_s_exit'],['f0_steps_s','f0_c_s_st'],['f0_mess_s','f0_c_s_mw'],['f0_mess_s','f0_c_s_me'],

    // === 4 VERTICAL CONNECTORS (F0 <-> F1) ===
    ['f0_steps_n', 'steps_n', true],   // Staircase A (stairs)
    ['f0_steps_c', 'steps_c', true],   // Staircase B (stairs)
    ['f0_steps_s', 'steps_s', true],   // Staircase C (stairs)
    ['f0_lift',    'lift',    false],  // Lift / Elevator (accessible!)

    // Floor 1 corridors
    ['c_nw','c_n_med'],['c_n_med','c_n_mid'],['c_n_mid','c_n_st'],['c_n_st','c_ne'],['c_nw','c_w_202n'],['c_ne','c_e_204n'],
    ['c_w_202n','c_w_202s'],['c_w_202s','c_w_c1'],['c_w_c1','c_w_201n'],['c_w_201n','c_w_st1'],['c_w_st1','c_w_mid'],
    ['c_w_mid','c_w_201s'],['c_w_201s','c_w_st2'],['c_w_st2','c_w_lob'],['c_w_lob','c_w_201r'],['c_w_201r','c_sw'],
    ['c_e_204n','c_e_204s'],['c_e_204s','c_e_c1'],['c_e_c1','c_e_wat'],['c_e_wat','c_e_st1'],['c_e_st1','c_e_mid'],
    ['c_e_mid','c_e_boy'],['c_e_boy','c_e_st2'],['c_e_st2','c_e_grl'],['c_e_grl','c_e_lob'],['c_e_lob','c_e_it'],['c_e_it','c_se'],
    ['c_w_c1','c_mid1_w'],['c_mid1_w','c_mid1_c'],['c_mid1_c','c_mid1_l'],['c_mid1_l','c_e_c1'],
    ['c_w_mid','c_mid2_c'],['c_mid2_c','c_e_mid'],
    ['c_s_exit','c_s_st'],['c_s_st','c_sw'],['c_sw','c_s_labw'],['c_s_labw','c_s_lob'],['c_s_lob','c_se'],['c_se','c_s_labe'],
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
    return floorNum * getAB2FloorGap();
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
        // STRICT NO PASS-THROUGH RULE: never cut through an unrelated room/classroom/mess area!
        if (edge.id !== endId && !AB2_NODES[edge.id].isTransit) continue;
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

  function ab2FloorName(f) {
    return f === 0 ? 'Ground Floor' : `Floor ${f}`;
  }

  function buildAB2Directions(res) {
    const p = res.path;
    if (p.length < 2) return ['You are already at your destination.'];
    const out = [`Start at ${AB2_NAMES[p[0]] || p[0]}.`];
    const startF = AB2_NODES[p[0]].floor;
    const endF = AB2_NODES[p[p.length - 1]].floor;
    const trans = res.transitions || [];

    if (res.crossFloor && trans.length) {
      // Group consecutive transitions using the same vertical shaft (e.g. F0 -> F1 -> F2 -> F3 via Lift)
      const grouped = [];
      trans.forEach((tr) => {
        const last = grouped[grouped.length - 1];
        if (last && last.connector === tr.connector && last.toFloor === tr.fromFloor) {
          last.toFloor = tr.toFloor;
        } else {
          grouped.push({ ...tr });
        }
      });

      out.push(`Walk along the ${ab2FloorName(startF)} ${startF > 1 ? 'balcony ' : ''}corridor to ${grouped[0].connector}.`);
      grouped.forEach((g, idx) => {
        const dir = g.toFloor > g.fromFloor ? 'up' : 'down';
        out.push(`Take ${g.connector} ${dir} from ${ab2FloorName(g.fromFloor)} to ${ab2FloorName(g.toFloor)}.`);
        if (idx < grouped.length - 1) {
          out.push(`Walk across ${ab2FloorName(g.toFloor)} to ${grouped[idx + 1].connector}.`);
        }
      });
      out.push(`Follow the ${ab2FloorName(endF)} ${endF > 1 ? 'balcony ' : ''}corridor.`);
    } else {
      out.push(`Walk along the ${ab2FloorName(startF)} ${startF > 1 ? 'balcony ' : ''}corridor following the glowing path.`);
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

  function createSharpPathCurve(pts) {
    const cp = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i].distanceToSquared(pts[i + 1]) > 1e-6) {
        cp.add(new THREE.LineCurve3(pts[i].clone(), pts[i + 1].clone()));
      }
    }
    return cp;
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
    const accent = floorNum === 0 ? '#f59e0b' : (floorNum === 1 ? '#22d3ee' : (floorNum === 2 ? '#c084fc' : '#34d399'));
    const wallCapMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const darkFeatureMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.4 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65, metalness: 0.2 });

    const addSlabRect = (cx, cz, w, d) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), slabMat);
      s.position.set(cx, -0.7, cz); s.receiveShadow = true; g.add(s);
      const cf = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), shared.corridorMat);
      cf.rotation.x = -Math.PI / 2; cf.position.set(cx, 0.08, cz); cf.receiveShadow = true; g.add(cf);
      const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.1, 1.45, d + 0.1)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: floorNum <= 1 ? 0.9 : 0.78 }));
      rim.position.set(cx, -0.7, cz); g.add(rim);
    };

    if (floorNum <= 1) {
      // Solid slab for Ground (F0) & 1st Floor (F1)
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
    addWall(floorNum <= 1 ? 8 : 0, AB2_D / 2, floorNum <= 1 ? AB2_W - 16 : AB2_W, 0.8);
    addWall(-AB2_W / 2, floorNum <= 1 ? -6 : 0, 0.8, floorNum <= 1 ? AB2_D - 12 : AB2_D);
    addWall(AB2_W / 2, floorNum <= 1 ? 10 : 0, 0.8, floorNum <= 1 ? AB2_D - 20 : AB2_D);

    // Dark architectural feature wall on West of Floor 1 Open Atrium
    if (floorNum === 1) addWall(-14.6, -39, 5.8, 34, AB2_WALL_H + 0.5, darkFeatureMat);

    // Instanced prop collectors for this floor
    const desks = [], chairs = [], monitors = [], cyberMonitors = [], cyberRacks = [], cyberLeds = [], pots = [], leaves = [], sofas = [], coolers = [], crates = [];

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
      } else if (r.type === 'office_glass') {
        addWall(r.cx, r.cz - hd, r.w, t);
        addGlassRailing(r.cx, r.cz + hd, r.w - 2, 0.35, 4.1);
        [-10, 0, 10].forEach((dx) => {
          desks.push({ x: r.cx + dx, y: 0.95, z: r.cz - 0.6, sx: 5.5, sy: 0.4, sz: 2.5 });
          chairs.push({ x: r.cx + dx, y: 0.7, z: r.cz + 1.5, sx: 1.0, sy: 1.2, sz: 1.0 });
          monitors.push({ x: r.cx + dx, y: 1.65, z: r.cz - 1.1, sx: 1.2, sy: 0.85, sz: 0.16 });
        });
      } else if (r.type === 'admin') {
        addWall(r.cx - hw, r.cz, t, r.d); addWall(r.cx + hw, r.cz, t, r.d);
        addGlassRailing(r.cx - 5, r.cz + hd, 8, 0.35, 4.0);
        addGlassRailing(r.cx + 7, r.cz + hd, 8, 0.35, 4.0);
        // Reception & office workstations + filing cabinets
        desks.push({ x: r.cx - 5.5, y: 0.95, z: r.cz - 1.2, sx: 6.5, sy: 0.4, sz: 2.4 });
        desks.push({ x: r.cx + 5.5, y: 0.95, z: r.cz - 1.2, sx: 6.5, sy: 0.4, sz: 2.4 });
        monitors.push({ x: r.cx - 5.5, y: 1.65, z: r.cz - 1.6, sx: 1.3, sy: 0.85, sz: 0.16 });
        monitors.push({ x: r.cx + 5.5, y: 1.65, z: r.cz - 1.6, sx: 1.3, sy: 0.85, sz: 0.16 });
        chairs.push({ x: r.cx - 5.5, y: 0.65, z: r.cz + 1.0, sx: 1.0, sy: 1.1, sz: 1.0 });
        chairs.push({ x: r.cx + 5.5, y: 0.65, z: r.cz + 1.0, sx: 1.0, sy: 1.1, sz: 1.0 });
        coolers.push({ x: r.cx - hw + 2.2, y: 1.85, z: r.cz - 2.6, sx: 2.0, sy: 3.4, sz: 2.2 });
        coolers.push({ x: r.cx + hw - 2.2, y: 1.85, z: r.cz - 2.6, sx: 2.0, sy: 3.4, sz: 2.2 });
      } else if (r.type === 'store') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        const rows = r.d > 18 ? 3 : 2;
        for (let i = 0; i < rows; i++) {
          const rz = r.cz - hd + 4.5 + i * 7.5;
          coolers.push({ x: r.cx + 3.2, y: 1.9, z: rz, sx: 6.5, sy: 3.6, sz: 1.6 });
          crates.push({ x: r.cx - 3.6, y: 0.9, z: rz, sx: 2.4, sy: 1.6, sz: 2.2 });
          crates.push({ x: r.cx - 3.6, y: 2.35, z: rz + 0.4, sx: 1.8, sy: 1.2, sz: 1.8 });
        }
      } else if (r.type === 'mess_hall') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        const wallX = r.open === 'E' ? r.cx + hw : r.cx - hw;
        const doors = (r.doorZs || []).slice().sort((a, b) => a - b);
        let cur = r.cz - hd;
        doors.forEach((dz) => {
          if (dz - 2.6 > cur) addGlassRailing(wallX, (cur + dz - 2.6) / 2, 0.4, dz - 2.6 - cur, 3.8);
          cur = dz + 2.6;
        });
        if (r.cz + hd > cur) addGlassRailing(wallX, (cur + r.cz + hd) / 2, 0.4, r.cz + hd - cur, 3.8);
        const rows = Math.max(3, Math.floor((r.d - 8) / 8.5));
        for (let i = 0; i < rows; i++) {
          const rz = r.cz - hd + 6 + i * 8.4;
          desks.push({ x: r.cx, y: 1.0, z: rz, sx: 10.2, sy: 0.35, sz: 2.6 });
          chairs.push({ x: r.cx, y: 0.58, z: rz - 2.0, sx: 9.8, sy: 0.5, sz: 1.0 });
          chairs.push({ x: r.cx, y: 0.58, z: rz + 2.0, sx: 9.8, sy: 0.5, sz: 1.0 });
        }
      } else if (r.type === 'mess_hall_h') {
        const doors = (r.doorXs || [-4, 30]).slice().sort((a, b) => a - b);
        let cur = r.cx - hw;
        doors.forEach((dx) => {
          if (dx - 2.8 > cur) addGlassRailing((cur + dx - 2.8) / 2, r.cz - hd, dx - 2.8 - cur, 0.4, 3.8);
          cur = dx + 2.8;
        });
        if (r.cx + hw > cur) addGlassRailing((cur + r.cx + hw) / 2, r.cz - hd, r.cx + hw - cur, 0.4, 3.8);
        [-20, -6, 8, 22].forEach((dx) => {
          desks.push({ x: r.cx + dx, y: 1.0, z: r.cz, sx: 10.2, sy: 0.35, sz: 2.6 });
          chairs.push({ x: r.cx + dx, y: 0.58, z: r.cz - 2.0, sx: 9.6, sy: 0.5, sz: 1.0 });
          chairs.push({ x: r.cx + dx, y: 0.58, z: r.cz + 2.0, sx: 9.6, sy: 0.5, sz: 1.0 });
        });
      } else if (r.type === 'serving') {
        addWall(r.cx, r.cz - hd, 14, t);
        // Glowing warm serving counter + steel chafing trays + queue rail
        const counter = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 3.6), shared.heatLampMat);
        counter.position.set(r.cx, 1.1, r.cz - 2.5); g.add(counter);
        [-9, -4.5, 0, 4.5, 9].forEach((tx) => {
          coolers.push({ x: r.cx + tx, y: 2.4, z: r.cz - 2.5, sx: 2.8, sy: 0.55, sz: 2.0 });
        });
        const rail = new THREE.Mesh(new THREE.BoxGeometry(22, 0.18, 0.18), shared.steelMat);
        rail.position.set(r.cx, 1.9, r.cz + 3.2); g.add(rail);
        desks.push({ x: r.cx - 8, y: 0.85, z: r.cz + 6.5, sx: 6.5, sy: 0.3, sz: 2.0 });
        desks.push({ x: r.cx + 8, y: 0.85, z: r.cz + 6.5, sx: 6.5, sy: 0.3, sz: 2.0 });
      } else if (r.type === 'handwash') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx, r.cz + hd, r.w, t);
        [-5.2, -1.7, 1.7, 5.2].forEach((dz) => {
          coolers.push({ x: r.cx - 4.2, y: 1.25, z: r.cz + dz, sx: 2.2, sy: 2.0, sz: 2.2 });
        });
        coolers.push({ x: r.cx + 4.4, y: 1.6, z: r.cz - 5.0, sx: 2.2, sy: 2.9, sz: 2.2 });
      } else if (r.type === 'dishdrop') {
        addWall(r.cx, r.cz - hd, r.w, t);
        const dropCounter = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.0, 2.6), darkFeatureMat);
        dropCounter.position.set(r.cx, 1.0, r.cz - 3.0); g.add(dropCounter);
        coolers.push({ x: r.cx + 4.2, y: 1.8, z: r.cz + 3.2, sx: 2.6, sy: 3.2, sz: 4.0 });
      }

      const lw = r.type === 'classroom' || r.type === 'lab' || r.type === 'lab_f2' || r.type === 'cyber_lab' || r.type === 'lobby' || r.type === 'mess_hall' || r.type === 'mess_hall_h' || r.type === 'serving' ? 20 : 15.5;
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
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.crateMat, crates);

    const badgeTitle = floorNum === 0 ? 'GROUND • AB-2' : (floorNum === 1 ? '1ST FLOOR • AB-2' : (floorNum === 2 ? '2ND FLOOR • AB-2' : '3RD FLOOR • AB-2'));
    const badgeBg = floorNum === 0 ? 'rgba(120, 53, 15, 0.95)' : (floorNum === 1 ? 'rgba(8, 51, 68, 0.95)' : (floorNum === 2 ? 'rgba(59, 7, 100, 0.95)' : 'rgba(6, 78, 59, 0.95)'));
    const badgeZ = floorNum === 0 ? 52 : (floorNum === 1 ? 22 : (floorNum === 2 ? -10 : -42));
    const fBadge = createIconPillSprite(badgeTitle, floorNum === 0 ? 'G' : String(floorNum), accent, 34, 6.2, badgeBg);
    fBadge.position.set(AB2_W / 2 + 22, 2.5, badgeZ);
    g.add(fBadge);
    ab2FloorBadges.set(floorNum, fBadge);

    return g;
  }

  // Rebuild all 3 vertical staircases + glass Lift shaft + moving cabin spanning F0 <-> F1 <-> F2 <-> F3
  function rebuildAB2VerticalConnectors(gap) {
    if (!ab2ConnectorsGroup) return;
    while (ab2ConnectorsGroup.children.length) ab2ConnectorsGroup.remove(ab2ConnectorsGroup.children[0]);

    const totalH = gap * 3;
    const stairMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.45, roughness: 0.35 });
    const glassShaftMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide });

    // 3 aligned staircases spanning F0 -> F1 -> F2 -> F3 (3 continuous switchback flights per shaft)
    [
      { x: 30, z: -71, w: 9, d: 10 },  // North Steps (A)
      { x: -1, z: -17, w: 14, d: 7 },  // Central Steps (B)
      { x: -26, z: 70.5, w: 12, d: 8 } // South Steps (C)
    ].forEach((sc) => {
      const steps = Math.max(8, Math.round(gap / 2.2));
      for (let flight = 0; flight < 3; flight++) {
        const baseY = flight * gap;
        for (let i = 0; i < steps; i++) {
          const t = i / (steps - 1);
          const prog = flight % 2 === 0 ? t : 1 - t; // switchback direction for natural stairwell look
          const tread = new THREE.Mesh(new THREE.BoxGeometry(sc.w > sc.d ? 2.2 : sc.w, 0.7, sc.w > sc.d ? sc.d : 2.2), stairMat);
          if (sc.w > sc.d) tread.position.set(sc.x - sc.w / 2 + prog * sc.w, baseY + 0.6 + t * (gap - 0.9), sc.z);
          else tread.position.set(sc.x, baseY + 0.6 + t * (gap - 0.9), sc.z - sc.d / 2 + prog * sc.d);
          ab2ConnectorsGroup.add(tread);
        }
      }
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sc.w + 1, totalH, sc.d + 1)), new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.38 }));
      box.position.set(sc.x, totalH / 2, sc.z); ab2ConnectorsGroup.add(box);
    });

    // Sleek Glass Elevator / Lift Shaft extending F0 -> F1 -> F2 -> F3 + animated moving cabin
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.2, totalH, 8.2), glassShaftMat);
    shaft.position.set(13, totalH / 2, -17);
    ab2ConnectorsGroup.add(shaft);
    const shaftRim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8.4, totalH, 8.4)), new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 }));
    shaftRim.position.set(13, totalH / 2, -17);
    ab2ConnectorsGroup.add(shaftRim);

    ab2LiftCabin = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 3.8, 6.6),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.8, transparent: true, opacity: 0.78 })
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
    ab2HeatLampMat = new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f59e0b', emissiveIntensity: 0.55, roughness: 0.3 });

    const shared = {
      corridorMat: ab2CorridorMat,
      wallMat: ab2WallMat,
      monitorMat: ab2MonitorMat,
      cyberMonitorMat: ab2CyberMonitorMat,
      cyberLedMat: ab2CyberLedMat,
      cafeGlowMat: ab2CafeGlowMat,
      kioskGlowMat: ab2KioskGlowMat,
      heatLampMat: ab2HeatLampMat,
      glassMat: new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
      steelMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 }),
      woodMat: new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.65 }),
      chairMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 }),
      sofaMat: new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.82 }),
      planterMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 }),
      foliageMat: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }),
      crateMat: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }),
    };

    ab2Floor0Group = buildAB2Floor(0, AB2_F0_ROOMS, shared);
    ab2Floor1Group = buildAB2Floor(1, AB2_F1_ROOMS, shared);
    ab2Floor2Group = buildAB2Floor(2, AB2_F2_ROOMS, shared);
    ab2Floor3Group = buildAB2Floor(3, AB2_F3_ROOMS, shared);
    ab2ConnectorsGroup = new THREE.Group();
    ab2RouteGroup = new THREE.Group();
    ab2RouteF0 = new THREE.Group();
    ab2RouteF1 = new THREE.Group();
    ab2RouteF2 = new THREE.Group();
    ab2RouteF3 = new THREE.Group();
    ab2RouteVert = new THREE.Group();
    ab2RouteGroup.add(ab2RouteF0, ab2RouteF1, ab2RouteF2, ab2RouteF3, ab2RouteVert);

    ab2Group.add(ab2Floor0Group, ab2Floor1Group, ab2Floor2Group, ab2Floor3Group, ab2ConnectorsGroup, ab2RouteGroup);

    // Warm interior point lights across all 4 floors (synced with Day/Night)
    studioWarmLights = [];
    [
      { x: 0, y: 10, z: 42, c: '#f59e0b' },
      { x: -37, y: 10, z: -14, c: '#fde68a' },
      { x: -37, y: AB2_STACK_GAP + 10, z: -70, c: '#fbbf24' },
      { x: 2, y: AB2_STACK_GAP + 10, z: -39, c: '#fde68a' },
      { x: 0, y: AB2_STACK_GAP + 10, z: 42, c: '#bae6fd' },
      { x: 14, y: AB2_STACK_GAP * 2 + 10, z: 70, c: '#ec4899' },
      { x: 14, y: AB2_STACK_GAP * 3 + 10, z: 70, c: '#10b981' },
      { x: -2, y: AB2_STACK_GAP * 3 + 10, z: -39, c: '#6ee7b7' },
    ].forEach((l) => {
      const pl = new THREE.PointLight(l.c, 0.45, 62);
      pl.position.set(l.x, l.y, l.z);
      ab2Group.add(pl); studioWarmLights.push(pl);
    });

    indoorRoot.add(ab2Group);
  }

  function clearAB2Route() {
    [ab2RouteF0, ab2RouteF1, ab2RouteF2, ab2RouteF3, ab2RouteVert].forEach((g) => { while (g && g.children.length) g.remove(g.children[0]); });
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
    const fGroups = { 0: ab2RouteF0, 1: ab2RouteF1, 2: ab2RouteF2, 3: ab2RouteF3 };
    const fColors = {
      0: ['#fbbf24', '#d97706'],
      1: ['#67e8f9', '#06b6d4'],
      2: ['#e879f9', '#a855f7'],
      3: ['#6ee7b7', '#10b981'],
    };

    const drawTube = (grp, pts, coreHex, haloHex) => {
      if (!grp || pts.length < 2) return;
      const c = createSharpPathCurve(pts);
      const segs = Math.max(24, pts.length * 10);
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

    ab2AnimCurve = createSharpPathCurve(fullPts);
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
    if (!ab2Floor0Group || !ab2Floor1Group || !ab2Floor2Group || !ab2Floor3Group || !ab2ConnectorsGroup) return;
    const gap = getAB2FloorGap();
    const showF0 = view === 'all' || view === '0' || view === 'exploded';
    const showF1 = view === 'all' || view === '1' || view === '2' || view === '3' || view === 'exploded';
    const showF2 = view === 'all' || view === '2' || view === '3' || view === 'exploded';
    const showF3 = view === 'all' || view === '3' || view === 'exploded';

    ab2Floor0Group.visible = showF0;
    ab2Floor0Group.position.y = getAB2FloorY(0);
    ab2Floor1Group.visible = showF1;
    ab2Floor1Group.position.y = getAB2FloorY(1);
    ab2Floor2Group.visible = showF2;
    ab2Floor2Group.position.y = getAB2FloorY(2);
    ab2Floor3Group.visible = showF3;
    ab2Floor3Group.position.y = getAB2FloorY(3);
    ab2ConnectorsGroup.visible = view === 'all' || view === 'exploded';

    if (view === 'all' || view === 'exploded') rebuildAB2VerticalConnectors(gap);

    // Hide lower-floor labels in single-floor focus so you look cleanly through open voids into the Lobby below!
    AB2_F0_ROOMS.forEach((r) => {
      const entry = ab2LabelSprites.get(r.id);
      if (entry) entry.sprite.visible = showF0;
    });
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
    const fb0 = ab2FloorBadges.get(0), fb1 = ab2FloorBadges.get(1), fb2 = ab2FloorBadges.get(2), fb3 = ab2FloorBadges.get(3);
    if (fb0) fb0.visible = showF0;
    if (fb1) fb1.visible = view === 'all' || view === '1' || view === 'exploded';
    if (fb2) fb2.visible = view === 'all' || view === '2' || view === 'exploded';
    if (fb3) fb3.visible = showF3;

    if (ab2RouteF0) ab2RouteF0.visible = showF0;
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
      const sf = AB2_NODES[res.path[0]].floor, ef = AB2_NODES[res.path[res.path.length - 1]].floor;
      document.getElementById('indoor-stat-floors').textContent = res.crossFloor ? `${sf === 0 ? 'G' : 'F' + sf}→${ef === 0 ? 'G' : 'F' + ef}` : `${Math.max(1, Math.round(meters / 65))} min`;
      document.getElementById('indoor-stat-steps').textContent = res.connector ? res.connector.split(' ')[0] : (accessibleOnly ? 'Lift OK' : 'Same Flr');
    }
    if (dirsEl) {
      dirsEl.innerHTML = buildAB2Directions(res).map((s, i) => `<div class="flex gap-1.5"><span class="text-cyan-400 font-bold">${i + 1}.</span><span>${s}</span></div>`).join('');
      dirsEl.classList.remove('hidden');
    }
  }

  // =========================================================================
  // ACADEMIC BLOCK - 1 (2 Floors: Ground F0 + 1st Floor F1 with Double-Height Open Voids!)
  // Portrait slab: W=96 (X: -48..+48), D=158 (Z: -79..+79)
  // Signature F0 features: Green Lawn Courtyard, Glowing Aquarium with animated
  // 3D fish, 2 detailed Table Tennis tables, Frosted Glass Staff Rooms & Lift,
  // AB 101-106, Mid-West Utilities, NE Steps/Exit, SW Main Entrance.
  // Signature F1 features: AA 101-106, AA 105 ECE Lab, Staff 3 & 4, Study Room,
  // Mid-West Utilities, TRUE open Courtyard & Table Tennis double-height voids!
  // Outdoor connectors: ['J_AB1_WEST', 'R11_01', 'J_AB1_SOUTH']
  // =========================================================================
  const AB1_GF_W = 96;
  const AB1_GF_D = 158;
  const AB1_GF_WALL_H = 5.6;
  const AB1_STACK_GAP = 16;
  const AB1_EXPLODED_GAP = 44;
  const AB1_OUTDOOR_CONNECTORS = ['J_AB1_WEST', 'R11_01', 'J_AB1_SOUTH'];

  let ab1FloorView = 'all'; // 'all' | '0' | '1' | 'exploded'
  let ab1ConnectorsGroup = null;
  let ab1LiftCabin = null;
  let ab1RoomMeshes = [];
  let ab1FishList = [];
  let ab1AquaGlowMat = null;
  let ab1CorridorMat = null;
  let ab1EceLedMat = null;
  let ab1WarmLights = [];
  let ab1Beacons = [];
  let ab1VoidTags = new Map();
  let ab1FloorBadges = new Map();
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

  const AB1_F1_ROOMS = [
    // North Edge (directly above AB 106 Seminar & NE Steps)
    { id: 'ab1f1_103',      floor: 1, label: 'AA 103',               icon: '🎓', cx: -8,   cz: -71,  w: 76, d: 14, color: '#64748b', nightColor: '#283548', accent: '#94a3b8', type: 'classroom_h', doorXs: [-24] },
    { id: 'ab1f1_steps_ne', floor: 1, label: 'NE Steps (A)',         icon: '▤',  cx: 36.5, cz: -71,  w: 13, d: 12, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    // West Wing (AA 102 + Mid-West Utilities aligned above Ground Floor + AA 101)
    { id: 'ab1f1_102',      floor: 1, label: 'AA 102',               icon: '🎓', cx: -39,  cz: -41,  w: 16, d: 34, color: '#b45309', nightColor: '#4f2607', accent: '#f59e0b', type: 'classroom', open: 'E', doorZs: [-51, -31] },
    { id: 'ab1f1_water',    floor: 1, label: 'Drinking Water (F1)',  icon: '💧', cx: -39,  cz: -17.5,w: 16, d: 9,  color: '#475569', nightColor: '#1e293b', accent: '#38bdf8', type: 'water' },
    { id: 'ab1f1_boys_wc',  floor: 1, label: 'Boys Washroom (F1)',   icon: '♂',  cx: -39,  cz: -6.5, w: 16, d: 12, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'ab1f1_girls_wc', floor: 1, label: 'Girls Washroom (F1)',  icon: '♀',  cx: -39,  cz: 6,    w: 16, d: 12, color: '#e2b6c2', nightColor: '#4a2632', accent: '#f472b6', type: 'restroom_f' },
    { id: 'ab1f1_101',      floor: 1, label: 'AA 101',               icon: '🎓', cx: -39,  cz: 35,   w: 16, d: 40, color: '#334155', nightColor: '#1e293b', accent: '#94a3b8', type: 'classroom', open: 'E', doorZs: [22] },
    // Center Spine (North Courtyard Void Z:-58..-22 & South TT Atrium Void Z:+28..+54!)
    { id: 'ab1f1_staff3',   floor: 1, label: 'Staff Room 3',         icon: '💼', cx: 1,    cz: -16,  w: 32, d: 10, color: '#dc2626', nightColor: '#521317', accent: '#f87171', type: 'office' },
    { id: 'ab1f1_staff4',   floor: 1, label: 'Staff Room 4',         icon: '💼', cx: 1,    cz: 4,    w: 32, d: 10, color: '#db2777', nightColor: '#501334', accent: '#f472b6', type: 'office' },
    { id: 'ab1f1_lift',     floor: 1, label: 'Lift (Elevator)',      icon: '⇅',  cx: -8,   cz: 22,   w: 14, d: 10, color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
    { id: 'ab1f1_steps_c',  floor: 1, label: 'Central Steps (B)',    icon: '▤',  cx: 8.5,  cz: 22,   w: 17, d: 10, color: '#cbd5e1', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    // East Wing
    { id: 'ab1f1_104',      floor: 1, label: 'AA 104',               icon: '🎓', cx: 39,   cz: -39,  w: 16, d: 34, color: '#92400e', nightColor: '#451f07', accent: '#d97706', type: 'classroom', open: 'W', doorZs: [-50] },
    { id: 'ab1f1_105',      floor: 1, label: 'AA 105 ECE Lab',       icon: '⚡', cx: 39,   cz: 19,   w: 16, d: 52, color: '#0f766e', nightColor: '#0c3f3b', accent: '#2dd4bf', type: 'ece_lab', open: 'W', doorZs: [5, 38] },
    // South Edge
    { id: 'ab1f1_study',    floor: 1, label: 'Study / Activity Room',icon: '📚', cx: -28,  cz: 71,   w: 36, d: 14, color: '#065f46', nightColor: '#063d2d', accent: '#34d399', type: 'study_room', doorXs: [-24] },
    { id: 'ab1f1_106',      floor: 1, label: 'AA 106',               icon: '🎓', cx: 18,   cz: 71,   w: 58, d: 14, color: '#d97706', nightColor: '#522c07', accent: '#f59e0b', type: 'classroom_h', doorXs: [24] },
  ];

  const AB1_ALL_ROOMS = AB1_ROOMS.concat(AB1_F1_ROOMS);

  // Connected indoor graph for AB-1 Ground Floor + 1st Floor (strict isTransit flags!)
  const AB1_NODES = {
    // --- FLOOR 0 ---
    // North corridor
    a1_nw:      { floor: 0, xz: [-24, -60], isTransit: true },
    a1_n_mid:   { floor: 0, xz: [1, -60], isTransit: true },
    a1_n_106e:  { floor: 0, xz: [12, -60], isTransit: true },
    a1_ne:      { floor: 0, xz: [24, -60], isTransit: true },
    a1_ne_steps:{ floor: 0, xz: [36.5, -60], isTransit: true },
    // West corridor
    a1_w_101:   { floor: 0, xz: [-24, -31], isTransit: true },
    a1_w_wat:   { floor: 0, xz: [-24, -17.5], isTransit: true },
    a1_w_x1:    { floor: 0, xz: [-24, -6.5], isTransit: true },
    a1_w_grl:   { floor: 0, xz: [-24, 6], isTransit: true },
    a1_w_x2:    { floor: 0, xz: [-24, 13], isTransit: true },
    a1_w_lift:  { floor: 0, xz: [-24, 22], isTransit: true },
    a1_w_102n:  { floor: 0, xz: [-24, 24], isTransit: true },
    a1_w_tt:    { floor: 0, xz: [-24, 41], isTransit: true },
    a1_w_102s:  { floor: 0, xz: [-24, 44], isTransit: true },
    a1_sw:      { floor: 0, xz: [-24, 59], isTransit: true },
    // East corridor
    a1_e_103:   { floor: 0, xz: [24, -50], isTransit: true },
    a1_e_pass:  { floor: 0, xz: [24, -15], isTransit: true },
    a1_e_x1:    { floor: 0, xz: [24, -6.5], isTransit: true },
    a1_e_104:   { floor: 0, xz: [24, 5], isTransit: true },
    a1_e_x2:    { floor: 0, xz: [24, 13], isTransit: true },
    a1_e_st:    { floor: 0, xz: [24, 22], isTransit: true },
    a1_e_tt:    { floor: 0, xz: [24, 41], isTransit: true },
    a1_se:      { floor: 0, xz: [24, 59], isTransit: true },
    // Cross corridors
    a1_x1_c:    { floor: 0, xz: [1, -6.5], isTransit: true },
    a1_x2_c:    { floor: 0, xz: [1, 13], isTransit: true },
    // South corridor
    a1_s_105:   { floor: 0, xz: [-2, 59], isTransit: true },
    // Room nodes (isTransit=false except stairs/lift/exits/entry!)
    ab1_106:       { floor: 0, xz: [-8, -71], isTransit: false },
    ab1_steps_ne:  { floor: 0, xz: [36.5, -71], isTransit: true },
    ab1_exit_ne:   { floor: 0, xz: [43, -58], isTransit: true },
    ab1_101:       { floor: 0, xz: [-39, -41], isTransit: false },
    ab1_water:     { floor: 0, xz: [-39, -17.5], isTransit: false },
    ab1_boys_wc:   { floor: 0, xz: [-39, -6.5], isTransit: false },
    ab1_girls_wc:  { floor: 0, xz: [-39, 6], isTransit: false },
    ab1_102:       { floor: 0, xz: [-39, 33.5], isTransit: false },
    ab1_entry_w:   { floor: 0, xz: [-33, 67], isTransit: true },
    ab1_courtyard: { floor: 0, xz: [1, -40], isTransit: false },
    ab1_staff1:    { floor: 0, xz: [1, -16], isTransit: false },
    ab1_fishtank:  { floor: 0, xz: [-8, 4], isTransit: false },
    ab1_staff2:    { floor: 0, xz: [8.5, 4], isTransit: false },
    ab1_lift:      { floor: 0, xz: [-8, 22], isTransit: true },
    ab1_steps_c:   { floor: 0, xz: [8.5, 22], isTransit: true },
    ab1_tt_area:   { floor: 0, xz: [1, 41], isTransit: false },
    ab1_103:       { floor: 0, xz: [39, -39], isTransit: false },
    ab1_104:       { floor: 0, xz: [39, 19], isTransit: false },
    ab1_105:       { floor: 0, xz: [18, 71], isTransit: false },

    // --- FLOOR 1 (Perimeter corridors around Courtyard & Table Tennis open voids!) ---
    a1f1_nw:       { floor: 1, xz: [-24, -60], isTransit: true },
    a1f1_ne:       { floor: 1, xz: [24, -60], isTransit: true },
    a1f1_ne_steps: { floor: 1, xz: [36.5, -60], isTransit: true },
    a1f1_w_102n:   { floor: 1, xz: [-24, -51], isTransit: true },
    a1f1_w_102s:   { floor: 1, xz: [-24, -31], isTransit: true },
    a1f1_w_wat:    { floor: 1, xz: [-24, -17.5], isTransit: true },
    a1f1_w_x1:     { floor: 1, xz: [-24, -6.5], isTransit: true },
    a1f1_w_grl:    { floor: 1, xz: [-24, 6], isTransit: true },
    a1f1_w_x2:     { floor: 1, xz: [-24, 13], isTransit: true },
    a1f1_w_lift:   { floor: 1, xz: [-24, 22], isTransit: true },
    a1f1_sw:       { floor: 1, xz: [-24, 59], isTransit: true },
    a1f1_e_104:    { floor: 1, xz: [24, -50], isTransit: true },
    a1f1_e_st3:    { floor: 1, xz: [24, -16], isTransit: true },
    a1f1_e_x1:     { floor: 1, xz: [24, -6.5], isTransit: true },
    a1f1_e_105n:   { floor: 1, xz: [24, 5], isTransit: true },
    a1f1_e_x2:     { floor: 1, xz: [24, 13], isTransit: true },
    a1f1_e_st:     { floor: 1, xz: [24, 22], isTransit: true },
    a1f1_e_105s:   { floor: 1, xz: [24, 38], isTransit: true },
    a1f1_se:       { floor: 1, xz: [24, 59], isTransit: true },
    a1f1_x1_c:     { floor: 1, xz: [1, -6.5], isTransit: true },
    a1f1_x2_c:     { floor: 1, xz: [1, 13], isTransit: true },
    // Floor 1 room nodes
    ab1f1_103:      { floor: 1, xz: [-8, -71], isTransit: false },
    ab1f1_steps_ne: { floor: 1, xz: [36.5, -71], isTransit: true },
    ab1f1_102:      { floor: 1, xz: [-39, -41], isTransit: false },
    ab1f1_water:    { floor: 1, xz: [-39, -17.5], isTransit: false },
    ab1f1_boys_wc:  { floor: 1, xz: [-39, -6.5], isTransit: false },
    ab1f1_girls_wc: { floor: 1, xz: [-39, 6], isTransit: false },
    ab1f1_101:      { floor: 1, xz: [-39, 35], isTransit: false },
    ab1f1_staff3:   { floor: 1, xz: [1, -16], isTransit: false },
    ab1f1_staff4:   { floor: 1, xz: [1, 4], isTransit: false },
    ab1f1_lift:     { floor: 1, xz: [-8, 22], isTransit: true },
    ab1f1_steps_c:  { floor: 1, xz: [8.5, 22], isTransit: true },
    ab1f1_104:      { floor: 1, xz: [39, -39], isTransit: false },
    ab1f1_105:      { floor: 1, xz: [39, 19], isTransit: false },
    ab1f1_study:    { floor: 1, xz: [-28, 71], isTransit: false },
    ab1f1_106:      { floor: 1, xz: [18, 71], isTransit: false },
  };

  // [a, b, isStairsOnly?]
  const AB1_EDGES = [
    // Floor 0 corridors
    ['a1_nw','a1_n_mid'], ['a1_n_mid','a1_n_106e'], ['a1_n_106e','a1_ne'],
    ['a1_nw','a1_w_101'], ['a1_w_101','a1_w_wat'], ['a1_w_wat','a1_w_x1'],
    ['a1_w_x1','a1_w_grl'], ['a1_w_grl','a1_w_x2'], ['a1_w_x2','a1_w_lift'],
    ['a1_w_lift','a1_w_102n'], ['a1_w_102n','a1_w_tt'], ['a1_w_tt','a1_w_102s'], ['a1_w_102s','a1_sw'],
    ['a1_ne','a1_e_103'], ['a1_e_103','a1_e_pass'], ['a1_e_pass','a1_e_x1'],
    ['a1_e_x1','a1_e_104'], ['a1_e_104','a1_e_x2'], ['a1_e_x2','a1_e_st'],
    ['a1_e_st','a1_e_tt'], ['a1_e_tt','a1_se'],
    ['a1_w_x1','a1_x1_c'], ['a1_x1_c','a1_e_x1'],
    ['a1_w_x2','a1_x2_c'], ['a1_x2_c','a1_e_x2'],
    ['a1_sw','a1_s_105'], ['a1_s_105','a1_se'],
    // Floor 0 rooms
    ['ab1_106','a1_nw'], ['ab1_106','a1_n_106e'],
    ['ab1_steps_ne','a1_ne_steps'], ['a1_ne_steps','a1_ne'], ['ab1_exit_ne','a1_ne_steps'],
    ['ab1_101','a1_w_101'], ['ab1_water','a1_w_wat'], ['ab1_boys_wc','a1_w_x1'], ['ab1_girls_wc','a1_w_grl'],
    ['ab1_102','a1_w_102n'], ['ab1_102','a1_w_102s'], ['ab1_entry_w','a1_sw'], ['ab1_entry_w','a1_s_105'],
    ['ab1_courtyard','a1_n_mid'], ['ab1_staff1','a1_w_wat'], ['ab1_staff1','a1_e_pass'], ['ab1_staff1','a1_x1_c'],
    ['ab1_fishtank','a1_w_grl'], ['ab1_fishtank','a1_x2_c'], ['ab1_staff2','a1_x1_c'], ['ab1_staff2','a1_e_104'],
    ['ab1_lift','a1_w_lift'], ['ab1_steps_c','a1_e_st'], ['ab1_steps_c','a1_x2_c'],
    ['ab1_tt_area','a1_w_tt'], ['ab1_tt_area','a1_e_tt'], ['ab1_tt_area','a1_s_105'],
    ['ab1_103','a1_e_103'], ['ab1_104','a1_e_104'], ['ab1_105','a1_s_105'],

    // === 3 VERTICAL CONNECTORS (F0 <-> F1) ===
    ['ab1_steps_ne', 'ab1f1_steps_ne', true],   // NE Steps (A)
    ['ab1_steps_c',  'ab1f1_steps_c',  true],   // Central Steps (B)
    ['ab1_lift',     'ab1f1_lift',     false],  // Glass Lift (accessible!)

    // Floor 1 corridors
    ['a1f1_nw','a1f1_ne'], ['a1f1_ne','a1f1_ne_steps'],
    ['a1f1_nw','a1f1_w_102n'], ['a1f1_w_102n','a1f1_w_102s'], ['a1f1_w_102s','a1f1_w_wat'], ['a1f1_w_wat','a1f1_w_x1'],
    ['a1f1_w_x1','a1f1_w_grl'], ['a1f1_w_grl','a1f1_w_x2'], ['a1f1_w_x2','a1f1_w_lift'], ['a1f1_w_lift','a1f1_sw'],
    ['a1f1_ne','a1f1_e_104'], ['a1f1_e_104','a1f1_e_st3'], ['a1f1_e_st3','a1f1_e_x1'],
    ['a1f1_e_x1','a1f1_e_105n'], ['a1f1_e_105n','a1f1_e_x2'], ['a1f1_e_x2','a1f1_e_st'],
    ['a1f1_e_st','a1f1_e_105s'], ['a1f1_e_105s','a1f1_se'],
    ['a1f1_w_x1','a1f1_x1_c'], ['a1f1_x1_c','a1f1_e_x1'],
    ['a1f1_w_x2','a1f1_x2_c'], ['a1f1_x2_c','a1f1_e_x2'],
    ['a1f1_sw','a1f1_se'],
    // Floor 1 rooms (leaf connections only outside doorways!)
    ['ab1f1_103','a1f1_nw'], ['ab1f1_steps_ne','a1f1_ne_steps'],
    ['ab1f1_102','a1f1_w_102n'], ['ab1f1_102','a1f1_w_102s'],
    ['ab1f1_water','a1f1_w_wat'], ['ab1f1_boys_wc','a1f1_w_x1'], ['ab1f1_girls_wc','a1f1_w_grl'],
    ['ab1f1_101','a1f1_w_lift'],
    ['ab1f1_staff3','a1f1_w_wat'], ['ab1f1_staff3','a1f1_e_st3'], ['ab1f1_staff3','a1f1_x1_c'],
    ['ab1f1_staff4','a1f1_x1_c'], ['ab1f1_staff4','a1f1_e_105n'],
    ['ab1f1_lift','a1f1_w_lift'], ['ab1f1_steps_c','a1f1_e_st'], ['ab1f1_steps_c','a1f1_x2_c'],
    ['ab1f1_104','a1f1_e_104'], ['ab1f1_105','a1f1_e_105n'], ['ab1f1_105','a1f1_e_105s'],
    ['ab1f1_study','a1f1_sw'], ['ab1f1_106','a1f1_se'],
  ];

  const AB1_ADJ = new Map();
  Object.keys(AB1_NODES).forEach((i) => AB1_ADJ.set(i, []));
  AB1_EDGES.forEach(([a, b, isStairs]) => {
    const na = AB1_NODES[a], nb = AB1_NODES[b];
    const dy = na.floor === nb.floor ? 0 : 18;
    const w = Math.hypot(na.xz[0] - nb.xz[0], dy, na.xz[1] - nb.xz[1]);
    AB1_ADJ.get(a).push({ id: b, w, isStairs: Boolean(isStairs) });
    AB1_ADJ.get(b).push({ id: a, w, isStairs: Boolean(isStairs) });
  });

  const AB1_NAMES = {};
  AB1_ALL_ROOMS.forEach((r) => { AB1_NAMES[r.id] = `${r.floor === 0 ? 'G' : 'F1'} ${r.label}`; });

  function getAB1FloorGap() {
    return ab1FloorView === 'exploded' ? AB1_EXPLODED_GAP : AB1_STACK_GAP;
  }

  function getAB1FloorY(floorNum) {
    return floorNum * getAB1FloorGap();
  }

  function getAB1ConnectorName(id) {
    if (id.includes('lift')) return 'Lift (Elevator)';
    if (id.includes('steps_ne')) return 'NE Steps (A)';
    return 'Central Steps (B)';
  }

  function findAB1Path(s, e, liftOnly = false) {
    if (!AB1_NODES[s] || !AB1_NODES[e]) return null;
    if (s === e) return { path: [s], distance: 0, crossFloor: false, connector: null, transitions: [] };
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
        if (liftOnly && ed.isStairs) return;
        // STRICT NO PASS-THROUGH RULE: never cut through an unrelated room!
        if (ed.id !== e && !AB1_NODES[ed.id].isTransit) return;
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
    const floorSet = new Set(path.map((i) => AB1_NODES[i].floor));
    const transitions = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      if (AB1_NODES[a].floor !== AB1_NODES[b].floor) {
        transitions.push({ fromFloor: AB1_NODES[a].floor, toFloor: AB1_NODES[b].floor, connector: getAB1ConnectorName(a) });
      }
    }
    return { path, distance: dist.get(e), crossFloor: floorSet.size > 1, connector: transitions.length ? transitions[0].connector : null, transitions };
  }

  function buildAB1Directions(res) {
    if (!res || res.path.length < 2) return ['You are already at your destination.'];
    const sLabel = AB1_NAMES[res.path[0]] || res.path[0];
    const eLabel = AB1_NAMES[res.path[res.path.length - 1]] || res.path[res.path.length - 1];
    const startF = AB1_NODES[res.path[0]].floor;
    const endF = AB1_NODES[res.path[res.path.length - 1]].floor;
    const steps = [`Start at ${sLabel}.`];
    if (res.crossFloor && res.transitions && res.transitions.length) {
      const tr = res.transitions[0];
      steps.push(`Walk along the ${startF === 0 ? 'Ground Floor' : '1st Floor'} corridor to ${tr.connector}.`);
      steps.push(`Take ${tr.connector} ${tr.toFloor > tr.fromFloor ? 'up' : 'down'} to ${tr.toFloor === 0 ? 'Ground Floor' : '1st Floor'}.`);
      steps.push(`Follow the ${endF === 0 ? 'Ground Floor' : '1st Floor'} corridor to your destination.`);
    } else {
      steps.push(`Walk along the ${startF === 0 ? 'Ground Floor' : '1st Floor'} corridor following the glowing path.`);
    }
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

    // Wrap existing Ground Floor contents into ab1Floor0
    ab1Floor0 = new THREE.Group();
    const f0Children = ab1Group.children.slice();
    f0Children.forEach((ch) => ab1Group.remove(ch));
    f0Children.forEach((ch) => ab1Floor0.add(ch));
    ab1Group.add(ab1Floor0);

    // Build AB-1 Floor 1 WITH TRUE DOUBLE-HEIGHT OPEN VOIDS (Courtyard & Table Tennis!)
    ab1Floor1 = new THREE.Group();
    ab1EceLedMat = new THREE.MeshStandardMaterial({ color: '#2dd4bf', emissive: '#14b8a6', emissiveIntensity: 0.9, roughness: 0.2 });
    const f1SlabMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65, metalness: 0.2 });
    const addF1Slab = (cx, cz, w, d) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), f1SlabMat);
      s.position.set(cx, -0.7, cz); ab1Floor1.add(s);
      const cf = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), ab1CorridorMat);
      cf.rotation.x = -Math.PI / 2; cf.position.set(cx, 0.08, cz); ab1Floor1.add(cf);
      const r = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.1, 1.45, d + 0.1)), new THREE.LineBasicMaterial({ color: '#818cf8', transparent: true, opacity: 0.82 }));
      r.position.set(cx, -0.7, cz); ab1Floor1.add(r);
    };
    addF1Slab(0, -68.5, AB1_GF_W + 2, 21);    // North strip
    addF1Slab(-32, -2, 34, 116);              // West strip
    addF1Slab(33, -2, 32, 116);               // East strip
    addF1Slab(0, 66.5, AB1_GF_W + 2, 25);     // South strip (Z:54..79)
    addF1Slab(1, 3, 32, 50);                  // Center spine ONLY (Staff 3, Staff 4, Lift, Steps B)

    const addF1Wall = (px, pz, sx, sz, h = AB1_GF_WALL_H, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat);
      m.position.set(px, h / 2, pz); ab1Floor1.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.28, sz + 0.08), wallCapMat);
      cap.position.set(px, h + 0.12, pz); ab1Floor1.add(cap);
    };
    const addF1Glass = (px, pz, sx, sz, h = 3.2) => {
      const g = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), glassMat);
      g.position.set(px, h / 2, pz); ab1Floor1.add(g);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.12, 0.22, sz + 0.12), steelMat);
      rail.position.set(px, h + 0.05, pz); ab1Floor1.add(rail);
    };

    // Tempered glass balcony railings around BOTH double-height open voids!
    // 1) North Courtyard Void (X:-15..17, Z:-58..-22)
    addF1Glass(1, -58, 32, 0.35, 3.0);
    addF1Glass(1, -22, 32, 0.35, 3.0);
    addF1Glass(-15, -40, 0.35, 36, 3.0);
    addF1Glass(17, -40, 0.35, 36, 3.0);
    // 2) South Table Tennis Atrium Void (X:-15..17, Z:+28..+54)
    addF1Glass(1, 28, 32, 0.35, 3.0);
    addF1Glass(1, 54, 32, 0.35, 3.0);
    addF1Glass(-15, 41, 0.35, 26, 3.0);
    addF1Glass(17, 41, 0.35, 26, 3.0);

    const f1VoidTagN = createIconPillSprite('OPEN TO COURTYARD', '↓', '#4ade80', 22, 3.6, 'rgba(6, 78, 59, 0.82)');
    f1VoidTagN.position.set(1, 1.8, -40); ab1Floor1.add(f1VoidTagN);
    const f1VoidTagS = createIconPillSprite('OPEN TO TABLE TENNIS', '↓', '#fbbf24', 24, 3.6, 'rgba(120, 53, 15, 0.82)');
    f1VoidTagS.position.set(1, 1.8, 41); ab1Floor1.add(f1VoidTagS);
    ab1VoidTags.set('n', f1VoidTagN); ab1VoidTags.set('s', f1VoidTagS);

    // Perimeter cutaway walls on Floor 1
    addF1Wall(0, -AB1_GF_D / 2, AB1_GF_W, 0.85);
    addF1Wall(0, AB1_GF_D / 2, AB1_GF_W, 0.85);
    addF1Wall(-AB1_GF_W / 2, 0, 0.85, AB1_GF_D);
    addF1Wall(AB1_GF_W / 2, 0, 0.85, AB1_GF_D);

    const f1Desks = [], f1Chairs = [], f1EceUnits = [], f1EceLeds = [], f1Coolers = [];
    AB1_F1_ROOMS.forEach((r) => {
      const mat = new THREE.MeshStandardMaterial({ color: isNightMode ? r.nightColor : r.color, roughness: 0.65, metalness: 0.08 });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat);
      tile.rotation.x = -Math.PI / 2; tile.position.set(r.cx, 0.16, r.cz);
      tile.userData = { room: r, dayColor: r.color, nightColor: r.nightColor, baseMat: mat };
      ab1Floor1.add(tile); ab1RoomMeshes.push(tile);

      const border = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w, 0.08, r.d)), new THREE.LineBasicMaterial({ color: r.accent, transparent: true, opacity: 0.6 }));
      border.position.set(r.cx, 0.2, r.cz); ab1Floor1.add(border);

      const hw = r.w / 2, hd = r.d / 2, t = 0.72;
      if (r.type === 'classroom' || r.type === 'ece_lab') {
        addF1Wall(r.cx, r.cz - hd, r.w, t);
        addF1Wall(r.cx, r.cz + hd, r.w, t);
        const wallX = r.open === 'E' ? r.cx + hw : r.cx - hw;
        const doors = (r.doorZs || []).slice().sort((a, b) => a - b);
        let cur = r.cz - hd;
        doors.forEach((dz) => {
          if (dz - 2.6 > cur) addF1Glass(wallX, (cur + dz - 2.6) / 2, 0.42, dz - 2.6 - cur, 4.3);
          cur = dz + 2.6;
        });
        if (r.cz + hd > cur) addF1Glass(wallX, (cur + r.cz + hd) / 2, 0.42, r.cz + hd - cur, 4.3);
        const board = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.0, 0.25), whiteMat);
        board.position.set(r.cx, 2.9, r.cz - hd + 0.7); ab1Floor1.add(board);

        const rows = Math.max(3, Math.floor((r.d - 10) / 6.4));
        for (let i = 0; i < rows; i++) {
          const rz = r.cz - hd + 8 + i * 6.2;
          [-3.2, 3.2].forEach((dx) => {
            f1Desks.push({ x: r.cx + dx, y: 0.9, z: rz, sx: 4.1, sy: 0.35, sz: 1.8 });
            f1Chairs.push({ x: r.cx + dx, y: 0.65, z: rz + 1.45, sx: 2.0, sy: 1.0, sz: 0.85 });
            if (r.type === 'ece_lab') {
              // Oscilloscope / breadboard tabletop bench prop + glowing LED indicator
              f1EceUnits.push({ x: r.cx + dx, y: 1.48, z: rz - 0.3, sx: 1.6, sy: 0.8, sz: 0.95 });
              f1EceLeds.push({ x: r.cx + dx + 0.45, y: 1.65, z: rz + 0.2, sx: 0.22, sy: 0.22, sz: 0.12 });
            }
          });
        }
      } else if (r.type === 'classroom_h' || r.type === 'study_room') {
        addF1Wall(r.cx - hw, r.cz, t, r.d); addF1Wall(r.cx + hw, r.cz, t, r.d);
        const edgeZ = r.cz < 0 ? r.cz + hd : r.cz - hd;
        const doors = (r.doorXs || []).slice().sort((a, b) => a - b);
        let cur = r.cx - hw;
        doors.forEach((dx) => {
          if (dx - 2.8 > cur) addF1Glass((cur + dx - 2.8) / 2, edgeZ, dx - 2.8 - cur, 0.42, 4.3);
          cur = dx + 2.8;
        });
        if (r.cx + hw > cur) addF1Glass((cur + r.cx + hw) / 2, edgeZ, r.cx + hw - cur, 0.42, 4.3);
        const slots = r.w > 50 ? [-22, -8, 6, 20] : [-10, 0, 10];
        slots.forEach((dx) => {
          f1Desks.push({ x: r.cx + dx, y: 0.9, z: r.cz - 1.2, sx: 6.8, sy: 0.35, sz: 2.0 });
          f1Chairs.push({ x: r.cx + dx, y: 0.65, z: r.cz + 1.2, sx: 3.4, sy: 1.0, sz: 0.85 });
        });
        if (r.type === 'study_room') {
          f1Coolers.push({ x: r.cx - hw + 2.4, y: 1.9, z: r.cz + 2.2, sx: 2.2, sy: 3.5, sz: 6.0 });
        }
      } else if (r.type === 'office') {
        addF1Glass(r.cx, r.cz - hd, r.w, 0.35, 4.0);
        addF1Glass(r.cx, r.cz + hd, r.w, 0.35, 4.0);
        [-10, 0, 10].forEach((dx) => {
          f1Desks.push({ x: r.cx + dx, y: 0.9, z: r.cz, sx: 4.8, sy: 0.4, sz: 2.3 });
          f1Chairs.push({ x: r.cx + dx, y: 0.65, z: r.cz + 1.8, sx: 0.95, sy: 1.1, sz: 0.95 });
        });
      } else if (r.type === 'water') {
        addF1Wall(r.cx, r.cz - hd, r.w, t); addF1Wall(r.cx, r.cz + hd, r.w, t);
        [-2.2, 2.2].forEach((dz) => f1Coolers.push({ x: r.cx - 4.8, y: 1.4, z: r.cz + dz, sx: 1.8, sy: 2.6, sz: 1.8 }));
      } else if (r.type === 'restroom_m' || r.type === 'restroom_f') {
        addF1Wall(r.cx, r.cz - hd, r.w, t); addF1Wall(r.cx, r.cz + hd, r.w, t);
        [-2.6, 0, 2.6].forEach((dz) => addF1Wall(r.cx - 3.6, r.cz + dz, 4.8, 0.28, 3.0));
      } else if (r.type === 'lift') {
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w - 0.8, 5.2, r.d - 0.8)), new THREE.LineBasicMaterial({ color: '#38bdf8' }));
        frame.position.set(r.cx, 2.6, r.cz); ab1Floor1.add(frame);
      }

      const lw = r.w >= 32 || r.type === 'ece_lab' ? 20 : 15.5;
      const sp = createIconPillSprite(r.label, r.icon, r.accent, lw, 3.8, r.type === 'ece_lab' ? 'rgba(13, 62, 58, 0.95)' : undefined);
      sp.position.set(r.cx, 6.2, r.cz);
      ab1Floor1.add(sp);
      ab1LabelSprites.set(r.id, { sprite: sp, baseW: lw, baseH: 3.8 });
    });

    addInstanced(ab1Floor1, new THREE.BoxGeometry(1, 1, 1), woodMat, f1Desks);
    addInstanced(ab1Floor1, new THREE.BoxGeometry(1, 1, 1), chairMat, f1Chairs);
    addInstanced(ab1Floor1, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }), f1EceUnits);
    addInstanced(ab1Floor1, new THREE.BoxGeometry(1, 1, 1), ab1EceLedMat, f1EceLeds);
    addInstanced(ab1Floor1, new THREE.BoxGeometry(1, 1, 1), steelMat, f1Coolers);

    const eceLight = new THREE.PointLight('#2dd4bf', 0.45, 56);
    eceLight.position.set(39, AB1_STACK_GAP + 10, 19);
    ab1Group.add(eceLight); ab1WarmLights.push(eceLight);

    const badgeF1 = createIconPillSprite('1ST FLOOR • AB-1', '1', '#818cf8', 34, 6.2, 'rgba(49, 46, 129, 0.95)');
    badgeF1.position.set(AB1_GF_W / 2 + 24, 3.0, -34);
    ab1Floor1.add(badgeF1);
    ab1FloorBadges.set(0, badge);
    ab1FloorBadges.set(1, badgeF1);

    ab1ConnectorsGroup = new THREE.Group();
    ab1Group.add(ab1Floor1, ab1ConnectorsGroup);
    rebuildAB1VerticalConnectors(AB1_STACK_GAP);

    ab1RouteGroup = new THREE.Group();
    ab1RouteF0 = new THREE.Group();
    ab1RouteF1 = new THREE.Group();
    ab1RouteStairs = new THREE.Group();
    ab1RouteGroup.add(ab1RouteF0, ab1RouteF1, ab1RouteStairs);
    ab1Group.add(ab1RouteGroup);

    ab1Floor1.position.y = AB1_STACK_GAP;
    indoorRoot.add(ab1Group);
  }

  function rebuildAB1VerticalConnectors(gap) {
    if (!ab1ConnectorsGroup) return;
    while (ab1ConnectorsGroup.children.length) ab1ConnectorsGroup.remove(ab1ConnectorsGroup.children[0]);
    const stairMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.45, roughness: 0.35 });
    const glassShaftMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide });

    // NE Steps (A) & Central Steps (B) spanning F0 -> F1
    [{ x: 36.5, z: -71, w: 10, d: 9 }, { x: 8.5, z: 22, w: 13, d: 7.5 }].forEach((sc) => {
      const steps = Math.max(8, Math.round(gap / 2.2));
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const tread = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, sc.d), stairMat);
        tread.position.set(sc.x - sc.w / 2 + t * sc.w, 0.6 + t * (gap - 0.9), sc.z);
        ab1ConnectorsGroup.add(tread);
      }
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sc.w + 1, gap, sc.d + 1)), new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.4 }));
      box.position.set(sc.x, gap / 2, sc.z); ab1ConnectorsGroup.add(box);
    });

    // Sleek Glass Lift Shaft + moving cabin spanning F0 -> F1
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(11.5, gap, 8.2), glassShaftMat);
    shaft.position.set(-8, gap / 2, 22); ab1ConnectorsGroup.add(shaft);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(11.8, gap, 8.5)), new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.7 }));
    rim.position.set(-8, gap / 2, 22); ab1ConnectorsGroup.add(rim);
    ab1LiftCabin = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 3.8, 6.6),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.85, transparent: true, opacity: 0.78 })
    );
    ab1LiftCabin.position.set(-8, gap * 0.5, 22);
    ab1ConnectorsGroup.add(ab1LiftCabin);
  }

  function applyAB1FloorView(view, moveCam = true) {
    ab1FloorView = view === 'both' ? 'all' : view;
    if (!ab1Floor0 || !ab1Floor1 || !ab1ConnectorsGroup) return;
    const gap = getAB1FloorGap();
    const showF0 = true;
    const showF1 = ab1FloorView === 'all' || ab1FloorView === '1' || ab1FloorView === 'exploded';

    ab1Floor0.visible = showF0;
    ab1Floor1.visible = showF1;
    ab1Floor1.position.y = gap;
    ab1ConnectorsGroup.visible = ab1FloorView === 'all' || ab1FloorView === 'exploded';
    if (ab1FloorView === 'all' || ab1FloorView === 'exploded') rebuildAB1VerticalConnectors(gap);

    AB1_ROOMS.forEach((r) => { const e = ab1LabelSprites.get(r.id); if (e) e.sprite.visible = ab1FloorView !== '1'; });
    AB1_F1_ROOMS.forEach((r) => { const e = ab1LabelSprites.get(r.id); if (e) e.sprite.visible = showF1; });
    const fb0 = ab1FloorBadges.get(0), fb1 = ab1FloorBadges.get(1);
    if (fb0) fb0.visible = ab1FloorView !== '1';
    if (fb1) fb1.visible = showF1;
    const vtN = ab1VoidTags.get('n'), vtS = ab1VoidTags.get('s');
    if (vtN) vtN.visible = showF1;
    if (vtS) vtS.visible = showF1;

    if (ab1RouteF0) ab1RouteF0.visible = ab1FloorView !== '1';
    if (ab1RouteF1) ab1RouteF1.visible = showF1;
    if (ab1RouteStairs) ab1RouteStairs.visible = ab1FloorView === 'all' || ab1FloorView === 'exploded';

    if (ab1CurrentRoute) renderAB1RouteMeshes();

    document.querySelectorAll('.indoor-floor-btn').forEach((btn) => {
      btn.className = btn.dataset.floor === ab1FloorView
        ? 'indoor-floor-btn py-1.5 px-1 rounded-lg text-[10px] font-bold bg-indigo-500 text-white whitespace-nowrap transition'
        : 'indoor-floor-btn py-1.5 px-1 rounded-lg text-[10px] font-semibold bg-slate-800/95 text-slate-100 border border-white/15 hover:bg-slate-700 whitespace-nowrap transition';
    });

    if (moveCam && window.isIndoorMode && currentBuildingKey === 'ab1') frameCamera('ab1');
  }

  function setIndoorFloor(view, moveCam = true) {
    applyAB1FloorView(view, moveCam);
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

  function renderAB1RouteMeshes() {
    [ab1RouteF0, ab1RouteF1, ab1RouteStairs].forEach((g) => { while (g && g.children.length) g.remove(g.children[0]); });
    ab1AnimCurve = null; ab1Chevrons = []; ab1Beacons = [];
    if (!ab1CurrentRoute || ab1CurrentRoute.path.length < 2) { updateAB1Labels(null); return; }

    const path = ab1CurrentRoute.path;
    const fGroups = { 0: ab1RouteF0, 1: ab1RouteF1 };
    const fColors = { 0: ['#67e8f9', '#06b6d4'], 1: ['#6ee7b7', '#10b981'] };
    const nodePos = (id) => new THREE.Vector3(AB1_NODES[id].xz[0], getAB1FloorY(AB1_NODES[id].floor) + 1.65, AB1_NODES[id].xz[1]);

    const drawTube = (grp, pts, coreHex, haloHex) => {
      if (!grp || pts.length < 2) return;
      const c = createSharpPathCurve(pts);
      const segs = Math.max(24, pts.length * 10);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 1.55, 8, false), new THREE.MeshBasicMaterial({ color: haloHex, transparent: true, opacity: 0.32, depthTest: false }));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 0.72, 8, false), new THREE.MeshBasicMaterial({ color: coreHex, depthTest: false }));
      h.renderOrder = 14; m.renderOrder = 16; grp.add(h, m);
    };

    const fullPts = [];
    let runFloor = AB1_NODES[path[0]].floor, runPts = [];
    for (let i = 0; i < path.length; i++) {
      const id = path[i], next = path[i + 1], f = AB1_NODES[id].floor, p = nodePos(id);
      fullPts.push(p.clone());
      if (f !== runFloor) { drawTube(fGroups[runFloor], runPts, fColors[runFloor][0], fColors[runFloor][1]); runFloor = f; runPts = [p.clone()]; }
      else runPts.push(p.clone());
      if (next && AB1_NODES[next].floor !== f) {
        const np = nodePos(next), mid = p.clone().lerp(np, 0.5);
        drawTube(ab1RouteStairs, [p.clone(), mid, np.clone()], '#fde047', '#f59e0b');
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
      ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, pos.y - 1.3, pos.z);
      stem.renderOrder = 18; orb.renderOrder = 22; ring.renderOrder = 17;
      grp.add(stem, orb, ring); ab1Beacons.push({ orb, ring, baseY: pos.y + 4.3 });
    };
    addBeacon(fGroups[AB1_NODES[path[0]].floor], nodePos(path[0]), '#10b981', '#6ee7b7');
    addBeacon(fGroups[AB1_NODES[path[path.length - 1]].floor], nodePos(path[path.length - 1]), '#ef4444', '#fda4af');

    ab1AnimCurve = createSharpPathCurve(fullPts);
    const target = ab1CurrentRoute.crossFloor ? ab1RouteStairs : fGroups[AB1_NODES[path[0]].floor];
    const chevCount = ab1CurrentRoute.crossFloor ? 6 : 4;
    for (let k = 0; k < chevCount; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.0, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
      cone.rotation.x = Math.PI / 2;
      const h = new THREE.Group(); h.add(cone); h.renderOrder = 26; h.userData.phase = k / chevCount;
      target.add(h); ab1Chevrons.push(h);
    }
    updateAB1Labels(ab1CurrentRoute);
  }

  function computeAB1Route() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    if (!startSel || !endSel) return;
    const res = findAB1Path(startSel.value, endSel.value, accessibleOnly);
    if (!res) { showToast('No route found in AB-1.'); return; }
    ab1CurrentRoute = res;

    if (res.crossFloor) applyAB1FloorView(ab1FloorView === 'exploded' ? 'exploded' : 'all', true);
    else applyAB1FloorView(String(AB1_NODES[res.path[0]].floor), true);

    const statsEl = document.getElementById('indoor-stats');
    if (statsEl) {
      statsEl.classList.remove('hidden');
      const meters = Math.round(res.distance);
      document.getElementById('indoor-stat-dist').textContent = `${meters} m`;
      const sf = AB1_NODES[res.path[0]].floor, ef = AB1_NODES[res.path[res.path.length - 1]].floor;
      document.getElementById('indoor-stat-floors').textContent = res.crossFloor ? `${sf === 0 ? 'G' : 'F1'}→${ef === 0 ? 'G' : 'F1'}` : `${Math.max(1, Math.round(meters / 65))} min`;
      document.getElementById('indoor-stat-steps').textContent = res.connector ? res.connector.split(' ')[0] : (accessibleOnly ? 'Lift OK' : 'Same Flr');
    }
    const dirsEl = document.getElementById('indoor-directions');
    if (dirsEl) {
      dirsEl.innerHTML = buildAB1Directions(res).map((s, i) => `<div class="flex gap-1.5"><span class="text-cyan-400 font-bold">${i + 1}.</span><span>${s}</span></div>`).join('');
      dirsEl.classList.remove('hidden');
    }
  }

  // =========================================================================
  // DINING HALL — 3-FLOOR HOSPITALITY & FOOD-COURT DIORAMA
  // Floor 0: Student Mess (Main) | Floor 1: Staff & Faculty Mess | Floor 2: Student Mess (Upper)
  // Outdoor connectors: ['J_DINING_W', 'J_DINING_SW', 'R6_02']
  // =========================================================================
  const DH_W = 104;
  const DH_D = 128;
  const DH_WALL_H = 5.4;
  const DH_STACK_GAP = 16;
  const DH_EXPLODED_GAP = 44;
  const DINING_OUTDOOR_CONNECTORS = ['J_DINING_W', 'J_DINING_SW', 'R6_02'];

  let dhFloor0Group = null;
  let dhFloor1Group = null;
  let dhFloor2Group = null;
  let dhConnectorsGroup = null;
  let dhLiftCabin = null;
  let dhRouteGroup = null;
  let dhRouteF0 = null;
  let dhRouteF1 = null;
  let dhRouteF2 = null;
  let dhRouteVert = null;
  let dhFloorView = 'all'; // 'all' | '0' | '1' | '2' | 'exploded'
  let dhCurrentRoute = null;
  let dhAnimCurve = null;
  let dhChevrons = [];
  let dhBeacons = [];
  let dhRoomMeshes = [];
  let dhLabelSprites = new Map();
  let dhFloorBadges = new Map();
  let dhWarmLights = [];
  let dhHeatLampMat = null;
  let dhPendantMat = null;
  let dhCoffeeGlowMat = null;
  let dhCorridorMat = null;
  let dhStaffFloorMat = null;
  let dhOrigin = new THREE.Vector3(120, 36, 185);

  // Indoor Walk Route State (shared across AB-1, AB-2 [F0-F3] & Dining Hall [F0-F2])
  let walkerAvatar = null;
  let lastWalkElapsed = null;
  let walkState = {
    active: false,
    paused: false,
    arrived: false,
    buildingKey: null,
    camMode: '3rd',       // '3rd' | '1st'
    speedMult: 1,         // 1 | 2
    segments: [],
    totalDuration: 0,
    totalMeters: 0,
    progressTime: 0,
    destLabel: '',
    activeFloor: null,
    activeViewMode: null, // 'floor' | 'all'
    liftOverride: false,
    arrivalPulseUntil: 0,
    savedCamPos: null,
    savedCamTarget: null,
    savedFloorView: null,
    smoothCamPos: null,
    smoothCamLook: null,
    facingDir: new THREE.Vector3(0, 0, 1),
  };

  const DH_F0_ROOMS = [
    // South Entrance & Handwash
    { id: 'dh0_entry',    floor: 0, label: 'Main Entrance',       icon: '🚪', cx: -24,  cz: 50,  w: 38, d: 18, color: '#bae6fd', nightColor: '#133a54', accent: '#06b6d4', type: 'dh_entry' },
    { id: 'dh0_handwash', floor: 0, label: 'Handwash & Water',    icon: '🚰', cx: 22,   cz: 50,  w: 44, d: 18, color: '#e0f2fe', nightColor: '#16354d', accent: '#38bdf8', type: 'dh_handwash' },
    // Main Student Dining Zones
    { id: 'dh0_hall_w',   floor: 0, label: 'Student Mess (W)',    icon: '🍽', cx: -11,  cz: 14,  w: 34, d: 44, color: '#fef3c7', nightColor: '#453214', accent: '#f59e0b', type: 'dh_student_hall' },
    { id: 'dh0_hall_e',   floor: 0, label: 'Student Mess (E)',    icon: '🍽', cx: 22,   cz: 14,  w: 22, d: 44, color: '#fde68a', nightColor: '#47300d', accent: '#f59e0b', type: 'dh_student_hall' },
    // Serving Buffet Line & Beverage Bay (leaves West aisle X=-33 wide open!)
    { id: 'dh0_buffet',   floor: 0, label: 'Food Serving Counter',icon: '🍲', cx: -6,   cz: -23, w: 48, d: 12, color: '#fed7aa', nightColor: '#52260b', accent: '#f97316', type: 'dh_buffet' },
    { id: 'dh0_beverage', floor: 0, label: 'Water & Juice Bay',   icon: '🥤', cx: 28,   cz: -23, w: 12, d: 12, color: '#cffafe', nightColor: '#143d48', accent: '#06b6d4', type: 'dh_water' },
    // North Back-of-House
    { id: 'dh0_kitchen',  floor: 0, label: 'Main Kitchen & Prep', icon: '👨‍🍳', cx: -12, cz: -49, w: 58, d: 22, color: '#cbd5e1', nightColor: '#253142', accent: '#94a3b8', type: 'dh_kitchen' },
    { id: 'dh0_washbay',  floor: 0, label: 'Plate Return & Wash', icon: '🧽', cx: 32,   cz: -49, w: 26, d: 22, color: '#e2e8f0', nightColor: '#2b394d', accent: '#0ea5e9', type: 'dh_washbay' },
    // Vertical Connectors
    { id: 'dh0_steps_w',  floor: 0, label: 'West Steps',          icon: '🪜', cx: -43,  cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh0_steps_e',  floor: 0, label: 'East Steps',          icon: '🪜', cx: 43,   cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh0_lift',     floor: 0, label: 'Lift (Elevator)',     icon: '🛗', cx: 43,   cz: -14, w: 10, d: 10, color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
  ];

  const DH_F1_ROOMS = [
    // Cozy Warm Walnut Staff & Faculty Mess (open white aisles at X=-33, X=8.5, X=35.5!)
    { id: 'dh1_dining',     floor: 1, label: 'Staff & Faculty Mess', icon: '☕', cx: -11, cz: 14,  w: 34, d: 44, color: '#d6b394', nightColor: '#422c1b', accent: '#d97706', type: 'dh_staff_hall' },
    { id: 'dh1_vip',        floor: 1, label: 'VIP / Guest Dining',   icon: '✨', cx: 22,  cz: 14,  w: 22, d: 44, color: '#f5d0fe', nightColor: '#401c45', accent: '#e879f9', type: 'dh_vip' },
    // Faculty Buffet & Coffee Bar (leaves West aisle X=-33 wide open!)
    { id: 'dh1_buffet',     floor: 1, label: 'Buffet & Coffee Bar',  icon: '🥐', cx: -6,  cz: -23, w: 48, d: 12, color: '#fde68a', nightColor: '#4a310c', accent: '#eab308', type: 'dh_coffee_buffet' },
    { id: 'dh1_beverage',   floor: 1, label: 'Tea & Water Station',  icon: '💧', cx: 28,  cz: -23, w: 12, d: 12, color: '#e0f2fe', nightColor: '#15384d', accent: '#38bdf8', type: 'dh_water' },
    // North Pantry & Staff Restrooms
    { id: 'dh1_kitchen',    floor: 1, label: 'Faculty Pantry',       icon: '🍳', cx: -12, cz: -49, w: 54, d: 22, color: '#cbd5e1', nightColor: '#253142', accent: '#94a3b8', type: 'dh_kitchen' },
    { id: 'dh1_restroom_m', floor: 1, label: 'Staff Restroom (M)',   icon: '♂',  cx: 24,  cz: -49, w: 14, d: 18, color: '#cbd5e1', nightColor: '#2a3547', accent: '#60a5fa', type: 'restroom_m' },
    { id: 'dh1_restroom_f', floor: 1, label: 'Staff Restroom (F)',   icon: '♀',  cx: 39,  cz: -49, w: 14, d: 18, color: '#e2b6c2', nightColor: '#4a2632', accent: '#f472b6', type: 'restroom_f' },
    // South Handwash & Lounge
    { id: 'dh1_handwash',   floor: 1, label: 'Staff Handwash',       icon: '🚰', cx: -12, cz: 50,  w: 40, d: 16, color: '#e0f2fe', nightColor: '#16354d', accent: '#38bdf8', type: 'dh_handwash' },
    { id: 'dh1_lounge',     floor: 1, label: 'Coffee Lounge',        icon: '🛋', cx: 23,  cz: 50,  w: 28, d: 16, color: '#e7e5e4', nightColor: '#36322f', accent: '#f59e0b', type: 'dh_lounge' },
    // Vertical Connectors
    { id: 'dh1_steps_w',    floor: 1, label: 'West Steps',           icon: '🪜', cx: -43, cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh1_steps_e',    floor: 1, label: 'East Steps',           icon: '🪜', cx: 43,  cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh1_lift',       floor: 1, label: 'Lift (Elevator)',      icon: '🛗', cx: 43,  cz: -14, w: 10, d: 10, color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
  ];

  const DH_F2_ROOMS = [
    // Airy Contemporary Upper Student Mess
    { id: 'dh2_hall_w',   floor: 2, label: 'Upper Mess (W)',      icon: '🍽', cx: -11, cz: 14,  w: 34, d: 44, color: '#a7f3d0', nightColor: '#0f4736', accent: '#10b981', type: 'dh_student_hall' },
    { id: 'dh2_hall_e',   floor: 2, label: 'Upper Mess (E)',      icon: '🍽', cx: 22,  cz: 14,  w: 22, d: 44, color: '#99f6e4', nightColor: '#0e4440', accent: '#14b8a6', type: 'dh_student_hall' },
    // Serving Counter & Beverage (leaves West aisle X=-33 wide open!)
    { id: 'dh2_buffet',   floor: 2, label: 'Upper Serving Line',  icon: '🍲', cx: -6,  cz: -23, w: 48, d: 12, color: '#fed7aa', nightColor: '#52260b', accent: '#f97316', type: 'dh_buffet' },
    { id: 'dh2_beverage', floor: 2, label: 'Beverage & Water',    icon: '🥤', cx: 28,  cz: -23, w: 12, d: 12, color: '#cffafe', nightColor: '#143d48', accent: '#06b6d4', type: 'dh_water' },
    // North Prep & Plate Return
    { id: 'dh2_prep',     floor: 2, label: 'Upper Prep / Store',  icon: '📦', cx: -12, cz: -49, w: 54, d: 22, color: '#cbd5e1', nightColor: '#253142', accent: '#94a3b8', type: 'dh_kitchen' },
    { id: 'dh2_washbay',  floor: 2, label: 'Plate Return & Wash', icon: '🧽', cx: 32,  cz: -49, w: 26, d: 22, color: '#e2e8f0', nightColor: '#2b394d', accent: '#0ea5e9', type: 'dh_washbay' },
    // South Handwash Bay
    { id: 'dh2_handwash', floor: 2, label: 'Student Handwash',    icon: '🚰', cx: 0,   cz: 50,  w: 58, d: 16, color: '#e0f2fe', nightColor: '#16354d', accent: '#38bdf8', type: 'dh_handwash' },
    // Vertical Connectors
    { id: 'dh2_steps_w',  floor: 2, label: 'West Steps',          icon: '🪜', cx: -43, cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh2_steps_e',  floor: 2, label: 'East Steps',          icon: '🪜', cx: 43,  cz: 4,   w: 11, d: 14, color: '#94a3b8', nightColor: '#334155', accent: '#f59e0b', type: 'stairs' },
    { id: 'dh2_lift',     floor: 2, label: 'Lift (Elevator)',     icon: '🛗', cx: 43,  cz: -14, w: 10, d: 10, color: '#bae6fd', nightColor: '#1e3a5f', accent: '#38bdf8', type: 'lift' },
  ];

  const DH_ALL_ROOMS = DH_F0_ROOMS.concat(DH_F1_ROOMS, DH_F2_ROOMS);

  const DH_NODES = {
    // --- FLOOR 0 (All transit nodes sit strictly inside open white walking aisles!) ---
    d0_sw: { floor: 0, xz: [-33, 39], isTransit: true }, d0_s_w: { floor: 0, xz: [-11, 39], isTransit: true }, d0_s_c: { floor: 0, xz: [8.5, 39], isTransit: true }, d0_s_e: { floor: 0, xz: [22, 39], isTransit: true }, d0_se: { floor: 0, xz: [35.5, 39], isTransit: true },
    d0_w_st: { floor: 0, xz: [-33, 4], isTransit: true }, d0_w_mid: { floor: 0, xz: [-33, -14], isTransit: true }, d0_w_n: { floor: 0, xz: [-33, -34], isTransit: true },
    d0_c_mid: { floor: 0, xz: [8.5, 14], isTransit: true }, d0_c_n: { floor: 0, xz: [8.5, -14], isTransit: true }, d0_n_w: { floor: 0, xz: [-6, -14], isTransit: true }, d0_n_buf: { floor: 0, xz: [-6, -34], isTransit: true }, d0_n_e: { floor: 0, xz: [28, -14], isTransit: true },
    d0_e_st: { floor: 0, xz: [35.5, 4], isTransit: true }, d0_e_lift: { floor: 0, xz: [35.5, -14], isTransit: true }, d0_e_n: { floor: 0, xz: [35.5, -34], isTransit: true },
    dh0_entry: { floor: 0, xz: [-24, 50], isTransit: true }, dh0_handwash: { floor: 0, xz: [22, 50], isTransit: false },
    dh0_hall_w: { floor: 0, xz: [-11, 14], isTransit: false }, dh0_hall_e: { floor: 0, xz: [22, 14], isTransit: false },
    dh0_buffet: { floor: 0, xz: [-6, -23], isTransit: false }, dh0_beverage: { floor: 0, xz: [28, -23], isTransit: false },
    dh0_kitchen: { floor: 0, xz: [-12, -49], isTransit: false }, dh0_washbay: { floor: 0, xz: [32, -49], isTransit: false },
    dh0_steps_w: { floor: 0, xz: [-43, 4], isTransit: true }, dh0_steps_e: { floor: 0, xz: [43, 4], isTransit: true }, dh0_lift: { floor: 0, xz: [43, -14], isTransit: true },

    // --- FLOOR 1 (All transit nodes sit strictly inside open white walking aisles!) ---
    d1_sw: { floor: 1, xz: [-33, 39], isTransit: true }, d1_s_w: { floor: 1, xz: [-11, 39], isTransit: true }, d1_s_c: { floor: 1, xz: [8.5, 39], isTransit: true }, d1_s_e: { floor: 1, xz: [22, 39], isTransit: true }, d1_se: { floor: 1, xz: [35.5, 39], isTransit: true },
    d1_w_st: { floor: 1, xz: [-33, 4], isTransit: true }, d1_w_mid: { floor: 1, xz: [-33, -14], isTransit: true }, d1_w_n: { floor: 1, xz: [-33, -34], isTransit: true },
    d1_c_mid: { floor: 1, xz: [8.5, 14], isTransit: true }, d1_c_n: { floor: 1, xz: [8.5, -14], isTransit: true }, d1_n_w: { floor: 1, xz: [-6, -14], isTransit: true }, d1_n_buf: { floor: 1, xz: [-6, -34], isTransit: true }, d1_n_e: { floor: 1, xz: [28, -14], isTransit: true },
    d1_e_st: { floor: 1, xz: [35.5, 4], isTransit: true }, d1_e_lift: { floor: 1, xz: [35.5, -14], isTransit: true }, d1_e_n: { floor: 1, xz: [35.5, -34], isTransit: true }, d1_n_rm: { floor: 1, xz: [24, -34], isTransit: true },
    dh1_dining: { floor: 1, xz: [-11, 14], isTransit: false }, dh1_vip: { floor: 1, xz: [22, 14], isTransit: false },
    dh1_buffet: { floor: 1, xz: [-6, -23], isTransit: false }, dh1_beverage: { floor: 1, xz: [28, -23], isTransit: false },
    dh1_kitchen: { floor: 1, xz: [-12, -49], isTransit: false }, dh1_restroom_m: { floor: 1, xz: [24, -49], isTransit: false }, dh1_restroom_f: { floor: 1, xz: [39, -49], isTransit: false },
    dh1_handwash: { floor: 1, xz: [-12, 50], isTransit: false }, dh1_lounge: { floor: 1, xz: [23, 50], isTransit: false },
    dh1_steps_w: { floor: 1, xz: [-43, 4], isTransit: true }, dh1_steps_e: { floor: 1, xz: [43, 4], isTransit: true }, dh1_lift: { floor: 1, xz: [43, -14], isTransit: true },

    // --- FLOOR 2 (All transit nodes sit strictly inside open white walking aisles!) ---
    d2_sw: { floor: 2, xz: [-33, 39], isTransit: true }, d2_s_w: { floor: 2, xz: [-11, 39], isTransit: true }, d2_s_c: { floor: 2, xz: [8.5, 39], isTransit: true }, d2_s_e: { floor: 2, xz: [22, 39], isTransit: true }, d2_se: { floor: 2, xz: [35.5, 39], isTransit: true },
    d2_w_st: { floor: 2, xz: [-33, 4], isTransit: true }, d2_w_mid: { floor: 2, xz: [-33, -14], isTransit: true }, d2_w_n: { floor: 2, xz: [-33, -34], isTransit: true },
    d2_c_mid: { floor: 2, xz: [8.5, 14], isTransit: true }, d2_c_n: { floor: 2, xz: [8.5, -14], isTransit: true }, d2_n_w: { floor: 2, xz: [-6, -14], isTransit: true }, d2_n_buf: { floor: 2, xz: [-6, -34], isTransit: true }, d2_n_e: { floor: 2, xz: [28, -14], isTransit: true },
    d2_e_st: { floor: 2, xz: [35.5, 4], isTransit: true }, d2_e_lift: { floor: 2, xz: [35.5, -14], isTransit: true }, d2_e_n: { floor: 2, xz: [35.5, -34], isTransit: true },
    dh2_hall_w: { floor: 2, xz: [-11, 14], isTransit: false }, dh2_hall_e: { floor: 2, xz: [22, 14], isTransit: false },
    dh2_buffet: { floor: 2, xz: [-6, -23], isTransit: false }, dh2_beverage: { floor: 2, xz: [28, -23], isTransit: false },
    dh2_prep: { floor: 2, xz: [-12, -49], isTransit: false }, dh2_washbay: { floor: 2, xz: [32, -49], isTransit: false },
    dh2_handwash: { floor: 2, xz: [0, 50], isTransit: false },
    dh2_steps_w: { floor: 2, xz: [-43, 4], isTransit: true }, dh2_steps_e: { floor: 2, xz: [43, 4], isTransit: true }, dh2_lift: { floor: 2, xz: [43, -14], isTransit: true },
  };

  // [a, b, isStairs?]
  const DH_EDGES = [
    // Floor 0 corridors & rooms
    ['d0_sw','d0_s_w'],['d0_s_w','d0_s_c'],['d0_s_c','d0_s_e'],['d0_s_e','d0_se'],
    ['d0_sw','d0_w_st'],['d0_w_st','d0_w_mid'],['d0_w_mid','d0_w_n'],
    ['d0_w_mid','d0_n_w'],['d0_n_w','d0_c_n'],['d0_c_n','d0_n_e'],['d0_n_e','d0_e_lift'],
    ['d0_s_c','d0_c_mid'],['d0_c_mid','d0_c_n'],
    ['d0_se','d0_e_st'],['d0_e_st','d0_e_lift'],['d0_e_lift','d0_e_n'],
    ['d0_w_n','d0_n_buf'],['d0_n_buf','d0_e_n'],
    ['dh0_entry','d0_sw'],['dh0_entry','d0_s_w'],['dh0_handwash','d0_s_e'],['dh0_handwash','d0_se'],
    ['dh0_hall_w','d0_s_w'],['dh0_hall_w','d0_c_mid'],['dh0_hall_w','d0_n_w'],['dh0_hall_w','d0_w_st'],
    ['dh0_hall_e','d0_s_e'],['dh0_hall_e','d0_c_mid'],['dh0_hall_e','d0_n_e'],['dh0_hall_e','d0_e_st'],
    ['dh0_buffet','d0_n_w'],['dh0_buffet','d0_n_buf'],['dh0_beverage','d0_n_e'],
    ['dh0_kitchen','d0_n_buf'],['dh0_washbay','d0_e_n'],
    ['dh0_steps_w','d0_w_st'],['dh0_steps_e','d0_e_st'],['dh0_lift','d0_e_lift'],

    // === 3 VERTICAL CONNECTORS (F0 <-> F1) ===
    ['dh0_steps_w','dh1_steps_w',true],
    ['dh0_steps_e','dh1_steps_e',true],
    ['dh0_lift','dh1_lift',false],

    // Floor 1 corridors & rooms
    ['d1_sw','d1_s_w'],['d1_s_w','d1_s_c'],['d1_s_c','d1_s_e'],['d1_s_e','d1_se'],
    ['d1_sw','d1_w_st'],['d1_w_st','d1_w_mid'],['d1_w_mid','d1_w_n'],
    ['d1_w_mid','d1_n_w'],['d1_n_w','d1_c_n'],['d1_c_n','d1_n_e'],['d1_n_e','d1_e_lift'],
    ['d1_s_c','d1_c_mid'],['d1_c_mid','d1_c_n'],
    ['d1_se','d1_e_st'],['d1_e_st','d1_e_lift'],['d1_e_lift','d1_e_n'],
    ['d1_w_n','d1_n_buf'],['d1_n_buf','d1_n_rm'],['d1_n_rm','d1_e_n'],
    ['dh1_dining','d1_s_w'],['dh1_dining','d1_c_mid'],['dh1_dining','d1_n_w'],['dh1_dining','d1_w_st'],
    ['dh1_vip','d1_s_e'],['dh1_vip','d1_c_mid'],['dh1_vip','d1_e_st'],
    ['dh1_buffet','d1_n_w'],['dh1_buffet','d1_n_buf'],['dh1_beverage','d1_n_e'],
    ['dh1_kitchen','d1_n_buf'],['dh1_restroom_m','d1_n_rm'],['dh1_restroom_f','d1_e_n'],
    ['dh1_handwash','d1_s_w'],['dh1_lounge','d1_s_e'],
    ['dh1_steps_w','d1_w_st'],['dh1_steps_e','d1_e_st'],['dh1_lift','d1_e_lift'],

    // === 3 VERTICAL CONNECTORS (F1 <-> F2) ===
    ['dh1_steps_w','dh2_steps_w',true],
    ['dh1_steps_e','dh2_steps_e',true],
    ['dh1_lift','dh2_lift',false],

    // Floor 2 corridors & rooms
    ['d2_sw','d2_s_w'],['d2_s_w','d2_s_c'],['d2_s_c','d2_s_e'],['d2_s_e','d2_se'],
    ['d2_sw','d2_w_st'],['d2_w_st','d2_w_mid'],['d2_w_mid','d2_w_n'],
    ['d2_w_mid','d2_n_w'],['d2_n_w','d2_c_n'],['d2_c_n','d2_n_e'],['d2_n_e','d2_e_lift'],
    ['d2_s_c','d2_c_mid'],['d2_c_mid','d2_c_n'],
    ['d2_se','d2_e_st'],['d2_e_st','d2_e_lift'],['d2_e_lift','d2_e_n'],
    ['d2_w_n','d2_n_buf'],['d2_n_buf','d2_e_n'],
    ['dh2_hall_w','d2_s_w'],['dh2_hall_w','d2_c_mid'],['dh2_hall_w','d2_n_w'],['dh2_hall_w','d2_w_st'],
    ['dh2_hall_e','d2_s_e'],['dh2_hall_e','d2_c_mid'],['dh2_hall_e','d2_n_e'],['dh2_hall_e','d2_e_st'],
    ['dh2_buffet','d2_n_w'],['dh2_buffet','d2_n_buf'],['dh2_beverage','d2_n_e'],
    ['dh2_prep','d2_n_buf'],['dh2_washbay','d2_e_n'],
    ['dh2_handwash','d2_s_w'],['dh2_handwash','d2_s_c'],['dh2_handwash','d2_s_e'],
    ['dh2_steps_w','d2_w_st'],['dh2_steps_e','d2_e_st'],['dh2_lift','d2_e_lift'],
  ];

  const DH_ADJ = new Map();
  Object.keys(DH_NODES).forEach((id) => DH_ADJ.set(id, []));
  DH_EDGES.forEach(([a, b, isStairs]) => {
    const na = DH_NODES[a], nb = DH_NODES[b];
    const dy = na.floor === nb.floor ? 0 : 18;
    const w = Math.hypot(na.xz[0] - nb.xz[0], dy, na.xz[1] - nb.xz[1]);
    DH_ADJ.get(a).push({ id: b, w, isStairs: Boolean(isStairs) });
    DH_ADJ.get(b).push({ id: a, w, isStairs: Boolean(isStairs) });
  });

  const DH_NAMES = {};
  DH_ALL_ROOMS.forEach((r) => { DH_NAMES[r.id] = `${r.floor === 0 ? 'G' : 'F' + r.floor} ${r.label}`; });

  function getDHFloorGap() {
    return dhFloorView === 'exploded' ? DH_EXPLODED_GAP : DH_STACK_GAP;
  }

  function getDHFloorY(floorNum) {
    return floorNum * getDHFloorGap();
  }

  function getDHNodePos(id) {
    const n = DH_NODES[id];
    return new THREE.Vector3(n.xz[0], getDHFloorY(n.floor) + 1.5, n.xz[1]);
  }

  function getDHConnectorName(id) {
    if (id.includes('lift')) return 'Lift (Elevator)';
    if (id.includes('steps_w')) return 'West Steps';
    return 'East Steps';
  }

  function findDHPath(startId, endId, liftOnly = false) {
    if (!DH_NODES[startId] || !DH_NODES[endId]) return null;
    if (startId === endId) return { path: [startId], distance: 0, crossFloor: false, connector: null, transitions: [] };
    const dist = new Map(), prev = new Map(), visited = new Set(), pq = [{ id: startId, d: 0 }];
    Object.keys(DH_NODES).forEach((id) => dist.set(id, Infinity));
    dist.set(startId, 0);
    while (pq.length > 0) {
      pq.sort((a, b) => a.d - b.d);
      const { id: curr } = pq.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (curr === endId) break;
      for (const edge of (DH_ADJ.get(curr) || [])) {
        if (liftOnly && edge.isStairs) continue;
        if (visited.has(edge.id)) continue;
        // STRICT NO PASS-THROUGH RULE: never cut through dining table zones, kitchens, or rooms!
        if (edge.id !== endId && !DH_NODES[edge.id].isTransit) continue;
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
    const floorSet = new Set(path.map((i) => DH_NODES[i].floor));
    const transitions = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      if (DH_NODES[a].floor !== DH_NODES[b].floor) {
        transitions.push({ fromFloor: DH_NODES[a].floor, toFloor: DH_NODES[b].floor, connector: getDHConnectorName(a) });
      }
    }
    return { path, distance: dist.get(endId), crossFloor: floorSet.size > 1, connector: transitions.length ? transitions[0].connector : null, transitions };
  }

  function dhFloorLabel(f) {
    return f === 0 ? 'Ground Floor (Student Mess)' : (f === 1 ? '1st Floor (Staff Mess)' : '2nd Floor (Upper Student Mess)');
  }

  function buildDHDirections(res) {
    const p = res.path;
    if (p.length < 2) return ['You are already at your destination.'];
    const out = [`Start at ${DH_NAMES[p[0]] || p[0]}.`];
    const startF = DH_NODES[p[0]].floor, endF = DH_NODES[p[p.length - 1]].floor;
    const trans = res.transitions || [];
    if (res.crossFloor && trans.length) {
      const grouped = [];
      trans.forEach((tr) => {
        const last = grouped[grouped.length - 1];
        if (last && last.connector === tr.connector && last.toFloor === tr.fromFloor) last.toFloor = tr.toFloor;
        else grouped.push({ ...tr });
      });
      out.push(`Head across the ${dhFloorLabel(startF)} to ${grouped[0].connector}.`);
      grouped.forEach((g) => {
        out.push(`Take ${g.connector} ${g.toFloor > g.fromFloor ? 'up' : 'down'} to ${dhFloorLabel(g.toFloor)}.`);
      });
      out.push(`Follow the aisle on the ${dhFloorLabel(endF)}.`);
    } else {
      out.push(`Walk along the ${dhFloorLabel(startF)} aisle.`);
    }
    out.push(`Arrive at ${DH_NAMES[p[p.length - 1]] || p[p.length - 1]}.`);
    return out;
  }

  function buildDHFloor(floorNum, rooms, shared) {
    const g = new THREE.Group();
    const accent = floorNum === 0 ? '#f59e0b' : (floorNum === 1 ? '#d97706' : '#10b981');
    const wallCapMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
    const slabMat = new THREE.MeshStandardMaterial({ color: floorNum === 1 ? '#291c12' : '#0f172a', roughness: 0.62, metalness: 0.18 });
    const floorMat = floorNum === 1 ? shared.staffFloorMat : shared.corridorMat;

    // Slab & crisp floor surface
    const slab = new THREE.Mesh(new THREE.BoxGeometry(DH_W + 2, 1.4, DH_D + 2), slabMat);
    slab.position.set(0, -0.7, 0); slab.receiveShadow = true; g.add(slab);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(DH_W, DH_D), floorMat);
    surf.rotation.x = -Math.PI / 2; surf.position.set(0, 0.08, 0); g.add(surf);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(DH_W + 2.2, 1.48, DH_D + 2.2)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.85 }));
    rim.position.set(0, -0.7, 0); g.add(rim);

    const addWall = (px, pz, sx, sz, h = DH_WALL_H, mat = shared.wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat);
      m.position.set(px, h / 2, pz); g.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.26, sz + 0.08), wallCapMat);
      cap.position.set(px, h + 0.12, pz); g.add(cap);
    };
    const addGlass = (px, pz, sx, sz, h = 4.2) => {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), shared.glassMat);
      gp.position.set(px, h / 2, pz); g.add(gp);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.12, 0.22, sz + 0.12), shared.steelMat);
      rail.position.set(px, h + 0.05, pz); g.add(rail);
    };

    // Perimeter walls: airy glass window walls/balcony railings on Upper Floor 2; crisp walls below
    if (floorNum === 2) {
      addWall(0, -DH_D / 2, DH_W, 0.8);
      addGlass(0, DH_D / 2, DH_W - 2, 0.4, 3.6);
      addGlass(-DH_W / 2, 0, 0.4, DH_D - 2, 3.6);
      addGlass(DH_W / 2, 0, 0.4, DH_D - 2, 3.6);
    } else {
      addWall(0, -DH_D / 2, DH_W, 0.8);
      addWall(floorNum === 0 ? 18 : 0, DH_D / 2, floorNum === 0 ? DH_W - 36 : DH_W, 0.8);
      addWall(-DH_W / 2, 0, 0.8, DH_D);
      addWall(DH_W / 2, 0, 0.8, DH_D);
    }

    const tables = [], benches = [], chairs = [], steelProps = [], trays = [], pendants = [], pots = [], leaves = [], sofas = [];

    rooms.forEach((r) => {
      const mat = new THREE.MeshStandardMaterial({
        color: isNightMode ? r.nightColor : r.color,
        roughness: r.type === 'dh_staff_hall' || r.type === 'dh_vip' ? 0.48 : 0.62,
        metalness: r.type === 'dh_kitchen' ? 0.22 : 0.06,
      });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat);
      tile.rotation.x = -Math.PI / 2; tile.position.set(r.cx, 0.16, r.cz);
      tile.userData = { room: r, dayColor: r.color, nightColor: r.nightColor, baseMat: mat };
      g.add(tile);
      dhRoomMeshes.push(tile);

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w, 0.08, r.d)),
        new THREE.LineBasicMaterial({ color: r.accent, transparent: true, opacity: 0.55 })
      );
      border.position.set(r.cx, 0.2, r.cz); g.add(border);

      const hw = r.w / 2, hd = r.d / 2, t = 0.7;

      if (r.type === 'dh_student_hall') {
        const cols = r.w > 28 ? [-9, 9] : [0];
        const rows = [-15, -6, 3, 12, 21];
        cols.forEach((dx) => {
          rows.forEach((dz) => {
            tables.push({ x: r.cx + dx, y: 1.05, z: r.cz + dz, sx: r.w > 28 ? 11.5 : 13.5, sy: 0.32, sz: 2.8 });
            benches.push({ x: r.cx + dx, y: 0.58, z: r.cz + dz - 2.15, sx: r.w > 28 ? 10.8 : 12.8, sy: 0.48, sz: 1.0 });
            benches.push({ x: r.cx + dx, y: 0.58, z: r.cz + dz + 2.15, sx: r.w > 28 ? 10.8 : 12.8, sy: 0.48, sz: 1.0 });
          });
          // Overhead warm pendant lamps
          [-10, 8].forEach((pz) => pendants.push({ x: r.cx + dx, y: 4.8, z: r.cz + pz, sx: 1.4, sy: 0.45, sz: 1.4 }));
        });
      } else if (r.type === 'dh_staff_hall') {
        // Upscale 4-seater square/round dining tables with cushioned chairs & indoor plants (kept strictly inside 34x44!)
        [-9.5, 0, 9.5].forEach((dx) => {
          [-13, -0.5, 12].forEach((dz) => {
            tables.push({ x: r.cx + dx, y: 1.08, z: r.cz + dz, sx: 3.6, sy: 0.3, sz: 3.6 });
            [[-2.2, 0], [2.2, 0], [0, -2.2], [0, 2.2]].forEach(([cx, cz]) => {
              chairs.push({ x: r.cx + dx + cx, y: 0.72, z: r.cz + dz + cz, sx: 1.1, sy: 1.1, sz: 1.1 });
            });
          });
          pendants.push({ x: r.cx + dx, y: 5.0, z: r.cz - 4, sx: 1.5, sy: 0.55, sz: 1.5 });
          pendants.push({ x: r.cx + dx, y: 5.0, z: r.cz + 10, sx: 1.5, sy: 0.55, sz: 1.5 });
        });
        [[-14, -19], [14, -19], [-14, 19], [14, 19]].forEach(([px, pz]) => {
          pots.push({ x: r.cx + px, y: 0.95, z: r.cz + pz, sx: 1.9, sy: 1.7, sz: 1.9 });
          leaves.push({ x: r.cx + px, y: 2.8, z: r.cz + pz, sx: 2.1, sy: 2.4, sz: 2.1 });
        });
      } else if (r.type === 'dh_vip') {
        // Semi-private frosted-glass VIP / Guest Dining Nook
        addGlass(r.cx - hw, r.cz - 6, 0.38, 22, 4.3);
        addGlass(r.cx, r.cz - hd, r.w, 0.38, 4.3);
        tables.push({ x: r.cx, y: 1.12, z: r.cz, sx: 7.5, sy: 0.35, sz: 20.0 });
        [-7, -2.5, 2.5, 7].forEach((dz) => {
          chairs.push({ x: r.cx - 5.2, y: 0.75, z: r.cz + dz, sx: 1.4, sy: 1.2, sz: 1.4 });
          chairs.push({ x: r.cx + 5.2, y: 0.75, z: r.cz + dz, sx: 1.4, sy: 1.2, sz: 1.4 });
        });
        pendants.push({ x: r.cx, y: 5.1, z: r.cz - 5, sx: 1.9, sy: 0.6, sz: 1.9 });
        pendants.push({ x: r.cx, y: 5.1, z: r.cz + 5, sx: 1.9, sy: 0.6, sz: 1.9 });
        [[-8, -16], [8, -16], [-8, 16], [8, 16]].forEach(([px, pz]) => {
          pots.push({ x: r.cx + px, y: 0.95, z: r.cz + pz, sx: 1.9, sy: 1.7, sz: 1.9 });
          leaves.push({ x: r.cx + px, y: 2.7, z: r.cz + pz, sx: 2.1, sy: 2.3, sz: 2.1 });
        });
      } else if (r.type === 'dh_buffet' || r.type === 'dh_coffee_buffet') {
        const isCoffee = r.type === 'dh_coffee_buffet';
        // Long serving counter with glowing warm heat-lamp strip + stainless chafing trays + queue rail
        const counter = new THREE.Mesh(
          new THREE.BoxGeometry(r.w - 8, 2.3, 3.8),
          isCoffee ? shared.marbleMat : shared.heatLampMat
        );
        counter.position.set(r.cx, 1.15, r.cz - 1.2); g.add(counter);
        const lampBar = new THREE.Mesh(new THREE.BoxGeometry(r.w - 10, 0.45, 0.9), isCoffee ? shared.coffeeGlowMat : shared.heatLampMat);
        lampBar.position.set(r.cx, 4.4, r.cz - 1.2); g.add(lampBar);
        for (let tx = -18; tx <= 18; tx += 6) {
          trays.push({ x: r.cx + tx, y: 2.55, z: r.cz - 1.2, sx: 3.1, sy: 0.55, sz: 2.2 });
        }
        if (isCoffee) {
          const espresso = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 2.4), darkMat);
          espresso.position.set(r.cx + r.w / 2 - 8, 3.1, r.cz - 1.2); g.add(espresso);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(r.w - 6, 0.18, 0.18), shared.steelMat);
        rail.position.set(r.cx, 1.9, r.cz + 3.4); g.add(rail);
      } else if (r.type === 'dh_kitchen') {
        addWall(r.cx, r.cz + hd, r.w - 12, t);
        [-16, 0, 16].forEach((dx) => {
          steelProps.push({ x: r.cx + dx, y: 1.25, z: r.cz - 3.5, sx: 11.5, sy: 2.2, sz: 3.6 });
          steelProps.push({ x: r.cx + dx, y: 1.25, z: r.cz + 4.5, sx: 11.5, sy: 2.2, sz: 2.6 });
        });
      } else if (r.type === 'dh_washbay') {
        addWall(r.cx - hw, r.cz, t, r.d);
        steelProps.push({ x: r.cx + 2, y: 1.15, z: r.cz + 5.5, sx: 18, sy: 2.0, sz: 2.8 });
        steelProps.push({ x: r.cx + 2, y: 1.9, z: r.cz - 4.5, sx: 16, sy: 3.4, sz: 3.0 });
      } else if (r.type === 'dh_handwash') {
        addWall(r.cx, r.cz + hd, r.w - 8, t);
        const count = Math.max(4, Math.floor((r.w - 8) / 7));
        for (let i = 0; i < count; i++) {
          const sx = r.cx - hw + 6 + i * ((r.w - 12) / Math.max(1, count - 1));
          steelProps.push({ x: sx, y: 1.2, z: r.cz + 3.5, sx: 3.2, sy: 2.0, sz: 2.2 });
        }
        steelProps.push({ x: r.cx + hw - 4.0, y: 1.65, z: r.cz - 2.5, sx: 2.6, sy: 3.0, sz: 2.2 });
      } else if (r.type === 'dh_water') {
        [-2.8, 2.8].forEach((dx) => steelProps.push({ x: r.cx + dx, y: 1.55, z: r.cz - 2.0, sx: 2.2, sy: 2.9, sz: 2.2 }));
      } else if (r.type === 'dh_entry') {
        const welcomeMat = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.85 }));
        welcomeMat.rotation.x = -Math.PI / 2; welcomeMat.position.set(r.cx, 0.21, r.cz + 3.2); g.add(welcomeMat);
        const menuBoard = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 0.5), darkMat);
        menuBoard.position.set(r.cx + 10, 2.3, r.cz - 3.5); g.add(menuBoard);
        const menuGlow = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.2), shared.coffeeGlowMat);
        menuGlow.position.set(r.cx + 10, 2.4, r.cz - 3.2); g.add(menuGlow);
      } else if (r.type === 'dh_lounge') {
        [[-6.5, 0], [6.5, 0]].forEach(([dx, dz]) => sofas.push({ x: r.cx + dx, y: 0.78, z: r.cz + dz + 2.5, sx: 7.2, sy: 1.3, sz: 2.6 }));
        tables.push({ x: r.cx, y: 0.75, z: r.cz - 2.2, sx: 6.5, sy: 0.35, sz: 3.2 });
        pots.push({ x: r.cx - 11, y: 0.9, z: r.cz - 5, sx: 1.9, sy: 1.6, sz: 1.9 });
        leaves.push({ x: r.cx - 11, y: 2.7, z: r.cz - 5, sx: 2.1, sy: 2.3, sz: 2.1 });
      } else if (r.type === 'restroom_m' || r.type === 'restroom_f') {
        addWall(r.cx, r.cz - hd, r.w, t); addWall(r.cx - hw, r.cz, t, r.d);
        [-4, 0, 4].forEach((dx) => addWall(r.cx + dx, r.cz - 3, 0.3, 5.2, 3.2));
      } else if (r.type === 'lift') {
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w - 0.5, 5.2, r.d - 0.5)), new THREE.LineBasicMaterial({ color: '#38bdf8' }));
        frame.position.set(r.cx, 2.6, r.cz); g.add(frame);
      }

      const lw = r.w >= 32 ? 21 : 15.5;
      const sp = createIconPillSprite(r.label, r.icon, r.accent, lw, 3.8, floorNum === 1 ? 'rgba(41, 28, 18, 0.92)' : undefined);
      sp.position.set(r.cx, 6.2, r.cz);
      g.add(sp);
      dhLabelSprites.set(r.id, { sprite: sp, baseW: lw, baseH: 3.8 });
    });

    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), floorNum === 1 ? shared.walnutMat : shared.woodMat, tables);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.benchMat, benches);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), floorNum === 1 ? shared.cushionMat : shared.chairMat, chairs);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.steelMat, steelProps);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.trayMat, trays);
    addInstanced(g, new THREE.SphereGeometry(0.65, 10, 10), shared.pendantMat, pendants);
    addInstanced(g, new THREE.CylinderGeometry(0.55, 0.42, 1, 8), shared.planterMat, pots);
    addInstanced(g, new THREE.DodecahedronGeometry(0.65, 1), shared.foliageMat, leaves);
    addInstanced(g, new THREE.BoxGeometry(1, 1, 1), shared.sofaMat, sofas);

    const badgeTitle = floorNum === 0 ? 'GROUND • STUDENT MESS' : (floorNum === 1 ? '1ST • STAFF & FACULTY' : '2ND • UPPER STUDENT');
    const badgeBg = floorNum === 0 ? 'rgba(120, 53, 15, 0.95)' : (floorNum === 1 ? 'rgba(88, 28, 135, 0.95)' : 'rgba(6, 78, 59, 0.95)');
    const badgeZ = floorNum === 0 ? 32 : (floorNum === 1 ? 0 : -32);
    const fBadge = createIconPillSprite(badgeTitle, floorNum === 0 ? 'G' : String(floorNum), accent, 38, 6.2, badgeBg);
    fBadge.position.set(DH_W / 2 + 24, 2.5, badgeZ);
    g.add(fBadge);
    dhFloorBadges.set(floorNum, fBadge);

    return g;
  }

  function rebuildDHVerticalConnectors(gap) {
    if (!dhConnectorsGroup) return;
    while (dhConnectorsGroup.children.length) dhConnectorsGroup.remove(dhConnectorsGroup.children[0]);
    const totalH = gap * 2;
    const stairMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.45, roughness: 0.35 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });
    const glassShaftMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide });

    // West & East dual-flight staircases with metallic handrails spanning F0 -> F1 -> F2
    [{ x: -43, z: 4, w: 9, d: 12 }, { x: 43, z: 4, w: 9, d: 12 }].forEach((sc) => {
      const steps = Math.max(8, Math.round(gap / 2.2));
      for (let flight = 0; flight < 2; flight++) {
        const baseY = flight * gap;
        for (let i = 0; i < steps; i++) {
          const t = i / (steps - 1);
          const prog = flight === 0 ? t : 1 - t;
          const tread = new THREE.Mesh(new THREE.BoxGeometry(sc.w, 0.7, 2.2), stairMat);
          tread.position.set(sc.x, baseY + 0.6 + t * (gap - 0.9), sc.z - sc.d / 2 + prog * sc.d);
          dhConnectorsGroup.add(tread);
        }
      }
      // Metallic side handrails
      [-sc.w / 2 - 0.1, sc.w / 2 + 0.1].forEach((ox) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, totalH, 0.22), railMat);
        post.position.set(sc.x + ox, totalH / 2, sc.z);
        dhConnectorsGroup.add(post);
      });
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sc.w + 1, totalH, sc.d + 1)), new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.4 }));
      box.position.set(sc.x, totalH / 2, sc.z); dhConnectorsGroup.add(box);
    });

    // Sleek Glass Elevator shaft + glowing cabin spanning F0 -> F1 -> F2
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(9.0, totalH, 9.0), glassShaftMat);
    shaft.position.set(43, totalH / 2, -14); dhConnectorsGroup.add(shaft);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(9.2, totalH, 9.2)), new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.7 }));
    rim.position.set(43, totalH / 2, -14); dhConnectorsGroup.add(rim);

    dhLiftCabin = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.9, 7.2),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#d97706', emissiveIntensity: 0.85, transparent: true, opacity: 0.8 })
    );
    dhLiftCabin.position.set(43, totalH * 0.5, -14);
    dhConnectorsGroup.add(dhLiftCabin);
  }

  function buildDiningScene() {
    dhGroup = new THREE.Group();
    dhGroup.name = 'DiningHall_3Floor_Diorama';
    dhRoomMeshes = [];
    dhLabelSprites.clear();
    dhFloorBadges.clear();

    dhCorridorMat = new THREE.MeshStandardMaterial({ map: createTerrazzoTexture(), color: '#f4efe6', roughness: 0.52 });
    dhStaffFloorMat = new THREE.MeshStandardMaterial({ color: '#b48a64', roughness: 0.48, metalness: 0.08 });
    dhHeatLampMat = new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f59e0b', emissiveIntensity: 0.65, roughness: 0.25 });
    dhPendantMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#f59e0b', emissiveIntensity: 0.9, roughness: 0.2 });
    dhCoffeeGlowMat = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#d97706', emissiveIntensity: 0.75, roughness: 0.2 });

    const shared = {
      corridorMat: dhCorridorMat,
      staffFloorMat: dhStaffFloorMat,
      heatLampMat: dhHeatLampMat,
      pendantMat: dhPendantMat,
      coffeeGlowMat: dhCoffeeGlowMat,
      wallMat: new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.48 }),
      marbleMat: new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.22, metalness: 0.12 }),
      glassMat: new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.1, metalness: 0.35, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
      steelMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.22 }),
      trayMat: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.18 }),
      woodMat: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.58 }),
      walnutMat: new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.45 }),
      benchMat: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65 }),
      chairMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 }),
      cushionMat: new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.75 }),
      sofaMat: new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.82 }),
      planterMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 }),
      foliageMat: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }),
    };

    dhFloor0Group = buildDHFloor(0, DH_F0_ROOMS, shared);
    dhFloor1Group = buildDHFloor(1, DH_F1_ROOMS, shared);
    dhFloor2Group = buildDHFloor(2, DH_F2_ROOMS, shared);
    dhConnectorsGroup = new THREE.Group();
    dhRouteGroup = new THREE.Group();
    dhRouteF0 = new THREE.Group();
    dhRouteF1 = new THREE.Group();
    dhRouteF2 = new THREE.Group();
    dhRouteVert = new THREE.Group();
    dhRouteGroup.add(dhRouteF0, dhRouteF1, dhRouteF2, dhRouteVert);
    dhGroup.add(dhFloor0Group, dhFloor1Group, dhFloor2Group, dhConnectorsGroup, dhRouteGroup);

    // Warm golden hospitality lighting across all 3 floors (cozy bright glow in Night Mode!)
    dhWarmLights = [];
    [
      { x: -8, y: 10, z: -23, c: '#fb923c' },
      { x: 0,  y: 11, z: 14,  c: '#fde68a' },
      { x: -11, y: DH_STACK_GAP + 10, z: 13, c: '#f59e0b' },
      { x: 24,  y: DH_STACK_GAP + 10, z: 16, c: '#e879f9' },
      { x: -8,  y: DH_STACK_GAP * 2 + 10, z: -23, c: '#fb923c' },
      { x: 4,   y: DH_STACK_GAP * 2 + 11, z: 14,  c: '#34d399' },
    ].forEach((l) => {
      const pl = new THREE.PointLight(l.c, 0.55, 68);
      pl.position.set(l.x, l.y, l.z);
      dhGroup.add(pl); dhWarmLights.push(pl);
    });

    indoorRoot.add(dhGroup);
  }

  function clearDHRoute() {
    [dhRouteF0, dhRouteF1, dhRouteF2, dhRouteVert].forEach((g) => { while (g && g.children.length) g.remove(g.children[0]); });
    dhAnimCurve = null; dhChevrons = []; dhBeacons = [];
  }

  function updateDHLabels(res) {
    const s = res && res.path.length ? res.path[0] : null;
    const e = res && res.path.length ? res.path[res.path.length - 1] : null;
    const onPath = new Set(res ? res.path : []);
    dhLabelSprites.forEach(({ sprite, baseW, baseH }, id) => {
      if (!res || !res.path.length) { sprite.material.opacity = 0.94; sprite.scale.set(baseW, baseH, 1); return; }
      if (id === s || id === e) { sprite.material.opacity = 1.0; sprite.scale.set(baseW * 1.18, baseH * 1.18, 1); sprite.renderOrder = 40; }
      else if (onPath.has(id)) { sprite.material.opacity = 0.92; sprite.scale.set(baseW, baseH, 1); sprite.renderOrder = 34; }
      else { sprite.material.opacity = 0.34; sprite.scale.set(baseW * 0.88, baseH * 0.88, 1); sprite.renderOrder = 22; }
    });
  }

  function renderDHRouteMeshes() {
    clearDHRoute();
    if (!dhCurrentRoute || dhCurrentRoute.path.length < 2) { updateDHLabels(null); return; }
    const path = dhCurrentRoute.path;
    const fGroups = { 0: dhRouteF0, 1: dhRouteF1, 2: dhRouteF2 };
    const fColors = { 0: ['#fbbf24', '#d97706'], 1: ['#e879f9', '#a855f7'], 2: ['#6ee7b7', '#10b981'] };

    const drawTube = (grp, pts, coreHex, haloHex) => {
      if (!grp || pts.length < 2) return;
      const c = createSharpPathCurve(pts);
      const segs = Math.max(24, pts.length * 10);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 1.55, 8, false), new THREE.MeshBasicMaterial({ color: haloHex, transparent: true, opacity: 0.32, depthTest: false }));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, segs, 0.72, 8, false), new THREE.MeshBasicMaterial({ color: coreHex, depthTest: false }));
      h.renderOrder = 14; m.renderOrder = 16; grp.add(h, m);
    };

    const fullPts = [];
    let runFloor = DH_NODES[path[0]].floor, runPts = [];
    for (let i = 0; i < path.length; i++) {
      const id = path[i], next = path[i + 1], f = DH_NODES[id].floor, p = getDHNodePos(id);
      fullPts.push(p.clone());
      if (f !== runFloor) { drawTube(fGroups[runFloor], runPts, fColors[runFloor][0], fColors[runFloor][1]); runFloor = f; runPts = [p.clone()]; }
      else runPts.push(p.clone());
      if (next && DH_NODES[next].floor !== f) {
        const np = getDHNodePos(next), mid = p.clone().lerp(np, 0.5);
        drawTube(dhRouteVert, [p.clone(), mid, np.clone()], '#fde047', '#f59e0b');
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
      grp.add(stem, orb, ring); dhBeacons.push({ orb, ring, baseY: pos.y + 4.3 });
    };
    addBeacon(fGroups[DH_NODES[path[0]].floor], getDHNodePos(path[0]), '#10b981', '#6ee7b7');
    addBeacon(fGroups[DH_NODES[path[path.length - 1]].floor], getDHNodePos(path[path.length - 1]), '#ef4444', '#fda4af');

    dhAnimCurve = createSharpPathCurve(fullPts);
    const target = dhCurrentRoute.crossFloor ? dhRouteVert : fGroups[DH_NODES[path[0]].floor];
    const chevCount = dhCurrentRoute.crossFloor ? 6 : 4;
    for (let k = 0; k < chevCount; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.0, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
      cone.rotation.x = Math.PI / 2;
      const h = new THREE.Group(); h.add(cone); h.renderOrder = 26; h.userData.phase = k / chevCount;
      target.add(h); dhChevrons.push(h);
    }
    updateDHLabels(dhCurrentRoute);
  }

  function applyDHFloorView(view, moveCam = true) {
    dhFloorView = view;
    if (!dhFloor0Group || !dhFloor1Group || !dhFloor2Group || !dhConnectorsGroup) return;
    const gap = getDHFloorGap();
    const showF0 = view === 'all' || view === '0' || view === 'exploded';
    const showF1 = view === 'all' || view === '1' || view === 'exploded';
    const showF2 = view === 'all' || view === '2' || view === 'exploded';

    dhFloor0Group.visible = showF0; dhFloor0Group.position.y = getDHFloorY(0);
    dhFloor1Group.visible = showF1; dhFloor1Group.position.y = getDHFloorY(1);
    dhFloor2Group.visible = showF2; dhFloor2Group.position.y = getDHFloorY(2);
    dhConnectorsGroup.visible = view === 'all' || view === 'exploded';
    if (view === 'all' || view === 'exploded') rebuildDHVerticalConnectors(gap);

    DH_F0_ROOMS.forEach((r) => { const e = dhLabelSprites.get(r.id); if (e) e.sprite.visible = showF0; });
    DH_F1_ROOMS.forEach((r) => { const e = dhLabelSprites.get(r.id); if (e) e.sprite.visible = showF1; });
    DH_F2_ROOMS.forEach((r) => { const e = dhLabelSprites.get(r.id); if (e) e.sprite.visible = showF2; });

    [0, 1, 2].forEach((f) => { const b = dhFloorBadges.get(f); if (b) b.visible = (f === 0 ? showF0 : (f === 1 ? showF1 : showF2)); });
    if (dhRouteF0) dhRouteF0.visible = showF0;
    if (dhRouteF1) dhRouteF1.visible = showF1;
    if (dhRouteF2) dhRouteF2.visible = showF2;
    if (dhRouteVert) dhRouteVert.visible = view === 'all' || view === 'exploded';

    if (dhCurrentRoute) renderDHRouteMeshes();

    document.querySelectorAll('.dh-floor-btn').forEach((btn) => {
      btn.className = btn.dataset.dhfloor === view
        ? 'dh-floor-btn py-1.5 px-1 rounded-lg text-[9.5px] font-bold bg-amber-400 text-slate-950 whitespace-nowrap transition'
        : 'dh-floor-btn py-1.5 px-1 rounded-lg text-[9.5px] font-semibold bg-slate-800/95 text-slate-100 border border-white/15 hover:bg-slate-700 whitespace-nowrap transition';
    });

    if (moveCam && window.isIndoorMode && currentBuildingKey === 'dining') frameCamera('dining');
  }

  function computeDHRoute() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    const statsEl = document.getElementById('indoor-stats');
    const dirsEl = document.getElementById('indoor-directions');
    if (!startSel || !endSel) return;

    const res = findDHPath(startSel.value, endSel.value, accessibleOnly);
    if (!res) { showToast('No route available with current setting.'); return; }
    dhCurrentRoute = res;

    if (res.crossFloor) applyDHFloorView(dhFloorView === 'exploded' ? 'exploded' : 'all', true);
    else applyDHFloorView(String(DH_NODES[res.path[0]].floor), true);

    if (statsEl) {
      statsEl.classList.remove('hidden');
      const meters = Math.round(res.distance);
      document.getElementById('indoor-stat-dist').textContent = `${meters} m`;
      const sf = DH_NODES[res.path[0]].floor, ef = DH_NODES[res.path[res.path.length - 1]].floor;
      document.getElementById('indoor-stat-floors').textContent = res.crossFloor ? `${sf === 0 ? 'G' : 'F' + sf}→${ef === 0 ? 'G' : 'F' + ef}` : `${Math.max(1, Math.round(meters / 65))} min`;
      document.getElementById('indoor-stat-steps').textContent = res.connector ? res.connector.split(' ')[0] : (accessibleOnly ? 'Lift OK' : 'Same Flr');
    }
    if (dirsEl) {
      dirsEl.innerHTML = buildDHDirections(res).map((s, i) => `<div class="flex gap-1.5"><span class="text-amber-400 font-bold">${i + 1}.</span><span>${s}</span></div>`).join('');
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
    buildDiningScene();
    scene.add(indoorRoot);
  }

  function populateDropdownsFor(key) {
    const startSel = document.getElementById('indoor-start'), endSel = document.getElementById('indoor-end');
    if (!startSel || !endSel) return;
    startSel.innerHTML = ''; endSel.innerHTML = '';
    if (key === 'ab2') {
      AB2_ALL_ROOMS.forEach((r) => {
        const tag = r.floor === 0 ? 'G' : `F${r.floor}`;
        const opt = `<option value="${r.id}">${tag} • ${r.icon} ${r.label}</option>`;
        startSel.insertAdjacentHTML('beforeend', opt); endSel.insertAdjacentHTML('beforeend', opt);
      });
      startSel.value = 'f0_lobby';
      endSel.value = 'f3_cyber_lab';
    } else if (key === 'dining') {
      DH_ALL_ROOMS.forEach((r) => {
        const tag = r.floor === 0 ? 'G' : `F${r.floor}`;
        const opt = `<option value="${r.id}">${tag} • ${r.icon} ${r.label}</option>`;
        startSel.insertAdjacentHTML('beforeend', opt); endSel.insertAdjacentHTML('beforeend', opt);
      });
      startSel.value = 'dh0_entry';
      endSel.value = 'dh1_vip';
    } else {
      AB1_ALL_ROOMS.forEach((r) => {
        const tag = r.floor === 0 ? 'G' : 'F1';
        const opt = `<option value="${r.id}">${tag} • ${r.icon} ${r.label}</option>`;
        startSel.insertAdjacentHTML('beforeend', opt); endSel.insertAdjacentHTML('beforeend', opt);
      });
      startSel.value = 'ab1_entry_w';
      endSel.value = 'ab1f1_105';
    }
  }

  function frameCamera(key) {
    const origin = key === 'ab2' ? ab2Origin : (key === 'dining' ? dhOrigin : ab1Origin);
    const isDesktop = window.innerWidth >= 900;
    const shiftX = isDesktop ? -22 : 0;
    if (key === 'ab2') {
      const isExp = ab2FloorView === 'exploded';
      const fy = isExp
        ? AB2_EXPLODED_GAP * 1.4
        : (ab2FloorView === 'all' ? AB2_STACK_GAP * 1.4 : Number(ab2FloorView) * AB2_STACK_GAP + 2);
      const target = new THREE.Vector3(origin.x + shiftX, origin.y + fy, origin.z + 2);
      const off = isExp
        ? new THREE.Vector3(115, 200, 265)
        : (ab2FloorView === 'all' ? new THREE.Vector3(82, 165, 198) : new THREE.Vector3(30, 146, 114));
      camAnimTarget = target; camAnimPos = target.clone().add(off);
    } else if (key === 'dining') {
      const isExp = dhFloorView === 'exploded';
      const fy = isExp
        ? DH_EXPLODED_GAP
        : (dhFloorView === 'all' ? DH_STACK_GAP : Number(dhFloorView) * DH_STACK_GAP + 2);
      const target = new THREE.Vector3(origin.x + shiftX, origin.y + fy, origin.z + 2);
      const off = isExp
        ? new THREE.Vector3(92, 160, 224)
        : (dhFloorView === 'all' ? new THREE.Vector3(68, 134, 162) : new THREE.Vector3(26, 132, 108));
      camAnimTarget = target; camAnimPos = target.clone().add(off);
    } else {
      const isExp = ab1FloorView === 'exploded';
      const fy = isExp
        ? AB1_EXPLODED_GAP * 0.55
        : (ab1FloorView === 'all' ? AB1_STACK_GAP * 0.55 : Number(ab1FloorView) * AB1_STACK_GAP + 2);
      const target = new THREE.Vector3(origin.x + shiftX, origin.y + fy, origin.z + 2);
      const off = isExp
        ? new THREE.Vector3(88, 158, 208)
        : (ab1FloorView === 'all' ? new THREE.Vector3(62, 146, 156) : new THREE.Vector3(26, 148, 112));
      camAnimTarget = target; camAnimPos = target.clone().add(off);
    }
  }

  function syncIndoorLighting() {
    if (!window.isIndoorMode) return;
    if (isNightMode) {
      scene.background = new THREE.Color('#060b16');
      if (studioHemi) studioHemi.intensity = 0.52; if (studioDir) studioDir.intensity = 0.35;
      studioWarmLights.forEach((l) => { l.intensity = 1.9; });
      dhWarmLights.forEach((l) => { l.intensity = 2.2; });
      if (ab1FishTankLight) ab1FishTankLight.intensity = 2.4;
      if (ab1SkylightLight) ab1SkylightLight.intensity = 1.1;
      if (ab1AquaGlowMat) ab1AquaGlowMat.emissiveIntensity = 1.8;
      if (ab1EceLedMat) ab1EceLedMat.emissiveIntensity = 2.4;
      if (ab1CorridorMat) ab1CorridorMat.color.set('#334155');
      ab1RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.nightColor));
      if (ab2MonitorMat) ab2MonitorMat.emissiveIntensity = 2.0;
      if (ab2CyberMonitorMat) ab2CyberMonitorMat.emissiveIntensity = 2.5;
      if (ab2CyberLedMat) ab2CyberLedMat.emissiveIntensity = 2.8;
      if (ab2CafeGlowMat) ab2CafeGlowMat.emissiveIntensity = 1.8;
      if (ab2KioskGlowMat) ab2KioskGlowMat.emissiveIntensity = 2.0;
      if (ab2HeatLampMat) ab2HeatLampMat.emissiveIntensity = 1.8;
      if (ab2CorridorMat) ab2CorridorMat.color.set('#334155');
      ab2RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.nightColor));
      if (dhHeatLampMat) dhHeatLampMat.emissiveIntensity = 2.0;
      if (dhPendantMat) dhPendantMat.emissiveIntensity = 2.5;
      if (dhCoffeeGlowMat) dhCoffeeGlowMat.emissiveIntensity = 2.2;
      if (dhCorridorMat) dhCorridorMat.color.set('#334155');
      if (dhStaffFloorMat) dhStaffFloorMat.color.set('#4a3423');
      dhRoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.nightColor));
    } else {
      scene.background = new THREE.Color('#131c2e');
      if (studioHemi) studioHemi.intensity = 1.25; if (studioDir) studioDir.intensity = 0.95;
      studioWarmLights.forEach((l) => { l.intensity = 0.45; });
      dhWarmLights.forEach((l) => { l.intensity = 0.55; });
      if (ab1FishTankLight) ab1FishTankLight.intensity = 1.0;
      if (ab1SkylightLight) ab1SkylightLight.intensity = 0.55;
      if (ab1AquaGlowMat) ab1AquaGlowMat.emissiveIntensity = 0.85;
      if (ab1EceLedMat) ab1EceLedMat.emissiveIntensity = 0.9;
      if (ab1CorridorMat) ab1CorridorMat.color.set('#f1ede6');
      ab1RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.dayColor));
      if (ab2MonitorMat) ab2MonitorMat.emissiveIntensity = 0.7;
      if (ab2CyberMonitorMat) ab2CyberMonitorMat.emissiveIntensity = 0.85;
      if (ab2CyberLedMat) ab2CyberLedMat.emissiveIntensity = 0.95;
      if (ab2CafeGlowMat) ab2CafeGlowMat.emissiveIntensity = 0.35;
      if (ab2KioskGlowMat) ab2KioskGlowMat.emissiveIntensity = 0.7;
      if (ab2HeatLampMat) ab2HeatLampMat.emissiveIntensity = 0.55;
      if (ab2CorridorMat) ab2CorridorMat.color.set('#f1ede6');
      ab2RoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.dayColor));
      if (dhHeatLampMat) dhHeatLampMat.emissiveIntensity = 0.65;
      if (dhPendantMat) dhPendantMat.emissiveIntensity = 0.9;
      if (dhCoffeeGlowMat) dhCoffeeGlowMat.emissiveIntensity = 0.75;
      if (dhCorridorMat) dhCorridorMat.color.set('#f4efe6');
      if (dhStaffFloorMat) dhStaffFloorMat.color.set('#b48a64');
      dhRoomMeshes.forEach((m) => m.userData.baseMat.color.set(m.userData.dayColor));
    }
  }

  function computeIndoorRoute() {
    if (walkState.active || walkState.arrived) stopIndoorWalk({ restoreCam: false, hideAvatar: true });
    if (currentBuildingKey === 'ab2') computeAB2Route();
    else if (currentBuildingKey === 'dining') computeDHRoute();
    else computeAB1Route();
  }

  // =========================================================================
  // INDOOR WALK ROUTE ENGINE (AB-1, AB-2 [F0-F3], Dining Hall [F0-F2])
  // Supports: Procedural 3D avatar, Stairs slope, Lift wait+ride+exit,
  //           Auto floor focus, 3rd-Person Follow & 1st-Person POV, Pause/Speed
  // =========================================================================
  function ensureWalkerAvatar() {
    if (walkerAvatar || !indoorRoot) return walkerAvatar;
    const root = new THREE.Group();
    root.name = 'Indoor_Walker_Avatar';
    root.visible = false;

    const skinMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.65 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.25, roughness: 0.45 });
    const packMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
    const ringMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false });
    const discMat = new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthTest: false });

    // Glowing foot beacon ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.45, 24), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; ring.renderOrder = 20;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20), discMat);
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06; disc.renderOrder = 19;
    root.add(ring, disc);

    const body = new THREE.Group();
    root.add(body);

    // Legs (pivoted at hip y = 1.42)
    const makeLeg = (ox) => {
      const piv = new THREE.Group();
      piv.position.set(ox, 1.42, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.25, 0.44), pantsMat);
      leg.position.y = -0.62;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.62), shoeMat);
      shoe.position.set(0, -1.28, 0.1);
      piv.add(leg, shoe);
      body.add(piv);
      return piv;
    };
    const leftLeg = makeLeg(-0.28);
    const rightLeg = makeLeg(0.28);

    // Torso & subtle campus backpack (backpack on -Z so +Z is forward!)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.32, 0.6), jacketMat);
    torso.position.y = 2.12;
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.92, 0.36), packMat);
    backpack.position.set(0, 2.18, -0.45);
    body.add(torso, backpack);

    // Arms (pivoted at shoulder y = 2.66)
    const makeArm = (ox) => {
      const piv = new THREE.Group();
      piv.position.set(ox, 2.66, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.32), jacketMat);
      arm.position.y = -0.5;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), skinMat);
      hand.position.y = -1.1;
      piv.add(arm, hand);
      body.add(piv);
      return piv;
    };
    const leftArm = makeArm(-0.74);
    const rightArm = makeArm(0.74);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 14), skinMat);
    head.position.y = 3.3;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: '#0f172a' }));
    visor.position.set(0, 3.34, 0.35);
    body.add(head, visor);

    indoorRoot.add(root);
    walkerAvatar = { root, body, leftLeg, rightLeg, leftArm, rightArm, ring, disc };
    return walkerAvatar;
  }

  function getWalkFloorY(key, floorNum) {
    if (key === 'ab2') return getAB2FloorY(floorNum);
    if (key === 'dining') return getDHFloorY(floorNum);
    return getAB1FloorY(floorNum);
  }

  function getWalkNodeMeta(key, id) {
    if (key === 'ab2') return { n: AB2_NODES[id], name: AB2_NAMES[id] || null, conn: getConnectorName(id) };
    if (key === 'dining') return { n: DH_NODES[id], name: DH_NAMES[id] || null, conn: getDHConnectorName(id) };
    return { n: AB1_NODES[id], name: AB1_NAMES[id] || null, conn: getAB1ConnectorName(id) };
  }

  function formatWalkFloorShort(key, f) {
    if (f === 0) return 'Ground Floor';
    return `Floor ${f}`;
  }

  // Build deterministic walk timeline from any AB-1 / AB-2 / Dining Hall route
  function buildIndoorWalkTimeline(key, route) {
    if (!route || !route.path || route.path.length < 2) return null;
    const path = route.path;
    const destMeta = getWalkNodeMeta(key, path[path.length - 1]);
    const destLabel = destMeta.name || path[path.length - 1];
    const segments = [];
    const WALK_SPEED = 13.5; // local units/sec at 1x
    let totalDuration = 0;
    let totalMeters = 0;
    let lastKnownLandmark = null;

    for (let i = 0; i < path.length - 1; i++) {
      const aId = path[i], bId = path[i + 1];
      const ma = getWalkNodeMeta(key, aId), mb = getWalkNodeMeta(key, bId);
      if (!ma.n || !mb.n) continue;

      const fa = ma.n.floor, fb = mb.n.floor;
      const ya = getWalkFloorY(key, fa) + 0.16;
      const yb = getWalkFloorY(key, fb) + 0.16;
      const pA = new THREE.Vector3(ma.n.xz[0], ya, ma.n.xz[1]);
      const pB = new THREE.Vector3(mb.n.xz[0], yb, mb.n.xz[1]);

      if (ma.name && i > 0) lastKnownLandmark = ma.name;

      if (fa !== fb) {
        const isLift = aId.includes('lift') || bId.includes('lift');
        const floorsDelta = Math.max(1, Math.abs(fb - fa));
        const dirWord = fb > fa ? 'up' : 'down';
        const connName = ma.conn || 'Stairs';

        if (isLift) {
          // Pause briefly inside glass lift cabin before rising/descending
          const waitDur = 0.8;
          segments.push({
            type: 'lift_wait', from: pA.clone(), to: pA.clone(), fromFloor: fa, toFloor: fa,
            duration: waitDur, dist: 0, connector: connName,
            label: `Entered ${connName} — heading ${dirWord} to ${formatWalkFloorShort(key, fb)}`,
          });
          totalDuration += waitDur;

          // Smooth vertical elevator ride
          const rideDur = 1.85 * floorsDelta;
          const rideDist = Math.abs(yb - ya);
          segments.push({
            type: 'lift_ride', from: pA.clone(), to: pB.clone(), fromFloor: fa, toFloor: fb,
            duration: rideDur, dist: rideDist, connector: connName,
            label: `Riding ${connName} ${dirWord} → ${formatWalkFloorShort(key, fb)}`,
          });
          totalDuration += rideDur; totalMeters += rideDist;

          // Step-out settle
          const exitDur = 0.32;
          segments.push({
            type: 'lift_exit', from: pB.clone(), to: pB.clone(), fromFloor: fb, toFloor: fb,
            duration: exitDur, dist: 0, connector: connName,
            label: `Arrived at ${formatWalkFloorShort(key, fb)} — exiting ${connName}`,
          });
          totalDuration += exitDur;
        } else {
          // Smooth 3D staircase slope walk
          const stairDur = 1.95 * floorsDelta;
          const stairDist = pA.distanceTo(pB);
          segments.push({
            type: 'stairs', from: pA.clone(), to: pB.clone(), fromFloor: fa, toFloor: fb,
            duration: stairDur, dist: stairDist, connector: connName,
            label: `Taking ${connName} ${dirWord} → ${formatWalkFloorShort(key, fb)}`,
          });
          totalDuration += stairDur; totalMeters += stairDist;
        }
      } else {
        const d = pA.distanceTo(pB);
        if (d < 0.05) continue;
        const dur = Math.max(0.28, d / WALK_SPEED);
        let label = '';
        if (i === path.length - 2) label = `Arriving at ${destLabel}`;
        else if (mb.name && mb.name !== destLabel) label = `Heading toward ${mb.name}`;
        else if (lastKnownLandmark) label = `Walking past ${lastKnownLandmark} → ${destLabel}`;
        else label = `Walking along ${formatWalkFloorShort(key, fa)} → ${destLabel}`;

        segments.push({
          type: 'walk', from: pA.clone(), to: pB.clone(), fromFloor: fa, toFloor: fb,
          duration: dur, dist: d, connector: '',
          label,
        });
        totalDuration += dur; totalMeters += d;
      }
    }

    if (!segments.length) return null;
    return { segments, totalDuration, totalMeters, destLabel };
  }

  function updateWalkControlBarUI(label, pct, remainingM) {
    const bar = document.getElementById('indoor-walk-bar');
    const stepEl = document.getElementById('walk-step-text');
    const remEl = document.getElementById('walk-remaining');
    const fillEl = document.getElementById('walk-progress-fill');
    const pauseBtn = document.getElementById('walk-btn-pause');
    const camBtn = document.getElementById('walk-btn-cam');
    const spdBtn = document.getElementById('walk-btn-speed');
    if (bar) bar.classList.toggle('hidden', !walkState.active && !walkState.arrived);
    if (stepEl && label !== undefined) stepEl.textContent = label;
    if (remEl && remainingM !== undefined) remEl.textContent = remainingM <= 0.5 ? 'Arrived' : `${Math.round(remainingM)} m`;
    if (fillEl && pct !== undefined) fillEl.style.width = `${Math.max(0, Math.min(100, pct * 100)).toFixed(1)}%`;
    if (pauseBtn) pauseBtn.innerHTML = walkState.paused ? '&#9654; Resume' : '&#9208; Pause';
    if (camBtn) camBtn.innerHTML = walkState.camMode === '1st' ? '&#128065; 1st POV' : '&#127909; 3rd POV';
    if (spdBtn) spdBtn.textContent = `${walkState.speedMult}x`;
  }

  function setWalkFloorVisibility(key, mode, floorNum) {
    if (walkState.activeViewMode === mode && walkState.activeFloor === floorNum) return;
    walkState.activeViewMode = mode;
    walkState.activeFloor = floorNum;
    const targetView = mode === 'all' ? 'all' : String(floorNum);
    if (key === 'ab2') {
      if (ab2FloorView !== targetView) applyAB2FloorView(targetView, false);
    } else if (key === 'dining') {
      if (dhFloorView !== targetView) applyDHFloorView(targetView, false);
    } else if (key === 'ab1') {
      if (ab1FloorView !== targetView) applyAB1FloorView(targetView, false);
    }
  }

  function getActiveIndoorRoute() {
    if (currentBuildingKey === 'ab2') return ab2CurrentRoute;
    if (currentBuildingKey === 'dining') return dhCurrentRoute;
    return ab1CurrentRoute;
  }

  function startIndoorWalk() {
    if (!window.isIndoorMode) return;
    let route = getActiveIndoorRoute();
    if (!route || !route.path || route.path.length < 2) {
      computeIndoorRoute();
      route = getActiveIndoorRoute();
    }
    if (!route || !route.path || route.path.length < 2) {
      showToast('Select two different rooms to walk.');
      return;
    }

    const timeline = buildIndoorWalkTimeline(currentBuildingKey, route);
    if (!timeline) { showToast('Already at your destination.'); return; }

    ensureWalkerAvatar();
    camAnimPos = null; camAnimTarget = null;

    // Save camera & floor view so Stop restores cleanly
    walkState.savedCamPos = camera.position.clone();
    walkState.savedCamTarget = controls.target.clone();
    walkState.savedFloorView = currentBuildingKey === 'ab2' ? ab2FloorView : (currentBuildingKey === 'dining' ? dhFloorView : ab1FloorView);

    // Reset stacked floor gap (exploded view would distort stair/lift walk height)
    if (currentBuildingKey === 'ab2' && ab2FloorView === 'exploded') applyAB2FloorView('all', false);
    if (currentBuildingKey === 'dining' && dhFloorView === 'exploded') applyDHFloorView('all', false);
    if (currentBuildingKey === 'ab1' && ab1FloorView === 'exploded') applyAB1FloorView('all', false);

    walkState.active = true;
    walkState.paused = false;
    walkState.arrived = false;
    walkState.buildingKey = currentBuildingKey;
    walkState.segments = timeline.segments;
    walkState.totalDuration = timeline.totalDuration;
    walkState.totalMeters = timeline.totalMeters;
    walkState.progressTime = 0;
    walkState.destLabel = timeline.destLabel;
    walkState.activeFloor = null;
    walkState.activeViewMode = null;
    walkState.liftOverride = false;
    walkState.arrivalPulseUntil = 0;
    walkState.smoothCamPos = camera.position.clone();
    walkState.smoothCamLook = controls.target.clone();
    lastWalkElapsed = null;

    document.body.classList.add('indoor-walking');
    if (isIndoorMobile()) setIndoorMinimized(true);

    const first = timeline.segments[0];
    setWalkFloorVisibility(currentBuildingKey, first.type === 'walk' ? 'floor' : 'all', first.fromFloor);
    const dVec = first.to.clone().sub(first.from);
    if (dVec.lengthSq() > 1e-4) walkState.facingDir.copy(new THREE.Vector3(dVec.x, 0, dVec.z).normalize());

    if (walkerAvatar) {
      walkerAvatar.root.position.copy(first.from);
      walkerAvatar.root.rotation.y = Math.atan2(walkState.facingDir.x, walkState.facingDir.z);
      walkerAvatar.root.visible = walkState.camMode !== '1st';
    }

    updateWalkControlBarUI(first.label, 0, timeline.totalMeters);
    if (window.VoiceNav) {
      const voiceCues = window.VoiceNav.buildIndoorVoiceCues(timeline.segments, timeline.destLabel);
      window.VoiceNav.startSession(voiceCues);
    }
    showToast(`Walking to ${timeline.destLabel}...`);
  }

  function stopIndoorWalk(opts = {}) {
    const restoreCam = opts.restoreCam !== false;
    const hideAvatar = opts.hideAvatar !== false;
    const wasActive = walkState.active || walkState.arrived;
    const prevKey = walkState.buildingKey;
    const prevView = walkState.savedFloorView;
    const prevPos = walkState.savedCamPos;
    const prevTarget = walkState.savedCamTarget;

    walkState.active = false;
    walkState.paused = false;
    walkState.arrived = false;
    walkState.liftOverride = false;
    walkState.segments = [];
    walkState.activeFloor = null;
    walkState.activeViewMode = null;
    walkState.smoothCamPos = null;
    walkState.smoothCamLook = null;
    lastWalkElapsed = null;

    document.body.classList.remove('indoor-walking');
    document.getElementById('indoor-walk-bar')?.classList.add('hidden');
    if (walkerAvatar && hideAvatar) walkerAvatar.root.visible = false;
    if (window.VoiceNav) window.VoiceNav.stopSession();

    if (wasActive && restoreCam && window.isIndoorMode) {
      if (prevKey === 'ab2' && prevView) applyAB2FloorView(prevView, false);
      if (prevKey === 'dining' && prevView) applyDHFloorView(prevView, false);
      if (prevKey === 'ab1' && prevView) applyAB1FloorView(prevView, false);
      if (prevPos && prevTarget) {
        camAnimPos = prevPos.clone();
        camAnimTarget = prevTarget.clone();
      }
    }
    walkState.savedCamPos = null;
    walkState.savedCamTarget = null;
    walkState.savedFloorView = null;
  }

  function updateIndoorWalkFrame(elapsedSec, dt) {
    if (!walkState.active && !walkState.arrived) return;
    if (!window.isIndoorMode || walkState.buildingKey !== currentBuildingKey) {
      stopIndoorWalk({ restoreCam: false, hideAvatar: true });
      return;
    }

    // Arrival celebration pulse (keeps avatar standing at destination & frees OrbitControls)
    if (walkState.arrived) {
      if (walkerAvatar) {
        walkerAvatar.root.visible = walkState.camMode !== '1st';
        walkerAvatar.leftLeg.rotation.x = 0; walkerAvatar.rightLeg.rotation.x = 0;
        walkerAvatar.leftArm.rotation.x = 0; walkerAvatar.rightArm.rotation.x = 0;
        walkerAvatar.body.position.y = Math.sin(elapsedSec * 5) * 0.08;
        const p = 1.15 + Math.sin(elapsedSec * 6.5) * 0.35;
        walkerAvatar.ring.scale.set(p, p, 1);
      }
      if (elapsedSec < walkState.arrivalPulseUntil) {
        const beacons = currentBuildingKey === 'ab2' ? ab2Beacons : (currentBuildingKey === 'dining' ? dhBeacons : ab1Beacons);
        const destB = beacons.length ? beacons[beacons.length - 1] : null;
        if (destB) {
          const boost = 1.35 + Math.sin(elapsedSec * 9.0) * 0.45;
          destB.ring.scale.set(boost, boost, 1);
          destB.orb.scale.setScalar(1.2 + Math.sin(elapsedSec * 8.0) * 0.25);
        }
      }
      return;
    }

    if (!walkState.paused) {
      walkState.progressTime = Math.min(walkState.totalDuration, walkState.progressTime + dt * walkState.speedMult);
    }

    // Find current segment along timeline
    let accT = 0, seg = walkState.segments[walkState.segments.length - 1], segT = 1, distDone = 0;
    for (let i = 0; i < walkState.segments.length; i++) {
      const s = walkState.segments[i];
      if (walkState.progressTime <= accT + s.duration || i === walkState.segments.length - 1) {
        seg = s;
        segT = s.duration > 0 ? Math.max(0, Math.min(1, (walkState.progressTime - accT) / s.duration)) : 1;
        distDone += s.dist * segT;
        break;
      }
      accT += s.duration;
      distDone += s.dist;
    }

    const pos = seg.from.clone().lerp(seg.to, segT);
    const moveVec = new THREE.Vector3(seg.to.x - seg.from.x, 0, seg.to.z - seg.from.z);
    if (moveVec.lengthSq() > 1e-4) {
      const targetDir = moveVec.normalize();
      walkState.facingDir.lerp(targetDir, Math.min(1, dt * 10)).normalize();
    }

    // Auto floor visibility focus so upper slabs NEVER block the walker!
    const wantAll = seg.type === 'stairs' || seg.type === 'lift_wait' || seg.type === 'lift_ride' || seg.type === 'lift_exit';
    setWalkFloorVisibility(currentBuildingKey, wantAll ? 'all' : 'floor', seg.toFloor);

    // Sync glass Lift cabin directly with walker during elevator wait/ride/exit!
    walkState.liftOverride = (seg.type === 'lift_wait' || seg.type === 'lift_ride' || seg.type === 'lift_exit');
    if (walkState.liftOverride) {
      if (currentBuildingKey === 'ab2' && ab2LiftCabin) ab2LiftCabin.position.y = pos.y + 1.9;
      if (currentBuildingKey === 'dining' && dhLiftCabin) dhLiftCabin.position.y = pos.y + 1.9;
      if (currentBuildingKey === 'ab1' && ab1LiftCabin) ab1LiftCabin.position.y = pos.y + 1.9;
    }

    // Update 3D walker avatar pose & limb swing
    if (walkerAvatar) {
      walkerAvatar.root.visible = walkState.camMode !== '1st';
      walkerAvatar.root.position.copy(pos);
      walkerAvatar.root.rotation.y = Math.atan2(walkState.facingDir.x, walkState.facingDir.z);

      const isMoving = !walkState.paused && (seg.type === 'walk' || seg.type === 'stairs');
      if (isMoving) {
        const phase = elapsedSec * (seg.type === 'stairs' ? 8.5 : 10.0) * (walkState.speedMult === 2 ? 1.35 : 1.0);
        const swing = Math.sin(phase) * (seg.type === 'stairs' ? 0.62 : 0.55);
        walkerAvatar.leftLeg.rotation.x = swing;
        walkerAvatar.rightLeg.rotation.x = -swing;
        walkerAvatar.leftArm.rotation.x = -swing * 0.8;
        walkerAvatar.rightArm.rotation.x = swing * 0.8;
        walkerAvatar.body.position.y = Math.abs(Math.cos(phase)) * (seg.type === 'stairs' ? 0.22 : 0.14);
      } else {
        walkerAvatar.leftLeg.rotation.x *= 0.8; walkerAvatar.rightLeg.rotation.x *= 0.8;
        walkerAvatar.leftArm.rotation.x *= 0.8; walkerAvatar.rightArm.rotation.x *= 0.8;
        walkerAvatar.body.position.y = 0;
      }
      const rPulse = 1 + Math.sin(elapsedSec * 5.0) * 0.14;
      walkerAvatar.ring.scale.set(rPulse, rPulse, 1);
    }

    // Camera follow (smooth damping, 3rd-Person Follow or 1st-Person POV)
    const worldPos = pos.clone().add(indoorRoot.position);
    const fwd = walkState.facingDir;
    let desiredCam, desiredLook;
    if (walkState.camMode === '1st') {
      desiredCam = worldPos.clone().add(new THREE.Vector3(0, 3.45, 0));
      desiredLook = worldPos.clone().addScaledVector(fwd, 16).add(new THREE.Vector3(0, 2.75, 0));
    } else {
      desiredCam = worldPos.clone().addScaledVector(fwd, -15).add(new THREE.Vector3(0, 12.5, 0));
      desiredLook = worldPos.clone().addScaledVector(fwd, 5.5).add(new THREE.Vector3(0, 2.2, 0));
    }
    const damp = 1 - Math.exp(-Math.max(0.01, dt) * (walkState.camMode === '1st' ? 6.5 : 4.2));
    if (!walkState.smoothCamPos) walkState.smoothCamPos = camera.position.clone();
    if (!walkState.smoothCamLook) walkState.smoothCamLook = controls.target.clone();
    walkState.smoothCamPos.lerp(desiredCam, damp);
    walkState.smoothCamLook.lerp(desiredLook, damp);
    camera.position.copy(walkState.smoothCamPos);
    controls.target.copy(walkState.smoothCamLook);

    const pct = walkState.totalDuration > 0 ? walkState.progressTime / walkState.totalDuration : 1;
    const remM = Math.max(0, walkState.totalMeters - distDone);
    updateWalkControlBarUI(seg.label, pct, remM);
    if (!walkState.paused && window.VoiceNav) window.VoiceNav.updateProgress(distDone);

    // Arrival!
    if (walkState.progressTime >= walkState.totalDuration) {
      walkState.active = false;
      walkState.arrived = true;
      walkState.liftOverride = false;
      walkState.arrivalPulseUntil = elapsedSec + 3.0;
      const destFloor = seg.toFloor;
      if (currentBuildingKey === 'ab2') applyAB2FloorView(String(destFloor), false);
      if (currentBuildingKey === 'dining') applyDHFloorView(String(destFloor), false);
      if (currentBuildingKey === 'ab1') applyAB1FloorView(String(destFloor), false);
      updateWalkControlBarUI(`Arrived at ${walkState.destLabel}!`, 1, 0);
      if (window.VoiceNav) window.VoiceNav.announceArrival(walkState.destLabel);
      showToast(`Arrived at ${walkState.destLabel}!`);
      if (typeof window._crossNavOnIndoorArrive === 'function') {
        const cb = window._crossNavOnIndoorArrive;
        window._crossNavOnIndoorArrive = null;
        cb();
      }
    }
  }

  function enterIndoorMode(buildingKey = 'ab2') {
    stopIndoorWalk({ restoreCam: false, hideAvatar: true });
    ensureIndoorScene();
    currentBuildingKey = buildingKey === 'ab1' ? 'ab1' : (buildingKey === 'dining' ? 'dining' : 'ab2');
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

    indoorRoot.position.copy(currentBuildingKey === 'ab2' ? ab2Origin : (currentBuildingKey === 'dining' ? dhOrigin : ab1Origin));
    indoorRoot.visible = true;
    ab2Group.visible = currentBuildingKey === 'ab2';
    ab1Group.visible = currentBuildingKey === 'ab1';
    if (dhGroup) dhGroup.visible = currentBuildingKey === 'dining';
    scene.fog = null; ambientLight.intensity = 0.3; sunLight.intensity = 0.25;
    syncIndoorLighting();

    const titleEl = document.getElementById('indoor-title'), subEl = document.getElementById('indoor-subtitle');
    if (titleEl) {
      titleEl.textContent = currentBuildingKey === 'ab2'
        ? 'Academic Block - 2'
        : (currentBuildingKey === 'dining' ? 'Dining Hall' : 'Academic Block - 1');
    }
    if (subEl) {
      subEl.textContent = currentBuildingKey === 'ab2'
        ? 'GROUND, 1ST, 2ND & 3RD FLOOR • OPEN VOIDS'
        : (currentBuildingKey === 'dining'
          ? '3 FLOORS • STUDENT & STAFF MESS • LIFT'
          : 'GROUND & 1ST FLOOR • DOUBLE-HEIGHT VOIDS');
    }
    document.getElementById('ab2-floor-switcher')?.classList.toggle('hidden', currentBuildingKey !== 'ab2');
    document.getElementById('dining-floor-switcher')?.classList.toggle('hidden', currentBuildingKey !== 'dining');
    document.getElementById('indoor-floor-switcher')?.classList.toggle('hidden', currentBuildingKey !== 'ab1');
    document.getElementById('indoor-accessible-row')?.classList.remove('hidden');
    document.getElementById('indoor-directions')?.classList.remove('hidden');
    document.getElementById('indoor-click-bar')?.classList.add('hidden');
    document.getElementById('nav-drawer')?.classList.add('hidden');
    document.getElementById('bottom-dock')?.classList.add('hidden');
    document.getElementById('indoor-panel')?.classList.remove('hidden');

    // Update quick building switcher highlight
    document.querySelectorAll('.indoor-bldg-btn').forEach((b) => {
      const isAct = b.dataset.bldg === currentBuildingKey;
      const actColor = currentBuildingKey === 'dining' ? 'bg-amber-400 text-slate-950' : 'bg-cyan-500 text-slate-950';
      b.className = isAct
        ? `indoor-bldg-btn flex-1 py-1 rounded-lg text-[10px] font-bold ${actColor} whitespace-nowrap transition`
        : 'indoor-bldg-btn flex-1 py-1 rounded-lg text-[10px] font-semibold bg-slate-800/95 text-slate-100 border border-white/15 hover:bg-slate-700 whitespace-nowrap transition';
    });

    populateDropdownsFor(currentBuildingKey);
    computeIndoorRoute();
    frameCamera(currentBuildingKey);
    setIndoorMinimized(isIndoorMobile());
    updateIndoorSheetSummary();
    showToast(
      currentBuildingKey === 'ab2'
        ? 'Academic Block - 2 • 4-Floor View'
        : (currentBuildingKey === 'dining' ? 'Dining Hall • 3-Floor Mess Complex' : 'Academic Block - 1 • 2-Floor View')
    );
  }

  function exitIndoorMode() {
    if (!window.isIndoorMode) return;
    stopIndoorWalk({ restoreCam: false, hideAvatar: true });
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
    const dt = lastWalkElapsed === null ? 0.016 : Math.min(0.08, Math.max(0.001, elapsedSec - lastWalkElapsed));
    lastWalkElapsed = elapsedSec;

    const curve = currentBuildingKey === 'ab2' ? ab2AnimCurve : (currentBuildingKey === 'dining' ? dhAnimCurve : ab1AnimCurve);
    const chevrons = currentBuildingKey === 'ab2' ? ab2Chevrons : (currentBuildingKey === 'dining' ? dhChevrons : ab1Chevrons);
    if (curve && chevrons.length) {
      chevrons.forEach((h) => {
        const t = (elapsedSec * 0.13 + h.userData.phase) % 1;
        const p = curve.getPointAt(t), look = curve.getPointAt(Math.min(1, t + 0.015));
        h.position.copy(p); if (p.distanceToSquared(look) > 1e-6) h.lookAt(look);
      });
    }
    const beacons = currentBuildingKey === 'ab2' ? ab2Beacons : (currentBuildingKey === 'dining' ? dhBeacons : ab1Beacons);
    if (beacons.length) {
      const pulse = 1 + Math.sin(elapsedSec * 3.8) * 0.2, bounce = Math.sin(elapsedSec * 4.2) * 0.4;
      beacons.forEach((b) => { b.ring.scale.set(pulse, pulse, 1); b.orb.position.y = b.baseY + bounce; });
    }
    // Animated Lift cabin traveling smoothly F0 <-> F1 <-> F2 <-> F3 in AB-2 (paused while walker rides lift)
    if (currentBuildingKey === 'ab2' && ab2LiftCabin && ab2ConnectorsGroup.visible && !walkState.liftOverride) {
      const totalH = getAB2FloorGap() * 3;
      ab2LiftCabin.position.y = 2.2 + ((Math.sin(elapsedSec * 0.48) * 0.5 + 0.5) * Math.max(2, totalH - 4.4));
    }
    // Animated Lift cabin traveling smoothly F0 <-> F1 <-> F2 in Dining Hall (paused while walker rides lift)
    if (currentBuildingKey === 'dining' && dhLiftCabin && dhConnectorsGroup && dhConnectorsGroup.visible && !walkState.liftOverride) {
      const totalH = getDHFloorGap() * 2;
      dhLiftCabin.position.y = 2.2 + ((Math.sin(elapsedSec * 0.55) * 0.5 + 0.5) * Math.max(2, totalH - 4.4));
    }
    // Animated Lift cabin traveling smoothly F0 <-> F1 in AB-1 (paused while walker rides lift)
    if (currentBuildingKey === 'ab1' && ab1LiftCabin && ab1ConnectorsGroup && ab1ConnectorsGroup.visible && !walkState.liftOverride) {
      const totalH = getAB1FloorGap();
      ab1LiftCabin.position.y = 2.2 + ((Math.sin(elapsedSec * 0.58) * 0.5 + 0.5) * Math.max(2, totalH - 4.4));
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
    // Indoor Walk Route avatar, stairs/lift sync & camera follow
    updateIndoorWalkFrame(elapsedSec, dt);
  }

  function getActiveRoomMeshes() {
    if (currentBuildingKey === 'ab2') {
      return ab2RoomMeshes.filter((m) => {
        const f = m.userData.room.floor;
        if (f === 0) return ab2Floor0Group.visible;
        if (f === 1) return ab2Floor1Group.visible;
        if (f === 2) return ab2Floor2Group.visible;
        return ab2Floor3Group.visible;
      });
    }
    if (currentBuildingKey === 'dining') {
      return dhRoomMeshes.filter((m) => {
        const f = m.userData.room.floor;
        if (f === 0) return dhFloor0Group.visible;
        if (f === 1) return dhFloor1Group.visible;
        return dhFloor2Group.visible;
      });
    }
    return ab1RoomMeshes.filter((m) => (m.userData.room.floor === 0 ? ab1Floor0.visible : ab1Floor1.visible));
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
      nm.textContent = `${clickedRoom.floor === 0 ? 'G' : 'F' + clickedRoom.floor} • ${clickedRoom.icon} ${clickedRoom.label}`;
      bar.classList.remove('hidden');
    }
  }

  function isIndoorMobile() {
    return window.innerWidth <= 768;
  }

  function getActiveFloorTag() {
    if (currentBuildingKey === 'ab1') {
      if (ab1FloorView === '0') return 'Ground';
      if (ab1FloorView === '1') return 'F1';
      if (ab1FloorView === 'exploded') return 'Exploded';
      return 'All Floors';
    }
    if (currentBuildingKey === 'dining') {
      if (dhFloorView === '0') return 'G (Student)';
      if (dhFloorView === '1') return 'F1 (Staff)';
      if (dhFloorView === '2') return 'F2 (Student)';
      if (dhFloorView === 'exploded') return 'Exploded';
      return 'All Floors';
    }
    if (ab2FloorView === '0') return 'Ground';
    if (ab2FloorView === '1') return 'F1';
    if (ab2FloorView === '2') return 'F2';
    if (ab2FloorView === '3') return 'F3';
    if (ab2FloorView === 'exploded') return 'Exploded';
    return 'All Floors';
  }

  function updateIndoorSheetSummary() {
    const minTextEl = document.getElementById('indoor-min-text');
    if (!minTextEl) return;
    const bLabel = currentBuildingKey === 'ab2' ? 'AB-2' : (currentBuildingKey === 'dining' ? 'Dining' : 'AB-1');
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
    document.getElementById('indoor-walk-btn')?.addEventListener('click', startIndoorWalk);
    document.getElementById('walk-btn-pause')?.addEventListener('click', () => {
      if (!walkState.active) return;
      walkState.paused = !walkState.paused;
      if (walkState.paused && window.VoiceNav) window.VoiceNav.cancel();
      updateWalkControlBarUI();
    });
    document.getElementById('walk-btn-cam')?.addEventListener('click', () => {
      walkState.camMode = walkState.camMode === '3rd' ? '1st' : '3rd';
      if (walkerAvatar) walkerAvatar.root.visible = walkState.camMode !== '1st' && (walkState.active || walkState.arrived);
      updateWalkControlBarUI();
      showToast(walkState.camMode === '1st' ? '1st-Person POV (Walk-Eye View)' : '3rd-Person Follow Camera');
    });
    document.getElementById('walk-btn-speed')?.addEventListener('click', () => {
      walkState.speedMult = walkState.speedMult === 1 ? 2 : 1;
      updateWalkControlBarUI();
    });
    document.getElementById('walk-btn-stop')?.addEventListener('click', () => {
      stopIndoorWalk({ restoreCam: true, hideAvatar: true });
      showToast('Indoor walk stopped');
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
    document.querySelectorAll('.dh-floor-btn').forEach((b) => b.addEventListener('click', () => { applyDHFloorView(b.dataset.dhfloor, true); updateIndoorSheetSummary(); }));
    document.querySelectorAll('.indoor-floor-btn').forEach((b) => b.addEventListener('click', () => { setIndoorFloor(b.dataset.floor, true); updateIndoorSheetSummary(); }));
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
  window.applyAB1FloorView = applyAB1FloorView;
  window.applyAB2FloorView = applyAB2FloorView;
  window.applyDHFloorView = applyDHFloorView;
  window.computeIndoorRoute = computeIndoorRoute;
  window.startIndoorWalk = startIndoorWalk;
  window.stopIndoorWalk = stopIndoorWalk;
  window.buildIndoorWalkTimeline = buildIndoorWalkTimeline;
  window.updateIndoorNav = updateIndoorNav;
  window.syncIndoorLighting = syncIndoorLighting;
  window.findAB2Path = findAB2Path;
  window.findDHPath = findDHPath;
  window.findIndoorPath = findAB1Path;
  window.AB1_ROOMS = AB1_ROOMS;
  window.AB1_F1_ROOMS = AB1_F1_ROOMS;
  window.AB1_NODES = AB1_NODES;
  window.AB1_EDGES = AB1_EDGES;
  window.AB1_OUTDOOR_CONNECTORS = AB1_OUTDOOR_CONNECTORS;
  window.AB2_F0_ROOMS = AB2_F0_ROOMS;
  window.AB2_F1_ROOMS = AB2_F1_ROOMS;
  window.AB2_F2_ROOMS = AB2_F2_ROOMS;
  window.AB2_F3_ROOMS = AB2_F3_ROOMS;
  window.AB2_NODES = AB2_NODES;
  window.AB2_EDGES = AB2_EDGES;
  window.AB2_OUTDOOR_CONNECTORS = AB2_OUTDOOR_CONNECTORS;
  window.DH_F0_ROOMS = DH_F0_ROOMS;
  window.DH_F1_ROOMS = DH_F1_ROOMS;
  window.DH_F2_ROOMS = DH_F2_ROOMS;
  window.DH_NODES = DH_NODES;
  window.DH_EDGES = DH_EDGES;
  window.DINING_OUTDOOR_CONNECTORS = DINING_OUTDOOR_CONNECTORS;
})();
