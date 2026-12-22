// Places, tour notes and famous skies.
const PLACES = `New Delhi,India,28.61,77.21,Asia/Kolkata|Mumbai,India,19.08,72.88,Asia/Kolkata|Bengaluru,India,12.97,77.59,Asia/Kolkata|Kolkata,India,22.57,88.36,Asia/Kolkata|Chennai,India,13.08,80.27,Asia/Kolkata|Hyderabad,India,17.39,78.49,Asia/Kolkata|Patna,India,25.59,85.14,Asia/Kolkata|Leh,India,34.15,77.58,Asia/Kolkata|Kathmandu,Nepal,27.72,85.32,Asia/Kathmandu|Dhaka,Bangladesh,23.81,90.41,Asia/Dhaka|Colombo,Sri Lanka,6.93,79.86,Asia/Colombo|Karachi,Pakistan,24.86,67.01,Asia/Karachi|Kabul,Afghanistan,34.53,69.17,Asia/Kabul|Dubai,United Arab Emirates,25.2,55.27,Asia/Dubai|Tehran,Iran,35.69,51.39,Asia/Tehran|Riyadh,Saudi Arabia,24.71,46.68,Asia/Riyadh|Baghdad,Iraq,33.31,44.37,Asia/Baghdad|Jerusalem,Israel,31.78,35.22,Asia/Jerusalem|Istanbul,Türkiye,41.01,28.98,Europe/Istanbul|Tashkent,Uzbekistan,41.3,69.24,Asia/Tashkent|Bangkok,Thailand,13.76,100.5,Asia/Bangkok|Singapore,Singapore,1.35,103.82,Asia/Singapore|Kuala Lumpur,Malaysia,3.14,101.69,Asia/Kuala_Lumpur|Jakarta,Indonesia,-6.21,106.85,Asia/Jakarta|Manila,Philippines,14.6,120.98,Asia/Manila|Hanoi,Vietnam,21.03,105.85,Asia/Ho_Chi_Minh|Hong Kong,China,22.32,114.17,Asia/Hong_Kong|Shanghai,China,31.23,121.47,Asia/Shanghai|Beijing,China,39.9,116.41,Asia/Shanghai|Seoul,South Korea,37.57,126.98,Asia/Seoul|Tokyo,Japan,35.68,139.69,Asia/Tokyo|Perth,Australia,-31.95,115.86,Australia/Perth|Sydney,Australia,-33.87,151.21,Australia/Sydney|Melbourne,Australia,-37.81,144.96,Australia/Melbourne|Auckland,New Zealand,-36.85,174.76,Pacific/Auckland|Suva,Fiji,-18.14,178.44,Pacific/Fiji|Honolulu,United States,21.31,-157.86,Pacific/Honolulu|Cairo,Egypt,30.04,31.24,Africa/Cairo|Luxor,Egypt,25.69,32.64,Africa/Cairo|Lagos,Nigeria,6.52,3.38,Africa/Lagos|Accra,Ghana,5.6,-0.19,Africa/Accra|Nairobi,Kenya,-1.29,36.82,Africa/Nairobi|Addis Ababa,Ethiopia,9.01,38.75,Africa/Addis_Ababa|Casablanca,Morocco,33.57,-7.59,Africa/Casablanca|Johannesburg,South Africa,-26.2,28.05,Africa/Johannesburg|Cape Town,South Africa,-33.92,18.42,Africa/Johannesburg|London,United Kingdom,51.51,-0.13,Europe/London|Dublin,Ireland,53.35,-6.26,Europe/Dublin|Paris,France,48.86,2.35,Europe/Paris|Madrid,Spain,40.42,-3.7,Europe/Madrid|Lisbon,Portugal,38.72,-9.14,Europe/Lisbon|Berlin,Germany,52.52,13.4,Europe/Berlin|Amsterdam,Netherlands,52.37,4.9,Europe/Amsterdam|Zurich,Switzerland,47.38,8.54,Europe/Zurich|Vienna,Austria,48.21,16.37,Europe/Vienna|Rome,Italy,41.9,12.5,Europe/Rome|Athens,Greece,37.98,23.73,Europe/Athens|Warsaw,Poland,52.23,21.01,Europe/Warsaw|Kyiv,Ukraine,50.45,30.52,Europe/Kyiv|Stockholm,Sweden,59.33,18.07,Europe/Stockholm|Oslo,Norway,59.91,10.75,Europe/Oslo|Helsinki,Finland,60.17,24.94,Europe/Helsinki|Moscow,Russia,55.76,37.62,Europe/Moscow|Tromsø,Norway,69.65,18.96,Europe/Oslo|Reykjavik,Iceland,64.15,-21.94,Atlantic/Reykjavik|New York,United States,40.71,-74.01,America/New_York|Toronto,Canada,43.65,-79.38,America/Toronto|Chicago,United States,41.88,-87.63,America/Chicago|Houston,United States,29.76,-95.37,America/Chicago|Denver,United States,39.74,-104.99,America/Denver|Los Angeles,United States,34.05,-118.24,America/Los_Angeles|Vancouver,Canada,49.28,-123.12,America/Vancouver|Anchorage,United States,61.22,-149.9,America/Anchorage|Mexico City,Mexico,19.43,-99.13,America/Mexico_City|Bogotá,Colombia,4.71,-74.07,America/Bogota|Quito,Ecuador,-0.18,-78.47,America/Guayaquil|Lima,Peru,-12.05,-77.04,America/Lima|São Paulo,Brazil,-23.55,-46.63,America/Sao_Paulo|Buenos Aires,Argentina,-34.6,-58.38,America/Argentina/Buenos_Aires|Santiago,Chile,-33.45,-70.67,America/Santiago|Ushuaia,Argentina,-54.8,-68.3,America/Argentina/Ushuaia|North Pole,Arctic,89.99,0,UTC|South Pole,Antarctica,-89.99,0,Antarctica/McMurdo`
  .split('|').map(r => { const [name, land, lat, lon, tz] = r.split(','); return { name, land, lat: +lat, lon: +lon, tz }; });

const PLANET_NOTES = {
  Mercury: 'The planet nearest the Sun, so it only ever shows low down in twilight. Many people never see it.',
  Venus: 'The brightest thing in the night sky after the Moon. Its thick clouds reflect most of the sunlight that reaches them.',
  Mars: 'Its orange tint comes from iron oxide, the same stuff as rust, in its dust.',
  Jupiter: 'The largest planet. Steady binoculars show up to four moons in a line beside it.',
  Saturn: 'To the eye it is a calm, yellowish star that hardly twinkles. A small telescope shows the rings.',
  Uranus: 'Just bright enough to see by eye from a very dark place, if you know exactly where to look. Binoculars make it easy.',
  Neptune: 'The only planet you can never see by eye. Binoculars show it as a faint star, and a telescope as a tiny blue dot.',
};
const JMOON_NOTES = {
  Io: 'The most volcanic world known. It circles Jupiter in 1.8 days.',
  Europa: 'An icy shell that very likely hides an ocean. It circles Jupiter in 3.6 days.',
  Ganymede: 'The largest moon in the solar system, bigger than Mercury. It circles Jupiter in 7.2 days.',
  Callisto: 'The outermost of the four, and heavily cratered. It circles Jupiter in 16.7 days.',
};
const CON_NOTES = {
  Ori: ['Three stars in a short, straight row make the belt. Red Betelgeuse marks one shoulder and blue-white Rigel the opposite foot.', 46],
  Tau: ['Look for a V of stars with orange Aldebaran at one tip. That is the bull’s face. The Pleiades ride on its shoulder.', 46],
  Gem: ['Two bright stars side by side, Castor and Pollux, are the heads of the twins.', 46],
  CMa: ['Sirius, the brightest star in the night sky, sits here. It is bright mostly because it is close: under nine light-years.', 46],
  Aur: ['A ring of stars with yellow Capella as the brightest. Capella is really four stars circling together.', 46],
  Per: ['Here is Algol, a star that dims for a few hours about every three days as a fainter companion passes in front of it.', 46],
  Cas: ['Five stars in a clear W or M. When the Plough is low, this is the quickest way to find north.', 40],
  UMa: ['Seven of its stars form the Plough, or Big Dipper. Follow the two at the end of the bowl to reach the pole star.', 60],
  UMi: ['A small, faint dipper. Polaris, at the tip of the handle, marks north in our time.', 40],
  Leo: ['A backwards question mark forms the lion’s head and mane. Regulus is the dot at the bottom.', 50],
  Vir: ['Spica shines alone here. Follow the curve of the Plough’s handle past Arcturus to reach it.', 60],
  Boo: ['A kite shape with orange Arcturus at its base. Arcturus crosses the sky faster than any other very bright star except Alpha Centauri.', 50],
  Sco: ['One of the few patterns that looks like its name: a curved tail, a sting and a red heart, Antares.', 50],
  Sgr: ['Its bright stars make a teapot. The centre of our galaxy lies just off the spout.', 46],
  Cyg: ['A long cross flying along the Milky Way. Deneb marks the tail and is one of the most distant bright stars you can see.', 50],
  Lyr: ['A small, neat box of stars hanging from Vega, one of the brightest stars of all.', 34],
  Aql: ['Altair has a fainter star on each side. With Vega and Deneb it makes a very large triangle.', 46],
  Peg: ['Four stars make a big, nearly empty square. One of the four officially belongs to Andromeda.', 56],
  And: ['Two lines of stars spread from the corner of the Square of Pegasus. The Andromeda Galaxy lies beside them.', 50],
  Cru: ['Four bright stars in a small cross. Its long arm points towards the south pole of the sky.', 34],
  Cen: ['Alpha Centauri, its brightest star, belongs to the closest star system to the Sun, just over four light-years away.', 56],
  Car: ['Canopus, the second-brightest star in the night sky, is here. Spacecraft have used it to work out which way they point.', 56],
  PsA: ['Fomalhaut shines almost alone in this quiet part of the sky.', 46],
  Eri: ['A long, winding river of faint stars that ends far south at bright Achernar.', 70],
  Aqr: ['A faint, scattered figure. Look for the small Y of stars that marks the water jar.', 50],
};
// International Meteor Organization 2026 calendar, table 5: showers that reach 5 or more meteors an hour at night.
// name, solar longitude of peak, days active before and after, radiant RA and Dec, km/s, r, peak rate (ZHR), source
const SHOWERS = [
  ['Quadrantids', 283.15, 6, 9, 230, 49, 41, 2.1, 80, 'probably the asteroid 2003 EH1'], ['Alpha Centaurids', 319.4, 8, 12, 211, -58, 58, 2, 6, ''],
  ['Lyrids', 32.32, 8, 8, 271, 34, 49, 2.1, 18, 'Comet Thatcher'], ['Eta Aquariids', 45.5, 17, 22, 338, -1, 66, 2.4, 50, 'Halley’s Comet'],
  ['July Gamma Draconids', 125.13, 3, 3, 280, 51, 27, 3, 5, ''], ['Southern Delta Aquariids', 128, 19, 23, 340, -16, 41, 2.5, 25, 'probably Comet Machholz'],
  ['Alpha Capricornids', 128, 28, 15, 307, -10, 23, 2.5, 5, 'Comet 169P/NEAT'], ['Perseids', 140, 27, 11, 48, 58, 59, 2.2, 100, 'Comet Swift–Tuttle'],
  ['Aurigids', 158.6, 4, 4, 91, 39, 66, 2.5, 6, 'Comet Kiess'], ['September Epsilon Perseids', 166.7, 4, 12, 48, 40, 64, 2.5, 8, ''],
  ['Draconids', 195.4, 3, 1, 262, 54, 20, 2.6, 5, 'Comet Giacobini–Zinner'], ['Orionids', 208, 19, 17, 95, 16, 66, 2.5, 20, 'Halley’s Comet'],
  ['Southern Taurids', 223, 46, 15, 52, 15, 27, 2.3, 7, 'Comet Encke'], ['Northern Taurids', 230, 23, 28, 58, 22, 29, 2.3, 5, 'Comet Encke'],
  ['Leonids', 235.27, 11, 13, 152, 22, 71, 2.5, 15, 'Comet Tempel–Tuttle'], ['Puppid-Velids', 255, 6, 8, 123, -45, 44, 2.9, 10, ''],
  ['Sigma Hydrids', 257, 6, 11, 125, 2, 58, 3, 7, ''], ['Geminids', 262.2, 10, 6, 112, 33, 35, 2.6, 150, 'the asteroid Phaethon'], ['Ursids', 270.7, 5, 4, 217, 76, 33, 2.8, 10, 'Comet 8P/Tuttle'],
].map(q => ({ k: 'shower', name: q[0], lon: q[1], pre: q[2], post: q[3], v: eqVec(q[4], q[5]), kms: q[6], r: q[7], zhr: q[8], src: q[9] }));
const FAMOUS = [
  { t: 'Jupiter’s moons as Galileo found them', s: '7 January 1610', p: { name: 'Padua', land: 'Italy', lat: 45.41, lon: 11.88 }, d: [1610, 1, 7, 19], o: 'Jupiter', fov: .5, n: 'Galileo saw three small “stars” beside Jupiter on this evening. There were four: Io and Europa were too close together for his telescope to separate. Within days he realised they circled the planet. Choose “30 min / s” and Run to watch them move.' },
  { t: 'Total eclipse over Luxor', s: '2 August 2027', p: 'Luxor', d: [2027, 8, 2, 13 + 5 / 60], o: 'Sun', fov: 9, peak: true, n: 'The Moon covers the Sun for more than six minutes here. The sky goes dark in the middle of the day. Run time at “5 min / s” to watch it arrive and leave.' },
  { t: 'The Moon turns red', s: '31 December 2028', p: 'New Delhi', d: [2028, 12, 31, 22.35], o: 'Moon', fov: 6, n: 'A total lunar eclipse on New Year’s Eve. Earth’s shadow covers the whole Moon, and faint stars return while its light is gone. Run time at “5 min / s” to watch the shadow leave.' },
  { t: 'Jupiter and Saturn almost touch', s: '21 December 2020', p: 'New Delhi', d: [2020, 12, 21, 18.3], o: 'Jupiter', fov: 2.2, n: 'The two planets stood a tenth of a degree apart, the closest since 1623.' },
  { t: 'The Moon as Apollo 11 landed', s: '20 July 1969', p: 'Rome', u: toDays(1969, 7, 20) + (20 + 17 / 60) / 24, o: 'Moon', fov: 40, n: 'This is the Moon seen from Rome in the minute Eagle touched down, at 20:17 Universal Time.' },
  { t: 'Midnight at India’s independence', s: '15 August 1947', p: 'New Delhi', d: [1947, 8, 15, 0], o: 'dir', az: 180, alt: 40, fov: 110, n: 'The stars over New Delhi as 15 August 1947 began. The Moon and all five bright planets were below the horizon.' },
  { t: 'Jupiter beside Saturn over Babylon', s: '1 October 7 BC', p: { name: 'Babylon', land: 'Iraq', lat: 32.54, lon: 44.42 }, d: [-6, 10, 1, 21], o: 'Jupiter', fov: 30, n: 'The two planets met three times in one year. Some writers have linked this to the Star of Bethlehem, though nobody can prove it.' },
  { t: 'A different pole star at Giza', s: '21 June 2560 BC', p: { name: 'Giza', land: 'Egypt', lat: 29.98, lon: 31.13 }, d: [-2559, 6, 21, 22], o: 'Thuban', fov: 60, n: 'When the Great Pyramid was built, the sky turned around Thuban, not Polaris. Earth’s axis wobbles once in about 26,000 years, so the pole star changes.' },
  { t: 'New Year’s Day, AD 3000', s: '1 January 3000', d: [3000, 1, 1, 20], o: 'pole', fov: 60, n: 'The constellations will still look familiar. Polaris will have slipped about five degrees from the pole.' },
];
