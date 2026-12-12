"""Build Kreos's bookshelf for 5th to 8th graders.

Starts from passages.json (made by extract.py) and keeps only what is fine for ages about 10 to 14:
- the four children's books, run through a strict screen for romance, drinking and gambling, violence and
  punishment, illness and death, insults, stereotypes, religion and scary material;
- two stories removed whole: "Epaminondas and His Auntie" (written as a caricature of a Black child) and
  the "Little Rid Hin" rhyme (mock Irish brogue, and the fox is scalded to death);
- the Jane Austen novels left out: grown-up courtship and social intrigue throughout;
- from Moby-Dick only 22 passages about the sea, weather and sailing, each read and chosen by hand.
"""
import json, re

d = json.load(open('passages.json'))
books = d['books']
title = lambda p: books[p['b']]['title']

STRICT = [
    r"\b(love\w*|lover\w*|heart\w*|engag\w*|attachment\w*|propos\w*|intimac\w*|lips|blush\w*|handsome|charm\w*|tender\w*|admir\w*|affection\w*|flirt\w*|beaux?|suitor\w*|passion\w*|courtship|elope\w*|jilt\w*|sweetheart|darling|matrimon\w*|wedding\w*|bride\w*|bridegroom|in his arms|in her arms|embrac\w*|bosom|beautiful|pretty|prettiest|plain|figure|dance\w*|ball|partner\w*|gallant\w*|amiable)\b",
    r"\b(ale\w*|alehouse|tavern\w*|inn|punch|cider|toast\w*|tipsy|sober|lottery|wager\w*|bet|bets|betting|gambl\w*|cards|dice|chuck\w*|pitch-and-toss|hookah|snuff)\b",
    r"\b(strike|struck|strik\w*|blow|blows|slap\w*|box(ed)? (his|her) ears|cane|caned|rod|punish\w*|thrash\w*|spank\w*|fist\w*|kick\w*|cuff\w*|seiz\w*|drown\w*|burn\w*|fire\b|prison\w*|jail\w*|gaol\w*|thie\w*|steal\w*|stole\w*|rob\w*|cheat\w*|lie|lies|liar\w*|tear\w*|torn|bite|bit|claw\w*|tied|pecked|cock’s|cock-fight\w*)\b",
    r"\b(sick\w*|ill|illness|fever\w*|disease\w*|perish\w*|mourn\w*|grie\w*|sorrow\w*|weak|faint\w*|doctor\w*|apothecar\w*|physic\w*|medicine|dying|deceas\w*|orphan\w*|starv\w*|hunger|beggar\w*|poor|poverty|misery|miserab\w*|suffer\w*)\b",
    r"\b(blockhead\w*|dunce\w*|ninny|simpleton\w*|booby|wretch\w*|rascal\w*|rogue\w*|villain\w*|scoundrel\w*|brute\w*|beast\w*|monster\w*|wicked\w*|evil|mean|sneer\w*|mock\w*|laugh\w* at|contempt\w*|scorn\w*|spite\w*|vulgar\w*|ignoran\w*|silly)\b",
    r"\b(chin\w*man|chinese|turk\w*|arab\w*|moor\w*|african\w*|irish\w*|scotch\w*|dutch\w*|italian\w*|spanish|spaniard\w*|french\w*|frenchman|english\w*|native\w*|tribe\w*|squaw\w*|papoose\w*|esquima\w*|black|blacks|darky|coolie\w*|hottentot\w*|foreign\w*|outlandish|barbar\w*|civiliz\w*|master|servant\w*|maid|footman|squire|lady|ladyship|lordship|sir arthur|mammy|auntie|epaminondas)\b",
    r"\b(church\w*|chapel\w*|parson\w*|curate\w*|vicar\w*|clergy\w*|sermon\w*|bible|saint\w*|angel\w*|bless\w*|sin|sins|sinner\w*|soul\w*|providence|almighty|holy)\b",
    r"\b(ghost\w*|witch\w*|wolf|wolves|fright\w*|terr\w*|horr\w*|dread\w*|scream\w*|shriek\w*|dark|darkness|monster\w*)\b",
]
STRICT = [re.compile(r, re.I) for r in STRICT]

def story(src, head, next_head):
    t = open('gutenberg/' + src, encoding='latin-1').read()
    a = t.index(head); b = t.index(next_head, a)
    return re.sub(r'\s+', ' ', t[a:b])
REMOVED_STORIES = [story('bryant-stories.txt', 'THE STORY OF EPAMINONDAS AND HIS AUNTIE', 'THE FROG KING'),
                   story('bryant-stories.txt', 'THE LITTLE RID HIN', 'THE STORY OF EPAMINONDAS')]

def plain(p):   # back to the source's straight quotes, to find a passage inside a story
    return p.replace('“', '"').replace('”', '"').replace('‘', "'").replace('’', "'").replace('—', '--')

KIDS = {'Alice’s Adventures in Wonderland', 'The Adventures of Buster Bear', 'Stories to Tell to Children', 'The Parent’s Assistant'}
out = []
for p in d['passages']:
    t = title(p)
    if t in KIDS:
        if any(r.search(p['t']) for r in STRICT): continue
        if re.match(r'^[A-Z][a-z]+\.? \(', p['t']) or re.search(r'\bboil\w*|scald\w*', p['t'], re.I): continue   # a line from a play ("Farm (wiping...)"), or scalding
        if any(plain(p['t'])[:60] in s for s in REMOVED_STORIES): continue
        out.append(p)

# Moby-Dick: the same narrowing used when choosing by hand, then the 22 chosen ones by their place in that list
md = [p for p in d['passages'] if title(p) == 'Moby-Dick']
bad = re.compile(r"Queequeg|Fleece|Mapple|pulpit|chapel|sermon|Jonah|idol|Yojo|tattoo|head|\b(dam|dat|dis|de|ob|ye|yer|ain’t|massa|Gor|thee|thou|thy|thine|ye)\b|’em\b|shark|harpoon|hunt|chase|prey|lower|Stubb|Starbuck|Flask|Pequod|Moby|captain|mate|crew|landlord|inn\b|sabbee|cuttle|squid|monster|crazy|mad|demon|ghost|ghast|horror|terror|devil|sin\b|sins|pagan|Christian|Bible|soul|mortal|doom|fate|wild\b|curse", re.I)
sea = [p for p in md if not bad.search(p['t'])]
CHOSEN = [9, 16, 22, 26, 29, 31, 38, 39, 40, 41, 42, 45, 49, 52, 58, 63, 66, 69, 70, 72, 76, 78]
out += [sea[i] for i in CHOSEN]

keep_books = sorted({p['b'] for p in out})
remap = {b: i for i, b in enumerate(keep_books)}
shelf = [dict(books[b], passages=[p['t'] for p in out if p['b'] == b]) for b in keep_books]
for s in shelf: print('%-36s %4d' % (s['title'], len(s['passages'])))
print('total', sum(len(s['passages']) for s in shelf))
js = ("/* Kreos's bookshelf: short passages from public-domain books, chosen for readers in 5th to 8th grade.\n"
      " * Made by scripts/extract_passages.py and scripts/audit_passages.py; one list of passages per book. */\n"
      "window.KREOS_BOOKS = " + json.dumps(shelf, ensure_ascii=False, separators=(',', ':')) + ";\n")
open('/home/claude/the-living-pond/books.js', 'w').write(js)
json.dump(out, open('final.json', 'w'), ensure_ascii=False)
