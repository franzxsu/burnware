"""Prints what the reading checks found. Exit code 1 when something needs a look."""
import sys

from common import problems, numbers


def show():
    if numbers and "--numbers" in sys.argv:
        print("\nNumbers to eyeball:")
        for n in numbers:
            print("  ", n)
    if problems:
        print(f"\n{len(problems)} things to look at:")
        for p in problems:
            print("  ", " · ".join(str(x) for x in p if x))
        return 1
    print("readings: all checked, nothing to look at")
    return 0
