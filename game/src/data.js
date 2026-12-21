// ROTORLINE: NIGHT SHIFT — content definitions: the city of Vesper, its pads,
// the 8 rooftop calls of one evening shift, 4 helicopters, 4 refit slots with
// 3 options each (12 refits) and 12 achievements. Pure data, no DOM.

export const GAME = {
  title: "ROTORLINE: NIGHT SHIFT",
  city: "Vesper",
  width: 1280,
  height: 480,
  saveKey: "rotorline-nightshift-v1",
};

export const PALETTE = {
  skyHigh: "#2c5f86", skyMid: "#4c93b8", horizon: "#f2a765", cloud: "#f6d3a2",
  hill: "#526477", river: "#244d62", riverHi: "#6db3b2",
  brick: "#9a5543", brickDark: "#6e3a2f", concrete: "#68747a", concreteDark: "#454f55",
  glass: "#8ac4c4", glassDark: "#34566d", roof: "#2b343d", ground: "#26313d",
  cream: "#f1e6c8", orange: "#ef713a", dark: "#202b35",
  mint: "#99f2d0", amber: "#ffc76b", red: "#ff5b62", panel: "rgba(10,18,26,0.78)",
};

// Named places in Vesper. x = metres east, y = metres north, h = pad height (m).
export const PADS = {
  hangar:   { name: "WEST CUT HANGAR", x: -380, y: 300, h: 16, district: "West Cut" },
  oldQuay:  { name: "OLD QUAY PAD", x: -170, y: -30, h: 44, district: "Old Quay" },
  crane:    { name: "FOUNDRY CRANE", x: 270, y: -300, h: 96, district: "North Foundry" },
  ferry:    { name: "FERRY DECK", x: -330, y: 110, h: 12, district: "Old Quay" },
  westDeck: { name: "WEST CUT DECK", x: -380, y: 190, h: 20, district: "West Cut" },
  flare1:   { name: "EXPRESSWAY KM 4", x: -90, y: 190, h: 58, district: "Elevated 8" },
  flare2:   { name: "EXPRESSWAY KM 7", x: 80, y: 90, h: 58, district: "Elevated 8" },
  flare3:   { name: "EXPRESSWAY KM 11", x: 250, y: -10, h: 58, district: "Elevated 8" },
  stadium:  { name: "STADIUM ROOF", x: 350, y: 270, h: 40, district: "Beacon Stadium" },
  field:    { name: "STADIUM FIELD PAD", x: 350, y: 150, h: 10, district: "Beacon Stadium" },
  crown:    { name: "CROWN ROW ROOF", x: 120, y: -270, h: 130, district: "Crown Row" },
  foundry:  { name: "FOUNDRY PAD", x: 310, y: -230, h: 34, district: "North Foundry" },
  westPick: { name: "WEST CUT ROOF", x: -300, y: 330, h: 48, district: "West Cut" },
};

// Objective kinds: land (touch down on pad), takeoff (climb clear), hover
// (hold station), pickup (winch a load/person aboard), deliver (release the
// sling load over the pad), checkpoint (fly through the marker).
export const CALLS = [
  { id: "rooftop-check", name: "1 · ROOFTOP CHECK", time: 240, wind: [2, 40],
    brief: "Land on the Old Quay service pad, then lift off again.",
    note: "Brick rooftops, a short pad, no heroics.",
    objectives: [
      { kind: "land", pad: "oldQuay", label: "LAND ON OLD QUAY PAD" },
      { kind: "takeoff", pad: "oldQuay", label: "LIFT OFF AND CLEAR THE ROOF" },
    ], optional: "Touch down inside the box, gently." },
  { id: "crane-light", name: "2 · CRANE LIGHT", time: 240, wind: [3, 80],
    brief: "Hold a steady hover at the North Foundry crane beacon.",
    note: "The beacon crew needs five calm seconds.",
    objectives: [
      { kind: "hover", pad: "crane", seconds: 5, label: "HOLD HOVER AT THE CRANE" },
    ], optional: "Stay under 12 kt for the whole hover." },
  { id: "red-bag", name: "3 · RED BAG", time: 300, wind: [2, 120],
    brief: "Winch the medical crate off the ferry and place it on the West Cut deck.",
    note: "A sling load swings. Slow is smooth.",
    objectives: [
      { kind: "pickup", pad: "ferry", load: "MEDICAL CRATE", label: "WINCH THE MEDICAL CRATE" },
      { kind: "deliver", pad: "westDeck", label: "PLACE CRATE ON WEST CUT DECK" },
    ], optional: "Keep the swing under 18 degrees." },
  { id: "expressway-8", name: "4 · EXPRESSWAY 8", time: 300, wind: [4, 60],
    brief: "Drop flares at three broken-down vehicles on the Elevated 8.",
    note: "Thread the markers in order, west to east.",
    objectives: [
      { kind: "checkpoint", pad: "flare1", label: "FLARE AT KM 4" },
      { kind: "checkpoint", pad: "flare2", label: "FLARE AT KM 7" },
      { kind: "checkpoint", pad: "flare3", label: "FLARE AT KM 11" },
    ], optional: "Never exceed 95 kt." },
  { id: "stadium-lift", name: "5 · STADIUM LIFT", time: 300, wind: [3, 200],
    brief: "Pick the stranded rigger off the stadium roof and land on the field pad.",
    note: "One passenger, a hundred floodlights watching.",
    objectives: [
      { kind: "pickup", pad: "stadium", load: "RIGGER ABOARD", person: true, label: "PICK UP THE RIGGER" },
      { kind: "land", pad: "field", label: "LAND ON THE FIELD PAD" },
    ], optional: "Keep rotor RPM in the green band all flight." },
  { id: "glasshouse", name: "6 · GLASSHOUSE", time: 300, wind: [5, 90],
    brief: "Carry the replacement radio up to the Crown Row roof.",
    note: "The tallest pad in Vesper. Watch the corridor.",
    objectives: [
      { kind: "pickup", pad: "hangar", load: "RADIO SET", label: "WINCH THE RADIO SET" },
      { kind: "deliver", pad: "crown", label: "DELIVER TO CROWN ROW ROOF" },
    ], optional: "Arrive with at least 35% fuel." },
  { id: "night-cable", name: "7 · NIGHT CABLE", time: 360, wind: [4, 300],
    brief: "Sling the power transformer from the ferry to the North Foundry pad.",
    note: "Heavy, long cable, dark streets below.",
    objectives: [
      { kind: "pickup", pad: "ferry", load: "TRANSFORMER", heavy: true, label: "WINCH THE TRANSFORMER" },
      { kind: "deliver", pad: "foundry", label: "PLACE IT ON THE FOUNDRY PAD" },
    ], optional: "Keep the swing under 25 degrees." },
  { id: "last-call", name: "8 · LAST CALL", time: 360, wind: [3, 340],
    brief: "Pick up two workers from the West Cut roof and bring everyone home.",
    note: "Last call of the shift. Land clean at the hangar.",
    objectives: [
      { kind: "pickup", pad: "westPick", load: "2 WORKERS ABOARD", person: true, label: "PICK UP BOTH WORKERS" },
      { kind: "land", pad: "hangar", label: "LAND AT THE HANGAR" },
    ], optional: "Finish with 20% fuel and a clean landing." },
];

export const HELICOPTERS = [
  { id: "morrow", name: "V-8 MORROW", role: "Balanced rescue workhorse", stars: 0,
    cruise: 1.0, climb: 1.0, stability: 1.0, lift: 1.0, hull: 100, trim: "#ef713a" },
  { id: "finch", name: "V-8F MORROW FINCH", role: "Fast, twitchy in the hover", stars: 3,
    cruise: 1.18, climb: 1.05, stability: 0.8, lift: 0.85, hull: 90, trim: "#f2a765" },
  { id: "quarry", name: "V-12 QUARRY", role: "Heavy lifter, slow cruise", stars: 6,
    cruise: 0.85, climb: 0.9, stability: 1.05, lift: 1.35, hull: 130, trim: "#8ac4c4" },
  { id: "nightjar", name: "V-8R NIGHTJAR", role: "Rock-steady hover, modest top speed", stars: 9,
    cruise: 0.92, climb: 0.95, stability: 1.3, lift: 0.95, hull: 105, trim: "#99f2d0" },
];

// 4 slots x 3 options = 12 refits. fx are multipliers/addends read by sim.js.
export const REFIT_SLOTS = [
  { id: "engine", name: "ENGINE", options: [
    { id: "eng-std", name: "Standard", desc: "Factory tune", fx: {} },
    { id: "eng-climb", name: "Climb kit", desc: "+12% climb, +8% fuel burn", fx: { climb: 1.12, burn: 1.08 } },
    { id: "eng-eco", name: "Economy governor", desc: "-15% fuel burn, -5% climb", fx: { climb: 0.95, burn: 0.85 } },
  ] },
  { id: "rotor", name: "ROTOR", options: [
    { id: "rot-gen", name: "General", desc: "All-round blades", fx: {} },
    { id: "rot-lift", name: "High-lift", desc: "+10% lift with a load", fx: { lift: 1.10 } },
    { id: "rot-vibe", name: "Low-vibration", desc: "+12% hover stability", fx: { stability: 1.12 } },
  ] },
  { id: "skids", name: "SKIDS", options: [
    { id: "skd-std", name: "Standard", desc: "Steel tubes", fx: {} },
    { id: "skd-shock", name: "Shock struts", desc: "Forgiving hard landings", fx: { landing: 1.5 } },
    { id: "skd-wide", name: "Wide deck shoes", desc: "Bigger landing box", fx: { padBox: 1.35 } },
  ] },
  { id: "avionics", name: "AVIONICS", options: [
    { id: "avi-basic", name: "Basic", desc: "Needles and nerve", fx: {} },
    { id: "avi-range", name: "Rangefinder", desc: "Precise distance readout", fx: { rangefinder: 1 } },
    { id: "avi-stab", name: "Stability assist", desc: "Auto-damping in the hover", fx: { damping: 1.35 } },
  ] },
];

export const ACHIEVEMENTS = [
  { id: "first-touchdown", name: "First Touchdown", desc: "Finish Rooftop Check" },
  { id: "no-bounce", name: "No Bounce", desc: "Land under 4 kt horizontal speed" },
  { id: "steady-hands", name: "Steady Hands", desc: "Hover 5 s with under 3 kt drift" },
  { id: "crane-whisperer", name: "Crane Whisperer", desc: "Crane Light optional challenge" },
  { id: "parcel-perfect", name: "Parcel Perfect", desc: "Red Bag with swing under 12°" },
  { id: "lane-ghost", name: "Lane Ghost", desc: "Expressway 8 without a collision" },
  { id: "field-medic", name: "Field Medic", desc: "Complete Stadium Lift" },
  { id: "green-all-night", name: "Green All Night", desc: "RPM in the green band all flight" },
  { id: "glass-threader", name: "Glass Threader", desc: "Glasshouse without contact" },
  { id: "no-pendulum", name: "No Pendulum", desc: "Night Cable with swing under 10°" },
  { id: "clock-out-clean", name: "Clock Out Clean", desc: "Last Call graded A or better" },
  { id: "eight-calls", name: "Eight Calls, One Shift", desc: "Finish all 8 calls" },
];

export function gradeFor(score) {
  if (score >= 2100) return "S";
  if (score >= 1800) return "A";
  if (score >= 1400) return "B";
  if (score >= 900) return "C";
  return "D";
}
export function starsFor(score) {
  return score >= 1800 ? 3 : score >= 1400 ? 2 : score >= 900 ? 1 : 0;
}
