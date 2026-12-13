'use strict';
// ============================================================================
// THE WAREHOUSE (player base) and DEX, "the guy in the chair": remote support who runs comms, cameras and traffic from the console.
// ============================================================================
NPC_APPS.dex = { name: 'Dex Okafor', skin: 5, body: 1, height: 0.45, hair: 5, hairColor: '#0c0a08', outfit: 1, outfitCol: '#2f3a52', bottomCol: '#1c2028', facial: 1, face: 2, eye: '#2a1a10', fa: [1.1, 0.4, 1.0, 1], fb: [0, 0.15, 0.4, 0] };
COL.dex = '#7dffb0';
const DEX_LINES = [
  // [min mission index, lines]
  [0, ['"Boss! Console\'s all yours. Cameras, comms, traffic grid — I\'ve got eyes on the whole city from this chair."', '"Don\'t touch the red switch. Seriously. I don\'t know what it does either."']],
  [3, ['"I patched into the police scanner. Maya\'s name keeps coming up — she\'s the one cop asking the right questions."', '"Also, you\'re trending. \'Blur over Meridian.\' Try to be less photogenic."']],
  [7, ['"I\'ve been tracing Horizon\'s money. Everything leads to Vale. Give me one more day in their servers."', '"Eat something. You burn through like twenty thousand calories out there."']],
  [10, ['"They hit the Warehouse and I\'m still in this chair. Cross is missing, Marcus is hiding. I can still see the city — use me."', '"Every camera, every light. You run, I\'ll clear the lanes."']],
  [14, ['"Whatever you pick at the end, I\'m in the chair. Always. Go get \'em."']],
];
Bus.on('interior', (name, I, add) => {
  if (name !== 'nexus') return; const O = I.O; if (NPCs.named.dex) NPCs.removeNamed('dex');
  const d = NPCs.spawnNamed('dex', O.clone().add(new V3(-18.9, 0.5, 0)), NPC_APPS.dex, { mode: 'sit', interior: true, yaw: Math.PI / 2 }); d.mesh.rotation.y = d.yaw;
  add({ pos: O.clone().add(new V3(-17.2, 1, 0)), label: 'Talk to Dex', radius: 3.2, my: 1.6, onUse: () => {
    const m = G.prog.mission || 0; let set = DEX_LINES[0][1]; for (const [k, l] of DEX_LINES) if (m >= k) set = l; G.dexN = (G.dexN || 0) + 1;
    UI.dialogue([{ who: 'Dex Okafor', text: set[G.dexN % set.length], c: COL.dex }], () => { });
  } });
});
