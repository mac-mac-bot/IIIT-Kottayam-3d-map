// Building Metadata Dictionary for IIIT Kottayam (Valavoor Campus)
// Keys match exact mesh names inside Collegemap_diorama.glb (plus aliases & procedural landmarks)
const BUILDINGS_INFO = {
  'Academic Block - 1': {
    category: 'Academic',
    description: 'Primary teaching block housing lecture halls, computer science and electronics labs, faculty cabins, and seminar rooms.',
    floors: 'G + 3 Floors',
    timings: '8:00 AM – 8:00 PM (Mon–Sat)'
  },
  'Academic Block -2': {
    category: 'Academic',
    description: 'Second academic wing supporting classrooms, research laboratories, project studios, and department offices.',
    floors: 'G + 3 Floors',
    timings: '8:00 AM – 8:00 PM (Mon–Sat)'
  },
  'Admin Block': {
    category: 'Admin',
    description: 'Central administrative headquarters housing the Director\'s office, registrar, academic section, accounts, and conference hall.',
    floors: 'G + 2 Floors',
    timings: '9:00 AM – 5:30 PM (Mon–Fri)'
  },
  'Main Entrance': {
    category: 'Admin',
    description: 'Official main entrance archway and security checkpoint of IIIT Kottayam (Valavoor Campus) leading straight to the Admin and Academic blocks.',
    floors: 'Ground Level Gate',
    timings: '24/7 Security'
  },
  'Anamudi Hostel': {
    category: 'Hostels',
    description: 'On-campus student residential hostel featuring shared rooms, study areas, Wi-Fi connectivity, and common lounges.',
    floors: 'G + 4 Floors',
    timings: '24/7 Access (Residents)'
  },
  'Manimala Hostel': {
    category: 'Hostels',
    description: 'Student hostel block located within the residential zone, equipped with recreation spaces and essential amenities.',
    floors: 'G + 4 Floors',
    timings: '24/7 Access (Residents)'
  },
  'Meenachil Hostel': {
    category: 'Hostels',
    description: 'Residential hostel named after the Meenachil river, offering student rooms, study corridors, and laundry facilities.',
    floors: 'G + 4 Floors',
    timings: '24/7 Access (Residents)'
  },
  'Sahyadri Hostel': {
    category: 'Hostels',
    description: 'Modern student hostel situated along the hillside residential cluster with panoramic views of the campus greenery.',
    floors: 'G + 4 Floors',
    timings: '24/7 Access (Residents)'
  },
  'Dining Hall': {
    category: 'Dining',
    description: 'Three-floor campus mess and dining complex featuring Student Mess (Ground & 2nd) and Staff & Faculty Mess (1st) with VIP dining nook.',
    floors: 'G + 2 Floors',
    timings: '7:30 AM – 9:30 PM (Daily)'
  },
  'Open Area Theatre': {
    category: 'Facilities',
    description: 'Stepped outdoor amphitheatre hosting cultural fests, institute assemblies, screenings, and student club performances.',
    floors: 'Open-Air Arena',
    timings: '6:00 AM – 10:00 PM'
  },
  'Open Air Theatre': {
    category: 'Facilities',
    description: 'Stepped outdoor amphitheatre hosting cultural fests, institute assemblies, screenings, and student club performances.',
    floors: 'Open-Air Arena',
    timings: '6:00 AM – 10:00 PM'
  },
  'Football Ground': {
    category: 'Facilities',
    description: 'Campus turf football pitch located behind the Admin Block along the back side road, hosting matches, practice, and sports meets.',
    floors: 'Outdoor Turf Pitch',
    timings: '6:00 AM – 8:30 PM'
  },
  'Basketball Court': {
    category: 'Facilities',
    description: 'Outdoor hard-surface basketball court adjacent to the Football Ground behind the Admin Block, equipped with regulation hoops and markings.',
    floors: 'Outdoor Court',
    timings: '6:00 AM – 9:30 PM'
  },
  "Director's Bungalow": {
    category: 'Admin',
    description: 'Official campus residence of the Institute Director set amidst landscaped Western Ghats foliage.',
    floors: 'G + 1 Floor',
    timings: 'Official Visits by Appointment'
  },
  'Electrical Substation': {
    category: 'Utilities',
    description: 'Campus power distribution and backup generator substation supporting academic blocks, hostels, and street lighting.',
    floors: 'Single Level',
    timings: '24/7 (Authorized Personnel Only)'
  },
  'Academic_Courtyard': {
    category: 'Academic',
    description: 'Central open courtyard connecting the academic blocks, used for gatherings, breaks, and informal discussions.',
    floors: 'Open Courtyard',
    timings: 'Open 24 Hours'
  },
  'Hostel_Rec_Court': {
    category: 'Hostels',
    description: 'Outdoor recreational court serving the student hostel cluster for casual sports and evening activities.',
    floors: 'Outdoor Court',
    timings: '6:00 AM – 9:30 PM'
  },
  'Sports_Court_East': {
    category: 'Facilities',
    description: 'Outdoor multi-purpose sports court for basketball, volleyball, and badminton practice.',
    floors: 'Outdoor Court',
    timings: '6:00 AM – 9:00 PM'
  },
  'Sports_Ground_Main': {
    category: 'Facilities',
    description: 'Main campus playground hosting athletics, football, cricket, and inter-hostel sports tournaments.',
    floors: 'Open Ground',
    timings: '6:00 AM – 8:30 PM'
  }
};

function getBuildingInfo(name) {
  if (!name) {
    return {
      category: 'Campus',
      description: 'Campus structure at IIIT Kottayam (Valavoor Campus).',
      floors: 'Info unavailable',
      timings: 'Standard Campus Hours'
    };
  }

  if (BUILDINGS_INFO[name]) {
    return BUILDINGS_INFO[name];
  }

  const lower = name.toLowerCase();

  // Case-insensitive exact or partial dictionary match
  for (const [key, info] of Object.entries(BUILDINGS_INFO)) {
    const keyLower = key.toLowerCase();
    if (lower === keyLower || lower.includes(keyLower) || keyLower.includes(lower)) {
      return info;
    }
  }

  // Keyword-based fallback for custom/unmatched GLB mesh names
  if (lower.includes('academic') || lower.includes('block') || lower.includes('lab') || lower.includes('library')) {
    return {
      category: 'Academic',
      description: `${name} — teaching, research, or academic facility at IIIT Kottayam.`,
      floors: 'Multi-storey',
      timings: '8:00 AM – 8:00 PM (Mon–Sat)'
    };
  }
  
  if (lower.includes('hostel') || lower.includes('residence') || lower.includes('bhavan')) {
    return {
      category: 'Hostels',
      description: `${name} — on-campus student residential block at IIIT Kottayam.`,
      floors: 'Multi-storey',
      timings: '24/7 Access (Residents)'
    };
  }
  if (lower.includes('dining') || lower.includes('mess') || lower.includes('canteen') || lower.includes('cafe')) {
    return {
      category: 'Dining',
      description: `${name} — dining and refreshment facility on campus.`,
      floors: 'G + 1 Floor',
      timings: '7:30 AM – 9:30 PM (Daily)'
    };
  }
  if (lower.includes('admin') || lower.includes('office') || lower.includes('bungalow') || lower.includes('entrance') || lower.includes('gate')) {
    return {
      category: 'Admin',
      description: `${name} — administrative or campus entry facility at IIIT Kottayam.`,
      floors: 'Ground Level',
      timings: '9:00 AM – 5:30 PM (Mon–Fri)'
    };
  }
  if (lower.includes('theatre') || lower.includes('theater') || lower.includes('auditorium') || lower.includes('sport') || lower.includes('court') || lower.includes('football') || lower.includes('ground')) {
    return {
      category: 'Facilities',
      description: `${name} — cultural, event, or sports facility on campus.`,
      floors: 'Open / Single Level',
      timings: '6:00 AM – 9:30 PM'
    };
  }
  if (lower.includes('substation') || lower.includes('utility') || lower.includes('power') || lower.includes('plant')) {
    return {
      category: 'Utilities',
      description: `${name} — essential campus utility and infrastructure building.`,
      floors: 'Single Level',
      timings: '24/7 (Authorized Personnel Only)'
    };
  }

  return {
    category: 'Campus',
    description: `${name} — campus building located inside IIIT Kottayam (Valavoor Campus).`,
    floors: 'Info unavailable',
    timings: 'Standard Campus Hours'
  };
}
