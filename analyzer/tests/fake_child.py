"""Hijo de mentira para `ChildAnalyzer`: habla el mismo protocolo, sin PyTorch.

En su propio módulo porque el proceso hijo se arranca con `spawn` y tiene que
poder importarlo.
"""

import os


def child_main(conn) -> None:
    while True:
        try:
            msg = conn.recv()
        except EOFError:
            return
        if msg[0] == "stop":
            return
        if msg[1].endswith("muere"):
            os._exit(3)
        if msg[1].endswith("falla"):
            conn.send(("error", "analysis_error", "a propósito", False))
            continue
        conn.send(("progress", "beats", 0.5))
        conn.send(("result", {"pid": os.getpid()}))
