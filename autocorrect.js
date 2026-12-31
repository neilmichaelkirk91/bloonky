// Fixes obvious slips as they're typed. It's only a list, so it never guesses: words
// that could be right as they stand (its, were, well, ill, lets) are left alone.
// Nothing here knows about the page or the screen.

const Autocorrect = (() => {
  // Each correct word, then the slips that mean it.
  const LIST = `
the: teh hte tehe thh
and: adn nad anf
that: taht htat thta tath
this: thsi tihs htis
they: tehy thye
them: tehm
then: tehn
there: tehre
their: thier theri
these: tehse
with: wiht wtih iwth
what: waht whta hwat
when: wehn hwen
where: wehre
which: whcih wich whihc
while: whiel
who: woh
have: ahve hvae haev
had: hda
was: wsa
from: fomr frmo
you: yuo oyu
your: yoru yuor
just: jsut juts
know: knwo konw
like: liek lkie
make: amke maek
time: tiem itme
some: soem smoe
same: smae
said: siad
she: hse
his: hsi
one: oen
over: oevr
only: onyl olny
into: itno inot
about: abotu baout aobut
after: aftre atfer
again: agian agin
against: agianst aganist
always: alwasy alwyas
another: anotehr
around: aroudn arund
away: awya
back: abck bakc
because: becuase becasue becaus beacuse becouse becuse
before: befoer beofre befor
being: beign
believe: beleive belive
between: betwen bewteen
could: coudl cuold
should: shoudl shuold
would: woudl wuold
doing: doign
going: goign gonig
coming: comign comming
looking: lookign
making: makign
saying: sayign
trying: tryign
thinking: thinkign
writing: writign writting
nothing: nothign nohting
something: somethign soemthing somehting
everything: everythign everyting
anything: anythign
thing: thign
things: thigns
think: thikn htink
even: eevn
every: eveyr evrey
everyone: everyoen
first: frist fisrt
found: foudn
friend: freind frined
friends: freinds
good: godo
great: graet
hand: hadn
house: huose
little: litle littel
long: logn
more: mroe moer
much: muhc
never: nevre enver
night: nihgt nigth
people: peopel poeple pepole
place: palce
really: realy raelly
right: rihgt rigth
still: stil sitll
such: scuh
take: taek
thought: thoguht thougth
though: thuogh
through: throught thorugh thruogh
together: togehter togther
very: veyr vrey
want: watn wnat
well: wlel
went: wnet
will: wlil iwll
word: wrod
words: wrods
work: owrk wokr
world: wrold wolrd
year: yaer
years: yaers
across: accross
actually: actualy acutally
address: adress
a lot: alot
almost: alomst
already: alredy alraedy
although: altough
apparently: apparantly
appearance: appearence
argument: arguement
beautiful: beautifull beatiful beutiful
beginning: begining beggining
breathe: breateh
business: buisness bussiness
calendar: calender
ceiling: cieling
certain: certian
character: charachter charecter
children: childern
completely: completly
conscious: concious
control: controll
decision: descision
definitely: definately definatly definitly defiantely
desperate: desparate
different: diffrent differnt
disappear: dissapear disapear
disappeared: dissapeared disapeared
disappoint: dissapoint
effect: effet
embarrass: embarass
enough: enuogh enoguh
especially: especialy
exactly: exaclty
excellent: excellant
existence: existance
experience: experiance
familiar: familar
favorite: favorate
finally: finaly
foreign: foriegn
forward: foward
government: goverment
grateful: greatful
guarantee: garantee
happened: happend
happening: happenning
height: heigth
immediately: immediatly immediatley
important: importnat
independent: independant
interesting: intresting
knowledge: knowlege
language: langauge
minute: mintue
moment: momnet
morning: mornign
mother: mohter
necessary: neccessary necesary
noticeable: noticable
occasion: ocasion occassion
occurred: occured
occurring: occuring
opportunity: oppurtunity
perhaps: perhpas
piece: peice
possible: possable
probably: probaly probalby
quiet: queit
receive: recieve
received: recieved
recommend: reccomend recomend
remember: rember rememeber
responsible: responsable
rhythm: rythm
sentence: sentance
separate: seperate
separately: seperately
silence: slience
similar: similiar
sincerely: sincerly
strength: strenght
stopped: stoped
story: stroy
strange: stragne
successful: succesful
suddenly: suddently sudenly
surprise: suprise
surprised: suprised
tomorrow: tommorow tomorow tommorrow
tonight: tongiht
truly: truely
until: untill unitl
usually: usualy
voice: vocie
weird: wierd
whether: wheter
window: widnow
without: withuot wihtout
I'm: im i'm
I've: ive i've
I'll: i'll
I'd: i'd
I: i
ain't: aint
aren't: arent
can't: cant
couldn't: couldnt
could've: couldve
didn't: didnt
doesn't: doesnt
don't: dont
hadn't: hadnt
hasn't: hasnt
haven't: havent
he's: hes
here's: heres
isn't: isnt
it'll: itll
mustn't: mustnt
she's: shes
shouldn't: shouldnt
should've: shouldve
that's: thats
there's: theres
they'll: theyll
they're: theyre
they've: theyve
wasn't: wasnt
we've: weve
weren't: werent
what's: whats
where's: wheres
who's: whos
won't: wont
wouldn't: wouldnt
would've: wouldve
you'd: youd
you'll: youll
you're: youre
you've: youve
o'clock: oclock
`;
  const fixes = new Map();
  for (const line of LIST.trim().split('\n')) {
    const [right, slips] = line.split(': ');
    for (const slip of slips.split(' ')) fixes.set(slip, right);
  }
  const OWNERS = /^(his|her|their|my|your|our|its|the|a)$/i;   // "as is her wont", "thieves' cant"

  return {
    fixes,
    /** Looks at the word before a space or line break just typed at `caret`. Returns where
        it is and what it should be, or null. `leave` has words to leave alone. */
    find(text, caret, leave = new Set()) {
      const lead = text.slice(Math.max(0, caret - 90), caret - 1);
      const word = lead.match(/(?:^|[\s—–])["'“‘(\[*_]*([\p{L}'’]+)([.,!?;:)\]"'”’…*_—–-]*)$/u);
      if (!word) return null;
      const was = word[1].replace(/['’]+$/, ''), end = caret - 1 - word[2].length - (word[1].length - was.length), start = end - was.length;
      const plain = was.toLowerCase().replace(/’/g, '\''), right = fixes.get(plain);
      if (!right || leave.has(plain) || was.replace(/’/g, '\'') === right) return null;
      const before = text.slice(Math.max(0, start - 60), start).match(/(\S+)\s+\S*$/), last = before ? before[1] : '';
      if ((plain === 'wont' || plain === 'cant') && OWNERS.test(last)) return null;
      if (plain === 'i' && word[2][0] === '.' && /(^|\n)\s*$/.test(text.slice(0, start))) return null;   // i. ii. iii.
      const capital = /^\p{Lu}/u.test(was), shouting = was.length > 1 && was === was.toUpperCase();
      if (capital && !shouting && was.slice(1) !== was.slice(1).toLowerCase()) return null;   // not a slip we know
      if (capital && !shouting && /^\p{Lu}[\p{Ll}]+$/u.test(last)) return null;   // most likely someone's surname
      let fixed = shouting ? right.toUpperCase() : capital ? right[0].toUpperCase() + right.slice(1) : right;
      if (was.includes('’')) fixed = fixed.replace(/'/g, '’');
      return { start, end, was, fixed };
    },
  };
})();
