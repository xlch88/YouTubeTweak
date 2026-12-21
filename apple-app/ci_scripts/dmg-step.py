"""Bound optional signing work, including Homebrew and timestamp network calls."""
import os
from pathlib import Path
import signal
import subprocess
import sys

step = sys.argv[1]
timeout = {"prepare": 180, "archive": 240}[step]
script = Path(__file__).with_name(step + "-dmg.sh")
with subprocess.Popen(["/bin/bash", script], start_new_session=True) as child:
    try:
        sys.exit(child.wait(timeout=timeout))
    except subprocess.TimeoutExpired:
        os.killpg(child.pid, signal.SIGKILL)
        sys.exit("Optional DMG " + step + " timed out")
