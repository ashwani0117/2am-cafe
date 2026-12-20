// The counter serves the same pixel-art drinks in solo and multiplayer cafés.
const cafeDrinks = [
  { name: 'Latte', cup: '#f5e4bf', drink: '#c88c5a', foam: '#fff3da' },
  { name: 'Iced Americano', cup: '#ade4ef', drink: '#58332d', iced: true },
  { name: 'Espresso', cup: '#665486', drink: '#35202b', foam: '#cd8651' },
  { name: 'Dalgona Coffee', cup: '#fff0cc', drink: '#eed2a2', foam: '#c78138', iced: true },
];
if (typeof module !== 'undefined') module.exports = cafeDrinks;
