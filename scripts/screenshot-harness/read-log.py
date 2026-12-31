"""Save the pictures that the Visual checks workflow printed in its job log.

    gh api repos/raetha/ha-dockhand-cards/actions/jobs/<job id>/logs > log.txt
    python3 read-log.py log.txt FOLDER

Writes each picture to FOLDER, and the rest of the log, without timestamps, to FOLDER/log.txt.
"""

import base64
import os
import re
import sys


def main() -> None:
    log, folder = sys.argv[1:3]
    os.makedirs(folder, exist_ok=True)
    text = []
    with open(log, encoding="utf-8", errors="replace") as lines:
        for line in lines:
            line = re.sub(r"^\S+Z ", "", line.rstrip("\n"))
            if picture := re.fullmatch(r"PICTURE ([\w.-]+) ([\w+/=]+)", line):
                with open(os.path.join(folder, os.path.basename(picture[1])), "wb") as out:
                    out.write(base64.b64decode(picture[2]))
                print(picture[1])
            else:
                text.append(line)
    with open(os.path.join(folder, "log.txt"), "w", encoding="utf-8") as out:
        out.write("\n".join(text))


if __name__ == "__main__":
    main()
