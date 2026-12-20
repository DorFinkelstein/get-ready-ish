// What bots know about the Taboo Trap words. Per line: the word, clues they give for it, and other words
// that should make them think of it. The clues were written without looking at the banned words, so now
// and then a bot walks into the trap like anyone else. Clues: 40 characters at most, never the word or half of it.
const LINES = `
airport | lots of planes; you take your shoes off here; everyone is early and tired; duty free shopping; pilots work here | plane fly flight gate pilot ticket luggage runway terminal security passport takeoff landing delay customs
alarm | beep beep beep; ruins every monday; you hit snooze on it; it wakes you up; thieves are scared of it | clock wake snooze ring beep sound phone early bed thief fire burglar noise
astronaut | works very far from home; floats around all day; neil armstrong was one; goes up in a rocket; one small step for man | space moon rocket nasa float planet helmet suit star gravity orbit mars armstrong
babysitter | parents are out tonight; teenagers do this for cash; watches netflix while they sleep; please go to bed now; looks after little ones | parents child teenager watch sleep bed care young baby nanny
bakery | croissants; smells amazing inside; you buy bread there; the guy wakes up at 3 am; flour everywhere | bread croissant cake flour oven bun pastry baker dough buy roll
balloon | pop!; filled with helium; it floats away and a child cries; you blow it up; the old man in up had many | helium pop air float blow birthday inflate string clown rubber burst up
banana | monkeys love it; yellow and bendy; people slip on the peel; minions are obsessed with it; full of potassium | monkey yellow peel slip curved minion potassium split bread bunch tropical
barbecue | dad is in charge of the meat; sausages and smoke; burgers in the backyard; you need charcoal; flipping things with tongs | grill meat sausage burger charcoal smoke dad steak outside tongs fire cook ribs
beach | sand everywhere; bring a towel and sunscreen; building castles; waves and seagulls; people in bikinis | sand sea ocean wave towel sun sunscreen bikini swim castle shell holiday volleyball coast
bicycle | two wheels and no engine; you pedal; my knees remember learning this; has a bell and a chain; lance armstrong | wheel pedal chain bell bike cycle tour handlebar lane sport transport
birthday | you get older; blow out the candles; there is always a song; happens once a year; presents and cake | cake candle present older song age born celebrate happy wish surprise
bridge | the golden gate is one; it crosses a river; trolls live under it; london's is falling down; also a card game | river cross troll golden gate london over connect brooklyn architecture
butterfly | used to be a caterpillar; pretty wings; people get one tattooed; comes out of a cocoon; also a swimming style | caterpillar wing cocoon insect fly colorful pretty flower bug swim stomach
cactus | do not hug it; spiky; needs almost no water; lives in the desert; even i can't kill it | spiky desert prickly needle sharp mexico thorn succulent pot water hug
camera | say cheese; it has a lens and a flash; tourists wear it on the neck; takes pictures; canon or nikon | picture photo lens flash film cheese tourist selfie shoot zoom video canon nikon snap
candle | you blow it out; made of wax; useful when the power is out; on every birthday cake; romantic little flame | wax flame fire wick birthday blow romantic scented burn match power
carrot | bugs bunny; orange and crunchy; good for your eyes; the snowman's nose; rabbits eat it | orange rabbit bunny vegetable eyes crunchy nose snowman horse stick root
cheese | mice love it; has holes in it; cheddar; goes on pizza; swiss or french, very smelly | mouse milk cheddar hole swiss pizza gouda mozzarella fondue dairy slice france sandwich
chocolate | willy wonka; valentine's day; made from cocoa; belgium is famous for it; melts in your pocket | cocoa candy wonka belgium swiss bar valentine easter egg milk melt cake dessert
cinema | popcorn and huge screen; phones off please; you watch films there; tickets are expensive now; the previews take forever | film screen popcorn ticket watch theater hollywood seat imax trailer show
circus | acrobats and a big tent; run away and join it; lions used to be there; a man on a unicycle; trapeze | tent acrobat clown lion trapeze juggle show ring elephant tightrope unicycle
clown | red nose; huge shoes; some people are terrified of it; pennywise; works in the circus | nose shoe circus pennywise scary makeup wig juggle joke ronald balloon joker
coffee | wakes me up; starbucks; espresso or latte; don't talk to me before it; full of caffeine | caffeine starbucks espresso latte bean drink cappuccino tired mug milk energy awake barista
cookie | the monster on sesame street; with chocolate chips; santa eats one; websites always ask about it; dunk it in milk | chocolate chip monster santa milk bake dough oreo biscuit website girl jar
cow | moo; we get milk from it; black and white spots; eats grass all day; holy in india | moo milk grass beef farm steak spots india cattle bull udder cheese field
cucumber | people put it on their eyes; mostly water; turns into a pickle; goes in a salad; cats are scared of it | pickle salad eyes spa vegetable cat gin water sandwich crunchy
dentist | open wide; drills in your mouth; tells you to floss; nobody likes going there; the sound of the drill | teeth tooth drill mouth floss cavity brush doctor fear braces filling clean
desert | camels live there; sand and nothing else; the sahara; you could see a mirage; las vegas is in one | sand camel sahara dry cactus sun oasis mirage egypt dune thirsty vegas
detective | sherlock holmes; solves crimes; looks for clues; magnifying glass and a long coat; batman is one, technically | sherlock holmes crime clue mystery solve police murder magnifying investigate pikachu watson spy
diamond | a girl's best friend; hardest thing on earth; on an engagement ring; very shiny stone; rihanna sings about it | ring jewel stone shiny engagement hard rihanna gem carat card marry sparkle
doctor | an apple a day keeps one away; wears a stethoscope; terrible handwriting; works at the hospital; house is a famous one | hospital stethoscope medicine nurse patient health apple surgeon sick who house prescription
dragon | breathes fire; daenerys has three; knights fight it; guards a pile of gold; toothless is one | fire breathe knight wing castle game thrones toothless gold mythical fly chinese khaleesi shrek
elephant | never forgets; has a trunk; dumbo; scared of mice; the one in the room nobody mentions | trunk dumbo tusk ivory gray ears memory mouse huge room largest babar
elevator | awkward silence in there; press the button; goes up and down; terrible music; faster than the stairs | button up down floor stairs music stuck lift awkward building door
fireworks | new year's eve; dogs hate them; boom in the sky; fourth of july; everyone goes oooh and aaah | new year boom explode sky dog july sparkle rocket bang celebration katy perry night
football | eleven players; messi; the world cup; goal!!!; people scream at the tv | goal messi ronaldo player kick ball stadium world cup soccer pitch referee sport touchdown super bowl
fridge | keeps your milk cold; magnets on the door; i open it and stare; the light goes off, supposedly; leftovers live there | cold food milk magnet door leftovers freezer cool light eat ice appliance
frog | ribbit; kiss it and get a prince; kermit; used to be a tadpole; french people eat the legs | ribbit kermit prince jump kiss tadpole pond france croak princess toad leg hop
ghost | boo!; you need a sheet with two holes; casper; who you gonna call; lives in an old mansion | boo casper haunt dead sheet spirit halloween busters invisible pac man mansion white
giraffe | very long neck; eats from the top of trees; spots and tiny horns; tallest one at the zoo; sore throat would be awful | neck tall spots zoo tree long horn safari tongue
goldfish | lives in a bowl; three second memory; you win one at the fair; orange pet; sadly, it got flushed | bowl pet memory aquarium orange swim tank nemo flush fair cracker
grandma | always thinks you're hungry; knits sweaters; pinches your cheek; mother of my mother; red riding hood visits her | knit cookie mother granny nana riding hood wolf sweater love cheek wrinkle parent
guitar | six strings; hendrix; every guy at a campfire; wonderwall; acoustic or electric | string rock hendrix band acoustic electric campfire instrument strum chord wonderwall solo
haircut | snip snip; the barber does it; bangs are always a mistake; britney in 2007; just a little off the top | barber scissors salon snip trim bangs style hairdresser bald shave head
hamburger | mcdonald's; patty in a bun; with fries please; royale with cheese; whopper | mcdonalds bun patty fries beef cheese whopper king meat ketchup grill big mac
hammock | hangs between two trees; hard to get out of; sailors slept in it; swinging and reading; lazy afternoon thing | swing tree hang relax lie sleep sailor rope net lazy tropical
homework | the dog ate it; teachers give it; i did it on the bus; math problems on sunday night; finish it before playing | dog teacher math student class study write due copy kid assignment
honey | bees make it; winnie the pooh; sticky and golden; i shrunk the kids; what wives call husbands | bee pooh bear sticky hive jar golden sugar darling nectar
hospital | doctors and nurses; grey's anatomy; ambulances go there; people are born there; visiting hours | doctor nurse ambulance sick surgery emergency patient greys anatomy baby operation er health
island | hawaii; robinson crusoe; lost was filmed on one; surrounded by ocean; one palm tree and a castaway | hawaii ocean palm crusoe beach castaway treasure surrounded cuba ibiza tropical survivor sea
jacket | you wear it in autumn; leather ones look cool; has a zipper; take one, it's chilly; denim or bomber | wear zipper leather coat sleeve warm denim winter clothes button jeans
jellyfish | it stings; spongebob catches them; no brain and no bones; see-through and wobbly; people say to pee on it | sting spongebob ocean tentacle transparent swim float pee wobbly
kangaroo | australia; keeps the baby in a pocket; boxing; skippy; hops everywhere | australia pouch hop baby box skippy joey tail outback
karaoke | singing badly with friends; japanese invention; microphone and lyrics; someone always picks queen; you need a drink first | sing microphone japan song bar lyrics drunk music stage voice
keyboard | qwerty; crumbs live in it; has a space bar; you type on it; cats love sitting on it | type qwerty computer key letter space laptop mouse piano button finger enter
kiss | mwah; on new year's at midnight; under the mistletoe; a rock band with face paint; french one uses tongue | lips mistletoe romantic french smooch mouth band valentine cheek couple frog wedding
ladder | bad luck to walk under it; firefighters use it; has rungs; climb it to the roof; snakes and... | climb rung firefighter roof snake step up luck paint high
laundry | whites and colors; one sock is always missing; folding is the worst part; spin cycle; smells like detergent | wash sock machine detergent clothes fold dry iron dirty spin basket clean
lemon | very sour; when life gives you one; goes with tequila and salt; squeeze it; also a bad car | sour yellow citrus juice squeeze tequila lime ade tea vitamin fruit
library | shhhh; borrow books for free; hermione lives there; late fees; rows and rows of shelves | book read shh borrow quiet shelf novel student card hermione silence
lighthouse | warns the ships; on a cliff by the ocean; very lonely job; spinning beam; white and red stripes | ship beam coast boat tower ocean warn keeper cliff sailor rock
lipstick | makeup for your mouth; on the collar, busted; mac and chanel make it; goes on before a date; kiss mark | makeup kiss mouth cosmetic chanel collar wear pink paint beauty
magician | pulls a rabbit out of a hat; abracadabra; saws a lady in half; pick a card, any card; houdini | rabbit trick card abracadabra houdini wand illusion disappear show copperfield magic
mermaid | ariel; half fish; sings to sailors; on the starbucks logo; seashell bra | ariel fish tail disney sea ocean swim siren starbucks shell half prince
mirror | who is the fairest of them all; seven years of bad luck; you see yourself; vampires can't use it; left is right in it | reflection luck break fairest snow look yourself vampire image face queen
moon | neil armstrong; werewolves need it; made of cheese, they say; comes out after sunset; pink floyd has a dark side | armstrong space werewolf cheese star full astronaut landing tide orbit crater sun
mosquito | zzzzz next to your ear; drinks your blood; itchy bump; malaria; worst thing about camping | bite blood itch buzz insect bug fly malaria repellent net bump annoying
museum | the louvre; please don't touch; school trips go there; dinosaur bones; ben stiller was a guard there | art louvre painting history dinosaur exhibit statue gallery mona lisa tour ancient
necklace | jewelry; pearls; goes around your throat; rose drops it in titanic; has a tiny annoying clasp | jewelry neck pearl chain wear titanic pendant diamond silver around
ninja | silent assassin from japan; throwing stars; the turtles; you won't see one coming; sneaky guy with a sword | japan turtle sword star stealth assassin sneaky mask naruto warrior fight samurai
octopus | eight arms; squirts ink; has three hearts; squidward, sort of; grilled in greece | eight tentacle arm ink squid ocean sucker paul legs
onion | makes me cry; shrek says he's like one; has layers; terrible breath after it; fried rings | cry layer shrek ring tears chop cut breath soup vegetable burger peel
pancake | flip it; maple syrup; stack of them on sunday; crepes are the thin version; flip it in the air | flip syrup maple stack batter crepe flour american blueberry egg
parachute | please open please open; jumping out of a plane; skydivers really need it; backpack you pull a string on; slows your fall | jump plane skydive fall pull string cord backpack land soldier fly
passport | terrible picture of you; border control wants it; stamps inside; you need it abroad; i always check if i still have it | border stamp country airport abroad id visa identity document customs nationality foreign
penguin | happy feet; wearing a tuxedo; waddles; antarctica; the dad keeps the egg warm | tuxedo antarctica waddle ice happy feet fly pingu madagascar snow batman egg swim south
perfume | chanel no 5; spray a little on your neck; weird commercials; aunts use too much; smells nice | spray smell chanel scent fragrance cologne france neck dior nice
picnic | blanket on the grass; sandwiches and ants; yogi bear steals the basket; in the park on sunday; eating on the ground | blanket basket park grass ant sandwich yogi outdoors eat lunch
pillow | flip to the cold side; teenage girls fight with it; under your head; full of feathers; tooth fairy checks under it | head feather fight cushion dream fairy bedroom cold night sleep
pirate | arrr; jack sparrow; parrot on the shoulder; eye patch and hook; walk the plank | arr ship parrot sparrow treasure eye patch hook caribbean plank captain sea jack illegal rum
pizza | italian; pineapple on it, yes or no; pepperoni; the ninja turtles love it; delivered in 30 minutes | italy pepperoni pineapple cheese slice delivery dough tomato mozzarella margherita turtle oven dominos
popcorn | explodes in the microwave; you eat it at the cinema; stuck in your teeth; salty or caramel; kernels | cinema film kernel microwave butter pop caramel corn bucket explode
queen | freddie mercury; god save her; cleopatra; wears a crown; strongest chess piece | crown king elizabeth england freddie mercury chess royal throne cleopatra palace bee bohemian
rainbow | pot of gold at the end; seven colors; so many colors up there; leprechauns; dorothy sings about it | color gold leprechaun rain sun unicorn pride seven bow dorothy weather red orange
robot | beep boop; r2d2; wall-e; will take our jobs; i am not one, click the box | beep r2d2 walle terminator artificial machine android ai captcha mechanical roomba
rocket | 3 2 1 liftoff; elon musk builds them; goes to space; nasa; houston, we have a problem | space nasa launch moon musk astronaut countdown fuel planet science spaceship houston
sandwich | two pieces of bread; subway; peanut butter and jelly; ross got angry about his; cut it diagonally | bread subway peanut butter jelly ham cheese ross toast slice club blt tuna
sauna | finland; sweating on purpose; naked strangers on wood; a tiny wooden box; afterwards you jump in the snow | finland sweat naked wood steam spa towel relax heat temperature
scarecrow | wizard of oz; made of straw; frightens birds; stands with arms out all day; wants a brain | straw bird oz brain farm corn batman dorothy crops
selfie | duck face; arm out, smile; instagram; taken with a stick; people fall off cliffs for one | photo phone instagram stick picture camera duck pose yourself kardashian smile
shower | singing in there; psycho; best ideas happen here; takes less time than a bath; someone flushed and now it's cold | wash bathroom soap shampoo sing wet clean psycho naked bath hair
snail | carries its house; very slow; leaves slime; escargot; gary from spongebob | slow shell slime escargot gary france house slug turbo spiral
snowman | olaf; carrot for a nose; three big balls; melts in spring; do you wanna build one | olaf frozen carrot melt ball cold hat nose december build
sofa | the family sits here; coins fall between the cushions; netflix happens here; friends had an orange one; also called a couch | couch sit cushion tv living netflix furniture seat pillow friends ikea lie
soup | campbell's; eat it with a spoon; for when you're sick; no slurping; chicken noodle | spoon bowl chicken noodle tomato sick campbell slurp liquid warm broth fork
spider | eight legs; peter parker; makes a web; lives in my bathroom; someone please get a cup and paper | web legs peter parker eight bite man insect charlotte tarantula arachnid crawl bathroom
suitcase | sit on it to close it; has wheels now; goes on the belt at the airport; always 1 kg too much; packing the night before | pack airport luggage wheel bag trip vacation vegas flight hotel belt
sunburn | red like a lobster; forgot the cream; aloe vera; british people in spain; peels after a few days | red lobster cream beach peel aloe hot sunscreen hurt tan
sunglasses | ray-ban; celebrities hide behind them; cool guy accessory; i sat on mine; the men in black wear them | rayban cool eyes wear shade beach celebrity matrix bright lens dark
tattoo | permanent ink; mom in a heart; you regret it later; needles; sailors had anchors | ink needle permanent arm regret sailor drawing body anchor mike tyson
taxi | yellow in new york; follow that one!; the meter is running; robert de niro drove one; uber killed it | cab yellow york drive driver uber meter ride airport fare niro
teacher | gives you homework; has eyes in the back of the head; an apple on the desk; stands at the board; walter white was one | school homework class student apple board professor grade learn chalk math explain lesson
tennis | wimbledon; federer; rackets; 15 love; serena williams | racket wimbledon federer nadal serena williams net court serve love match djokovic
thunder | comes after the lightning; dogs hide under the bed; thor makes it; boom; imagine dragons sang about it | lightning storm thor rain boom zeus weather noise cloud acdc scared
toilet | number one or number two; leave the seat down; people scroll on their phone there; flush; plumber fixes it | flush seat paper poop pee bathroom plumber sit wc throne bowl restroom
toothbrush | twice a day for two minutes; oral b; colgate goes on it; i always forget to pack it; don't share this one | colgate dentist mouth brush twice bristle electric minutes mint teeth
traffic | stuck on the highway; honk honk; why i'm late; los angeles is famous for it; red light, green light | jam highway stuck honk light road late slow rush hour vehicle drive
treasure | x marks the spot; buried on an island; pirates look for it; chest full of coins; indiana jones | pirate chest map buried x island coin dig jones hidden rich jewel
turtle | lives to 100; hides in its shell; donatello and michelangelo; beat the rabbit; slow and steady | shell slow ninja leonardo donatello michelangelo hare rabbit race crush reptile raphael swim
umbrella | rihanna; mary poppins; opening it inside is bad luck; you forget it on the bus; for rainy days | rain rihanna poppins dry weather london luck cocktail wind
unicorn | a horse with a horn; poops rainbows, apparently; doesn't exist, sorry; on every little kid's t-shirt; sparkly and pink | horn horse rainbow fairy myth sparkle fantasy pony pink exist starbucks
vampire | dracula; hates garlic; twilight; sucks blood; burns in the sun | dracula blood garlic twilight bat fangs bite coffin edward transylvania sun count stake
volcano | lava; pompeii; it erupts; vesuvius; don't live next to one | lava erupt pompeii mountain vesuvius hawaii ash magma explode iceland etna
wedding | i do; the bride is late; throw the bouquet; my uncle dances at it; four of them and a funeral | bride groom marry ring church bouquet love honeymoon vows invitation couple dance
whale | moby dick; blue one is the largest; free willy; sings under the ocean; swallowed pinocchio | moby dick ocean blue willy fish pinocchio sea mammal huge orca jonah swim
wine | made from grapes; red or white; france and italy fight about it; swirl it and pretend; jesus made some | grape red france alcohol glass cork italy drunk sommelier merlot cheese vineyard jesus
wizard | gandalf; you're one, harry; has a wand and a beard; merlin; lives in oz behind a curtain | harry potter gandalf wand merlin magic spell hogwarts beard dumbledore oz robe
yoga | downward dog; namaste; stretching on a mat; tight pants; breathe in, breathe out | stretch mat namaste pose breathe flexible pants relax india meditate instructor
zebra | black and white stripes; striped horse; marty from madagascar; crossing the road; lions hunt it | stripe horse madagascar crossing lion safari zoo white black referee
zombie | braaaains; the walking dead; michael jackson's thriller; plants vs them; don't let it bite you | brain dead walking bite apocalypse thriller undead virus plants infected grave
`;

export interface Known {
  word: string;
  clues: string[];
  links: string[];
}

export const KNOWN: Known[] = LINES.trim().split("\n").map((line) => {
  const [word, clues, links] = line.split(" | ");
  return { word, clues: clues.split("; "), links: links.trim().split(" ") };
});
