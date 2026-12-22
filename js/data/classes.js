// The five heroes, their moves (with forks), the element branches and the body nodes. Plain data + words for the screens.
// Move ranks 1-5. Rank 2 and rank 4 ask for a fork: pick 'a' or 'b'. Moves on rmb/q/r cost skill points; the signature (f) ranks up by beating new bosses.
export const STATS = {
  might: { name: 'Might', text: 'Basic attacks hit harder (+2.5% each)' },
  finesse: { name: 'Finesse', text: 'Faster attacks (+1%) and more critical hits (+0.5%)' },
  grit: { name: 'Grit', text: 'More life (+7) and armor (+1%)' },
  focus: { name: 'Focus', text: 'Moves and elements hit harder (+2.5%), more mana (+2)' },
  nerve: { name: 'Nerve', text: 'When surrounded or badly hurt: +1.5% damage and less harm taken (+0.6%)' },
};
const mv = (id, name, icon, mana, cd, text, forks) => ({ id, name, icon, mana, cd, text, forks });
const fk = (an, at, bn, bt) => ({ a: { name: an, text: at }, b: { name: bn, text: bt } });
export const CLASSES = {
  knight: { name: 'Knight', color: '#3f78e0', weapon: 'sword', offhand: 'shield', stats: { might: 6, finesse: 4, grit: 7, focus: 4, nerve: 5 }, life: 120, mana: 90,
    blurb: 'Sword and shield. Rushes in, holds the line, fills the hall with flying blades.', role: 'Tough, up close',
    moves: {
      rmb: mv('rush', 'Shield Rush', 'rush', 24, 0.4, 'Charge behind your shield. Shoves everything aside and stuns it.', { 2: fk('Wall Breaker', 'Monsters you slam into a wall take a second heavy blow.', 'Long Charge', 'Rush twice as far and leave a trail of stunned monsters.'), 4: fk('Shockwave', 'The rush ends in a blast that throws everything back.', 'Second Wind', 'Every monster hit takes time off the wait. Hit three and it is ready again.') }),
      q: mv('whirl', 'Whirl Cut', 'whirl', 28, 0.4, 'One huge spinning cut all round you.', { 2: fk('Undertow', 'Drags monsters in before the blade lands.', 'Flying Edge', 'The cut flies outward as a ring of steel.'), 4: fk('Twice Round', 'The blade goes round again.', 'Reaper', 'Every kill gives back mana and a little life.') }),
      r: mv('guard', 'Iron Guard', 'guard', 35, 3, 'Raise the shield for 2.5 seconds: nothing gets through, and shots fly back.', { 2: fk('Thorns', 'Whoever strikes the shield takes the blow back threefold.', 'Marching Wall', 'Walk at full speed behind the shield and push monsters along.'), 4: fk('Release', 'When the guard ends, all it blocked bursts out around you.', 'Unshaken', 'Coming out of the guard, you hit 50% harder for 5 seconds.') }),
      f: mv('bladerain', 'Blade Rain', 'bladerain', 0, 40, 'Three conjured swords fly out in a ring and bounce off walls for 4 seconds.', { 2: fk('Crowded Sky', 'Five swords instead of three.', 'Lasting Steel', 'The swords fly for 7 seconds.'), 4: fk('Spinning Blades', 'The swords spin flat and cut a wider path.', 'Homeward', 'At the end every sword flies back through the crowd to you.') }) } },
  barbarian: { name: 'Barbarian', color: '#d0472f', weapon: 'greataxe', offhand: null, stats: { might: 9, finesse: 4, grit: 6, focus: 2, nerve: 5 }, life: 130, mana: 90,
    blurb: 'A great axe and a bad temper. Leaps in, spins, and heals by hurting.', role: 'Wild, up close',
    moves: {
      rmb: mv('leap', 'Leap', 'leap', 24, 0.4, 'Jump to where you aim and land like a boulder.', { 2: fk('Crater', 'A much bigger landing.', 'Skull Bounce', 'Landing on a monster bounces you: leap again at once, once, for free.'), 4: fk('Aftershock', 'The ground heaves a second time.', 'Death From Above', 'Wounded monsters under your feet die outright.') }),
      q: mv('storm', 'Red Storm', 'storm', 36, 0.6, 'Spin with the axe out for 2 seconds. You can still walk.', { 2: fk('Pull of the Storm', 'Drags monsters towards you while you spin.', 'Feeding Storm', 'Every kill makes the spin last longer.'), 4: fk('Loose Axes', 'Throws small axes while you spin.', 'Unstoppable', 'Nothing hurts you much while you spin (60% less).') }),
      r: mv('rage', 'Blood Rage', 'rage', 45, 8, 'For 7 seconds: faster, harder, and every hit heals you a little.', { 2: fk('Deep Thirst', 'Heals twice as much.', 'Red Mist', 'Kills add a second to the rage.'), 4: fk('Bellow', 'Starts with a roar that stuns everything near.', 'Last Stand', 'Once in every rage, a deadly blow leaves you standing.') }),
      f: mv('quake', 'Earthbreaker', 'quake', 0, 42, 'Split the floor: a line of bursting rock runs out in front of you.', { 2: fk('Three Cracks', 'Three lines instead of one.', 'Ring of Rock', 'The rock bursts in a growing ring round you.'), 4: fk('Molten Core', 'The cracks stay hot and burn.', 'Upheaval', 'Everything hit is thrown high and lands hard.') }) } },
  battlemage: { name: 'Battlemage', color: '#9a5cf0', weapon: 'staff', offhand: null, stats: { might: 3, finesse: 4, grit: 4, focus: 10, nerve: 4 }, life: 90, mana: 90,
    blurb: 'Runes, blasts and blinking out of trouble. Hits whole rooms, breaks if caught.', role: 'Blasts from afar',
    moves: {
      rmb: mv('orb', 'Rune Orb', 'orb', 18, 0.3, 'Throw an orb that bursts among the crowd.', { 2: fk('Splitting Orb', 'The burst throws out four small orbs.', 'Heavy Orb', 'A slow, huge orb that hits everything it rolls through.'), 4: fk('Gravity', 'The burst drags monsters together.', 'Light Runes', 'Costs half as much.') }),
      q: mv('nova', 'Runic Nova', 'nova', 32, 0.5, 'A ring of force bursts from you and freezes monsters where they stand.', { 2: fk('Deep Cold', 'They stay frozen twice as long.', 'Echo', 'A second ring follows the first.'), 4: fk('Shatter', 'Frozen monsters that die burst into shards.', 'Rune Shell', 'You take half harm for 2.5 seconds after.') }),
      r: mv('blink', 'Blink', 'blink', 26, 0.3, 'Vanish and step out where you aim. Leaves a blast behind.', { 2: fk('Two Steps', 'A second blink straight after costs nothing.', 'Blast Step', 'A blast where you arrive as well.'), 4: fk('Afterimage', 'A copy of you stays and draws the monsters.', 'Clear Mind', 'The next move after a blink is free.') }),
      f: mv('starfall', 'Starfall', 'starfall', 0, 45, 'Burning rock rains down where you aim for 4 seconds.', { 2: fk('Wider Sky', 'Falls over a much bigger patch.', 'Follow Me', 'The storm follows your aim.'), 4: fk('Comet', 'Ends with one gigantic rock.', 'Scorched Floor', 'Every rock leaves burning ground.') }) } },
  pathfinder: { name: 'Pathfinder', color: '#4fa85a', weapon: 'bow', offhand: null, stats: { might: 5, finesse: 9, grit: 4, focus: 4, nerve: 4 }, life: 95, mana: 90,
    blurb: 'Bow, traps and quick feet. Never where the monsters thought.', role: 'Quick, from afar',
    moves: {
      rmb: mv('split', 'Split Shot', 'split', 18, 0.3, 'A fan of five arrows.', { 2: fk('Piercing Points', 'The arrows fly through everything.', 'Full Quiver', 'Nine arrows.'), 4: fk('Ricochet', 'Arrows bounce off walls.', 'Point Blank', 'Up close the arrows throw monsters back and hit twice as hard.') }),
      q: mv('snare', 'Bramble Snare', 'snare', 28, 0.5, 'Throw a trap. Brambles burst out, hold monsters and cut them.', { 2: fk('Two Traps', 'Throw two at once.', 'Thicket', 'A much bigger patch.'), 4: fk('Barbs', 'Held monsters take 40% more from everything.', 'Powder Charge', 'The trap ends in an explosion.') }),
      r: mv('vault', 'Vault', 'vault', 20, 0.3, 'Leap away from your aim and shoot as you fly.', { 2: fk('Triple Loose', 'Shoot three volleys in the air.', 'Shadow Step', 'Monsters lose you for 2 seconds; your next shot always crits.'), 4: fk('Twin Vault', 'A second vault straight after costs nothing.', 'Caltrops', 'Leaves spikes where you stood that hold monsters.') }),
      f: mv('arrowstorm', 'Arrow Storm', 'arrowstorm', 0, 40, 'Loose arrows at everything near you for 4 seconds while you run.', { 2: fk('Storm Eye', 'Twice as many arrows.', 'Long Storm', 'Lasts 7 seconds.'), 4: fk('Splinters', 'Every arrow bursts.', 'Wind Runner', 'You run much faster and pass through monsters.') }) } },
  gravecaller: { name: 'Gravecaller', color: '#4fd0b0', weapon: 'scythe', offhand: null, stats: { might: 4, finesse: 3, grit: 5, focus: 9, nerve: 5 }, life: 100, mana: 90,
    blurb: 'A scythe and a small army. The dead fight for whoever asks nicely.', role: 'Commands the dead',
    moves: {
      rmb: mv('raise', 'Raise Dead', 'raise', 26, 0.4, 'Pull a skeleton out of the ground to fight for you. Up to 3. Every fifth kill raises one for free.', { 2: fk('Bigger Grave', 'Up to 6 skeletons.', 'Bone Giant', 'One giant instead, with heavy blows.'), 4: fk('Grave Archers', 'Every second one is an archer (or two archers beside the giant).', 'Restless', 'Your dead burst when they fall.') }),
      q: mv('burst', 'Corpse Burst', 'burst', 18, 0.3, 'Fallen monsters near your aim blow up.', { 2: fk('Chain Burst', 'Monsters killed by it blow up too.', 'Soul Harvest', 'Every corpse heals you and gives mana.'), 4: fk('Bone Shrapnel', 'The blasts throw bone splinters far out.', 'Grave Chill', 'The blasts slow everything to a crawl.') }),
      r: mv('spears', 'Bone Wall', 'spears', 36, 2.5, 'A ring of bone spikes erupts round you: wounds and holds monsters off.', { 2: fk('Bone Path', 'The spikes run out in a long line instead.', 'Second Ring', 'A wider ring follows.'), 4: fk('Marrow', 'Monsters on the spikes feed you life.', 'Graveyard', 'A skeleton climbs out where each big monster is hit.') }),
      f: mv('gravetide', 'Grave Tide', 'gravetide', 0, 44, 'A wave of spirits sweeps out and tears through everything.', { 2: fk('Undertow', 'The wave comes back to you.', 'Wailing', 'Whatever survives cowers in fear.'), 4: fk('Dread Host', 'Every monster it kills rises for you for 12 seconds.', 'Black Tide', 'Three waves, one after another.') }) } },
};
export const CLASS_IDS = Object.keys(CLASSES);
export const MOVE_KEYS = ['rmb', 'q', 'r', 'f'];
/** What each rank past the first gives, in words (ranks 3 and 5 are plain strength). */
export const RANK_TEXT = { 1: 'Learn the move', 2: 'Pick one of two', 3: 'Hits 30% harder', 4: 'Pick one of two', 5: 'Hits 40% harder, costs less mana' };
export const moveMul = (rank) => [0, 1, 1.12, 1.45, 1.6, 2.15][rank] || 1;

// Elements: every hero may learn any of them, any weapon carries them. All you have learned work at once.
export const ELEMENTS = {
  fire: { name: 'Fire', color: '#ff8a2a', ranks: ['Hits set monsters burning.', 'Burns 50% hotter.', 'Burning monsters that die burst into flame.', 'Burns hotter still, and spreads by touch.', 'Your dash leaves a line of fire.'] },
  frost: { name: 'Frost', color: '#7fd4ff', ranks: ['Hits slow monsters.', 'Slows more, for longer.', 'Hits can freeze solid.', 'Frozen monsters take 35% more.', 'Your dash freezes what you pass.'] },
  storm: { name: 'Storm', color: '#ffe05a', ranks: ['Hits can jump to another monster.', 'Jumps to two.', 'Lightning stuns for a moment.', 'Jumps to four and hits harder.', 'Your dash calls down lightning.'] },
  venom: { name: 'Venom', color: '#9be04a', ranks: ['Hits poison. Poison piles up.', 'Piles up twice as high.', 'Poison leaps to others when its victim dies.', 'Poisoned monsters hit 25% softer.', 'Your dash leaves a poison cloud.'] },
};
export const ELEMENT_IDS = Object.keys(ELEMENTS);
export const BODY = {
  dash2: { name: 'Second Dash', max: 1, text: ['Hold two dashes.'] },
  empowered: { name: 'Empowered', max: 3, text: ['Every 6 swings that hit, your next move hits 40% harder.', '80% harder.', '120% harder.'] },
  reach: { name: 'Long Arms', max: 3, text: ['Basic attacks reach 10% further.', '20% further.', '30% further.'] },
  leech: { name: 'Bloodletting', max: 3, text: ['Kills heal 1% of your life.', '2% of your life.', '3% of your life.'] },
  well: { name: 'Deep Well', max: 3, text: ['Swings that hit give 1.5 mana.', '3 mana.', '4.5 mana.'] },
  heavy: { name: 'Heavy Hands', max: 3, text: ['Hits shove monsters further and stagger them more.', 'Even further.', 'Shoved monsters hurt whatever they hit.'] },
  swift: { name: 'Swift Feet', max: 3, text: ['Run 4% faster.', '8% faster.', '12% faster.'] },
  hide: { name: 'Thick Hide', max: 3, text: ['Take 5% less harm.', '10% less.', '15% less.'] },
};
export const LEVEL_CAP = 999; // no real end: the way down and the loot go on for ever, so the hero does too
export const STAT_POINTS_PER_LEVEL = 2, SKILL_POINTS_PER_LEVEL = 1;
