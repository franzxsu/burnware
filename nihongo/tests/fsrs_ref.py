"""Reference runs of py-fsrs (pip install fsrs) for tests/fsrs.test.mjs: random review sequences, fuzz off."""
import json, random, sys
from datetime import datetime, timedelta, timezone
from fsrs import Scheduler, Card, Rating

rnd = random.Random(7)
sched = Scheduler(enable_fuzzing=False)
runs = []
t0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
for n in range(400):
    card, now, seq = Card(), t0, []
    for i in range(rnd.randint(1, 14)):
        g = rnd.choice([1, 2, 3, 3, 3, 4])
        # review on time, early, or late
        if card.last_review is not None:
            gap = card.due - now
            now = now + gap * rnd.choice([0.0, 0.3, 1.0, 1.0, 1.7, 3.0]) + timedelta(minutes=rnd.randint(0, 600))
        card, _ = sched.review_card(card, Rating(g), now)
        seq.append({"g": g, "t": int(now.timestamp() * 1000), "state": int(card.state), "step": card.step,
                    "s": card.stability, "d": card.difficulty, "due": int(card.due.timestamp() * 1000)})
    runs.append(seq)
json.dump(runs, sys.stdout)
