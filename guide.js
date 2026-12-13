export const chapters = [
  {
    name: "Wind",
    key: "birth",
    title: "Where do waves start?",
    lead: "Blow across a cup of water and you’ll make ripples. Wind does the same at sea. As it blows over the ripples, it gives them more energy.",
    detail:
      "Stronger wind, more time and a longer stretch of open water, called fetch, all help waves grow.",
    controls: [["Wind speed", "fetchWind", 0, 60, 1, " km/h"]],
  },
  {
    name: "Swell",
    key: "travel",
    title: "What travels across the ocean?",
    lead: "Waves that leave the wind behind are called swell. Watch the orange float. Each crest rolls past while the float makes a small loop. The energy travels on.",
    detail:
      "Count the seconds between two crests. That’s the period. A longer period puts the crests further apart.",
    controls: [["Period", "period", 6, 20, 1, " s"]],
  },
  {
    name: "Travel",
    key: "distance",
    title: "When will the swell arrive?",
    lead: "A storm sends out waves of many different lengths. In deep water the longer ones pull ahead. Follow two groups from an imaginary storm south of Sri Lanka.",
    detail:
      "Each crest runs through its group and fades at the front. The group carries energy at half the speed of the crests.",
    controls: [
      ["Period", "period", 6, 20, 1, " s"],
      ["Distance from storm", "distance", 500, 6000, 100, " km"],
    ],
  },
  {
    name: "Sets",
    key: "sets",
    title: "Why do waves come in sets?",
    lead: "When two crests meet, you get a bigger wave. When a crest meets a dip, they cancel each other out. That can give you a run of bigger waves, then a lull.",
    detail:
      "Change either period to see the gap between sets change. Real sets are less regular.",
    controls: [
      ["First period", "period", 6, 20, 1, " s"],
      ["Second period", "second", 0.5, 4, 0.5, " s"],
    ],
  },
  {
    name: "Shallows",
    key: "shoal",
    title: "Why does the wave stand up?",
    lead: "As the water gets shallower, the wave slows down. The time between crests stays the same, so the crests bunch up.",
    detail:
      "Close to shore the wave grows taller and steeper. This change in shallow water is called shoaling.",
    controls: [
      ["Water depth", "depth", 2, 50, 1, " m"],
      ["Period", "period", 6, 20, 1, " s"],
    ],
  },
  {
    name: "Breaks",
    key: "breaks",
    title: "Why do waves break?",
    lead: "In shallow water a wave can get so steep that the top tips forward. Try the same swell over different seabeds.",
  },
  {
    name: "Boards",
    key: "boards",
    title: "What changes with the board?",
    lead: "A board floats while you paddle. As you slide down a wave, water pushes up against the moving board and helps it skim. Drag the board to turn it over.",
  },
];
export const breaks = [
  {
    name: "Beach",
    h: 1.85,
    width: 1.2,
    curl: 0.5,
    chop: 1.38,
    wind: 0.45,
    peel: 0.62,
    detail:
      "On this gently sloping beach the crest crumbles down the face. Sandbanks can also make steep, hollow waves.",
    icon: "M1 23C14 23 22 10 30 10Q35 10 38 15L40 13L45 18Q52 23 63 23",
  },
  {
    name: "Point",
    h: 2.3,
    width: 0.94,
    curl: 0.72,
    chop: 0.78,
    wind: 0.75,
    peel: 1.76,
    detail:
      "The swell wraps around a point of land. One part breaks, then the next. That gives you a long face to ride along.",
    icon: "M1 23Q13 23 24 12T44 8Q34 9 39 17T63 23",
  },
  {
    name: "Reef",
    h: 3,
    width: 1,
    curl: 1,
    chop: 0.91,
    wind: 1,
    peel: 1,
    detail:
      "Here the reef rises suddenly. The top of the wave, or lip, curls over a hollow called a barrel. Tap Ride to look out of it.",
    icon: "M1 23C14 23 19 4 34 4Q44 4 45 14C39 5 30 8 30 15S38 23 63 23",
  },
  {
    name: "Slab",
    h: 4.1,
    width: 1.28,
    curl: 1.13,
    chop: 1.05,
    wind: 1.25,
    peel: 0.72,
    detail:
      "A slab is a steep break over a shallow ledge. Water draws off the shelf and a thick lip falls into the trough below.",
    icon: "M1 23C14 23 20 3 37 3Q52 3 51 20C46 6 31 10 31 16S42 23 63 23",
  },
];
export const boards = [
  {
    name: "Longboard",
    length: "9′2″",
    detail:
      "The long waterline helps you paddle into a gentle wave early. This longboard has a wide, round nose and one large fin.",
    icon: "M3 14C3 4 60 4 60 11V17C60 24 3 24 3 14Z",
  },
  {
    name: "Fish",
    length: "5′6″",
    detail:
      "Short and wide, the fish carries speed through flatter sections. The split tail and two broad fins help it hold a line.",
    icon: "M12 14Q20 2 52 8L48 14L52 20Q20 26 12 14Z",
  },
  {
    name: "Shortboard",
    length: "6′0″",
    detail:
      "A short outline makes tight turns easier. Look along the edge, called the rail. The upward curve at the nose helps the board fit a steep face.",
    icon: "M10 14Q27 4 52 11L52 17Q27 24 10 14Z",
  },
  {
    name: "Gun",
    length: "8′0″",
    detail:
      "A gun pairs length for paddling with a narrow tail for control on fast, powerful waves. Compare its outline with the longboard.",
    icon: "M5 14Q26 4 59 14Q26 24 5 14Z",
  },
];
export const lights = [
  [
    "Daylight",
    "001f30",
    "0bcab6",
    "d8edf7",
    "2e699c",
    "fff8e5",
    -0.603,
    0.224,
    0.31,
  ],
  [
    "Sunset",
    "071d32",
    "23a59c",
    "ffa974",
    "525288",
    "ffe5a5",
    -0.85,
    0.105,
    0.55,
  ],
  ["Storm", "061421", "468588", "b9ced5", "1d344a", "d6eefb", 0.72, 0.42, 1.23],
  ["Moon", "01091a", "106695", "345378", "020716", "accdfd", -0.81, 0.19, 0.55],
];
