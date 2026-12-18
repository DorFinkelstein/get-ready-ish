// Taboo Trap cards: the secret word, then its three banned words.
// Banned words should be ones a clue giver is likely to reach for, but together they must fit several
// things, because the guessers see them: "hot, winter, dinner" is fine, "cheese, slice, Italy" gives it away.
// Use the plain form of every word ("slice", not "slices"); tabooMatch.ts handles the endings.
const CARDS = `
airport: travel wait bag
alarm: morning loud hate
astronaut: job dream white
babysitter: kids evening money
bakery: morning smell shop
balloon: party color kids
banana: fruit sweet breakfast
barbecue: summer garden friend
beach: summer hot water
bicycle: ride street helmet
birthday: party year gift
bridge: road water long
butterfly: spring garden small
cactus: plant hot green
camera: phone look hold
candle: light dinner smell
carrot: garden healthy long
cheese: yellow eat smell
chocolate: sweet brown eat
cinema: dark friend sit
circus: fun animal family
clown: funny kids party
coffee: morning cup hot
cookie: sweet kids kitchen
cow: farm animal big
cucumber: green long fresh
dentist: chair pain hate
desert: hot empty africa
detective: movie hat smart
diamond: expensive small gift
doctor: sick job white
dragon: big green story
elephant: big zoo africa
elevator: people small wait
fireworks: loud summer color
football: team watch run
fridge: kitchen big white
frog: green small water
ghost: night house scary
giraffe: animal africa leaf
goldfish: small water kids
grandma: old family kind
guitar: music play wood
haircut: month chair short
hamburger: fast lunch america
hammock: summer garden nap
homework: school evening hate
honey: sweet tea yellow
hospital: building bed wait
island: small water holiday
jacket: cold black outside
jellyfish: sea pain soft
kangaroo: animal jump leg
karaoke: fun night bad
keyboard: touch black office
kiss: love movie face
ladder: tall metal fall
laundry: weekend hate house
lemon: yellow drink fresh
library: quiet building study
lighthouse: tall sea night
lipstick: red woman bag
magician: stage hand kids
mermaid: water hair story
mirror: bathroom wall glass
moon: night big white
mosquito: small summer hate
museum: building old quiet
necklace: gift gold woman
ninja: black quiet night
octopus: sea smart soft
onion: kitchen smell white
pancake: breakfast round sweet
parachute: sky scary open
passport: travel photo pocket
penguin: bird cold black
perfume: gift bottle expensive
picnic: food outside summer
pillow: soft bed sleep
pirate: movie hat bad
pizza: round hot box
popcorn: movie snack salt
queen: woman old hat
rainbow: sky pretty after
robot: metal machine future
rocket: sky fast big
sandwich: lunch eat fast
sauna: hot room friend
scarecrow: field hat old
selfie: friend holiday face
shower: morning water hot
snail: garden small wet
snowman: winter outside kids
sofa: room soft nap
soup: hot winter dinner
spider: small house scary
suitcase: travel heavy clothes
sunburn: summer skin holiday
sunglasses: summer face black
tattoo: skin pain black
taxi: car pay street
teacher: job kids talk
tennis: ball sport hit
thunder: loud night sky
toilet: house white clean
toothbrush: morning bathroom clean
traffic: car morning hate
treasure: old find money
turtle: animal green old
umbrella: open wet carry
unicorn: white magic girl
vampire: night scary movie
volcano: hot big danger
wedding: party dress cake
whale: big water animal
wine: drink dinner bottle
wizard: old movie hat
yoga: class quiet body
zebra: animal africa run
zombie: movie slow night
`;

export interface Card {
  word: string;
  banned: string[];
}

export const DECK: Card[] = CARDS.trim().split("\n").map((line) => {
  const [word, rest] = line.split(": ");
  return { word, banned: rest.trim().split(" ") };
});
