/* The city library (1.64): every section, and every book on its shelves.
 *
 * To change a book, edit it here. Rules of the house (docs/design-city.md, section 78):
 *   - written for grades 5 to 8, one short page at a time (under 60 words)
 *   - the facts are true, and checked. What the characters say about themselves is made up
 *   - characters are always called by name
 *   - never change an id: saves remember what has been read by it
 * call: where it stands on the shelf. These are real Dewey numbers, so 796.22 is skateboarding in any library.
 * pages: text, or { t: text, needs: a time travel step (TIMESTEPS in model.js) } for a page that only turns up afterward, or { until: step } for one that goes away.
 * New pages may be added to a book at any time: the game marks it "New page!" for anybody who had finished it.
 */
(function (root) {
  'use strict';
  var SECTIONS = [
    { id: 'build', name: 'Construction', call: '620–699', say: 'How things get built, and why they stay up.' },
    { id: 'gov', name: 'Government', call: '320–369', say: 'How a city decides things, and who looks after everybody.' },
    { id: 'art', name: 'Art', call: '700–792', say: 'Pictures, statues, buildings, music and plays.' },
    { id: 'play', name: 'Recreation', call: '712–799', say: 'Everything people do because they want to. Skate magazines are on the rack!' },
    { id: 'nature', name: 'Nature', call: '551–639', say: 'Ponds, ducks, trees, weather, and where the trash goes.' },
    { id: 'local', name: 'Local History', call: '1–3', say: 'This city, and how it got here. Some of these pages weren’t here last week.' },
    { id: 'tale', name: 'Imagination', call: '398.2', say: 'Old stories. It’s quieter back here, and the shelves lean.' }];
  var BOOKS = [
    // ---- construction
    { id: 'foundations', sec: 'build', call: '624.15', title: 'Start at the Bottom', by: 'Hoog', color: '#c98a4a', about: 'foundations soil frost digging', pages: [
      'Every building pushes down on the ground. A foundation spreads that push out, so that no one spot has to hold it all. It’s the same reason snowshoes work.',
      'Builders dig first. The top layer of soil is soft and full of roots, so they scrape it away until the ground underneath is firm.',
      'In cold places, water in the ground freezes in winter, and it swells. That can lift a building and crack it. So the foundation has to go down below the depth where the ground freezes. Builders call that depth the frost line.',
      'Before anybody builds something tall, they test the soil. Rock can hold a lot. Soft, wet clay holds much less. If the ground is weak, long posts called piles can reach down to something stronger.',
      'If the foundation is level, the walls have a good chance. If it isn’t, every floor above it has to fix the same mistake. Measure twice. I bumped my head on a doorway once because somebody didn’t.'] },
    { id: 'concrete', sec: 'build', call: '693.5', title: 'I Poured It Myself', by: 'Oupa', color: '#8a929e', about: 'concrete cement skate park bowl ramp rebar steel', pages: [
      'Cement and concrete aren’t the same thing. Cement is a gray powder. Concrete is cement, water, sand and gravel, all mixed together. Cement is to concrete what flour is to cake.',
      'Concrete doesn’t get hard by drying out. The water and the cement join together in a chemical reaction. It even gives off heat. That’s why concrete can harden under water.',
      'Too much water makes it easy to pour, and weak when it sets. Too little, and it won’t fill the corners. The right mix matters more than strong arms do.',
      'Concrete is very strong when you squeeze it, and not strong when you stretch it or bend it. Steel is good at being stretched. So builders put steel bars inside. They’re called rebar.',
      'Then comes the hard part: waiting. Keep it damp, and leave it alone. It has most of its strength after a week or so, and builders usually test it at 28 days. Don’t skate on it early. I can tell.'] },
    { id: 'framing', sec: 'build', call: '694', title: 'Sticks and Triangles', by: 'Hoog and Waag', color: '#e0a04a', about: 'framing wood wall stud carpentry ramp square', pages: [
      'Look behind the wall of a wooden house, and you’ll find a frame, like the bones inside you. The upright boards are called studs. The boards along the top and the bottom are called plates.',
      'In North America, studs often stand 16 inches apart, from the middle of one to the middle of the next. Many sheets of wallboard are 48 inches wide. Three spaces of 16 make 48, so the edges land right on a stud.',
      'A square made of four boards can lean over into a diamond. A triangle can’t, unless one of its sides breaks or bends. Nail one more board from corner to corner, and the wall stops wobbling. (I jumped on it. It’s true. — Waag)',
      'Over a door or a window, there’s nothing underneath to hold the wall up. A strong beam called a header carries the weight over to the studs on each side.',
      'Is the corner square? Mark 3 feet along one board, and 4 feet along the other. If it’s exactly 5 feet from mark to mark, the corner is square. All you need is a tape measure.'] },
    { id: 'pipes', sec: 'build', call: '696', title: 'Inside the Walls', by: 'Efikas', color: '#4a9ab8', about: 'water pipes plumbing electricity wires circuit light switch', pages: [
      'Clean water comes into a building through a pipe, and something is pushing on it. That push, called pressure, is what sends it upstairs. Used water goes out through wider pipes that slope down, so it leaves all by itself. Very efficient.',
      'Under every sink, the pipe has a bend in it. The bend always holds a little water, and the water stops bad smells from coming up out of the drain. It’s called a trap.',
      'Electricity travels in a loop called a circuit. A switch is a gap in the loop. Close the gap, and the electricity can go all the way around, and the light comes on.',
      'If too much electricity goes through a wire, the wire can get hot enough to start a fire. A circuit breaker shuts the loop off before that happens. If one shuts off at your house, tell a grown-up. It did it for a reason.',
      'Pipes and wires go in before the walls are closed up, and an inspector looks at them first. Once the wall is finished, nobody can see a mistake until it leaks.'] },
    { id: 'plans', sec: 'build', call: '692', title: 'How to Read a Floor Plan', by: 'Hoog', color: '#3f6fb8', about: 'blueprint floor plan drawing scale hotel map rooms', pages: [
      'A floor plan is a drawing of a building with the top lifted off, as if you were looking straight down into it. The thick lines are walls. A gap in a wall is a door.',
      'Beside most doors, there’s a thin curve, like a slice of pie. It shows which way the door swings, and how much room it needs. Never put a bathtub there.',
      'Plans are drawn to scale. That means a small length on paper stands for a big one in real life. If a quarter of an inch means 1 foot, then a line 3 inches long is a wall 12 feet long.',
      'Before you draw anything, ask who’s going to use it. Where do they come in? What do they want to see first? Who can’t climb stairs? A good plan is mostly good questions.'] },
    // ---- government
    { id: 'cityhall', sec: 'gov', call: '352.14', title: 'What Does City Hall Do?', by: 'the City Hall front desk', color: '#2f6a5e', about: 'mayor council city government budget taxes laws', pages: [
      'A city government looks after things that everybody shares: streets, parks, clean water, trash, and help in an emergency. Every city sets it up a little differently.',
      'In many American cities, people vote for a mayor and a city council. The council makes the city’s own laws. Those are often called ordinances.',
      'It all costs money, and most of it comes from taxes and fees. Every year, the city writes a budget. That’s a plan for how much is coming in, and what to spend it on.',
      'City council meetings are usually open to everybody. You can sit and listen, and there’s often a time when people can stand up and speak. You don’t have to be old enough to vote to have a good idea.'] },
    { id: 'permits', sec: 'gov', call: '352.84', title: 'So You Want to Build Something', by: 'the City Hall front desk', color: '#4f9a8a', about: 'permit building code inspector zoning rules', pages: [
      'A building permit is permission to build. You show the city your plan before you start, and somebody checks that it’s going to be safe.',
      'The rules are called building codes. A lot of them were written after something went wrong, like a fire or a fall. Every one of those rules is a lesson that somebody already learned.',
      'Zoning rules say what kind of building can go where. That’s one reason you don’t often see a noisy factory right next to a school.',
      'Inspectors come to look while the work is going on: at the foundation, the frame, the pipes and the wires. The last visit is when it’s finished. Only then can people move in.',
      'Sometimes the answer is no. It nearly always comes with a reason. Fix the reason, and ask again. The front desk is very patient, and there’s a bowl of mints.'] },
    { id: 'decide', sec: 'gov', call: '324', title: 'How a Town Makes Up Its Mind', by: 'Cogi', color: '#6a7ab8', about: 'vote voting election petition meeting compromise', pages: [
      'I’ve thought about this. When a lot of people have to choose one thing, they can vote. Everybody’s vote counts the same. In most elections, whoever gets the most votes wins.',
      'Voting in an election is usually secret. That way, nobody can push you into a choice, or be angry with you about it afterward.',
      'People can also sign a petition. That’s a page that asks for something, with a list of names under it. One person asking is easy to miss. Four hundred people are harder to miss.',
      'Often nobody gets everything. One side gives up a bit, and the other side does too. That’s called a compromise. It’s slow. I like it.'] },
    { id: 'help', sec: 'gov', call: '363.37', title: 'Help Is on the Way', by: 'the fire station and the police station', color: '#c2362c', about: 'fire police emergency 911 safety smoke alarm sprinkler', pages: [
      'In the United States and Canada, the number for an emergency is 911. Say where you are first. Then say what happened. Stay on the phone until they tell you that you can hang up.',
      'If there’s a fire, get out, and stay out. Don’t go back for anything. If there’s smoke, stay low, because the cleaner air is down near the floor. Pick a place to meet outside before you ever need one.',
      'Smoke alarms belong on every floor of a home, inside every bedroom, and outside the place where people sleep. Push the button once a month to test them.',
      'In movies, all the sprinklers go off at once. In real life, each one opens on its own when it gets hot. Most of the time, only the ones nearest the fire turn on. Smoke doesn’t set them off.',
      'Police officers answer calls for help. They also direct traffic, look for people who are lost, and write down exactly what happened. And ours look after the umbrellas.'] },
    // ---- art
    { id: 'color', sec: 'art', call: '752', title: 'Color, Mostly', by: 'everybody at the Color House', color: '#ff7ac8', about: 'painting color mixing paint mural warm cool', pages: [
      'You can mix a lot of colors out of red, yellow and blue paint. Color printers start with three different ones: cyan, magenta and yellow. Those mix into brighter colors. Most printers add black, too.',
      'Colors that sit across from each other on a color wheel make each other look brighter. Put an orange fish in blue water, and see which one you notice first.',
      'Reds, oranges and yellows are called warm colors. Blues are called cool. In a painting, warm colors often seem to come closer, and cool ones seem to move away. That’s one way to make hills look far off.',
      'Want to paint a whole wall? Make a small picture first, and draw a grid on it. Then draw a bigger grid on the wall, and copy one square at a time. That’s how we did our house. There’s one square left.'] },
    { id: 'sculpture', sec: 'art', call: '730', title: 'Taking Away and Adding On', by: 'Odds and Ends', color: '#b8785a', about: 'sculpture statue clay stone bronze whale spoons found object', pages: [
      'There are two big ways to make a sculpture. You can start with a block, and take away what you don’t want. Or you can start with nothing, and add things on.',
      'Clay lets you change your mind. Stone doesn’t: what you cut off is gone. So people who carve stone often make a small model out of clay first.',
      'Most big bronze statues are hollow. The artist makes a mold, and then melted metal is poured in to make a shell. A shell is lighter, and it uses much less metal.',
      'You can make art out of things that used to be something else. Our whale is all spoons. Don’t look at what a thing is. Look at what shape it is.',
      'When you see a sculpture, walk all the way around it. The front is only the place where most people stop.'] },
    { id: 'buildings', sec: 'art', call: '720.9', title: 'Why Buildings Look Like That', by: 'the Museum', color: '#8f82b4', about: 'architecture column arch dome copper roman greek city hall', pages: [
      'Columns have a job. They hold up the roof, and leave space to walk in between. The ancient Greeks put them around their temples. People have been copying them on important buildings ever since. Look outside!',
      'In an arch, each stone leans on the next one. The weight above gets pushed around the curve and down into the ground on each side. The stone at the very top is called the keystone.',
      'A dome is like an arch that has been spun all the way around. It can cover a big round room with nothing holding it up in the middle.',
      'Why are some old domes and roofs green? They’re covered in copper. Copper starts out shiny and brown, like a new penny. Out in the weather, over many years, it turns green.',
      'About two thousand years ago, a Roman builder named Vitruvius wrote that a good building should be strong, useful and beautiful. Nobody has come up with a much better list.'] },
    { id: 'stage', sec: 'art', call: '792', title: 'Places, Everybody!', by: 'the Theater', color: '#a8486e', about: 'theater play stage show acting lights cue', pages: [
      'Most of the people who make a show never stand on the stage. They build the set, sew the costumes, hang the lights, run the sound, and sell the tickets.',
      'Stage left is on the left of somebody who is standing on the stage and looking at the audience. So if you’re sitting in a seat, it’s on your right. Everybody gets this wrong at first.',
      'The front of the stage is called downstage, and the back is upstage. That’s because many old stages sloped. If you walked to the back, you really were walking up.',
      'The stage manager says when every light and sound should change. Each one of those signals is called a cue. A big show can have hundreds of them.',
      'Theater people say “Break a leg!” when they mean “Good luck!” Nobody is quite sure why. Please don’t.'] },
    { id: 'sound', sec: 'art', call: '781.2', title: 'Everything Is Shaking', by: 'the record shop', color: '#6a5aa8', about: 'music sound record note rhythm beat vibration', pages: [
      'Every sound starts with something shaking. Pluck a string, and it shakes. It pushes on the air, and the push travels through the air until it gets to your ear.',
      'Fast shaking makes a high note. Slow shaking makes a low one. Shorten a guitar string by pressing on it, and it shakes faster. That’s why the note goes up.',
      'The beat is what you tap your foot to. The rhythm is the pattern of long and short notes that dances around on top of it.',
      'On a record, the music is a groove: one long spiral, with tiny wiggles in it. A needle rides along the groove, and the wiggles shake the needle. Then it only has to be made louder.'] },
    // ---- recreation
    { id: 'crew1', sec: 'play', mag: true, call: 'MAGAZINE', title: 'CREW! No. 1', sub: 'Meet the crew', by: 'Stil, Waag, Vlink and Oupa', color: '#ff5a5a', about: 'skate skateboard magazine ollie tricks crew', pages: [
      'ON THE COVER: Waag, in the air, for two whole seconds. “Print the next photo, too,” says Waag. “The one where I’m on the ground. That’s the good one.”',
      'STIL’S CHALK CORNER: In an ollie, you jump and the board comes with you, and you never touch it with your hands. Your back foot snaps the tail down. Your front foot slides up and levels it out.',
      'WHERE’S IT FROM? The ollie is named after Alan Gelfand, a skater from Florida. His nickname was Ollie. He came up with it in the 1970s, when he was a teenager.',
      'VLINK’S RAIL REPORT: “Bend your knees. Look at the end of the rail, not at your feet. Get off before it does.”',
      'ASK OUPA. Q: How do I stop being scared? A: “You don’t. You get good at being scared. Start small, wear the pads, and fall on purpose a few times, on grass, so that you know how.”'] },
    { id: 'crew2', sec: 'play', mag: true, call: 'MAGAZINE', title: 'CREW! No. 2', sub: 'How to build a bowl', by: 'Stil, Waag, Vlink and Oupa', color: '#4ab8ff', about: 'skate skateboard magazine bowl concrete pool build', pages: [
      'WHERE BOWLS CAME FROM: In the 1970s, there was a long drought in California, and a lot of swimming pools stood empty. Skaters rolled in. The curved walls felt like waves.',
      'STEP ONE: DIG. The curve between the floor and the wall is called the transition. It’s part of a circle. A big circle makes a gentle curve. A small one makes a tight, quick one.',
      'STEP TWO: STEEL. Then concrete, on top of it. Many builders spray it on, because it has to stay on a steep wall. Then they smooth it by hand, fast, before it sets.',
      'STEP THREE: THE EDGE. Around the top goes the coping, a pipe or a block that sticks out just a little. You can feel it through your board, and you can hear it, too.',
      'STEP FOUR: WAIT. “This is the step that people skip,” says Oupa, who has brought a chair, and a hat, and a sandwich.'] },
    { id: 'crew3', sec: 'play', mag: true, call: 'MAGAZINE', title: 'CREW! Winter Issue', sub: 'Same board, no wheels', by: 'Stil, Waag, Vlink and Oupa', color: '#8accf4', about: 'skate magazine snowboard snow winter mountain resort', pages: [
      'WHERE ARE WE? Not telling. Look up. No, farther up. There’s a lift, there’s a lodge, and the hot cocoa comes in a mug as big as Stil.',
      'THE FIRST ONE: In 1965, in Muskegon, Michigan, Sherman Poppen fastened two skis together so that his daughters could stand up and slide down a snowy hill. They called it the Snurfer: snow and surfer. It was the start of the snowboard.',
      'WHAT’S DIFFERENT? On a skateboard, your feet are loose. On a snowboard, they’re fastened on. You turn by leaning, onto your toes or onto your heels. And when you fall, it’s quieter.',
      '“The snow does half the work,” says Vlink. “The other half is not thinking about it.” “I’VE GOT SNOW IN MY EARS,” says Waag.',
      'BACK PAGE: a photo of a mountain at night, with a row of tiny lights going all the way up. The name of the place is under it. Somebody has drawn a mustache on the name, and you can’t read it.'] },
    { id: 'parks', sec: 'play', call: '712.5', title: 'Parks Are for Everybody', by: 'the park gardener', color: '#5aa04a', about: 'park garden trees playground central park', pages: [
      'Central Park in New York City looks as if it had always been there. It hadn’t. People planned almost all of it: the hills, the paths, the lakes, and thousands and thousands of trees.',
      'Trees make a city cooler. They give shade, and water drifts off their leaves into the air, which cools it even more. On a hot day, stand on a street, and then stand under a big tree.',
      'Grass and soil soak up rain like a sponge. A parking lot can’t. When it pours, a park helps to keep the streets from flooding.',
      'A park stays nice because of the people who use it. Take your trash with you, and one more piece. If everybody did that, I could sit down.'] },
    { id: 'seaside', sec: 'play', call: '797.2', title: 'At the Edge of the Sea', by: 'Sonnig', color: '#35a8b8', about: 'beach ocean pier tide dolphin waves swimming boardwalk', pages: [
      'The sea comes in, and it goes out again. That’s the tide. It’s mostly the moon’s doing: the moon’s gravity pulls on the ocean. Most beaches have two high tides every day.',
      'Most waves are made by wind. It blows across the water, sometimes a long way out, and the waves carry on without it until they reach you.',
      'Dolphins aren’t fish. They’re mammals, like us, and they have to come up to breathe. They do it through a hole on the top of their heads.',
      'Only swim where there’s a lifeguard. If the water ever pulls you away from the beach, don’t fight it. Float, stay calm, wave, and shout for help. Swim along the beach, not straight at it, until the pulling stops. Then come in.',
      'Look all the way across, on a clear day. Do you see something? I do, too. I’ve never met anybody who’s been.'] },
    // ---- nature
    { id: 'redbook', sec: 'nature', call: '639.8', title: 'How to Look After a Pond', by: '(the name is smudged)', color: '#c2282e', about: 'pond water oxygen fish plants mud nitrogen', pages: [
      'Fish breathe oxygen that’s mixed into the water. Moving water picks up more of it from the air. And cold water can hold more oxygen than warm water can, so keep an eye on your fish in a heat wave.',
      'In daylight, water plants make oxygen. In the dark they stop making it, but they keep on using it. A pond with too many plants has the least oxygen just before sunrise.',
      'Fish make waste. Tiny living things called bacteria change it, one step at a time, into something that plants can use as food. The plants grow, and clean the water while they’re at it. It goes around and around.',
      'The mud on the bottom is made of leaves, waste, and everything that ever sank. Too much of it is bad for a pond. On a garden, it’s treasure.',
      '(The last page is written by hand.) “It took a while. There was a lot of mud. But it worked, and this morning there were ducks. Pass this on. — K.”'] },
    { id: 'ducks', sec: 'nature', call: '598.41', title: 'Ducks: A Short Book', by: 'Oulik', color: '#ffb03a', about: 'duck bird feathers bread pond', pages: [
      'Water rolls right off a duck. Ducks spread oil from a spot near their tails all over their feathers with their beaks. The feathers fit together tightly, too, like a zipper.',
      'How do they stand on ice? The warm blood going down to a duck’s feet passes right by the cold blood coming back up, and warms it. So the feet stay cold, and the duck stays warm.',
      'Please don’t give them bread. It fills them up, and it hasn’t got what they need. If your park says that feeding them is fine, try oats, or peas.',
      'Ducklings can walk and swim soon after they hatch. They stay close to the first big thing that looks after them. Usually it’s their mother. Once, it was me, for a whole afternoon.'] },
    { id: 'trees', sec: 'nature', call: '582.16', title: 'How Old Is That Tree?', by: 'Rustig', color: '#6a8a3a', about: 'tree rings leaves oak acorn forest', pages: [
      'In places with winters, a tree adds one new ring under its bark every year. After a tree is cut, you can count them. A wide ring was often a good year, with plenty of rain.',
      'A tree’s food is made in its leaves, out of sunlight, water and air. The air comes in through holes that are too small to see.',
      'In fall, many trees stop making the green stuff in their leaves. When the green goes, you can see the yellow and the orange. They were there the whole time.',
      'An acorn doesn’t look like much. But an oak can live for hundreds of years. If you plant one, you’re doing it for somebody you’ll never meet. I like that.',
      { needs: 'plant', t: '(Somebody has added a note in pencil.) See also: the lot on the corner. Planted by a small gray stranger, a hundred years ago. Exactly one acorn deep.' }] },
    { id: 'trash', sec: 'nature', call: '628.4', title: 'Where Does It Go?', by: 'the park gardener', color: '#5a6270', about: 'trash recycling landfill compost aluminum sorting', pages: [
      'Things that go in the landfill bin don’t disappear. A landfill is a huge hole, or a hill, with a lining underneath so that dirty water can’t leak out. Things buried there can take a very, very long time to break down.',
      'An aluminum can is about the best thing you can recycle. Making a new can out of old ones takes around 95 percent less energy than making it from rock. And you can do it again and again.',
      'Banana peels, leaves and eggshells can turn into compost, which is food for a garden. They need air, a little water, and time. The worms are happy to help.',
      'The best trash is the kind that never gets made. Use less. Then use it again. Then recycle it. They’re in that order for a reason.'] },
    { id: 'weather', sec: 'nature', call: '551.6', title: 'Weather, and What to Do About It', by: 'Slim', color: '#4a7ab8', about: 'weather snow snowflake lightning thunder rain clouds', pages: [
      'A cloud is made of tiny drops of water, or tiny bits of ice, so small that the air holds them up. When enough of them join together, they get too heavy, and down they come.',
      'Snow crystals nearly always have six sides, or six arms. That’s because of the way that water fits together when it freezes. Catch one on a dark mitten and look quickly.',
      'See lightning? Count the seconds until you hear the thunder. Every 5 seconds is about 1 mile. But if you can hear thunder at all, it’s close enough to hit you. Go indoors, and wait for 30 minutes after the last rumble.',
      'Wind takes heat away from you. That’s why a windy day feels colder than a still one, even when the thermometer says they’re the same. So wear the hat.'] },
    // ---- local history
    { id: 'clock', sec: 'local', call: 'LOCAL 1', title: 'The Clock That Told Everybody', by: 'Tik, keeper of the clock', color: '#c2603f', about: 'clock tower time statue history start zones railroad', pages: [
      'The clock tower was the first tall thing in the city. Before that, if you wanted to know the time, you asked somebody, and they guessed.',
      'That was normal. Once, every town in North America set its clocks by the sun, so noon in one town wasn’t noon in the next. Trains made that a terrible mess. In 1883, the railroads agreed to use time zones instead.',
      'A pendulum keeps a clock steady, because every swing takes almost exactly the same time. A longer pendulum swings more slowly. Ours is as long as two moles, standing on each other.',
      { until: 'start', t: 'Who started the clock? Nobody knows. There’s a statue in the park, but the name has worn off. My great-great-grandparent wrote only this: “Very good ears.”' },
      { needs: 'start', t: 'Who started the clock? A small gray koala, who came out of nowhere, turned the key, and went home. The statue in the park has the name on it: Kreos.' }] },
    { id: 'photos', sec: 'local', call: 'LOCAL 2', title: 'The City in Old Photographs', by: 'the Museum', color: '#7a5a3a', about: 'photographs old city fountain oak bakery history time', pages: [
      'PHOTO 1: Main street, a hundred years ago. There’s one cart, one horse, and one very small girl with a hoop. The horse moved, so it has five legs.',
      'PHOTO 2: The river, before the bridges. Somebody has written “HOW?” on the back.',
      { needs: 'letter', t: 'PHOTO 3: Pit, standing on the edge of the fountain with both arms in the air. On the back it says: “There’s STILL going to be one!”' },
      { needs: 'plant', t: 'PHOTO 4: An empty field, with a small patch of fresh earth in the middle, and two sets of footprints. One set has very round toes.' },
      { needs: 'bake', t: 'PHOTO 5: Krummel’s bakery, with no glass in the windows, and everybody laughing. “The First Thunder Bun.”' },
      { needs: 'feather', t: 'PHOTO 6: Not a photo. It’s a footprint, in stone, millions of years old. It’s small. Next to it, there’s the mark of one feather.' },
      'THE LAST PAGE is empty. A card is tucked into it: “We’re still taking pictures.”'] },
    { id: 'bridges', sec: 'local', call: 'LOCAL 3', title: 'Eleven Bridges', by: 'Vinnig', color: '#a84a3a', about: 'bridge river bus arch delivery', pages: [
      'I ride over all eleven of them, every day, with somebody’s lunch on the back. So I’m sort of an expert. Number four rattles.',
      'All of ours are arches. An arch bridge pushes outward at both ends, so it needs something solid to push against. We’ve got rock on both sides of the river. We’re lucky.',
      'Why eleven? The river is wide and shallow just there, so the builders went across it in small hops. Each arch only has to get as far as the next one.',
      'Best view: number six, at seven in the morning, looking back. The clock lights up first. Then everything else does.'] },
    // ---- imagination. The words of these are in books.js: shelf is the title there, and n is how many pages are read here
    { id: 'alice', sec: 'tale', call: 'FIC CAR', title: 'Alice’s Adventures in Wonderland', by: 'Lewis Carroll', color: '#7a4ac8', about: 'alice rabbit story wonderland', shelf: 'Alice’s Adventures in Wonderland', n: 8 },
    { id: 'buster', sec: 'tale', call: 'FIC BUR', title: 'The Adventures of Buster Bear', by: 'Thornton W. Burgess', color: '#4a7a3a', about: 'bear forest animals story', shelf: 'The Adventures of Buster Bear', n: 8 },
    { id: 'stories', sec: 'tale', call: '398.2', title: 'Stories to Tell to Children', by: 'Sara Cone Bryant', color: '#2f4a8a', about: 'folk tales fairy tales stories', shelf: 'Stories to Tell to Children', n: 8 },
    { id: 'parent', sec: 'tale', call: 'FIC EDG', title: 'The Parent’s Assistant', by: 'Maria Edgeworth', color: '#a8593a', about: 'old stories', shelf: 'The Parent’s Assistant', n: 8 },
    { id: 'moby', sec: 'tale', call: 'FIC MEL', title: 'Moby-Dick', by: 'Herman Melville', color: '#3a6a8a', about: 'whale ship sea ocean story', shelf: 'Moby-Dick', n: 8 }
  ];
  var LIB = { SECTIONS: SECTIONS, BOOKS: BOOKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = LIB;
  root.KREOS_LIBRARY = LIB;
})(typeof window !== 'undefined' ? window : this);
