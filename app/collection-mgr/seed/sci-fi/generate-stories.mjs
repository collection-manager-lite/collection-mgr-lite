#!/usr/bin/env node
// Builds sci-fi-stories.json: about 250 invented stories for objects in the
// Sci-Fi sample (sci-fi-objects.json), in the stories JSON format (version 1)
// read by Objects > Import > Import stories.
//
// Stories name their objects by accession number, because object numbers are
// only given out when sci-fi-objects.json is imported. So only Accessioned
// objects get stories here. Import sci-fi-objects.json first.
//
// The output is the same every time (seeded random numbers).
//
//   node seed/sci-fi/generate-stories.mjs                  writes seed/sci-fi/sci-fi-stories.json
//   node seed/sci-fi/generate-stories.mjs --count 20 --out /tmp/stories-20.json
//
// Every story is invented for testing: the people, clubs, cinemas and events
// are made up. Films and series are only the subject of the memories; no text
// is taken from any of them.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = args.indexOf(name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const COUNT = Number(opt('--count', 250));
const IN = opt('--in', join(here, 'sci-fi-objects.json'));
const OUT = opt('--out', join(here, 'sci-fi-stories.json'));
const SEED = Number(opt('--seed', 1968)); // the year of 2001: A Space Odyssey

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
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------
// Things the stories mention (all invented)
// ---------------------------------------------------------------------------

const NAMES = {
	'star wars': 'Star Wars', 'star trek': 'Star Trek', metropolis: 'Metropolis', 'doctor who': 'Doctor Who', dune: 'Dune', 'back to the future': 'Back to the Future',
	alien: 'Alien', 'blade runner': 'Blade Runner', 'the matrix': 'The Matrix', 'battlestar galactica': 'Battlestar Galactica', thunderbirds: 'Thunderbirds', 'lost in space': 'Lost in Space',
	'2001 a space odyssey': '2001: A Space Odyssey', et: 'E.T.', 'close encounters': 'Close Encounters of the Third Kind', 'forbidden planet': 'Forbidden Planet', 'mad max': 'Mad Max',
	interstellar: 'Interstellar', 'the day the earth stood still': 'The Day the Earth Stood Still', 'blakes 7': "Blake's 7", 'war of the worlds': 'The War of the Worlds',
	'planet of the apes': 'Planet of the Apes', terminator: 'The Terminator', 'space 1999': 'Space: 1999', tron: 'Tron', barbarella: 'Barbarella', 'red dwarf': 'Red Dwarf',
	'babylon 5': 'Babylon 5', 'flash gordon': 'Flash Gordon', firefly: 'Firefly', farscape: 'Farscape', 'the expanse': 'The Expanse'
};
const TV = new Set(['star trek', 'doctor who', 'battlestar galactica', 'thunderbirds', 'lost in space', 'blakes 7', 'space 1999', 'red dwarf', 'babylon 5', 'firefly', 'farscape', 'the expanse']);

const SUBURBS = ['Parramatta', 'Marrickville', 'Penrith', 'Hurstville', 'Blacktown', 'Newtown', 'Liverpool', 'Chatswood', 'Bankstown', 'Cronulla', 'Wollongong', 'Gosford', 'Katoomba', 'Newcastle', 'Ryde', 'Campbelltown', 'Manly', 'Ashfield', 'Hornsby', 'Fairfield'];
const CINEMAS = ['the Regent', 'the Plaza', 'the Lyceum', 'the Starlight Drive-in', 'the Odeon', 'the Mayfair', 'the Civic', 'the Kings Cross Capitol', 'the Majestic', 'the Roxy'];
const FIRST = ['Maureen', 'Gary', 'Linh', 'Stavros', 'Joyce', 'Raj', 'Bev', 'Trevor', 'Anh', 'Colin', 'Fatima', 'Brendan', 'Noriko', 'Wendy', 'Paolo', 'Deidre', 'Hemi', 'Sunita', 'Kev', 'Agnieszka', 'Ross', 'Nadia', 'Errol', 'Yuki'];
const RELATIVES = ['my older brother', 'my younger sister', 'my dad', 'my mum', 'my uncle', 'my aunt', 'my cousin', 'my grandmother', 'my best friend from school', 'the boy next door'];
const SHOPS = ['a newsagent in {s}', 'a toy shop in {s} that closed years ago', 'a market stall at {s}', 'a second hand bookshop in {s}', 'the department store in the city', 'a milk bar in {s}', 'a garage sale in {s}', 'an op shop in {s}'];
const CONS = ['the first big convention at the Town Hall', 'a winter convention in Canberra', 'a convention in a Parramatta hotel ballroom', 'a fan weekend at a university college', 'a long weekend convention in Melbourne', 'a small convention in a church hall', 'the club Christmas party'];
const SOURCES = ['Recorded on a visit to the donor at home.', 'From a letter that came with the object.', 'Written by the donor for the museum.', 'From an email to the museum.', 'Told to a volunteer at a collection open day.', 'Recorded for the oral history project.', 'From notes made at the time of donation.', 'From a phone conversation with the donor.', 'Shared at a members’ evening.', 'From a handwritten note found inside.'];
const EXTRA_TELLERS = ['the donor’s son', 'the donor’s niece', 'a former cinema usher', 'a founding club member', 'the donor’s neighbour', 'a museum volunteer', 'the club’s first president', 'a former shop assistant', 'the donor’s partner', 'the maker'];

const fill = (s, x) => s.replace('{s}', x);
const suburb = () => pick(SUBURBS);
const shop = () => fill(pick(SHOPS), suburb());
const person = () => pick(FIRST);
const decadeOf = (y) => `${Math.floor(y / 10) * 10}s`;

// ---------------------------------------------------------------------------
// Story templates. Each takes the object facts and returns a title and Markdown.
// ---------------------------------------------------------------------------
// x: { name, label, year, decade, donor, maker, condition, tv, kind, years }

const watched = (x) => (x.tv ? pick(['on a black and white television in the lounge room', 'on the family television after tea', 'on a rented television in a holiday flat', 'on the old set in the rumpus room', 'on a portable TV with a bent aerial']) : `at ${pick(CINEMAS)} in ${suburb()}`);

const BY_KIND = {
	poster: [
		(x) => ({
			title: 'Rescued from the cinema bin',
			md: `## Rescued from the cinema bin\n\nWhen ${x.name} finished its run at ${pick(CINEMAS)}, the manager told staff to throw the posters out. ${cap(person())}, who sold tickets on weekends, rolled this ${x.label} up instead and carried it home on the train.\n\n${pick(['It spent years behind a wardrobe door, which is why the colours are still strong.', 'It was pinned to a bedroom wall with drawing pins, and the holes are still in the corners.', 'It was kept in a cardboard tube under the house until a flood scare in the 1990s.'])}\n\n"Nobody thought these were worth anything," the donor remembers. "They were just paper."`
		}),
		(x) => ({
			title: 'The poster on the bedroom wall',
			md: `## The poster on the bedroom wall\n\nFor most of ${x.decade}, this ${x.label} hung above the donor's bed. ${pick(['They asked for it as a birthday present', 'They swapped a week of pocket money for it', 'It was a prize from a radio station competition'])}, and it was the first thing they saw every morning.\n\nWhen they moved out of home it went with them, and then to every share house after that. ${pick(['It was taken down only once, to repaint the room.', 'One housemate tried to cover it with a band poster and was voted down.', 'The tape marks on the back show every move.'])}`
		})
	],
	lobby: [
		(x) => ({
			title: 'From the foyer display',
			md: `## From the foyer display\n\nLobby cards like this one were set out in glass cases in cinema foyers so people queueing could see what was showing next. This card was in the case at ${pick(CINEMAS)} in ${suburb()}.\n\n${cap(person())}, a projectionist there, kept the set when ${x.name} came off. ${pick(['Two cards from the set are missing; one was given to a girlfriend and never returned.', 'The set stayed in the projection box for twenty years.', 'He wrote the screening dates in pencil on the back.'])}`
		})
	],
	script: [
		(x) => ({
			title: 'Pages that went round the club',
			md: `## Pages that went round the club\n\nThis ${x.label} was passed from member to member at club meetings, each reader adding notes in the margin. ${pick(['Some notes are thoughtful; some are just arguments about spelling.', 'One reader drew small rockets beside the parts they liked.', 'Three different coloured pens can be seen, one for each reading.'])}\n\nThe club once planned to read it aloud as a radio play. ${pick(['They recorded one scene before the tape recorder broke.', 'Rehearsals stopped when two members both wanted the lead.', 'The cassette of that night has not been found.'])}`
		})
	],
	figure: [
		(x) => ({
			title: 'The one that got away from the dog',
			md: `## The one that got away from the dog\n\nThis ${x.label} survived a childhood that many of its friends did not. ${pick(['The family dog chewed two others in the set, but this one was always kept on a high shelf.', 'It went everywhere in a school bag for a whole year.', 'It was buried in the sandpit for a week during a game and found again by accident.'])}\n\nThe donor bought it from ${shop()} in ${x.year}. "I remember counting out the coins on the counter," they say. "I was short by ten cents and the shop owner let it go."`
		}),
		(x) => ({
			title: 'Still in the box',
			md: `## Still in the box\n\nThe donor's ${pick(['grandmother', 'uncle', 'godfather', 'aunt'])} bought two of this ${x.label}: one to play with and one to keep. The one for playing with was lost long ago. This is the one that was kept.\n\n${pick(['It was stored in a linen cupboard, wrapped in a pillowcase.', 'It sat on top of a wardrobe for almost thirty years.', 'It was kept in a suitcase with old school reports.'])} The donor says opening the box now would feel like breaking a promise.`
		})
	],
	'vehicle toy': [
		(x) => ({
			title: 'Flown around the backyard',
			md: `## Flown around the backyard\n\nThis ${x.label} was "flown" around the backyard of a house in ${suburb()} for years, usually with sound effects. ${pick(['The scuffs on the underside come from a lot of crash landings on the concrete path.', 'A wing was glued back on after a battle with a cousin.', 'Its batteries ran out decades ago, but the switch still clicks.'])}\n\n${cap(pick(RELATIVES))} gave it to the donor ${pick(['for Christmas', 'after a long stay in hospital', 'as a reward for finishing swimming lessons'])} in ${x.year}.`
		})
	],
	'studio model': [
		(x) => ({
			title: 'Built to be filmed',
			md: `## Built to be filmed\n\nThis ${x.label} was made by a fan film group in ${suburb()} who wanted a model that would look right close up. ${pick(['They worked from still photographs and a lot of guesswork.', 'Parts came from model kits, plumbing fittings and a broken hair dryer.', 'Every panel line was scored by hand with a sewing needle.'])}\n\nThe group filmed it against a painted bedsheet with a borrowed Super 8 camera. ${pick(['The film itself has been lost.', 'The finished film ran for four minutes and was shown at a convention.', 'They never finished the film, but the model was too good to throw away.'])}`
		})
	],
	prop: [
		(x) => ({
			title: 'Made for a costume contest',
			md: `## Made for a costume contest\n\nThis ${x.label} was made to go with a costume for ${pick(CONS)}. The maker had ${pick(['three weeks', 'one long weekend', 'two months of evenings'])} to finish it.\n\n- The body started as ${pick(['a length of drainpipe', 'a torch from the hardware shop', 'carved balsa wood', 'a plastic shampoo bottle'])}\n- Details were added with ${pick(['bottle caps and washers', 'parts from a broken radio', 'buttons from the sewing tin'])}\n- It was painted on the kitchen floor on newspaper\n\n${pick(['It won second place.', 'It did not win anything, but it was photographed more than the winner.', 'The judges asked to hold it.'])}`
		})
	],
	costume: [
		(x) => ({
			title: 'Worn to every convention',
			md: `## Worn to every convention\n\nThe donor wore this ${x.label} to conventions for ${int(4, 15)} years. ${pick(['It was taken in twice and let out once.', 'It travelled in a garment bag on the back seat of a Holden.', 'It was repaired in hotel rooms more times than anyone can count.'])}\n\n"People would stop me in the corridor to ask how I made it," they say. "The honest answer was: badly at first, then better each year."`
		}),
		(x) => ({
			title: 'Sewn by a grandmother',
			md: `## Sewn by a grandmother\n\nThe donor's grandmother made this ${x.label} on her treadle sewing machine, working from a picture in a magazine. She had never seen ${x.name}, and did not think much of it when she finally did.\n\n${pick(['She refused to use a pattern.', 'She used fabric left over from a set of curtains.', 'Her name tape is still sewn inside the collar.'])} It was worn ${pick(['to a school book week parade', 'to a fancy dress party at the bowling club', 'to a cinema opening night'])} in ${x.year}.`
		})
	],
	cards: [
		(x) => ({
			title: 'Traded in the playground',
			md: `## Traded in the playground\n\nCards like these were the currency of the school playground in ${x.decade}. The donor built this set ${pick(['over one long summer', 'one packet at a time from the milk bar', 'by trading doubles every lunchtime'])}.\n\n${pick(['One card took a whole term to get, and cost three others and a lolly.', 'A teacher once confiscated them for a week.', 'The rubber band that held them together is still here, though it has gone hard.'])}`
		})
	],
	comic: [
		(x) => ({
			title: 'Read under the covers',
			md: `## Read under the covers\n\nThis ${x.label} was read many times by torchlight after lights out. ${pick(['The spine is soft from being folded back.', 'The cover price was written over by a shop in pencil.', 'A crossword from the newspaper is tucked inside.'])}\n\nThe donor bought it at ${shop()}, where new comics arrived on Thursdays. "You had to be there after school or they were gone," they say.`
		})
	],
	book: [
		(x) => ({
			title: 'Borrowed and never returned',
			md: `## Borrowed and never returned\n\nThe donor admits this ${x.label} was borrowed from ${pick(['a school friend', 'a cousin', 'the boy at the next desk', 'a flatmate'])} in ${x.year} and somehow never went back. ${pick(['They have tried to find the owner to apologise.', 'The owner’s name is still written inside the front cover.', 'The bookmark is still at page 112, where the owner stopped.'])}\n\nIt was read on ${pick(['the train to work', 'a long bus trip to Queensland', 'night shifts at a petrol station'])}, and the donor says it is the reason they started reading science fiction at all.`
		})
	],
	fanzine: [
		(x) => ({
			title: 'Printed in a garage',
			md: `## Printed in a garage\n\nThis ${x.label} was typed, cut and stapled by a handful of club members in a garage in ${suburb()}. ${pick(['It was printed on a spirit duplicator borrowed from a church office.', 'Copies were run off at a workplace after hours, which was not strictly allowed.', 'The pages were collated by walking around a ping pong table.'])}\n\n${pick(['About 60 copies were made.', 'Most copies were posted to members in other states.', 'The editor still has the typewriter.'])} The letters page is the best part, says the donor: "Everyone arguing, very politely."`
		})
	],
	programme: [
		(x) => ({
			title: 'Signed by the whole committee',
			md: `## Signed by the whole committee\n\nThis ${x.label} comes from ${pick(CONS)}. The donor was a volunteer at the registration desk and asked the organising committee to sign it on the last night.\n\n${pick(['The schedule inside is marked with the talks they actually got to see, which was not many.', 'A coffee ring on the back marks the registration desk.', 'There are notes about which room had the broken projector.'])}`
		})
	],
	photo: [
		(x) => ({
			title: 'The day the club met the cast',
			md: `## The day the club met the cast\n\nThis ${x.label} was taken when a guest connected with ${x.name} visited ${pick(CONS)}. ${pick(['The club had saved for months to pay for the visit.', 'Nobody quite believed it would happen until the guest walked in.', 'The photographer was a member’s dad with a new camera.'])}\n\nThe people in the photograph are club members of the day. Several still meet for lunch once a month.`
		})
	],
	autograph: [
		(x) => ({
			title: 'Queueing for a signature',
			md: `## Queueing for a signature\n\nThe donor queued for ${int(2, 5)} hours at a shopping centre signing in ${suburb()} to get this ${x.label}. ${pick(['They brought sandwiches and a folding stool.', 'It rained for most of the wait.', 'They missed a school exam to be there, and do not regret it.'])}\n\n"It took about ten seconds when I got to the front," they say. "I could not think of a single thing to say."`
		})
	],
	concept: [
		(x) => ({
			title: 'Drawn on a lunch break',
			md: `## Drawn on a lunch break\n\nThis ${x.label} was drawn by ${pick(['a draughtsman at an engineering firm', 'an art student', 'a sign writer', 'a high school art teacher'])} who loved ${x.name}. Most of it was done in lunch breaks over ${pick(['a month', 'one winter', 'about a year'])}.\n\n${pick(['The artist never showed it to anyone outside the club.', 'It was entered in a convention art show and sold for five dollars, then bought back.', 'Pencil guidelines can still be seen under the ink.'])}`
		})
	],
	record: [
		(x) => ({
			title: 'Played until it wore out',
			md: `## Played until it wore out\n\nThe donor played this ${x.label} ${pick(['every afternoon after school', 'every Saturday morning', 'on long car trips, on a portable player'])} until the family begged for something else. ${pick(['The sleeve has a sibling’s name scribbled out and the donor’s written over it.', 'There is a skip in one track that the donor can still hum.', 'It came free with a breakfast cereal offer.'])}\n\nThey kept it even after they no longer had anything to play it on.`
		})
	],
	lunchbox: [
		(x) => ({
			title: 'Six years of school lunches',
			md: `## Six years of school lunches\n\nThis ${x.label} carried the donor's lunch through most of primary school in ${suburb()}. ${pick(['The dent on the lid came from a fall off the bike rack.', 'It always smelled faintly of vegemite sandwiches.', 'The matching drink bottle was lost on an excursion to the zoo.'])}\n\n"It made me very popular for about a week," the donor remembers, "and then everyone got one."`
		})
	],
	mug: [
		(x) => ({
			title: 'The office mug',
			md: `## The office mug\n\nThis ${x.label} sat on the donor's desk at work for ${int(8, 25)} years. Colleagues knew not to use it. ${pick(['It survived three office moves and one renovation.', 'The handle was glued back on after a fall in the tearoom.', 'It was the only thing they took home on their last day.'])}`
		})
	],
	badge: [
		(x) => ({
			title: 'Pinned to a denim jacket',
			md: `## Pinned to a denim jacket\n\nThis ${x.label} was one of dozens pinned to the donor's denim jacket in ${x.decade}. ${pick(['Most of the others were lost in a move.', 'The jacket itself was finally thrown out, but the badges were saved in a biscuit tin.', 'It came from a vending machine at a cinema.'])}\n\nThe pin still works, though the donor would not risk wearing it now.`
		})
	],
	ticket: [
		(x) => ({
			title: 'Opening night',
			md: `## Opening night\n\nThis ${x.label} is from the first screening of ${x.name} that the donor saw, ${watched(x)}. ${pick(['They went with a group of friends who all kept their stubs.', 'It was a first date; they married four years later.', 'They had to sit in the front row and their neck hurt for days.'])}\n\nThe ticket was kept in a wallet until the wallet fell apart, then in a jewellery box.`
		})
	],
	blueprint: [
		(x) => ({
			title: 'Plans spread across the dining table',
			md: `## Plans spread across the dining table\n\nThis ${x.label} was spread across the donor's dining table so often that the family ate in the kitchen. ${pick(['A model maker used it to scratch build a ship that is now lost.', 'It is marked with measurements converted to metric by hand.', 'Corners are held with old sticky tape from a dozen unrollings.'])}`
		})
	],
	game: [
		(x) => ({
			title: 'Rainy day game',
			md: `## Rainy day game\n\nThis ${x.label} came out on rainy school holidays at a beach house near ${pick(['Ulladulla', 'Forster', 'Kiama', 'Port Macquarie', 'Byron Bay'])}. ${pick(['The family rules were written on the inside of the lid.', 'Several playing pieces are buttons that stand in for the lost originals.', 'Games often ended with an argument and the board being folded up mid turn.'])}\n\nThe donor's ${pick(['brother', 'sister', 'cousin'])} still insists they won the last game.`
		})
	],
	food: [
		(x) => ({
			title: 'Saved from the recycling',
			md: `## Saved from the recycling\n\nThis ${x.label} should have been thrown away the day it was emptied. The donor's ${pick(['mother', 'father', 'grandfather'])} washed it and put it in the cupboard because the picture on the side "was too nice to waste".\n\n${pick(['It was later used to store buttons.', 'It held pencils on a desk for years.', 'It was forgotten at the back of a pantry until the house was sold.'])} Very few of these survive, which is why the museum accepted it.`
		})
	],
	crew: [
		(x) => ({
			title: 'A story nobody can check',
			md: `## A story nobody can check\n\nThe donor was told that this ${x.label} came from someone who worked on ${x.name}. ${pick(['It was bought at a charity auction with no paperwork.', 'It came through a friend of a friend who has since died.', 'The seller said a relative had worked in the costume department.'])}\n\nThe museum has not been able to confirm the story, and records it here as the donor told it. If you know more, the museum would like to hear from you.`
		})
	],
	shirt: [
		(x) => ({
			title: 'Worn until it was see-through',
			md: `## Worn until it was see-through\n\nThe donor wore this ${x.label} ${pick(['to every club meeting', 'to the beach every summer', 'as pyjamas for years'])} until it was almost see-through. ${pick(['The print has cracked from hundreds of washes.', 'There is a small hole near the hem from a barbecue spark.', 'Their partner threatened to throw it out more than once.'])}\n\nThey kept it "because it was there for all the good times".`
		})
	]
};

const GENERIC = [
	(x) => ({
		title: `Why ${x.name} mattered`,
		md: `## Why ${x.name} mattered\n\nThe donor first saw ${x.name} ${watched(x)}. ${pick(['They were nine and did not sleep properly for a week.', 'They went back three more times in the same month.', 'They talked about nothing else at school for a term.'])}\n\n${pick(['Collecting things connected with it became a lifelong hobby.', 'It is the reason they later studied engineering.', 'It started a friendship that is still going fifty years later.'])} This ${x.label} was one of the first pieces in that collection.`
	}),
	(x) => ({
		title: 'A gift between friends',
		md: `## A gift between friends\n\n${cap(person())} gave this ${x.label} to the donor ${pick(['when they moved interstate', 'on the night of their 21st birthday', 'to say thank you for help with a house move', 'when they both left the same job'])}. The two had met at a ${x.name} club meeting in ${suburb()}.\n\n${pick(['They still talk on the phone every Sunday.', 'Sadly the friend has since died, and the donor wanted the object kept somewhere it would be cared for.', 'The friend was delighted to hear it was coming to the museum.'])}`
	}),
	(x) => ({
		title: 'Found at a garage sale',
		md: `## Found at a garage sale\n\nThe donor found this ${x.label} in a box marked "50c each" at a garage sale in ${suburb()}. ${pick(['The seller seemed pleased to see it go.', 'The seller’s children were not pleased to see it go.', 'They paid a dollar and were told to keep the change.'])}\n\n"I knew straight away what it was," the donor says. "I tried very hard not to look excited."`
	}),
	(x) => ({
		title: 'Moving house',
		md: `## Moving house\n\nThis ${x.label} has moved house with the donor ${int(5, 14)} times, ${pick(['always packed in the same shoebox', 'always carried on their lap rather than in the truck', 'always the last thing unpacked and put on display'])}.\n\nWhen they downsized to a smaller flat, there was no longer room for the whole collection. "I wanted it to go somewhere people would still see it," they say.`
	}),
	(x) => ({
		title: 'Shared between siblings',
		md: `## Shared between siblings\n\nThis ${x.label} officially belonged to ${pick(['three brothers', 'two sisters', 'a brother and a sister', 'four cousins who lived in the same street'])}, which led to arguments about whose turn it was. ${pick(['A roster was written up and stuck to the fridge.', 'Their mother kept it on top of the fridge as a peace treaty.', 'It was finally settled by a coin toss in 1989.'])}\n\nThe family agreed together to give it to the museum.`
	}),
	(x) => ({
		title: 'A memory of the club',
		md: `## A memory of the club\n\nFor the ${x.name} fans who met in a ${pick(['scout hall', 'library meeting room', 'church hall', 'bowling club function room'])} in ${suburb()}, this ${x.label} was a familiar sight. ${pick(['It was raffled at the end of one year, and the winner gave it back to the club.', 'It sat on the snacks table at every meeting.', 'It was used as the prize in the annual trivia night.'])}\n\nWhen the club wound up, the remaining members chose the museum as its new home.`
	}),
	(x) => ({
		title: 'Saved from a skip',
		md: `## Saved from a skip\n\n${cap(person())} spotted this ${x.label} sticking out of a skip bin outside a house being cleared in ${suburb()}. ${pick(['They knocked on the door to ask, and the family said take it.', 'It was raining, and the box around it had already gone soft.', 'They went back the next day for the rest of the box, but the skip had been emptied.'])}\n\nThe museum is still trying to learn who owned it first.`
	}),
	(x) => ({
		title: 'What the donor wants you to know',
		md: `## What the donor wants you to know\n\n"This ${x.label} is not rare or valuable," the donor wrote to the museum. "But it was the most important thing I owned when I was ${int(7, 14)}."\n\n${pick(['They hope a child visiting the museum will feel the same way.', 'They would like it shown next to things ordinary fans made and kept.', 'They asked that it be shown with its wear, not cleaned up.'])}`
	}),
	(x) => ({
		title: `Fans of ${x.name} in ${x.decade}`,
		md: `## Fans of ${x.name} in ${x.decade}\n\nIn ${x.decade}, finding anything to do with ${x.name} in Australia took effort. ${pick(['Most fans relied on overseas pen friends to post things over.', 'Shops rarely stocked more than one or two items.', 'News travelled by newsletter and word of mouth.'])}\n\nThis ${x.label} was ${pick(['ordered by mail from a catalogue and took months to arrive', 'brought back from a holiday overseas in a suitcase', 'the only one the donor ever saw in a shop'])}.`
	}),
	(x) => ({
		title: 'Kept for the grandchildren',
		md: `## Kept for the grandchildren\n\nThe donor kept this ${x.label} for years hoping to pass it on to the grandchildren. ${pick(['The grandchildren were more interested in video games.', 'The grandchildren suggested the museum instead, so everyone could see it.', 'One grandchild now visits the museum to check on it.'])}\n\n"At least I know where it is," the donor says.`
	}),
	(x) => ({
		title: 'Made by a local maker',
		md: `## Made by a local maker\n\n${x.maker ? `This ${x.label} is credited to ${x.maker}.` : `The maker of this ${x.label} is not known.`} ${pick(['Small makers like this sold mostly at markets and conventions.', 'Few records survive about how many were made.', 'The donor met the maker once at a market stall.'])}\n\n${pick(['The museum would like to hear from anyone who worked there.', 'It is a good example of how fans filled the gaps that licensed products left.', 'The quality varies from piece to piece, which shows it was done by hand.'])}`
	}),
	(x) => ({
		title: 'The night of the blackout',
		md: `## The night of the blackout\n\nThe donor remembers exactly when they got this ${x.label}: the night the power went out across ${suburb()} in ${x.year}. ${pick(['They looked at it by candlelight until they fell asleep.', 'The family sat in the dark and told stories, and this was passed around.', 'It was the only thing they could find in the dark without help.'])}`
	})
];

const RESTRICTED = [
	(x) => ({
		title: 'A difficult year',
		md: `## A difficult year\n\nThe donor received this ${x.label} during a long stay in hospital as a child. ${person()}, a nurse on the ward, brought it in after hearing them talk about ${x.name}.\n\nThe donor has asked that this story be kept off the website because it names people still living.`,
		reason: 'Privacy'
	}),
	(x) => ({
		title: 'Family story, staff only',
		md: `## Family story, staff only\n\nThe donor's family shared how this ${x.label} came to be divided between relatives after a disagreement. They are happy for staff to know the story when caring for the object, but asked that it not be published.`,
		reason: 'Donor condition'
	})
];

// ---------------------------------------------------------------------------
// Choose the objects and write the stories
// ---------------------------------------------------------------------------

const doc = JSON.parse(readFileSync(IN, 'utf8'));
const accessioned = doc.objects.filter((o) => o.accessionNumber);
// Mostly objects that have no story yet, plus some that get a second one.
const without = accessioned.filter((o) => !o.stories?.length);
const withStory = accessioned.filter((o) => o.stories?.length);
const chosen = [];
const take = (list, n) => {
	const pool = [...list];
	while (n-- > 0 && pool.length) chosen.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
};
take(withStory, Math.round(COUNT * 0.2));
take(without, COUNT - chosen.length);
chosen.sort((a, b) => a.accessionNumber.localeCompare(b.accessionNumber, 'en', { numeric: true }));

const stories = [];
let restricted = 0;
for (const o of chosen) {
	const tag = o.tags[1];
	const kind = o.tags[2];
	const year = o.yearFrom ?? 1980;
	const x = {
		name: NAMES[tag] ?? cap(tag),
		label: o.title.split(',')[0].toLowerCase(),
		year,
		decade: decadeOf(year),
		donor: o.entry.source,
		maker: o.maker,
		tv: TV.has(tag),
		kind
	};
	const taken = new Set((o.stories ?? []).map((s) => s.title.toLowerCase()));
	let made;
	const useRestricted = restricted < 8 && o.visibility !== 'restricted' && chance(0.04);
	for (let tries = 0; tries < 20; tries++) {
		const list = useRestricted ? RESTRICTED : BY_KIND[kind] && chance(0.65) ? BY_KIND[kind] : GENERIC;
		made = pick(list)(x);
		if (!taken.has(made.title.toLowerCase())) break;
	}
	const fromDonor = chance(0.6);
	const story = {
		accessionNumber: o.accessionNumber,
		objectTitle: o.title,
		title: made.title,
		storyteller: fromDonor ? o.entry.source.replace(/^the estate of /, 'family of the late ') : pick(EXTRA_TELLERS),
		sourceNote: chance(0.85) ? pick(SOURCES) : null,
		markdown: made.md
	};
	if (made.reason) {
		story.visibility = 'restricted';
		story.restrictedReason = made.reason;
		restricted++;
	} else story.visibility = o.visibility === 'public' && chance(0.85) ? 'public' : 'private';
	stories.push(story);
}

const out = {
	format: 'collection-mgr-lite.stories',
	version: 1,
	createdAt: '2026-12-05T00:00:00.000Z',
	collection: 'Sci-Fi',
	count: stories.length,
	stories
};
writeFileSync(OUT, `${JSON.stringify(out, null, '\t')}\n`);
const second = stories.filter((s) => withStory.some((o) => o.accessionNumber === s.accessionNumber)).length;
console.log(`Wrote ${stories.length} stories (${second} are a second story, ${restricted} Restricted, ${stories.filter((s) => s.visibility === 'public').length} Public) to ${OUT}`);
