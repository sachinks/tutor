"""The exploratory test (journey S3, D60): 12 questions about what a student enjoys, not what they know.

DRAFT content, written for the demo: an education specialist should review the questions and the area texts before
real students rely on the result. Each option points to one area; the browser only ever sees option ids, so the result
is worked out here. Change the questions by adding a new VERSION, never by editing one that results were saved under.
"""

VERSION = "explore-v1-draft"

AREAS = {
    "science": {
        "label": "Science",
        "blurb": "You like finding out how the world works: testing ideas, asking why, and looking for proof.",
        "subjects": ["science", "physics", "chemistry", "biology"],
    },
    "commerce": {
        "label": "Commerce",
        "blurb": "You notice money, trade and choices: what things cost, how businesses grow, and how to plan.",
        "subjects": ["mathematics"],
    },
    "humanities": {
        "label": "Humanities",
        "blurb": "You care about people, ideas and stories: why people act as they do, and how to say it well.",
        "subjects": [],
    },
    "ai": {
        "label": "AI & Technology",
        "blurb": "You like building and automating: puzzles, patterns, and making machines do useful things.",
        "subjects": ["ai-foundations"],
    },
}

# (question, [(option, area) × 4]); option order is shuffled per question by the order written here, not by area.
QUESTIONS = [
    (
        "On a free afternoon, you'd most like to…",
        [
            ("Try a science experiment kit", "science"),
            ("Run a small stall selling snacks", "commerce"),
            ("Read a story, or write one", "humanities"),
            ("Build a simple game or app", "ai"),
        ],
    ),
    (
        "Which school task do you enjoy most?",
        [
            ("Debates and essays", "humanities"),
            ("Puzzles you solve step by step", "ai"),
            ("Lab practicals", "science"),
            ("Working out costs and profit in maths problems", "commerce"),
        ],
    ),
    (
        "Which news story would you click first?",
        [
            ("A startup that raised money", "commerce"),
            ("A new planet was discovered", "science"),
            ("A robot that taught itself to walk", "ai"),
            ("What a leader said in a famous speech", "humanities"),
        ],
    ),
    (
        "Your friends come to you to…",
        [
            ("Fix their phone or laptop", "ai"),
            ("Settle an argument fairly", "humanities"),
            ("Plan the budget for a trip", "commerce"),
            ("Explain how something works", "science"),
        ],
    ),
    (
        "Which project would you pick?",
        [
            ("Grow plants under different colours of light", "science"),
            ("Teach a computer to sort photos", "ai"),
            ("Interview your grandparents about the past", "humanities"),
            ("Design a canteen menu with prices", "commerce"),
        ],
    ),
    (
        "In a museum, you'd spend longest at…",
        [
            ("Coins and old trade routes", "commerce"),
            ("Art and ancient cultures", "humanities"),
            ("Hands-on technology exhibits", "ai"),
            ("Dinosaurs and space", "science"),
        ],
    ),
    (
        "Which question excites you most?",
        [
            ("Can a machine think?", "ai"),
            ("Why is the sky blue?", "science"),
            ("Why do prices go up?", "commerce"),
            ("Why do people believe different things?", "humanities"),
        ],
    ),
    (
        "Which video channel would you follow?",
        [
            ("History and true stories", "humanities"),
            ("Money and business", "commerce"),
            ("Coding and gadgets", "ai"),
            ("Experiments that go boom (safely)", "science"),
        ],
    ),
    (
        "You can shadow someone at work for a day. Who?",
        [
            ("A doctor or a scientist", "science"),
            ("A journalist or a lawyer", "humanities"),
            ("A software engineer or a data scientist", "ai"),
            ("Someone who runs their own business", "commerce"),
        ],
    ),
    (
        "When something goes wrong, you usually…",
        [
            ("Work out what it will cost and the cheapest fix", "commerce"),
            ("Look for a pattern and a way to stop it happening again", "ai"),
            ("Test what caused it, one thing at a time", "science"),
            ("Talk to the people involved to understand", "humanities"),
        ],
    ),
    (
        "Your favourite kind of game is…",
        [
            ("Word games and storytelling", "humanities"),
            ("Logic and coding puzzles", "ai"),
            ("Trading and strategy games", "commerce"),
            ("Nature quizzes and riddles", "science"),
        ],
    ),
    (
        "In ten years, you'd like to…",
        [
            ("Discover something nobody knew", "science"),
            ("Build technology millions of people use", "ai"),
            ("Run your own company", "commerce"),
            ("Change how people think or live", "humanities"),
        ],
    ),
]


def public_questions():
    """What the browser sees: question and option ids and texts, never the areas."""
    return [
        {
            "id": f"q{qi + 1}",
            "text": text,
            "options": [{"id": f"q{qi + 1}o{oi + 1}", "text": o} for oi, (o, _) in enumerate(opts)],
        }
        for qi, (text, opts) in enumerate(QUESTIONS)
    ]


_AREA_OF = {f"q{qi + 1}o{oi + 1}": area for qi, (_, opts) in enumerate(QUESTIONS) for oi, (_, area) in enumerate(opts)}


def score(answers: dict[str, str]) -> dict[str, int]:
    """Percent per area from one answer per question. Raises ValueError unless all 12 are answered with real options."""
    expected = {f"q{i + 1}" for i in range(len(QUESTIONS))}
    if set(answers) != expected:
        raise ValueError("Answer all 12 questions.")
    counts = dict.fromkeys(AREAS, 0)
    for question, option in answers.items():
        if not option.startswith(f"{question}o") or option not in _AREA_OF:
            raise ValueError("Unknown answer.")
        counts[_AREA_OF[option]] += 1
    total = len(QUESTIONS)
    # Largest-remainder rounding, so the four percentages always add up to exactly 100.
    raw = {area: 100 * n / total for area, n in counts.items()}
    floors = {area: int(v) for area, v in raw.items()}
    left = 100 - sum(floors.values())
    for area in sorted(raw, key=lambda a: raw[a] - floors[a], reverse=True)[:left]:
        floors[area] += 1
    return floors


def top_area(percent: dict[str, int]) -> str:
    """The highest area; ties go to the order AREAS lists them in, so the result is stable."""
    return max(AREAS, key=lambda area: percent[area])
