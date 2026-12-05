#!/usr/bin/env node
// Builds sci-fi-objects.json: 2000 invented objects for a "Sci-Fi" collection,
// in the Objects JSON format (version 1) read by Objects > Import > Import JSON.
//
// The output is the same every time (seeded random numbers), so the file can be
// regenerated after a change to this script and compared with git diff.
//
//   node seed/sci-fi/generate.mjs            writes seed/sci-fi/sci-fi-objects.json
//   node seed/sci-fi/generate.mjs --count 50 --out /tmp/sci-fi-50.json  a smaller file
//   node seed/sci-fi/generate.mjs --out x.json
//
// Every description, note and story here is invented for testing. Films and
// series are only named as the subject of fan memorabilia; no text is taken
// from any of them.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = args.indexOf(name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const COUNT = Number(opt('--count', 2000));
const OUT = opt('--out', join(dirname(fileURLToPath(import.meta.url)), 'sci-fi-objects.json'));
const SEED = Number(opt('--seed', 1927)); // the year of Metropolis
const COLLECTION = 'Sci-Fi';
const TODAY = '2026-12-05';

// ---------------------------------------------------------------------------
// Seeded random numbers (mulberry32)
// ---------------------------------------------------------------------------

let state = SEED >>> 0;
function rand() {
	state = (state + 0x6d2b79f5) >>> 0;
	let t = state;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = (list) => list[Math.floor(rand() * list.length)];
const chance = (p) => rand() < p;
const weighted = (pairs) => {
	const total = pairs.reduce((s, [, w]) => s + w, 0);
	let r = rand() * total;
	for (const [v, w] of pairs) if ((r -= w) < 0) return v;
	return pairs[pairs.length - 1][0];
};
const pickSome = (list, n) => {
	const copy = [...list];
	const out = [];
	while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
	return out;
};
const round = (n, step = 1) => Math.round(n / step) * step;

const addDays = (iso, days) => {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
};
const minDate = (a, b) => (a < b ? a : b);
const randomDate = (from, to) => {
	const a = Date.parse(`${from}T00:00:00Z`);
	const b = Date.parse(`${to}T00:00:00Z`);
	return new Date(a + Math.floor(rand() * ((b - a) / 86400000 + 1)) * 86400000).toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Films and series (the subject of the memorabilia)
// ---------------------------------------------------------------------------
// weight: how often the franchise turns up. from/to: years merchandise was made.

const FRANCHISES = [
	{
		name: 'Star Wars', film: 1977, tag: 'star wars', weight: 16, from: 1977, to: 2025,
		characters: ['Darth Vader', 'Luke Skywalker', 'Princess Leia', 'Han Solo', 'Chewbacca', 'R2-D2', 'C-3PO', 'Yoda', 'Boba Fett', 'Obi-Wan Kenobi', 'a stormtrooper', 'a Jawa', 'an Ewok', 'Lando Calrissian', 'the Emperor'],
		vehicles: ['X-wing fighter', 'TIE fighter', 'Millennium Falcon', 'Star Destroyer', 'AT-AT walker', 'snowspeeder', 'speeder bike', 'Y-wing fighter', 'landspeeder', 'Slave I'],
		places: ['Tatooine', 'Hoth', 'Endor', 'the Death Star', 'Dagobah', 'Cloud City'],
		props: ['lightsaber hilt', 'blaster pistol', 'thermal detonator', 'stormtrooper blaster rifle', 'Jedi training remote', 'macrobinoculars'],
		costumes: ['stormtrooper helmet', 'rebel pilot helmet', 'Jedi robe', 'Leia hair buns wig', 'Vader chest box', 'bounty hunter jetpack']
	},
	{
		name: 'Star Trek', film: 1979, tag: 'star trek', weight: 15, from: 1966, to: 2025,
		characters: ['Captain Kirk', 'Mr Spock', 'Dr McCoy', 'Uhura', 'Scotty', 'Sulu', 'Chekov', 'Captain Picard', 'Data', 'Worf', 'Captain Janeway', 'Seven of Nine', 'a Klingon warrior', 'a Borg drone'],
		vehicles: ['USS Enterprise NCC-1701', 'USS Enterprise NCC-1701-D', 'Klingon Bird-of-Prey', 'shuttlecraft Galileo', 'USS Voyager', 'Deep Space Nine station', 'Borg cube', 'Romulan Warbird'],
		places: ['the bridge', 'the transporter room', 'engineering', 'Vulcan', 'the holodeck'],
		props: ['phaser', 'tricorder', 'communicator', 'combadge', 'medical tricorder', 'Klingon bat\'leth', 'PADD'],
		costumes: ['command division tunic', 'science division tunic', 'Vulcan ear tips', 'Klingon forehead piece', 'Starfleet uniform jacket', 'away team jacket']
	},
	{
		name: 'Metropolis', film: 1927, tag: 'metropolis', weight: 7, from: 1927, to: 2024,
		characters: ['the robot Maria', 'Maria', 'Freder', 'Rotwang', 'Joh Fredersen', 'the Thin Man', 'the workers'],
		vehicles: ['aeroplane traffic of the upper city', 'elevated railway'],
		places: ['the New Tower of Babel', 'the workers\' city', 'the Eternal Gardens', 'the Moloch machine', 'the stadium of the sons'],
		props: ['machine-man figure', 'heart machine dial', 'Rotwang\'s laboratory flask', 'shift clock face'],
		costumes: ['worker\'s overall', 'robot Maria bodice', 'Rotwang\'s gown']
	},
	{
		name: 'Dune', film: 1984, tag: 'dune', weight: 9, from: 1965, to: 2025,
		characters: ['Paul Atreides', 'Lady Jessica', 'Baron Harkonnen', 'Duncan Idaho', 'Gurney Halleck', 'Stilgar', 'Chani', 'a Fremen warrior', 'a Guild Navigator', 'a Bene Gesserit Reverend Mother', 'Feyd-Rautha'],
		vehicles: ['ornithopter', 'spice harvester', 'Guild Heighliner', 'carryall', 'sandworm'],
		places: ['Arrakis', 'Caladan', 'Giedi Prime', 'Sietch Tabr', 'the Arrakeen palace'],
		props: ['crysknife', 'personal shield belt', 'thumper', 'Gom Jabbar box', 'spice sample vial', 'paracompass'],
		costumes: ['stillsuit', 'Fremen cloak', 'Atreides uniform', 'Bene Gesserit veil', 'Sardaukar helmet']
	},
	{
		name: 'Doctor Who', film: 1965, tag: 'doctor who', weight: 10, from: 1963, to: 2025,
		characters: ['the Fourth Doctor', 'the Tenth Doctor', 'a Dalek', 'a Cyberman', 'K9', 'Sarah Jane Smith', 'the Master', 'an Ood', 'a Weeping Angel'],
		vehicles: ['TARDIS', 'Dalek saucer'],
		places: ['Gallifrey', 'Skaro', 'the TARDIS console room'],
		props: ['sonic screwdriver', 'psychic paper wallet', 'Dalek eyestalk', 'TARDIS key'],
		costumes: ['long striped scarf', 'Cyberman helmet', 'question mark jumper', 'Time Lord collar']
	},
	{
		name: 'Blade Runner', film: 1982, tag: 'blade runner', weight: 6, from: 1982, to: 2025,
		characters: ['Rick Deckard', 'Roy Batty', 'Rachael', 'Pris', 'Gaff'],
		vehicles: ['police spinner', 'blimp advertising craft'],
		places: ['the Tyrell pyramid', 'the Bradbury Building', 'the noodle bar'],
		props: ['blaster', 'Voight-Kampff machine', 'origami unicorn', 'replicant snake scale', 'Esper photo enhancer'],
		costumes: ['trench coat', 'Gaff\'s waistcoat', 'Pris costume wig']
	},
	{
		name: '2001: A Space Odyssey', film: 1968, tag: '2001 a space odyssey', weight: 5, from: 1968, to: 2025,
		characters: ['HAL 9000', 'Dave Bowman', 'Frank Poole', 'the Star Child'],
		vehicles: ['Discovery One', 'Pan Am space clipper', 'EVA pod', 'Aries moon shuttle', 'space station V'],
		places: ['the Tycho crater dig', 'the Jupiter mission', 'the stargate'],
		props: ['HAL 9000 eye panel', 'monolith', 'space pen', 'zero gravity toilet instructions', 'flight attendant meal tray'],
		costumes: ['spacesuit helmet', 'Aries stewardess cap']
	},
	{
		name: 'Alien', film: 1979, tag: 'alien', weight: 6, from: 1979, to: 2025,
		characters: ['Ripley', 'the xenomorph', 'Bishop', 'Ash', 'Jonesy the cat', 'a facehugger'],
		vehicles: ['Nostromo', 'Sulaco', 'dropship', 'APC'],
		places: ['LV-426', 'the derelict ship', 'Hadley\'s Hope'],
		props: ['motion tracker', 'pulse rifle', 'flame unit', 'Weyland-Yutani coffee mug', 'power loader control'],
		costumes: ['Nostromo crew patch jacket', 'colonial marine helmet', 'facehugger prop']
	},
	{
		name: 'Back to the Future', film: 1985, tag: 'back to the future', weight: 5, from: 1985, to: 2025,
		characters: ['Marty McFly', 'Doc Brown', 'Biff Tannen', 'Einstein the dog'],
		vehicles: ['DeLorean time machine', 'hoverboard', 'steam locomotive time machine'],
		places: ['Hill Valley', 'the clock tower', 'Lyon Estates'],
		props: ['flux capacitor', 'hoverboard', 'sports almanac', 'clock tower flyer', 'Mr Fusion'],
		costumes: ['self-lacing sneakers', 'puffer vest', 'radiation suit']
	},
	{
		name: 'Battlestar Galactica', film: 1978, tag: 'battlestar galactica', weight: 4, from: 1978, to: 2012,
		characters: ['Commander Adama', 'Starbuck', 'Apollo', 'a Cylon Centurion', 'Number Six'],
		vehicles: ['Colonial Viper', 'Cylon Raider', 'Galactica battlestar', 'Raptor'],
		places: ['Caprica', 'the hangar deck', 'the CIC'],
		props: ['colonial sidearm', 'pyramid card deck', 'dog tags'],
		costumes: ['viper pilot flight suit', 'Cylon Centurion helmet']
	},
	{
		name: 'Forbidden Planet', film: 1956, tag: 'forbidden planet', weight: 3, from: 1956, to: 2020,
		characters: ['Robby the Robot', 'Dr Morbius', 'Altaira', 'Commander Adams'],
		vehicles: ['United Planets Cruiser C-57D'],
		places: ['Altair IV', 'the Krell laboratory'],
		props: ['blaster', 'Krell plastic educator', 'ray gun'],
		costumes: ['space cadet uniform']
	},
	{
		name: 'The Day the Earth Stood Still', film: 1951, tag: 'the day the earth stood still', weight: 2, from: 1951, to: 2010,
		characters: ['Klaatu', 'Gort'],
		vehicles: ['flying saucer'],
		places: ['the Washington landing site'],
		props: ['translator device', 'saucer ramp model'],
		costumes: ['Klaatu\'s silver suit']
	},
	{
		name: 'Planet of the Apes', film: 1968, tag: 'planet of the apes', weight: 4, from: 1968, to: 2024,
		characters: ['Taylor', 'Cornelius', 'Zira', 'Dr Zaius', 'a gorilla soldier', 'Caesar'],
		vehicles: ['ANSA spacecraft', 'gorilla horse cart'],
		places: ['Ape City', 'the Forbidden Zone', 'the ruined statue beach'],
		props: ['gorilla rifle', 'Lawgiver scroll', 'astronaut flag'],
		costumes: ['ape mask', 'gorilla soldier tunic', 'chimpanzee scientist robe']
	},
	{
		name: 'Thunderbirds', film: 1966, tag: 'thunderbirds', weight: 5, from: 1965, to: 2020,
		characters: ['Jeff Tracy', 'Scott Tracy', 'Virgil Tracy', 'Lady Penelope', 'Parker', 'Brains', 'the Hood'],
		vehicles: ['Thunderbird 1', 'Thunderbird 2', 'Thunderbird 3', 'Thunderbird 4', 'FAB 1', 'the Mole'],
		places: ['Tracy Island', 'Creighton-Ward Mansion'],
		props: ['wrist radio', 'puppet control cross'],
		costumes: ['International Rescue sash', 'International Rescue cap']
	},
	{
		name: 'Flash Gordon', film: 1936, tag: 'flash gordon', weight: 3, from: 1936, to: 2020,
		characters: ['Flash Gordon', 'Dale Arden', 'Ming the Merciless', 'Dr Zarkov', 'Prince Vultan'],
		vehicles: ['rocket ship', 'Hawkmen war rocket'],
		places: ['Mongo', 'Sky City'],
		props: ['ray gun', 'Mongo throne room sceptre'],
		costumes: ['hawkman wings', 'Ming collar']
	},
	{
		name: 'Mad Max', film: 1979, tag: 'mad max', weight: 5, from: 1979, to: 2025,
		characters: ['Max Rockatansky', 'Furiosa', 'the Feral Kid', 'Lord Humungus', 'Aunty Entity', 'Immortan Joe'],
		vehicles: ['V8 Interceptor', 'War Rig', 'gyrocopter', 'Doof Wagon'],
		places: ['the Wasteland', 'Bartertown', 'the Citadel', 'Broken Hill filming location'],
		props: ['sawn-off shotgun', 'music box', 'steering wheel totem', 'leg brace'],
		costumes: ['road warrior leather jacket', 'Furiosa arm', 'war boy body paint stencil']
	},
	{
		name: 'Farscape', film: null, tag: 'farscape', weight: 3, from: 1999, to: 2015,
		characters: ['John Crichton', 'Aeryn Sun', 'Ka D\'Argo', 'Rygel', 'Pilot', 'Scorpius'],
		vehicles: ['Moya', 'Farscape One module', 'Prowler'],
		places: ['the Uncharted Territories', 'the Fox Studios Sydney set'],
		props: ['pulse pistol', 'Qualta blade', 'translator microbe vial'],
		costumes: ['Peacekeeper uniform', 'Crichton IASA jacket']
	},
	{
		name: 'The Matrix', film: 1999, tag: 'the matrix', weight: 4, from: 1999, to: 2022,
		characters: ['Neo', 'Trinity', 'Morpheus', 'Agent Smith', 'the Oracle'],
		vehicles: ['Nebuchadnezzar hovercraft', 'Sentinel'],
		places: ['Zion', 'the construct', 'the Sydney rooftop set'],
		props: ['red pill and blue pill case', 'Nokia style phone', 'headjack plug'],
		costumes: ['long black coat', 'narrow sunglasses']
	},
	{
		name: 'The Terminator', film: 1984, tag: 'terminator', weight: 4, from: 1984, to: 2020,
		characters: ['the T-800', 'Sarah Connor', 'John Connor', 'the T-1000', 'Kyle Reese'],
		vehicles: ['Hunter-Killer tank', 'Hunter-Killer aerial'],
		places: ['Cyberdyne Systems', 'the Tech Noir club'],
		props: ['endoskeleton arm', 'neural net processor chip', 'Cyberdyne security badge'],
		costumes: ['biker jacket', 'resistance fatigues']
	},
	{
		name: 'Firefly', film: 2005, tag: 'firefly', weight: 3, from: 2002, to: 2020,
		characters: ['Captain Mal Reynolds', 'Zoe', 'Wash', 'Kaylee', 'Jayne', 'River Tam'],
		vehicles: ['Serenity', 'Alliance cruiser', 'mule hover vehicle'],
		places: ['Persephone', 'Miranda'],
		props: ['Mal\'s pistol', 'Jayne\'s knitted hat', 'cortex terminal', 'Blue Sun cereal box'],
		costumes: ['browncoat duster', 'knitted hat with ear flaps']
	},
	{
		name: 'Babylon 5', film: null, tag: 'babylon 5', weight: 2, from: 1993, to: 2010,
		characters: ['Commander Sinclair', 'Captain Sheridan', 'Delenn', 'Londo Mollari', 'G\'Kar'],
		vehicles: ['Babylon 5 station', 'Starfury fighter', 'White Star'],
		places: ['the zocalo', 'the Babylon 5 command deck'],
		props: ['link communicator', 'PPG sidearm', 'Minbari fighting pike'],
		costumes: ['EarthForce uniform', 'Centauri crest wig']
	},
	{
		name: 'The Expanse', film: null, tag: 'the expanse', weight: 2, from: 2011, to: 2025,
		characters: ['James Holden', 'Naomi Nagata', 'Amos Burton', 'Alex Kamal', 'Chrisjen Avasarala', 'Bobbie Draper'],
		vehicles: ['Rocinante', 'Canterbury ice hauler', 'Donnager'],
		places: ['Ceres Station', 'Tycho Station', 'Eros'],
		props: ['hand terminal', 'Belter tool belt', 'protomolecule sample case'],
		costumes: ['Martian power armour helmet', 'Belter jumpsuit']
	},
	{
		name: 'Lost in Space', film: 1998, tag: 'lost in space', weight: 3, from: 1965, to: 2021,
		characters: ['the Robot', 'Will Robinson', 'Dr Smith', 'Professor Robinson'],
		vehicles: ['Jupiter 2', 'Chariot', 'space pod'],
		places: ['the alien planet campsite'],
		props: ['laser pistol', 'Robot chest light panel'],
		costumes: ['silver flight suit']
	},
	{
		name: 'Space: 1999', film: null, tag: 'space 1999', weight: 2, from: 1975, to: 2015,
		characters: ['Commander Koenig', 'Dr Russell', 'Maya'],
		vehicles: ['Eagle transporter', 'Moonbase Alpha'],
		places: ['Moonbase Alpha', 'Main Mission'],
		props: ['commlock', 'stun gun'],
		costumes: ['Alphan uniform']
	},
	{
		name: 'Tron', film: 1982, tag: 'tron', weight: 2, from: 1982, to: 2025,
		characters: ['Tron', 'Flynn', 'Sark', 'the Master Control Program'],
		vehicles: ['light cycle', 'recognizer', 'solar sailer'],
		places: ['the Game Grid', 'the arcade'],
		props: ['identity disc', 'arcade cabinet marquee'],
		costumes: ['circuit suit helmet']
	},
	{
		name: 'Red Dwarf', film: null, tag: 'red dwarf', weight: 2, from: 1988, to: 2020,
		characters: ['Lister', 'Rimmer', 'the Cat', 'Kryten', 'Holly'],
		vehicles: ['Red Dwarf mining ship', 'Starbug'],
		places: ['the drive room', 'the bunk room'],
		props: ['hologram H badge', 'curry container', 'bazookoid'],
		costumes: ['Rimmer uniform jacket', 'Kryten head mask']
	},
	{
		name: 'The War of the Worlds', film: 1953, tag: 'war of the worlds', weight: 3, from: 1938, to: 2025,
		characters: ['the Martians', 'the narrator', 'the artilleryman'],
		vehicles: ['Martian fighting machine', 'tripod', 'Martian war machine'],
		places: ['Horsell Common', 'the red weed fields'],
		props: ['heat ray', 'Martian cylinder'],
		costumes: []
	},
	{
		name: 'Close Encounters of the Third Kind', film: 1977, tag: 'close encounters', weight: 2, from: 1977, to: 2022,
		characters: ['Roy Neary', 'the visitors'],
		vehicles: ['mothership', 'scout ship'],
		places: ['Devils Tower', 'the landing strip'],
		props: ['five note tone keyboard', 'mashed potato mountain'],
		costumes: ['red visitor suit']
	},
	{
		name: 'E.T. the Extra-Terrestrial', film: 1982, tag: 'et', weight: 2, from: 1982, to: 2022,
		characters: ['E.T.', 'Elliott', 'Gertie'],
		vehicles: ['BMX bicycle', 'spaceship'],
		places: ['the suburban forest'],
		props: ['communicator', 'glowing finger', 'flower pot'],
		costumes: ['red hoodie']
	},
	{
		name: 'Barbarella', film: 1968, tag: 'barbarella', weight: 1, from: 1968, to: 2015,
		characters: ['Barbarella', 'Pygar', 'the Great Tyrant'],
		vehicles: ['fur-lined spaceship'],
		places: ['Sogo'],
		props: ['ray gun', 'excessive machine panel'],
		costumes: ['space suit boots']
	},
	{
		name: 'Blake\'s 7', film: null, tag: 'blakes 7', weight: 2, from: 1978, to: 2010,
		characters: ['Blake', 'Avon', 'Vila', 'Jenna', 'Orac', 'Zen'],
		vehicles: ['Liberator', 'Scorpio'],
		places: ['Cygnus Alpha', 'the Liberator flight deck'],
		props: ['teleport bracelet', 'Liberator handgun', 'Orac computer'],
		costumes: ['Federation trooper helmet']
	},
	{
		name: 'Interstellar', film: 2014, tag: 'interstellar', weight: 2, from: 2014, to: 2024,
		characters: ['Cooper', 'Murph', 'Brand', 'TARS', 'CASE'],
		vehicles: ['Endurance', 'Ranger', 'lander'],
		places: ['Miller\'s planet', 'the tesseract'],
		props: ['wristwatch', 'TARS robot block'],
		costumes: ['NASA spacesuit patch']
	}
];

// ---------------------------------------------------------------------------
// People and organisations (all invented)
// ---------------------------------------------------------------------------

const DONORS = [
	'Southern Cross Science Fiction Society', 'Parramatta Starfleet Club', 'Western Sydney Fan Guild', 'Newcastle Rebel Base Collectors', 'Illawarra Time Travellers',
	'Blue Mountains Space Opera Circle', 'Hunter Valley Model Makers', 'Canberra Sci-Fi Film Society', 'Central Coast Costume Guild', 'Inner West Toy Collectors',
	'Harriet Okonkwo', 'Desmond Fairweather', 'Priya Raman', 'Tomasz Wilk', 'Mei-Lin Zhou', 'Angus McTavish', 'Rosa Delgado', 'Kenji Watanabe', 'Bronwyn Hale',
	'Farid Haddad', 'Ingrid Solberg', 'Lachlan Pemberton', 'Aroha Ngata', 'Dimitri Papadakis', 'Siobhan Keane', 'Oluwaseun Adeyemi', 'Margot Lindqvist',
	'Hamish Darroch', 'Yasmin El-Amin', 'Rupert Ashdown', 'Leilani Kahale', 'Vikram Choudhury', 'Colette Marchand', 'Bartholomew Finch', 'Tui Te Rangi',
	'the estate of Gwendolyn Marsh', 'the estate of Cyril Abernethy', 'the estate of Nellie Forsythe', 'Sydney Film Props Archive', 'Bondi Projection Room Trust',
	'Ultimo Cinema Heritage Group', 'Penrith Pop Culture Market', 'Kogarah Comics and Collectables', 'Galactic Trading Post, Wollongong'
];
const ESTATE = /^the estate of /;
const FAN_MAKERS = ['Cardboard Cosmos Workshop', 'Fibreglass Frontier', 'Resin Nebula Studio', 'Tin Robot Foundry', 'Quasar Costume Co-op', 'Orbit Prop Shop', 'Hyperdrive Hobbies', 'Asteroid Belt Leatherwork', 'Moonbase Model Club'];
const TRADE_MAKERS = ['Galaxy Toy Company', 'Starlight Playthings', 'Comet Novelty Co.', 'Rocket Printing Pty Ltd', 'Nova Plastics', 'Astro Games Ltd', 'Pulsar Publishing', 'Meteor Records', 'Ionic Home Video', 'Zenith Poster Works', 'Cosmic Confectionery', 'Planetary Pin Co.'];
const VALUERS = ['Harbour Appraisals', 'Pop Culture Valuers Australia', 'Ruth Abernathy, registered valuer', 'Collectables Assessment Service', 'Moore and Quill Auctioneers'];
const STORYTELLERS_EXTRA = ['the donor\'s daughter', 'a former projectionist', 'the club secretary', 'a convention volunteer', 'the donor\'s grandson'];

// ---------------------------------------------------------------------------
// Kinds of object
// ---------------------------------------------------------------------------
// Each kind builds the title and the catalogue details from a franchise.
// dims: [height, width, depth] in mm and weight in g, as [min, max] ranges.

const TYPE = {
	poster: 'Poster', toy: 'Toy or game', model: 'Model', prop: 'Prop or replica', costume: 'Clothing and textile', doc: 'Document',
	photo: 'Photograph', art: 'Artwork', sound: 'Sound or video recording', ceramic: 'Ceramic', other: 'Other', tool: 'Tool or equipment'
};

const year = (f, lo = 0, hi = 0) => int(Math.max(f.from + lo, f.from), Math.min(f.to + hi, 2025));
const dims = (h, w, d, g) => {
	const out = {};
	if (h) out.heightMm = round(int(h[0], h[1]));
	if (w) out.widthMm = round(int(w[0], w[1]));
	if (d) out.depthMm = round(int(d[0], d[1]));
	if (g) out.weightG = round(int(g[0], g[1]));
	return out;
};
const any = (f, ...keys) => pick(keys.flatMap((k) => f[k] ?? []));

const POSTER_SIZES = [
	['one sheet', [1020, 1040], [680, 690]],
	['daybill', [760, 770], [330, 340]],
	['quad', [760, 765], [1010, 1020]],
	['half sheet', [555, 560], [710, 715]],
	['re-release one sheet', [1020, 1040], [680, 690]]
];

const KINDS = [
	{
		key: 'poster', weight: 10,
		make(f) {
			if (!f.film) return null;
			const [size, h, w] = pick(POSTER_SIZES);
			const y = size.startsWith('re-release') ? int(f.film + 5, 2025) : f.film;
			const art = pick(['painted artwork', 'photographic montage', 'bold graphic lettering', 'airbrushed artwork', 'minimalist design']);
			const subj = any(f, 'characters', 'vehicles', 'places');
			return {
				title: `Cinema poster, ${size}, ${f.name}`,
				type: TYPE.poster, materials: ['Paper'], year: y,
				dims: dims(h, w, null, [60, 180]),
				desc: `${cap(size)} poster for ${f.name}, printed with ${art} centred on ${subj}. ${pick(['Folded as issued, with crisp fold lines.', 'Rolled, never folded.', 'Folded into eighths for posting to cinemas.', 'Linen backed by a previous owner.'])} ${pick(['The Australian censorship rating is printed in the lower margin.', 'A cinema has stamped its name and screening dates on the back.', 'The printer\'s mark sits in the bottom border.', 'Pin holes in each corner show it was displayed in a foyer.'])}`,
				inscription: chance(0.3) ? pick(['Stamped on back "Return to exchange after screening"', 'Handwritten in pencil on back "Roxy, week of 14th"', 'Printer\'s code in the lower right margin']) : null,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'lobby', weight: 4,
		make(f) {
			if (!f.film) return null;
			const n = int(1, 8);
			const subj = any(f, 'characters', 'places');
			return {
				title: `Lobby card ${n} of 8, ${f.name}, ${subj}`,
				type: TYPE.poster, materials: ['Paper'], year: f.film,
				dims: dims([279, 280], [355, 357], null, [15, 25]),
				desc: `Card number ${n} from a set of eight lobby cards for ${f.name}, showing ${subj} in a tinted still. ${pick(['Corners slightly rounded from handling.', 'A thin strip of old tape runs along the top edge.', 'Colours remain strong.', 'Small tear at the left margin, away from the image.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'script', weight: 4,
		make(f) {
			const draft = pick(['first draft', 'revised draft', 'shooting script', 'continuity script', 'fan written script for an unmade episode']);
			const fan = draft.startsWith('fan');
			return {
				title: `${cap(draft)}, ${f.name}`,
				type: TYPE.doc, materials: ['Paper'], year: fan ? year(f, 3) : (f.film ?? f.from) - 1,
				dims: dims([295, 300], [210, 215], [8, 35], [250, 900]),
				desc: fan
					? `Typed script for a story set in the world of ${f.name}, written by a club member and passed around at meetings. ${int(40, 120)} pages, bound with brass fasteners, with pencilled notes from readers in the margins.`
					: `Duplicated copy of a ${draft} for ${f.name}, ${int(90, 160)} pages with coloured revision pages inserted. ${pick(['A crew member has written their name on the cover.', 'Several scenes are crossed out in blue pen.', 'The cover is missing and the first page is soiled.', 'Kept in a plain card folder.'])} Provenance is unconfirmed and it may be a later copy.`,
				maker: fan ? pick(FAN_MAKERS) : 'Unknown production office',
				fanMade: fan
			};
		}
	},
	{
		key: 'figure', weight: 10,
		make(f) {
			const subj = pick(f.characters);
			const pack = pick(['on original card', 'loose', 'boxed', 'loose with accessories', 'on a resealed card']);
			return {
				title: `Action figure, ${subj} (${f.name}), ${pack}`,
				type: TYPE.toy, materials: pick([['Plastic'], ['Plastic', 'Paper'], ['Plastic', 'Textile']]), year: year(f, 0),
				dims: pack === 'loose' || pack.startsWith('loose ') ? dims([90, 200], [40, 80], [25, 50], [30, 120]) : dims([200, 260], [140, 180], [35, 60], [60, 180]),
				desc: `Poseable figure of ${subj} from ${f.name}, ${pack}. ${pick(['Joints are firm and the paint is mostly intact.', 'Paint is worn on the nose and hands from play.', 'One arm is loose at the shoulder.', 'Original weapon accessory included.', 'Accessory missing.'])} ${pick(['Made in Hong Kong according to the stamp on the leg.', 'Stamped with a copyright line on the back.', 'The card bubble has yellowed.', 'Bought new by the donor as a child.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'vehicle-toy', weight: 6,
		make(f) {
			if (!f.vehicles.length) return null;
			const subj = pick(f.vehicles);
			const kind = pick(['die-cast model', 'battery operated toy', 'friction drive toy', 'playset vehicle']);
			return {
				title: `${cap(kind)}, ${subj} (${f.name})`,
				type: TYPE.toy, materials: kind === 'die-cast model' ? ['Metal', 'Plastic'] : ['Plastic'], year: year(f, 1),
				dims: kind === 'die-cast model' ? dims([30, 70], [60, 180], [40, 120], [80, 350]) : dims([80, 250], [150, 600], [120, 450], [300, 1800]),
				desc: `${cap(kind)} of the ${subj} from ${f.name}. ${pick(['Lights and sound still work with fresh batteries.', 'Battery compartment shows corrosion; not tested.', 'Missing one decal on the side.', 'With its original box, worn at the corners.', 'Canopy has a small crack.'])} ${pick(['A popular Christmas present in its day.', 'Donor remembers saving pocket money for months to buy it.', 'Part of a larger playset; the rest was not kept.', ''])}`.trim(),
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'studio-model', weight: 4,
		make(f) {
			if (!f.vehicles.length) return null;
			const subj = pick(f.vehicles);
			const kind = pick(['studio scale replica', 'fan built filming miniature', 'built plastic model kit', 'unbuilt plastic model kit', 'resin garage kit']);
			const fan = kind.startsWith('fan') || kind.startsWith('resin') || kind.startsWith('built');
			return {
				title: `${cap(kind)}, ${subj} (${f.name})`,
				type: TYPE.model, materials: kind.startsWith('resin') ? ['Resin'] : kind.startsWith('fan') ? ['Fibreglass', 'Plastic', 'Metal'] : ['Plastic'], year: year(f, 2),
				dims: kind.startsWith('unbuilt') ? dims([60, 110], [300, 450], [200, 320], [400, 1200]) : dims([80, 400], [200, 1200], [150, 800], [300, 6000]),
				desc: `${cap(kind)} of the ${subj} from ${f.name}. ${pick(['Weathered by hand to look battle worn.', 'Painted in the original colour scheme with careful panel lining.', 'Still sealed in shrink wrap.', 'Fitted with fibre optic lights powered from a hidden battery box.', 'Built from scratch using found parts from other kits.'])} ${pick(['Mounted on a black display stand.', 'Some small parts have broken off and are kept in a bag.', 'Made for a club modelling competition.', 'Its builder spent two years on it.'])}`,
				maker: fan ? pick(FAN_MAKERS) : pick(TRADE_MAKERS),
				fanMade: fan
			};
		}
	},
	{
		key: 'prop', weight: 8,
		make(f) {
			if (!f.props.length) return null;
			const subj = pick(f.props);
			const kind = pick(['fan made replica', 'licensed replica', 'convention display replica', 'cosplay prop']);
			const fan = kind !== 'licensed replica';
			return {
				title: `${cap(subj)}, ${kind} (${f.name})`,
				type: TYPE.prop, materials: pickSome(['Plastic', 'Metal', 'Resin', 'Wood', 'Rubber', 'Electronics'], int(1, 3)), year: year(f, 3),
				dims: dims([30, 400], [40, 600], [20, 200], [80, 2500]),
				desc: `${cap(kind)} of the ${subj} seen in ${f.name}. ${pick(['Cast in resin and painted to look like worn metal.', 'Turned and machined from aluminium.', 'Assembled from plumbing fittings and old camera parts, as fans often do.', 'Has working lights and a sound chip.', 'Hollow and light, made to be carried all day at conventions.'])} ${pick(['Not a screen used prop.', 'Shown at several fan conventions in Sydney.', 'Won a prize in a costume parade.', 'The maker signed the inside of the battery cover.'])}`,
				maker: fan ? pick(FAN_MAKERS) : pick(TRADE_MAKERS),
				fanMade: fan
			};
		}
	},
	{
		key: 'costume', weight: 7,
		make(f) {
			if (!f.costumes.length) return null;
			const subj = pick(f.costumes);
			const kind = pick(['cosplay', 'fan made costume piece', 'convention costume', 'licensed dress-up costume']);
			const fan = kind !== 'licensed dress-up costume';
			const textile = /tunic|robe|cloak|uniform|suit|jacket|coat|overall|bodice|gown|scarf|jumper|vest|hoodie|duster|hat|waistcoat|fatigues|sash|jumpsuit|veil/.test(subj);
			return {
				title: `${cap(subj)}, ${kind} (${f.name})`,
				type: textile ? TYPE.costume : TYPE.prop, materials: textile ? pickSome(['Textile', 'Leather', 'Plastic', 'Metal'], int(1, 2)).concat(['Textile']).filter((v, i, a) => a.indexOf(v) === i) : pickSome(['Fibreglass', 'Plastic', 'Rubber', 'Textile', 'Metal'], int(1, 3)),
				year: year(f, 5),
				dims: textile ? dims([300, 1600], [300, 700], [10, 60], [150, 2500]) : dims([150, 450], [150, 400], [100, 400], [200, 3000]),
				desc: `${cap(subj)} for ${f.name}, ${kind}. ${pick(['Sewn by hand over several months.', 'Altered from an op shop garment.', 'Made with a pattern shared through a fan newsletter.', 'Moulded from a sculpted clay original.', 'Factory made, in a child\'s size.'])} ${pick(['Worn at conventions throughout the decade.', 'Some fading and wear at the seams.', 'Comes with the maker\'s sketches.', 'Lining is torn but the outside is sound.'])}`,
				maker: fan ? pick(FAN_MAKERS) : pick(TRADE_MAKERS),
				fanMade: fan
			};
		}
	},
	{
		key: 'cards', weight: 4,
		make(f) {
			const n = int(12, 132);
			return {
				title: `Trading cards, ${f.name}, ${chance(0.5) ? 'complete set' : 'part set'} of ${n}`,
				type: TYPE.toy, materials: ['Paper'], year: year(f, 0, -1),
				dims: dims([88, 90], [63, 65], [15, 70], [80, 450]),
				desc: `Set of ${n} bubblegum trading cards for ${f.name}, kept in ${pick(['a plastic album', 'a shoebox', 'rubber banded bundles', 'a tin']).trim()}. ${pick(['A few cards have gum stains.', 'The backs make up a puzzle picture.', 'Includes the scarce sticker cards.', 'Cards are sorted in number order.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'comic', weight: 5,
		make(f) {
			const n = int(1, 120);
			return {
				title: `Comic book, ${f.name}, issue ${n}`,
				type: TYPE.doc, materials: ['Paper'], year: year(f, 0),
				dims: dims([255, 262], [168, 172], [2, 4], [50, 90]),
				desc: `Issue ${n} of a comic series based on ${f.name}, featuring ${any(f, 'characters', 'vehicles')} on the cover. ${pick(['Bagged and boarded.', 'Spine rolled from being read many times.', 'Coupon clipped from the back page.', 'Price sticker in Australian dollars on the cover.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'book', weight: 4,
		make(f) {
			const kind = pick(['paperback novelisation', 'hardback novel, first edition', 'making-of book', 'technical manual', 'annual', 'book club edition']);
			return {
				title: `${cap(kind)}, ${f.name}`,
				type: TYPE.doc, materials: ['Paper'], year: kind.includes('first edition') ? f.from : year(f, 0),
				dims: kind.startsWith('paperback') ? dims([175, 180], [105, 112], [15, 35], [120, 300]) : dims([240, 300], [160, 230], [15, 40], [400, 1300]),
				desc: `${cap(kind)} for ${f.name}. ${pick(['Has a previous owner\'s name on the front endpaper.', 'Dust jacket price clipped.', 'Colour plate section in the middle.', 'Cut out diagrams of the ships at the back.', 'Library stamps from a closed school library.'])}`,
				inscription: chance(0.2) ? pick(['Inscribed "Happy birthday, love from Nan"', 'Owner\'s bookplate inside the front cover', 'Signed on the title page in blue ink, signature not verified']) : null,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'fanzine', weight: 4,
		make(f) {
			const n = int(1, 60);
			return {
				title: `Fanzine, issue ${n}, ${f.name} fan club newsletter`,
				type: TYPE.doc, materials: ['Paper'], year: year(f, 1),
				dims: dims([295, 298], [208, 211], [1, 6], [20, 120]),
				desc: `Photocopied fan club newsletter about ${f.name}, issue ${n}. Contains ${pick(['club news, a quiz and member classifieds', 'fan fiction, drawings and a convention report', 'episode reviews and a letters page', 'a costume pattern and meeting minutes'])}. ${pick(['Stapled in one corner.', 'Folded for posting, with a stamp on the back cover.', 'Printed on coloured paper.', 'Some pages are faint where the copier ran low.'])}`,
				maker: pick(DONORS.filter((d) => / Society| Club| Guild| Circle| Collectors| Travellers/.test(d))),
				fanMade: true
			};
		}
	},
	{
		key: 'programme', weight: 3,
		make(f) {
			const y = year(f, 1);
			return {
				title: `Convention programme, ${y}, ${f.name} guest panel`,
				type: TYPE.doc, materials: ['Paper'], year: y,
				dims: dims([210, 297], [148, 210], [2, 8], [40, 200]),
				desc: `Programme booklet from a Sydney fan convention held in ${y}, with a panel about ${f.name}. Includes a map of the venue, a timetable and advertisements from local traders. ${pick(['Several panels are ticked in pen.', 'Autographs of volunteers on the back page.', 'Name badge tucked inside.', 'Corner torn off.'])}`,
				maker: pick(DONORS.filter((d) => / Society| Club| Guild| Circle/.test(d)))
			};
		}
	},
	{
		key: 'photo', weight: 5,
		make(f) {
			const subj = any(f, 'characters', 'vehicles', 'places');
			const kind = pick(['publicity still', 'behind the scenes photograph', 'convention snapshot', 'press photograph']);
			return {
				title: `${cap(kind)}, ${subj}, ${f.name}`,
				type: TYPE.photo, materials: ['Paper'], year: year(f, 0),
				dims: kind === 'convention snapshot' ? dims([89, 102], [127, 152], null, [3, 8]) : dims([200, 254], [250, 203], null, [8, 20]),
				desc: `${cap(kind)} showing ${subj} from ${f.name}. ${pick(['Black and white gloss print.', 'Colour print with a white border.', 'Agency stamp and caption sheet on the back.', 'Processing lab date printed on the back.'])} ${pick(['Photographer not known.', 'Taken by the donor.', 'Bought at a memorabilia fair.', ''])}`.trim(),
				maker: kind === 'convention snapshot' ? 'Unknown photographer' : pick(['Unknown photographer', 'Studio publicity department']),
				restrictedCandidate: kind === 'convention snapshot'
			};
		}
	},
	{
		key: 'autograph', weight: 3,
		make(f) {
			const named = f.characters.filter((c) => !/^(a|an|the) /.test(c));
			if (!named.length) return null;
			const subj = pick(named);
			return {
				title: `Signed photograph, actor who played ${subj}, ${f.name}`,
				type: TYPE.photo, materials: ['Paper'], year: year(f, 5),
				dims: dims([250, 254], [200, 203], null, [8, 20]),
				desc: `Colour photograph signed at a convention by the actor who played ${subj} in ${f.name}. ${pick(['Signed in silver marker.', 'Signed in black marker across the lower corner.', 'Dedicated to the donor by first name.'])} The signature has not been authenticated.`,
				inscription: pick(['Signed and dated in silver marker', 'Signed with a short dedication to the donor', 'Signature in black marker, lower right']),
				maker: 'Unknown photographer',
				restrictedCandidate: true
			};
		}
	},
	{
		key: 'concept', weight: 3,
		make(f) {
			const subj = any(f, 'vehicles', 'places', 'characters');
			const media = pick(['gouache on board', 'marker on layout paper', 'pencil and ink', 'acrylic on canvas', 'digital print']);
			return {
				title: `Concept artwork, ${subj}, ${f.name}, ${media}`,
				type: TYPE.art, materials: media.includes('canvas') ? ['Textile', 'Wood'] : media.includes('board') ? ['Paper', 'Wood'] : ['Paper'], year: year(f, 0),
				dims: dims([200, 900], [280, 1200], media.includes('canvas') ? [18, 40] : null, [50, 2500]),
				desc: `Artwork imagining ${subj} from ${f.name}, in ${media}. ${pick(['Painted by a fan artist for a club exhibition.', 'Made as a study for a convention mural.', 'An art student\'s homage, signed in the corner.', 'Framed behind glass.'])} This is not original production art.`,
				maker: pick(FAN_MAKERS),
				fanMade: true
			};
		}
	},
	{
		key: 'record', weight: 4,
		make(f) {
			const kind = pick(['soundtrack LP', 'soundtrack cassette', 'story read-along record', '7 inch single', 'soundtrack CD', 'VHS tape', 'laserdisc', 'Betamax tape', 'DVD box set']);
			const video = /VHS|laserdisc|Betamax|DVD/.test(kind);
			const y = kind === 'VHS tape' || kind === 'Betamax tape' ? int(Math.max(f.from, 1980), 1999) : kind === 'laserdisc' ? int(Math.max(f.from, 1981), 1999) : kind.includes('CD') || kind.includes('DVD') ? int(Math.max(f.from, 1988), 2025) : year(f, 0);
			return {
				title: `${cap(kind)}, ${f.name}`,
				type: TYPE.sound, materials: kind.endsWith('LP') || kind.includes('single') || kind.includes('record') ? ['Vinyl', 'Paper'] : ['Plastic', 'Paper'], year: Math.min(Math.max(y, f.from), 2025),
				dims: kind.endsWith('LP') || kind === 'laserdisc' ? dims([312, 315], [312, 315], [3, 8], [180, 400]) : kind.includes('single') ? dims([180, 182], [180, 182], [2, 4], [40, 70]) : video ? dims([185, 195], [105, 135], [25, 60], [150, 600]) : dims([110, 142], [70, 125], [12, 18], [40, 110]),
				desc: `${cap(kind)} of ${f.name}. ${pick(['Sleeve shows ring wear.', 'Rental store sticker on the case.', 'Still sealed.', 'Plays with some surface noise.', 'Not played; no suitable player in the collection.'])} ${pick(['Australian release.', 'Imported copy.', 'Includes the original insert.', ''])}`.trim(),
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'lunchbox', weight: 3,
		make(f) {
			const subj = any(f, 'characters', 'vehicles');
			const kind = pick(['tin lunchbox', 'plastic lunchbox with drink bottle', 'drink bottle', 'pencil case', 'school bag']);
			return {
				title: `${cap(kind)}, ${subj} (${f.name})`,
				type: TYPE.other, materials: kind.startsWith('tin') ? ['Metal'] : kind === 'school bag' ? ['Textile', 'Plastic'] : ['Plastic'], year: year(f, 0),
				dims: kind === 'school bag' ? dims([300, 400], [250, 320], [80, 150], [300, 700]) : dims([60, 220], [80, 250], [60, 110], [80, 600]),
				desc: `${cap(kind)} printed with ${subj} from ${f.name}. ${pick(['Scratches and dents from years of school use.', 'Owner\'s name scratched inside the lid.', 'Hinges rusty but closes properly.', 'Bright colours, hardly used.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'mug', weight: 2,
		make(f) {
			const subj = any(f, 'characters', 'vehicles', 'places');
			return {
				title: `${pick(['Mug', 'Commemorative plate', 'Egg cup', 'Money box'])}, ${subj} (${f.name})`,
				type: TYPE.ceramic, materials: ['Ceramic'], year: year(f, 2),
				dims: dims([60, 240], [80, 240], [80, 240], [150, 900]),
				desc: `Glazed ceramic piece decorated with a transfer print of ${subj} from ${f.name}. ${pick(['Small chip on the rim.', 'Crazing in the glaze.', 'Maker\'s mark printed underneath.', 'Never used, kept in its box.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'badge', weight: 3,
		make(f) {
			const n = int(1, 40);
			const kind = pick(['enamel pin', 'button badge', 'embroidered patch', 'set of button badges', 'keyring']);
			return {
				title: `${cap(kind)}${kind.startsWith('set') ? ` (${n})` : ''}, ${any(f, 'characters', 'vehicles', 'places')} (${f.name})`,
				type: TYPE.other, materials: kind.includes('patch') ? ['Textile'] : kind.includes('enamel') || kind === 'keyring' ? ['Metal'] : ['Metal', 'Paper'], year: year(f, 0),
				dims: dims([20, 90], [20, 90], [2, 10], [3, 60]),
				desc: `${cap(kind)} for ${f.name}. ${pick(['Sold at a convention merchandise table.', 'Given to fan club members.', 'Pin back is bent.', 'Still on its backing card.', 'Sewn onto a denim jacket once and later unpicked.'])}`,
				maker: pick(TRADE_MAKERS.concat(FAN_MAKERS))
			};
		}
	},
	{
		key: 'ticket', weight: 2,
		make(f) {
			if (!f.film) return null;
			const venue = pick(['the Regent', 'the Capitol', 'the State', 'a drive-in at Blacktown', 'the Odeon', 'a Parramatta multiplex', 'a suburban picture palace']);
			return {
				title: `Cinema ticket stub, ${f.name}, ${venue}`,
				type: TYPE.doc, materials: ['Paper'], year: int(f.film, Math.min(f.film + 1, 2025)),
				dims: dims([50, 80], [25, 60], null, [1, 3]),
				desc: `Ticket stub kept from a screening of ${f.name} at ${venue}. ${pick(['Price printed in the corner.', 'Seat number written in pencil.', 'Torn along the perforation.', 'Kept pressed in a diary.'])}`,
				inscription: chance(0.4) ? pick(['Handwritten on back "First date"', 'Handwritten on back "Saw it three times"', 'Row and seat number in pencil']) : null,
				maker: pick(['Unknown cinema', 'Unknown ticket printer'])
			};
		}
	},
	{
		key: 'blueprint', weight: 2,
		make(f) {
			if (!f.vehicles.length) return null;
			const subj = pick(f.vehicles);
			return {
				title: `Blueprint set, ${subj} (${f.name})`,
				type: TYPE.doc, materials: ['Paper'], year: year(f, 3),
				dims: dims([420, 600], [594, 900], [5, 20], [60, 400]),
				desc: `Set of ${int(3, 14)} fan drawn plans of the ${subj} from ${f.name}, printed as blueprints. ${pick(['Kept in a cardboard tube.', 'Folded into a printed envelope.', 'Measured from screen grabs by a club member.', 'Hand coloured on one sheet.'])}`,
				maker: pick(FAN_MAKERS),
				fanMade: true
			};
		}
	},
	{
		key: 'game', weight: 3,
		make(f) {
			const kind = pick(['board game', 'jigsaw puzzle', 'video game cartridge', 'arcade game flyer', 'pinball backglass', 'role playing game book']);
			return {
				title: `${cap(kind)}, ${f.name}`,
				type: kind.includes('pinball') ? TYPE.art : kind.includes('flyer') || kind.includes('book') ? TYPE.doc : TYPE.toy,
				materials: kind.includes('pinball') ? ['Glass'] : kind.includes('cartridge') ? ['Plastic', 'Electronics'] : ['Paper', 'Cardboard'], year: year(f, 2),
				dims: kind.includes('pinball') ? dims([600, 650], [700, 760], [5, 8], [6000, 9000]) : kind.includes('cartridge') ? dims([10, 25], [60, 140], [80, 110], [40, 120]) : dims([40, 80], [260, 500], [260, 400], [300, 1500]),
				desc: `${cap(kind)} based on ${f.name}. ${pick(
					kind === 'board game' || kind === 'jigsaw puzzle'
						? ['All pieces are present according to a count by a volunteer.', 'A few pieces are missing.', 'Box lid split at one corner.', 'Rules sheet included.']
						: kind === 'video game cartridge'
							? ['Untested; label slightly peeling.', 'Works on a borrowed console.', 'Cartridge only, no box.']
							: ['Corners slightly creased.', 'Some fading from display in a shop window.', 'Pencil notes in the margins.', 'Clean and bright.']
				)}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'food', weight: 2,
		make(f) {
			const kind = pick(['cereal box with premium offer', 'confectionery wrapper', 'fast food cup', 'chip packet toy', 'sticker from a cereal box']);
			return {
				title: `${cap(kind)}, ${f.name}`,
				type: TYPE.other, materials: kind.includes('cup') ? ['Plastic'] : ['Paper', 'Cardboard'], year: year(f, 0),
				dims: dims([30, 320], [30, 220], [1, 80], [2, 150]),
				desc: `${cap(kind)} from a promotion tied to ${f.name}. ${pick(['Flattened for storage.', 'Washed and kept by the donor as a child.', 'Rare survival; most were thrown away.', 'Offer expiry date printed on the side.'])}`,
				maker: pick(TRADE_MAKERS)
			};
		}
	},
	{
		key: 'crew', weight: 2,
		make(f) {
			const kind = pick(['crew jacket', 'crew cap', 'wrap party invitation', 'cast and crew T-shirt', 'production clapperboard replica', 'call sheet']);
			const textile = /jacket|cap|T-shirt/.test(kind);
			return {
				title: `${cap(kind)}, ${f.name}`,
				type: textile ? TYPE.costume : kind.includes('clapperboard') ? TYPE.prop : TYPE.doc,
				materials: textile ? ['Textile'] : kind.includes('clapperboard') ? ['Wood', 'Plastic'] : ['Paper'], year: f.film ?? f.from,
				dims: textile ? dims([200, 800], [250, 650], [5, 120], [100, 1200]) : kind.includes('clapperboard') ? dims([230, 280], [280, 320], [15, 25], [600, 1100]) : dims([200, 297], [140, 210], null, [5, 30]),
				desc: `${cap(kind)} said to come from someone who worked on ${f.name}. ${pick(['The story comes from the donor and has not been checked.', 'No paperwork came with it.', 'Embroidered production logo on the front.', 'Bought at a charity auction.'])}`,
				maker: 'Unknown'
			};
		}
	},
	{
		key: 'shirt', weight: 2,
		make(f) {
			const subj = any(f, 'characters', 'vehicles', 'places');
			return {
				title: `T-shirt, ${subj} (${f.name})`,
				type: TYPE.costume, materials: ['Textile'], year: year(f, 0),
				dims: dims([650, 800], [480, 600], [2, 5], [120, 260]),
				desc: `Screen printed cotton T-shirt with ${subj} from ${f.name}. ${pick(['Print cracked from washing.', 'Size small, rarely worn.', 'Bought at a convention.', 'Collar stretched.'])}`,
				maker: pick(TRADE_MAKERS.concat(FAN_MAKERS))
			};
		}
	}
];

function cap(s) {
	return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// ---------------------------------------------------------------------------
// Words for the record
// ---------------------------------------------------------------------------

const ERA = (y) =>
	y < 1940 ? 'Silent and serial era' : y < 1960 ? 'Atomic age' : y < 1977 ? 'Space race era' : y < 1990 ? 'Blockbuster era' : y < 2005 ? 'Home video and internet era' : 'Streaming era';

const CONDITION_NOTES = {
	Good: ['Stable; no action needed.', 'Clean and complete.', 'Minor surface wear only.', 'Sound, with light handling marks.'],
	Fair: ['Some fading and wear consistent with age.', 'Small losses to paint or print.', 'Loose parts bagged with the object.', 'Light staining; stable.', 'Brittle plastic; handle with care.'],
	Poor: ['Tears and losses; needs a conservation assessment.', 'Active corrosion in the battery compartment.', 'Mould staining on the back; isolate from other paper.', 'Plastic has become sticky; store apart from other objects.', 'Structurally weak; support from below when moving.']
};
const STAFF_NOTES = [
	'Check whether batteries are still inside before storage.',
	'Possible duplicate of another object in this collection; compare before display.',
	'Donor would like to be told if this goes on display.',
	'Photograph front and back before the next exhibition.',
	'Provenance relies on the donor\'s account only.',
	'Good candidate for the school holiday display.',
	'Store flat in an acid free folder.',
	'Rehouse in a padded box.',
	'Copyright holder unknown; check before publishing images.',
	'Ask the donor about the original packaging.'
];
const STORY_OPENERS = [
	(f, o) => `## Saturday matinees\n\nThe donor first saw ${f.name} at a crowded suburban cinema and came home wanting everything connected with it. This ${o} was one of the first things they bought, and it stayed on a bedroom shelf for decades.\n\nThey say it reminds them of queueing around the block with friends and arguing about the ending on the bus home.`,
	(f, o) => `## Made at the kitchen table\n\nThis ${o} was made over many weekends by a member of a Sydney fan club. With no internet to help, members swapped photocopied drawings and measured frames from paused videotapes.\n\n- Materials came from hardware shops and op shops\n- Paint was mixed by eye\n- The first version was scrapped and started again\n\nThe maker still shows it to new members as an example of what patience can do.`,
	(f, o) => `## A convention favourite\n\nFor years this ${o} sat on the club table at fan conventions, where visitors could ask questions about ${f.name}. Children were allowed to hold it, which explains some of the wear.\n\nThe club decided to give it to the museum so it would be looked after properly.`,
	(f, o) => `## Found in a garage\n\nThe donor's family found this ${o} in a box in the garage while clearing a house. Nobody remembered buying it, but a neighbour recognised it as ${f.name} memorabilia and suggested contacting the museum.\n\nThe family hopes it will bring back memories for other visitors.`,
	(f, o) => `## Swapped, not bought\n\nThe owner got this ${o} in a swap at a fan meeting, giving up two comics and a poster for it. Swapping was how most fans built their collections in Australia, where licensed goods were often hard to find.\n\nThey kept a notebook of every swap they ever made, and this one is marked with a star.`
];

// ---------------------------------------------------------------------------
// Lots: objects that arrived together from one donor
// ---------------------------------------------------------------------------

function franchiseFor(lot) {
	if (lot.favourites.length && chance(0.7)) return pick(lot.favourites);
	return weighted(FRANCHISES.map((f) => [f, f.weight]));
}

function makeLot(index) {
	const donor = pick(DONORS);
	const estate = ESTATE.test(donor);
	const entryDate = randomDate('2025-01-13', '2026-11-27');
	// Lots from the last two months are still waiting in Intake (Received).
	const accessioned = entryDate < '2026-10-01' && chance(0.85);
	const method = estate ? 'Bequest' : / Market| Trading| Comics/.test(donor) ? 'Purchase' : / Archive| Trust| Group/.test(donor) ? weighted([['Transfer', 6], ['Donation', 4]]) : weighted([['Donation', 85], ['Purchase', 15]]);
	const acquisitionDate = minDate(addDays(entryDate, int(14, 90)), '2026-11-30');
	const accYear = acquisitionDate.slice(0, 4);
	return {
		index,
		donor,
		favourites: Array.from({ length: int(0, 3) }, () => weighted(FRANCHISES.map((f) => [f, f.weight]))),
		size: weighted([[int(1, 3), 3], [int(4, 15), 5], [int(16, 40), 3], [int(41, 90), 1]]),
		entryDate,
		entryReason: accessioned ? 'Potential acquisition' : weighted([['Potential acquisition', 7], ['Enquiry', 3]]),
		accessioned,
		method,
		acquisitionDate,
		accYear,
		creditLine:
			method === 'Bequest' ? `Bequest of ${donor.replace(ESTATE, 'the late ')}, ${accYear}` : method === 'Purchase' ? `Purchased from ${donor}, ${accYear}` : method === 'Transfer' ? `Transferred from ${donor}, ${accYear}` : `Gift of ${donor}, ${accYear}`,
		note: pick(['Arrived in archive boxes.', 'Delivered by the donor in person.', 'Collected from the donor\'s home.', 'Posted in two parcels.', 'Dropped off at the front desk.', 'Brought in on an open day.'])
	};
}

// ---------------------------------------------------------------------------
// Build the objects
// ---------------------------------------------------------------------------

const titles = new Set();
const objects = [];
const accessionCounters = new Map(); // year > next acquisition number
let lotIndex = 0;

function uniqueTitle(t) {
	if (!titles.has(t)) return t;
	for (const v of ['second copy', 'third copy', 'fourth copy', 'fifth copy']) if (!titles.has(`${t}, ${v}`)) return `${t}, ${v}`;
	let n = 6;
	while (titles.has(`${t}, copy ${n}`)) n++;
	return `${t}, copy ${n}`;
}

while (objects.length < COUNT) {
	const lot = makeLot(++lotIndex);
	let acquisitionNo = null;
	if (lot.accessioned) {
		// Acquisition numbers start at 100 so they stay clear of the
		// hitchhiker sample data (2026.1 to 2026.5).
		acquisitionNo = accessionCounters.get(lot.accYear) ?? 100;
		accessionCounters.set(lot.accYear, acquisitionNo + 1);
	}
	for (let item = 1; item <= lot.size && objects.length < COUNT; item++) {
		const ref = `SF-${String(objects.length + 1).padStart(4, '0')}`;
		let built = null;
		let f = null;
		for (let tries = 0; tries < 40 && !built; tries++) {
			f = franchiseFor(lot);
			const kind = weighted(KINDS.map((k) => [k, k.weight]));
			const b = kind.make(f);
			if (!b) continue;
			// Prefer a fresh title; accept a repeat only after many tries.
			if (titles.has(b.title) && tries < 30) continue;
			built = { ...b, kindKey: kind.key };
		}
		const title = uniqueTitle(built.title);
		titles.add(title);

		const y = Math.min(Math.max(built.year, 1890), 2025);
		const approx = chance(0.35);
		const condition = weighted([['Good', 55], ['Fair', 35], ['Poor', 10]]);
		const conditionDate = minDate(addDays(lot.entryDate, int(0, 30)), TODAY);

		let location;
		if (!lot.accessioned) location = 'INTAKE';
		else location = weighted([['STORE', 62], ['EXHIB', 18], ['HALL', 10], ['FOYER', 10]]);

		let visibility = lot.accessioned ? weighted([['public', 80], ['private', 20]]) : 'private';
		let restrictedReason;
		let restrictedNote;
		if (built.restrictedCandidate && chance(0.25)) {
			visibility = 'restricted';
			restrictedReason = built.kindKey === 'autograph' ? 'Donor condition' : 'Privacy';
			restrictedNote =
				restrictedReason === 'Privacy' ? 'Shows members of the public who have not agreed to publication.' : 'Donor asked that the personal dedication not be shown online.';
		} else if (built.kindKey === 'crew' && chance(0.3)) {
			visibility = 'restricted';
			restrictedReason = 'Security';
			restrictedNote = 'High value claim not yet verified; keep off the website until assessed.';
		}

		const tags = [...new Set(['science fiction', f.tag, built.kindKey.replace('-', ' '), ...(built.fanMade ? ['fan made'] : []), ...(chance(0.3) ? [pick(['conventions', 'childhood', 'sydney', 'cinema history', 'merchandise', 'cosplay', 'australian fandom'])] : [])])];

		const obj = {
			title,
			description: built.desc,
			objectType: built.type,
			materials: built.materials,
			tags,
			maker: built.maker,
			dateMade: approx ? `about ${y}` : String(y),
			yearFrom: approx ? y - int(1, 3) : y,
			yearTo: approx ? Math.min(y + int(1, 3), 2026) : y,
			dimensions: built.dims,
			creditLine: lot.accessioned ? lot.creditLine : null,
			inscription: built.inscription ?? null,
			notes: chance(0.18) ? pick(STAFF_NOTES) : null,
			condition: { label: condition, note: pick(CONDITION_NOTES[condition]), date: conditionDate },
			location: { code: location },
			collection: { name: COLLECTION },
			visibility,
			customFields: {
				text1: ERA(y),
				text2: built.fanMade ? built.maker : null,
				date1: lot.accessioned && location !== 'STORE' ? randomDate(minDate(addDays(lot.acquisitionDate, 7), TODAY), TODAY) : null
			},
			entry: {
				date: lot.entryDate,
				reason: lot.entryReason,
				source: lot.donor,
				note: `${lot.note} Sci-Fi sample data (${ref}).`
			}
		};
		if (visibility === 'restricted') {
			obj.restrictedReason = restrictedReason;
			obj.restrictedNote = restrictedNote;
		}
		if (lot.accessioned) {
			obj.accessionNumber = `${lot.accYear}.${acquisitionNo}.${item}`;
			obj.acquisition = {
				method: lot.method,
				source: lot.donor,
				date: lot.acquisitionDate,
				note: lot.method === 'Purchase' ? `Bought as part of a lot of ${lot.size}.` : `Part of a group of ${lot.size} from the same source.`,
				titleTransferred: true
			};
		}
		if (built.dims && chance(0.12)) obj.dimensions.note = pick(['Measured in its packaging.', 'Largest dimensions, including the stand.', 'Folded size.', 'Approximate; object is irregular.']);

		// Stories on about 1 in 12 objects
		if (chance(0.08)) {
			const label = built.title.split(',')[0].toLowerCase();
			obj.stories = [
				{
					title: pick(['How it came to the museum', 'A fan\'s memory', 'The maker\'s story', 'Why it was kept', 'From the donor']),
					storyteller: chance(0.6) ? lot.donor.replace(ESTATE, 'family of the late ') : pick(STORYTELLERS_EXTRA),
					sourceNote: pick(['Recorded at the time of donation.', 'From an email to the museum.', 'Told to a volunteer during an open day.', null]),
					markdown: pick(STORY_OPENERS)(f, label),
					visibility: visibility === 'public' ? 'public' : 'private',
					sortOrder: 1
				}
			];
		}

		// Valuations on about 1 in 4 accessioned objects (AUD, staff only)
		if (lot.accessioned && chance(0.25)) {
			const base = built.kindKey === 'studio-model' || built.kindKey === 'crew' ? int(400, 6000) : built.kindKey === 'poster' ? int(150, 2500) : int(10, 600);
			const valuedOn = minDate(addDays(lot.acquisitionDate, int(0, 120)), TODAY);
			obj.valuations = [{ amount: base, currency: 'AUD', valuedOn, type: 'insurance', valuer: pick(VALUERS), notes: pick(['Desktop valuation from photographs.', 'Inspected in person.', 'Based on recent auction results for similar items.', null]) }];
			if (chance(0.3))
				obj.valuations.push({ amount: round(base * (0.5 + rand() * 0.4), 5), currency: 'AUD', valuedOn, type: 'market', valuer: obj.valuations[0].valuer, notes: 'Estimated sale price at auction.' });
		}

		objects.push(obj);
	}
}

const doc = {
	format: 'collection-mgr-lite.objects',
	version: 1,
	exportedAt: `${TODAY}T00:00:00.000Z`,
	collection: COLLECTION,
	customFieldLabels: { text1: 'Fandom era', text2: 'Made by (fan)', date1: 'Last exhibited' },
	count: objects.length,
	objects
};

writeFileSync(OUT, `${JSON.stringify(doc, null, '\t')}\n`);

const accessioned = objects.filter((o) => o.accessionNumber).length;
console.log(`Wrote ${objects.length} objects (${accessioned} accessioned, ${objects.length - accessioned} received) in ${lotIndex} arrivals to ${OUT}`);
