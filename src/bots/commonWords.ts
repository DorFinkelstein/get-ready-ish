// Words bots play in Connect The Words: the kind people come up with under pressure, more of them for
// letters that many words end with (d, e, g, k, l, n, r, s, t, y).
const COMMON = `
able about above accept across act actor add adult after again age agree air airport alarm album alien alive all almost alone along already also always amazing angel anger angle angry animal ankle answer ant any apple area arm army around arrive art ask asleep attack aunt autumn awake away awful
baby back bacon bad bag bake ball balloon banana band bank bar barn basket bat bath beach bean bear beard beat bed bee beer before begin bell belt best better big bike bill bird birthday bite black blanket blind blood blue board boat body bone book boot boring boss bottle bottom bowl box boy brain bread break breakfast bridge bright bring broken brother brown brush bucket bug build burger bus busy butter button buy
cable cake call camel camera camp can candle candy car card care carpet carrot carry castle cat catch cave ceiling chair chalk change cheap cheese chef cherry chess chicken child chocolate church circle city class clean clever climb clock close cloud clown coach coat coffee coin cold color comb come computer cook cookie cool corn corner couch cough count country cousin cow crab crazy cream crown cry cup curtain
dad daily damage dance danger dangerous dark date daughter dawn day dead deaf dear death decide deep deer delicious deliver dentist depend describe desert desk dessert detail devil diamond diary dictionary die diet different difficult dig dinner dinosaur dirt dirty disco discover dish distance dive divide doctor dog doll dollar dolphin donkey donut door double doubt down dozen dragon draw drawer drawing dream dress drill drink drive driver drop drum dry duck due dull dumb during dust duty
each eagle ear early earn earring earth earthquake ease easily east easter easy eat echo edge education effort egg eight eighteen eighty either elbow electric elephant elevator eleven elf else email empty end endless enemy energy engine engineer enjoy enormous enough enter entire entrance envelope envy equal erase eraser error escape even evening event ever every everyone everything evil exact exam example excellent except exchange excited exciting excuse exercise exit expect expensive expert explain explode explore extra extreme eye eyebrow eyes
face fact factory fail fair fairy fake fall family famous fan far farm farmer fast fat father fear feather feed feel feet fence festival fever few field fight film find finger finish fire first fish five fix flag flat floor flour flower fly fog follow food foot football forest forget fork forty found four fox free freeze french fresh fridge friend frog front fruit full fun funny furniture future
galaxy game garage garbage garden garlic gas gate gather gentle german get ghost giant gift ginger giraffe girl give glad glass glasses glove glue goal goat gold golf good goodbye goose gorilla gossip grab grandma grape grass gravity gray great greedy green greet grey grill grind grocery ground group grow guard guess guest guide guilty guitar gum gun guy gym
habit hair half hall ham hammer hand handle hang happen happy harbor hard hat hate have head health healthy hear heart heat heavy height helicopter hello helmet help hen her here hero hide high hill hip history hit hobby hockey hold hole holiday home homework honest honey hope horn horse hospital hot hotel hour house how hug huge human hungry hunt hurry hurt husband
ice icon idea idiot igloo ill image imagine important impossible inch indoor ink insect inside interesting internet invite iron island itch item
jacket jail jam jar jazz jeans jelly jet jewel job join joke juice jump jungle junk just
kangaroo karate keep kettle key keyboard kick kid kidney kill kilo kind king kiss kit kitchen kite kitten knee knife knight knit knock knot know knowledge koala
label lady lake lamb lamp land language laptop large last late laugh laundry law lawyer lazy lead leaf learn leather leave left leg lemon lemonade less lesson letter lettuce level library lid lie life lift light lightning like lime line lion lip lips list listen little live liver lizard loan lobster local lock long look lost lot loud love low luck lucky lunch lung
machine mad magic magnet mail make man many map march mark market marry mask match math mattress may maybe meal mean meat medicine meet melon melt member memory mention menu mess message metal middle midnight milk million mind minute mirror miss mistake mix model mom money monkey month mood moon more morning mother motor mountain mouse mouth move movie much mud muffin mug muscle museum mushroom music mustard my mystery
nail name nap napkin narrow nasty nature naughty near neat neck necklace need needle neighbor nephew nervous nest net never new news newspaper next nice nickname night nightmare nine nineteen no nobody noise noisy none noodle normal north nose note notebook nothing notice november now number nurse nut
oak object ocean octopus odd off offer office often oil old olive on once one onion online only open opera opposite orange order ordinary other our out oven over owl own owner
pack page pain paint pair pajamas palace pale pan pancake panda panic pants paper parents park parrot party pass pasta path patient pay peace peach peanut pear pen pencil penguin people pepper perfect person phone photo piano pick picnic picture pie pig pillow pilot pink pirate pizza place plan plane planet plant plastic plate play please plug pocket poem point police pond pool poor popcorn porridge post pot potato power present pretty price prince princess printer prison prize problem promise proud pull pumpkin puppy purple push puzzle pyramid
quality quarter queen question quick quiet quit quite quiz
rabbit raccoon race radio rain rainbow raise rat raw razor reach read ready real really reason receipt recipe record red refuse regret relax remember remote rent repair repeat reply rescue rest restaurant result return reward rhyme rhythm rib ribbon rice rich ride right ring river road roast robot rock rocket roll roof room rooster root rope rose rotten rough round row royal rubber rude rug rule run runner rush rusty
sad safe sail salad salt same sand sandwich sauce sausage save saw say scared school science scissors scream screen sea season seat second secret see seed sell send serious seven shadow shake shampoo shape share shark sharp sheep sheet shelf shell ship shirt shoe shop short shoulder shout show shower shy sick side sign silent silly silver simple sing single sink sister sit six size skate skin skirt skull sky sleep slice slide slow small smart smell smile smoke snack snail snake sneeze snow soap soccer sock sofa soft son song soon sorry soup sour south space spider spoon sport spring square squirrel stairs stamp star start station steak steal step stomach stone stop storm story strange street strong student stupid sugar summer sun surprise sweater sweet swim swing sword
table tail take talent talk tall tank tape taste taxi tea teach teacher team tear teddy teeth telephone television tell temperature ten tennis tent terrible test text thank that theater then thermometer thick thief thin thing think third thirsty thirteen thirty this thousand three throat throne through throw thumb thunder ticket tickle tide tie tiger tight time tiny tip tired tissue toast today toe together toilet tomato tomorrow tongue tonight too tooth toothbrush top torch touch tough tourist towel tower town toy tractor traffic train trap trash travel treasure tree triangle trick trip trouble trousers truck true trumpet trust truth try tub tunnel turkey turn turtle twelve twenty twin two type typical tyre
ugly umbrella uncle under understand underwear unhappy uniform universe university until up upset upstairs useful useless usual
vacation vacuum valley value vampire van vanilla vase vegetable very vest video village vinegar violet violin visit vitamin voice volcano volume vote
wait wake walk wall wallet want war warm wash waste watch water wave way weak wear weather wedding weed week weekend weight weird welcome well west wet whale what wheel when where whisper white who why wide wife wild win wind window wine wing winner winter wise wish witch with wolf woman wonder wood wool word work world worm worry worst wrap wrist write wrong
xylophone
yacht yard yawn year yeast yell yellow yes yesterday yet yoga yogurt yolk you young your yours yourself youth yummy
zebra zero zigzag zipper zombie zone zoo
`.trim().split(/\s+/);

/** For showing off: long, or just not what you'd expect. */
const FANCY = `
abominable accordion acknowledgement alligator anniversary apocalypse architecture archaeologist avalanche
bamboozle bewilderment bibliography boulevard broccoli bureaucracy
camouflage cantankerous catastrophe cauliflower chandelier chrysanthemum constellation
daffodil dandelion debauchery declaration decongestant deliberately dilapidated disappointment discombobulated dragonfly dungeon
eavesdropping eccentric eclipse effervescent elaborate embarrassment encyclopedia enthusiastically entrepreneur ergonomic espresso eucalyptus evaporation exaggeration extraordinary extraterrestrial
fabulous flabbergasted flamboyant fluorescent
gargoyle generosity gibberish gobbledygook gondola grasshopper guacamole gymnastics
hallucination handkerchief harmonica hieroglyphics hippopotamus hullabaloo hypochondriac
iguana imagination inconceivable infrastructure
jamboree kaleidoscope karaoke kerfuffle kleptomaniac knucklehead
labyrinth lasagna lighthouse loophole luxurious
magnificent marshmallow melancholy metamorphosis mischievous
narcissist neanderthal necromancer negotiation nevertheless nincompoop nostalgia notwithstanding
obnoxious onomatopoeia orangutan outrageous
pandemonium parallelogram peculiar perpendicular phenomenon platypus
questionnaire quicksand
ragamuffin ravenous refrigerator rendezvous responsibility rhinoceros rhubarb ridiculous rutabaga
sarcophagus shenanigans skedaddle skyscraper smorgasbord spaghetti spectacular sunflower synchronize
tambourine tarantula temperamental thunderstorm toboggan trampoline tremendous turbulence turquoise typewriter
ubiquitous unbelievable unnecessary
ventriloquist veterinarian vocabulary
whippersnapper wilderness
yearning yodeling
zealous zucchini
`.trim().split(/\s+/);

const byLetter = (words: string[]) => {
  const map = new Map<string, string[]>();
  for (const w of words) {
    const list = map.get(w[0]);
    if (list) list.push(w);
    else map.set(w[0], [w]);
  }
  return map;
};
export const COMMON_WORDS = byLetter([...new Set(COMMON)]);
export const FANCY_WORDS = byLetter([...new Set(FANCY)]);
