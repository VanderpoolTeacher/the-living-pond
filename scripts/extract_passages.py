"""Pull short, self-contained passages out of public-domain books for Kreos's bookshelf.

A passage is one paragraph of 18 to 70 words that reads as complete prose: it starts with a capital
letter or an opening quote, ends with a full stop, and has no chapter headings, footnotes or
all-capitals lines. Anything with words a family game shouldn't show is left out.
"""
import json, re, sys

SRC = 'gutenberg/'   # the NLTK copy of the Project Gutenberg texts: github.com/nltk/nltk_data, packages/corpora/gutenberg.zip
BOOKS = [
    # file, title, author, year, kids' book (gets more passages)
    ('carroll-alice.txt', 'Alice’s Adventures in Wonderland', 'Lewis Carroll', 1865, True),
    ('burgess-busterbrown.txt', 'The Adventures of Buster Bear', 'Thornton W. Burgess', 1920, True),
    ('bryant-stories.txt', 'Stories to Tell to Children', 'Sara Cone Bryant', 1918, True),
    ('edgeworth-parents.txt', 'The Parent’s Assistant', 'Maria Edgeworth', 1796, True),
    ('austen-emma.txt', 'Emma', 'Jane Austen', 1816, False),
    ('austen-persuasion.txt', 'Persuasion', 'Jane Austen', 1818, False),
    ('austen-sense.txt', 'Sense and Sensibility', 'Jane Austen', 1811, False),
    ('melville-moby_dick.txt', 'Moby-Dick', 'Herman Melville', 1851, False),
]
# words that keep a passage off the shelf: violence, death, cruelty, drink, oaths, slurs, and old words now offensive
BAD = r"""\b(kill\w*|blood\w*|dead|death\w*|die|dies|died|dying|murder\w*|corpse\w*|gun\w*|pistol\w*|knife|knives|sword\w*|stab\w*|shot|shoot\w*|
wound\w*|beat\w*|whip\w*|flog\w*|slay|slain|harpoon\w*|lance\w*|carcass\w*|skull\w*|bone\w*|grave\w*|coffin\w*|funeral\w*|suicide\w*|
hang\w*|hanged|poison\w*|drunk\w*|brandy|whisk\w*|wine|gin|rum|liquor|beer|ale|tobacco|pipe|smok\w*|cigar\w*|
devil\w*|damn\w*|hell\w*|satan|god|gods|lord|christ|jesus|heaven\w*|pray\w*|church\w*|anarchist\w*|bomb\w*|dynamite|atheis\w*|
negro\w*|nigger\w*|savage\w*|cannibal\w*|barbar\w*|pagan\w*|heathen\w*|slave\w*|indian\w*|gipsy|gypsy|jew\w*|queer|gay|naked|kiss\w*|
lover\w*|mistress\w*|marry|married|marriage|wife|wives|husband\w*|bride\w*|widow\w*|stupid\w*|idiot\w*|fool\w*|ugl\w*|fat|fatt\w*|dull\w*|wretch\w*|miser\w*|scold\w*|sneer\w*|hate\w*|cruel\w*|
fight\w*|fought|war|wars|enemy|enemies|soldier\w*|rifle\w*|cannon\w*|hurt\w*|pain\w*|cry|cried|crying|tears|weep\w*|scream\w*|
whale\w*|leviathan|ahab|sperm|blubber|oil|try-works|chapter|footnote|illustration|gutenberg)\b"""
BAD_RE = re.compile(BAD.replace('\n', ''), re.I)

def paragraphs(text):
    text = re.sub(r'^\[.*?\]\s*', '', text, count=1)          # the [Title by Author] header
    for p in re.split(r'\n\s*\n', text):
        p = re.sub(r'\s+', ' ', p).strip()
        yield p

def good(p):
    w = p.split()
    if not 18 <= len(w) <= 70: return False
    if not re.match(r'^["“‘\'A-Z]', p): return False
    if not re.search(r'[.!?]["”’\']?$', p): return False
    if re.search(r'[A-Z]{4,}', p): return False                 # headings, shouting
    if re.search(r'[\[\]{}_*#|<>=@\d]', p): return False         # footnotes, numbers, markup
    if p.count('"') % 2 or p.count('“') != p.count('”'): return False   # unbalanced quotes: a speech cut in half
    if re.search(r'\b(Mr|Mrs|Dr|St)\.$', p): return False
    if BAD_RE.search(p): return False
    if re.match(r'^[A-Z][a-z]+( [A-Z][a-z]+)?\. [A-Z]', p) and not re.match(r'^(Mr|Mrs|Dr|St)\. ', p): return False   # a line from a play: "Will. And Mr. Smack..."
    if re.search(r'\b(Exit|Exeunt|Enter|aside)\b', p): return False
    if re.match(r'^(It was, indeed|Yes|No|Oh|Well|Indeed)\b', p) and len(w) < 30: return False   # an answer to something we can't see
    if re.search(r'^(and|but|or|so|then)\b', p, re.I): return False   # starts mid-thought
    return True

def tidy(p):
    p = p.replace("--", "—").replace("`", "‘"); p = re.sub(r"(\w)- (\w)", r"\1-\2", p)
    # straight quotes to curly ones, so they read nicely in the game
    p = re.sub(r'(^|[\s(—])"', r'\1“', p); p = p.replace('"', '”')
    p = re.sub(r"(^|[\s(—])'", r'\1‘', p); p = p.replace("'", '’')
    return p

out = []
for f, title, by, year, kids in BOOKS:
    text = open(SRC + f, encoding='latin-1').read()
    got = [tidy(p) for p in paragraphs(text) if good(p)]
    seen = set(); uniq = []
    for p in got:
        k = p.lower()[:60]
        if k not in seen: seen.add(k); uniq.append(p)
    print('%-34s %5d passages' % (title, len(uniq)), file=sys.stderr)
    for p in uniq: out.append({'b': len([x for x in BOOKS[:BOOKS.index((f, title, by, year, kids)) + 1]]) - 1, 't': p})

meta = [{'title': t, 'by': b, 'year': y} for _, t, b, y, _ in BOOKS]
json.dump({'books': meta, 'passages': out}, open('passages.json', 'w'), ensure_ascii=False)
print('total', len(out), file=sys.stderr)
