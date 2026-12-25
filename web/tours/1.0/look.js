// The weather and the average colour of every material, shared by the renderer and the light baker.
// Sky: "Kloofendal 48d Partly Cloudy (Pure Sky)", Poly Haven, CC0. Its sun stands at SUN (render.js).
export const LOOK = { sunColor: [7.4, 7.0, 6.1], haze: [0.86, 0.98, 1.14], skyTurn: 0.9374, skyGain: 1.6 }
export const ALBEDO = {
  plain: [255, 255, 255], granite: [151, 144, 135], graniteDark: [51, 50, 52], stone: [199, 192, 177], plaster: [236, 233, 226], concrete: [170, 167, 161], concretePolished: [131, 130, 128],
  panel: [218, 212, 201], mineral: [226, 225, 220], oak: [176, 139, 97], rustic: [132, 88, 54], darkWood: [62, 43, 32], tileBeige: [210, 197, 174], tileLight: [211, 211, 207], asphalt: [102, 101, 100],
  paver: [150, 147, 140], steel: [196, 198, 200], groove: [54, 55, 58], diamond: [70, 71, 74], corrugated: [157, 155, 150], grass: [88, 97, 52], ballast: [108, 98, 89], bark: [98, 83, 69], fabric: [226, 226, 226], blocks: [142, 138, 131],
}
// How strong the lamps of each part of the building burn, for the baker.
export const GAIN = { 'L-1': 2.9, L0: 2.5, L0M: 1.7, L1: 1.9, L1W: 2.1, L3: 1.45, L4: 2.4, L5: 1.7, L6: 1.7, P: 7, out: 4.5 }
